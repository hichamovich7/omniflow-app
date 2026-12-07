import { getRoleConfig } from '../config';
import type { AIProvider } from '../types';
import { generateImage as generateImageOpenAI } from '../providers/openai';
import { generateImage as generateImageOpenRouter, getImageModelCapabilities } from '../providers/openrouter';
import type { PinVisualFormat } from '@/types/database';
import type { ResolvedImageModelChoice } from '../image-models/catalog';

export interface ResolvedImageModel {
  provider: AIProvider;
  model: string;
}

// Pure function of env vars + visualFormat — same routing logic generateImage()
// uses internally, exported so callers can persist the exact model that will
// be (or was) used for a given call, e.g. pin_images.image_model (TASK-FIX-018),
// without duplicating or guessing the resolution rule.
//
// text-overlay has no hardcoded model fallback (TASK-FIX-030): the IMAGE
// role's default (gpt-image-1) is not reliable at rendering legible on-image
// text, so this path always routes through OpenRouter to a model chosen for
// text rendering instead of AI_IMAGE_PROVIDER/AI_IMAGE_MODEL — but which
// model that is must be an explicit, deliberate choice in the environment,
// not a value silently baked into the code that can drift from what the
// operator believes is configured. Reuses the existing
// OPENROUTER_IMAGE_API_KEY — no new provider key.
export function resolveImageModel(visualFormat: PinVisualFormat = 'photo'): ResolvedImageModel {
  if (visualFormat === 'text-overlay' || visualFormat === 'ai-integrated') {
    const model = process.env.AI_IMAGE_MODEL_TEXT?.trim();
    if (!model) {
      throw new Error(
        'AI_IMAGE_MODEL_TEXT is not set. Text-overlay pins require an explicit OpenRouter image model — set AI_IMAGE_MODEL_TEXT in the environment.'
      );
    }
    return { provider: 'openrouter', model };
  }

  return getRoleConfig('IMAGE');
}

/**
 * TASK-088: the configured model cannot receive the reference image. Raised
 * before any paid call; the caller never retries without the reference.
 */
export class ImageReferenceUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageReferenceUnsupportedError';
  }
}

export interface ImageReference {
  /** Bytes the server read and re-encoded itself. */
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

/**
 * TASK-105: the chosen model cannot make this image (format not in its
 * catalog entry). Raised before any paid call; never rerouted to another model.
 */
export class ImageModelIncompatibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageModelIncompatibleError';
  }
}

/** TASK-105: what one successful image call really used — recorded per stored image. */
export interface ImageCallTrace {
  /** "default" or the catalog id. */
  choice: string;
  provider: AIProvider;
  model: string;
  params: {
    size?: string;
    aspectRatio?: string;
    resolution?: string;
    quality?: string;
    referenceImages: number;
  };
  /** Real charge stated by the provider, null when the response does not state it. */
  costUsd: number | null;
}

interface GenerateImageParams {
  prompt: string;
  size: string;
  visualFormat?: PinVisualFormat;
  /** TASK-088: one reference image (AI-generated design of a numbered Pin). OpenRouter only. */
  reference?: ImageReference;
  /**
   * TASK-105: a model choice the server already validated and froze for the
   * request. Absent or "default" → the pre-existing env routing, unchanged.
   */
  modelChoice?: ResolvedImageModelChoice;
  /** TASK-105: receives one entry per successful call. */
  trace?: ImageCallTrace[];
}

export async function generateImage(params: GenerateImageParams): Promise<Buffer> {
  if (params.modelChoice?.kind === 'catalog') {
    return generateWithCatalogModel({ ...params, modelChoice: params.modelChoice });
  }
  return generateWithDefaultRouting(params);
}

