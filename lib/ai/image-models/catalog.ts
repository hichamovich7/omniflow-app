import { z } from 'zod';
import catalogJson from '@/config/image-models.json';
import type { AIProvider } from '../types';
import type { PinVisualFormat } from '@/types/database';
import {
  DEFAULT_IMAGE_MODEL_ID,
  describePricing,
  type ImagePricing,
  type PublicImageModel,
} from './pricing';

/**
 * TASK-105: the versioned image model catalog (config/image-models.json),
 * validated on the server. Server-only: never import it from a Client
 * Component — the browser receives `getPublicImageModels()` only.
 *
 * The catalog names the env variable that holds a key, never its value, and
 * has no URL field: the endpoint belongs to the provider adapter. Adding a
 * model of a supported provider is a catalog entry; a new provider needs an
 * adapter in lib/ai/providers and an entry in SUPPORTED_PROVIDERS below.
 */

/** Providers that have an image adapter, and the only key variable each may read. */
const SUPPORTED_PROVIDERS: Record<AIProvider, { apiKeyEnv: readonly string[]; modelId: RegExp }> = {
  openrouter: { apiKeyEnv: ['OPENROUTER_IMAGE_API_KEY'], modelId: /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/ },
  openai: { apiKeyEnv: ['OPENAI_API_KEY'], modelId: /^[a-z0-9][a-z0-9._-]*$/ },
};

const PIN_VISUAL_FORMATS = ['photo', 'photo-only', 'text-overlay', 'ai-integrated'] as const satisfies readonly PinVisualFormat[];
const QUALITIES = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
const httpsUrl = z.string().url().refine((value) => value.startsWith('https://'), 'expected an https URL');
const usd = z.number().finite().min(0).max(100);

const pricingSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('per_image'),
    currency: z.literal('USD'),
    perImageUsd: usd,
    perReferenceImageUsd: usd,
    verifiedAt: isoDate,
    source: httpsUrl,
  }).strict(),
  z.object({
    type: z.literal('token'),
    currency: z.literal('USD'),
    tokenRatesUsdPerMillion: z
      .object({ textInput: usd.optional(), imageInput: usd.optional(), imageOutput: usd.optional() })
      .strict()
      .refine((rates) => Object.keys(rates).length > 0, 'at least one token rate'),
    verifiedAt: isoDate,
    source: httpsUrl,
  }).strict(),
  z.object({
    type: z.literal('to_confirm'),
    currency: z.literal('USD'),
    note: z.string().trim().min(1).max(300),
    verifiedAt: isoDate,
    source: httpsUrl,
  }).strict(),
  z.object({ type: z.literal('unknown'), verifiedAt: isoDate.nullable(), source: httpsUrl.nullable() }).strict(),
]);

const modelSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,62}$/, 'lowercase letters, digits, dots and dashes'),
    displayName: z.string().trim().min(1).max(60),
    provider: z.enum(['openrouter', 'openai']),
    providerLabel: z.string().trim().min(1).max(60),
    providerModelId: z.string().min(3).max(120),
    enabled: z.boolean(),
    apiKeyEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    capabilities: z
      .object({
        aspectRatios: z.array(z.string().regex(/^\d+(\.\d+)?:\d+(\.\d+)?$/)).min(1),
        maxReferenceImages: z.number().int().min(0).max(32),
        compatibleFormats: z.array(z.enum(PIN_VISUAL_FORMATS)).min(1),
      })
      .strict(),
    allowedParameters: z
      .object({ resolution: z.array(z.string().min(1).max(8)), quality: z.array(z.enum(QUALITIES)) })
      .strict(),
    request: z
      .object({
        /** "size": the OmniFlow size (1024x1536) for photos, as before; "aspect_ratio": always 2:3. */
        dimension: z.enum(['size', 'aspect_ratio']),
        resolution: z.string().nullable(),
        quality: z.enum(QUALITIES).nullable(),
        /** Quality sent for AI Integrated images (text drawn by the model). */
        textFormatQuality: z.enum(QUALITIES).nullable(),
      })
      .strict(),
    pricing: pricingSchema,
    /**
     * Size returned by real calls with this entry's request (TASK-105
     * follow-up 3) — evidence, not a provider guarantee. Null when unknown:
     * OpenRouter publishes tiers ("1K"), not pixel sizes.
     */
    observedOutput: z
      .object({
        width: z.number().int().min(64).max(16384),
        height: z.number().int().min(64).max(16384),
        /** The request tier it was observed with: must be the entry's current one. */
        resolution: z.string().nullable(),
        observedAt: isoDate,
        calls: z.number().int().min(1),
        source: z.string().trim().min(1).max(200),
      })
      .strict()
      .nullable()
      .default(null),
  })
  .strict()
  .superRefine((model, ctx) => {
    const provider = SUPPORTED_PROVIDERS[model.provider];
    if (!provider.apiKeyEnv.includes(model.apiKeyEnv)) {
      ctx.addIssue({ code: 'custom', path: ['apiKeyEnv'], message: `not an allowed key variable for ${model.provider}` });
    }
    if (!provider.modelId.test(model.providerModelId)) {
      ctx.addIssue({ code: 'custom', path: ['providerModelId'], message: `not a ${model.provider} model id` });
    }
    if (model.id === DEFAULT_IMAGE_MODEL_ID) {
      ctx.addIssue({ code: 'custom', path: ['id'], message: '"default" is reserved' });
    }
    // Pinterest images are 2:3: a model without it can never serve a Pin.
    if (!model.capabilities.aspectRatios.includes('2:3')) {
      ctx.addIssue({ code: 'custom', path: ['capabilities', 'aspectRatios'], message: 'must include 2:3' });
    }
    const { resolution, quality, textFormatQuality } = model.request;
    // An observation made with another tier says nothing about this request.
    if (model.observedOutput && model.observedOutput.resolution !== resolution) {
      ctx.addIssue({ code: 'custom', path: ['observedOutput', 'resolution'], message: 'observed with another resolution than request.resolution' });
    }
    if (resolution !== null && !model.allowedParameters.resolution.includes(resolution)) {
      ctx.addIssue({ code: 'custom', path: ['request', 'resolution'], message: 'not in allowedParameters.resolution' });
    }
    for (const [key, value] of [['quality', quality], ['textFormatQuality', textFormatQuality]] as const) {
      if (value !== null && !model.allowedParameters.quality.includes(value)) {
        ctx.addIssue({ code: 'custom', path: ['request', key], message: 'not in allowedParameters.quality' });
      }
    }
    // The OpenAI adapter only knows "size" + quality.
    if (model.provider === 'openai') {
      if (model.request.dimension !== 'size' || resolution !== null) {
        ctx.addIssue({ code: 'custom', path: ['request'], message: 'openai supports dimension "size" without resolution only' });
      }
      if (model.allowedParameters.quality.some((value) => !['low', 'medium', 'high'].includes(value))) {
        ctx.addIssue({ code: 'custom', path: ['allowedParameters', 'quality'], message: 'openai accepts low, medium or high' });
      }
      if (model.capabilities.maxReferenceImages > 0) {
        ctx.addIssue({ code: 'custom', path: ['capabilities', 'maxReferenceImages'], message: 'the openai adapter sends no reference image' });
      }
    }
  });

const catalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    catalogVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}(\.\d+)?$/),
    models: z.array(modelSchema).min(1),
  })
  .strict()
  .superRefine((catalog, ctx) => {
    const seen = new Set<string>();
    catalog.models.forEach((model, index) => {
      if (seen.has(model.id)) ctx.addIssue({ code: 'custom', path: ['models', index, 'id'], message: 'duplicate id' });
      seen.add(model.id);
    });
  });

export type ImageModelEntry = z.infer<typeof modelSchema>;
export type ImageModelCatalog = z.infer<typeof catalogSchema>;

export class ImageModelCatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageModelCatalogError';
  }
}

/** Validates a catalog document. Throws ImageModelCatalogError naming the first problems (paths only). */
export function parseImageModelCatalog(input: unknown): ImageModelCatalog {
  const parsed = catalogSchema.safeParse(input);
  if (!parsed.success) {
    const problems = parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
    throw new ImageModelCatalogError(`Invalid image model catalog — ${problems.join('; ')}`);
  }
  return parsed.data;
}

/** Where key presence is read: process.env in production, a plain object in tests. */
type EnvSource = Record<string, string | undefined>;

let cached: ImageModelCatalog | null = null;

/** The shipped catalog, validated once per server instance. */
export function loadImageModelCatalog(): ImageModelCatalog {
  cached ??= parseImageModelCatalog(catalogJson);
  return cached;
}

/**
 * A model choice resolved on the server, frozen for a whole request: every
 * image call of that request uses exactly this object.
 */
export type ResolvedImageModelChoice =
  | { kind: 'default' }
  | { kind: 'catalog'; catalogVersion: string; entry: ImageModelEntry };

export type ImageModelChoiceErrorCode =
  | 'image_model_unknown'
  | 'image_model_disabled'
  | 'image_model_unavailable'
  | 'image_model_catalog_invalid';

export class ImageModelChoiceError extends Error {
  constructor(readonly code: ImageModelChoiceErrorCode, message: string, readonly status: 400 | 500 = 400) {
    super(message);
    this.name = 'ImageModelChoiceError';
  }
}

function keyConfigured(entry: ImageModelEntry, env: EnvSource): boolean {
  return Boolean(env[entry.apiKeyEnv]?.trim());
}

/**
 * Validates a requested model id before any quota or provider call: known,
 * enabled, key configured. "default" never reads the catalog, so a broken
 * catalog cannot break the pre-existing behavior.
 */