async function generateWithDefaultRouting({
  prompt,
  size,
  visualFormat = 'photo',
  reference,
  trace,
}: GenerateImageParams): Promise<Buffer> {
  const { provider, model } = resolveImageModel(visualFormat);
  const isIntegrated = visualFormat === 'ai-integrated';

  // A reference is never dropped: an unsupported model stops here, before the paid call.
  if (reference) {
    if (provider !== 'openrouter') {
      throw new ImageReferenceUnsupportedError(`The configured image model (${model}) cannot receive a reference image`);
    }
    const capabilities = await getImageModelCapabilities(model);
    if (capabilities.referenceLimit < 1 || !capabilities.portrait2x3) {
      throw new ImageReferenceUnsupportedError(
        `The configured image model (${model}) does not accept a reference image in the 2:3 format`
      );
    }
  }

  const referenceImages = reference ? 1 : 0;
  switch (provider) {
    case 'openai': {
      const buffer = await generateImageOpenAI({
        model,
        prompt,
        size,
        ...(isIntegrated ? { quality: 'high' as const } : {}),
      });
      trace?.push({
        choice: 'default',
        provider,
        model,
        params: { size, quality: isIntegrated ? 'high' : 'low', referenceImages },
        costUsd: null,
      });
      return buffer;
    }
    case 'openrouter': {
      let costUsd: number | null = null;
      const buffer = await generateImageOpenRouter({
        model,
        prompt,
        size,
        ...(isIntegrated
          ? { quality: 'high' as const, aspectRatio: '2:3' as const }
          : {}),
        ...(reference
          ? { inputReferences: [`data:${reference.mimeType};base64,${reference.buffer.toString('base64')}`] }
          : {}),
        onCost: (cost) => {
          costUsd = cost;
        },
      });
      trace?.push({
        choice: 'default',
        provider,
        model,
        params: isIntegrated ? { aspectRatio: '2:3', quality: 'high', referenceImages } : { size, referenceImages },
        costUsd,
      });
      return buffer;
    }
    default:
      throw new Error(`Unsupported image provider: ${provider}`);
  }
}

/**
 * TASK-105: one call to exactly the catalog model chosen for the request —
 * its provider adapter, its model id, its catalog parameters. Any refusal
 * happens before the paid call; nothing falls back to the default routing.
 */
async function generateWithCatalogModel({
  prompt,
  size,
  visualFormat = 'photo',
  reference,
  modelChoice,
  trace,
}: GenerateImageParams & { modelChoice: Extract<ResolvedImageModelChoice, { kind: 'catalog' }> }): Promise<Buffer> {
  const { entry } = modelChoice;
  const model = entry.providerModelId;
  if (!entry.capabilities.compatibleFormats.includes(visualFormat)) {
    throw new ImageModelIncompatibleError(`${entry.displayName} is not configured for ${visualFormat} images`);
  }
  if (reference) {
    if (entry.capabilities.maxReferenceImages < 1) {
      throw new ImageReferenceUnsupportedError(`${entry.displayName} cannot receive a reference image`);
    }
    if (entry.provider !== 'openrouter') {
      throw new ImageReferenceUnsupportedError(`${entry.displayName} cannot receive a reference image`);
    }
    // Same fail-closed live check as the default routing.
    const capabilities = await getImageModelCapabilities(model);
    if (capabilities.referenceLimit < 1 || !capabilities.portrait2x3) {
      throw new ImageReferenceUnsupportedError(`${entry.displayName} does not accept a reference image in the 2:3 format`);
    }
  }

  const isIntegrated = visualFormat === 'ai-integrated';
  const quality = (isIntegrated ? entry.request.textFormatQuality : null) ?? entry.request.quality ?? undefined;
  const useAspectRatio = entry.request.dimension === 'aspect_ratio' || isIntegrated;
  const resolution = entry.request.resolution ?? undefined;
  const referenceImages = reference ? 1 : 0;
  const recorded: ImageCallTrace['params'] = {
    ...(useAspectRatio ? { aspectRatio: '2:3' } : { size }),
    ...(resolution ? { resolution } : {}),
    ...(quality ? { quality } : {}),
    referenceImages,
  };

  if (entry.provider === 'openai') {
    // The catalog only allows low / medium / high for OpenAI (checked when it is loaded).
    const openAiQuality = quality === 'low' || quality === 'medium' || quality === 'high' ? quality : undefined;
    const buffer = await generateImageOpenAI({ model, prompt, size, ...(openAiQuality ? { quality: openAiQuality } : {}) });
    trace?.push({
      choice: entry.id,
      provider: 'openai',
      model,
      params: { size, quality: openAiQuality ?? 'low', referenceImages },
      costUsd: null,
    });
    return buffer;
  }

  let costUsd: number | null = null;
  const buffer = await generateImageOpenRouter({
    model,
    prompt,
    size,
    ...(useAspectRatio ? { aspectRatio: '2:3' as const } : {}),
    ...(resolution ? { resolution } : {}),
    ...(quality ? { quality } : {}),
    ...(reference
      ? { inputReferences: [`data:${reference.mimeType};base64,${reference.buffer.toString('base64')}`] }
      : {}),
    onCost: (cost) => {
      costUsd = cost;
    },
  });
  trace?.push({ choice: entry.id, provider: 'openrouter', model, params: recorded, costUsd });
  return buffer;
}