export function resolveImageModelChoice(
  requestedId: string | undefined | null,
  options: { catalog?: () => ImageModelCatalog; env?: EnvSource } = {}
): ResolvedImageModelChoice {
  const id = requestedId ?? DEFAULT_IMAGE_MODEL_ID;
  if (id === DEFAULT_IMAGE_MODEL_ID) return { kind: 'default' };
  let catalog: ImageModelCatalog;
  try {
    catalog = (options.catalog ?? loadImageModelCatalog)();
  } catch (error) {
    console.error('[image models]', error instanceof Error ? error.message : 'catalog unreadable');
    throw new ImageModelChoiceError('image_model_catalog_invalid', 'The image model catalog is invalid. Use the default model.', 500);
  }
  const entry = catalog.models.find((model) => model.id === id);
  if (!entry) throw new ImageModelChoiceError('image_model_unknown', 'Unknown image model');
  if (!entry.enabled) throw new ImageModelChoiceError('image_model_disabled', `${entry.displayName} is disabled`);
  if (!keyConfigured(entry, options.env ?? process.env)) {
    throw new ImageModelChoiceError('image_model_unavailable', `${entry.displayName} is not configured on the server`);
  }
  return { kind: 'catalog', catalogVersion: catalog.catalogVersion, entry };
}

/** Stored id of a resolved choice: "default" or the catalog id. */
export function imageModelChoiceId(choice: ResolvedImageModelChoice): string {
  return choice.kind === 'default' ? DEFAULT_IMAGE_MODEL_ID : choice.entry.id;
}

function requestSummary(entry: ImageModelEntry): string {
  return ['2:3', entry.request.resolution, entry.request.quality].filter(Boolean).join(' · ');
}

function publicEntry(entry: ImageModelEntry, env: EnvSource): PublicImageModel {
  const unavailableReason = !entry.enabled
    ? 'Disabled in the image model catalog'
    : !keyConfigured(entry, env)
      ? `No API key configured on the server for ${entry.providerLabel}`
      : null;
  return {
    id: entry.id,
    displayName: entry.displayName,
    providerLabel: entry.providerLabel,
    modelSummary: entry.providerModelId,
    available: unavailableReason === null,
    unavailableReason,
    maxReferenceImages: entry.capabilities.maxReferenceImages,
    requestSummary: requestSummary(entry),
    pricing: entry.pricing,
    output: {
      dimension: entry.request.dimension,
      observed: entry.observedOutput
        ? {
            width: entry.observedOutput.width,
            height: entry.observedOutput.height,
            observedAt: entry.observedOutput.observedAt,
            calls: entry.observedOutput.calls,
          }
        : null,
    },
  };
}

/** Pricing of the default routing: the catalog price when both routed models have the same one, else variable/unknown. */
function defaultPricing(routedModels: string[], catalog: ImageModelCatalog | null): ImagePricing {
  const prices = routedModels.map((model) => catalog?.models.find((entry) => entry.providerModelId === model)?.pricing ?? null);
  if (prices.length === 0 || prices.some((price) => price === null || price.type === 'unknown' || price.type === 'to_confirm')) {
    return { type: 'unknown', verifiedAt: null, source: null };
  }
  const known = prices as Exclude<ImagePricing, { type: 'unknown' | 'to_confirm' }>[];
  const token = known.find((price) => price.type === 'token');
  if (token) return token;
  const [first] = known;
  return known.every((price) => JSON.stringify(price) === JSON.stringify(first)) ? first : { type: 'unknown', verifiedAt: null, source: null };
}

/**
 * Browser-safe catalog: "Default (current routing)" first, then every
 * catalog model (unavailable ones with a reason). Never throws: a broken
 * catalog leaves the default only.
 */
export function getPublicImageModels(
  options: {
    catalog?: () => ImageModelCatalog;
    env?: EnvSource;
    /** Models the default routing uses today (photo model, text model). */
    defaultModels?: string[];
  } = {}
): { models: PublicImageModel[]; catalogError: boolean } {
  const env = options.env ?? process.env;
  let catalog: ImageModelCatalog | null = null;
  try {
    catalog = (options.catalog ?? loadImageModelCatalog)();
  } catch (error) {
    console.error('[image models]', error instanceof Error ? error.message : 'catalog unreadable');
  }
  const routed = [...new Set((options.defaultModels ?? []).filter(Boolean))];
  const pricing = defaultPricing(routed, catalog);
  const defaultModel: PublicImageModel = {
    id: DEFAULT_IMAGE_MODEL_ID,
    displayName: 'Default (current routing)',
    providerLabel: 'Configured by the server',
    modelSummary: routed.length > 0 ? routed.join(' / ') : 'Server image routing',
    available: true,
    unavailableReason: null,
    maxReferenceImages: 1,
    requestSummary: 'Same settings as before',
    pricing,
    // Photo formats send 1024×1536; AI Integrated images go as 2:3 only.
    output: { dimension: 'size', observed: null },
  };
  return {
    models: [defaultModel, ...(catalog?.models ?? []).map((entry) => publicEntry(entry, env))],
    catalogError: catalog === null,
  };
}

/** Short price label for logs and records. */
export function describeEntryPricing(entry: ImageModelEntry): string {
  return describePricing(entry.pricing);
}
