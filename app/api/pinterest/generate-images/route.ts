import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { IMAGE_PROMPT_ID } from '@/lib/ai/prompt-engine/engine';
import type { TemplateSelectionHistoryItem } from '@/lib/pinterest/template-selection';
import type { PinQualityHistoryItem } from '@/lib/pinterest/quality-gate';
import { createMediaStorage, type MediaStorage } from '@/lib/storage';
import {
  DEFAULT_NICHE_CONVENTION,
  getNicheVisualConvention,
} from '@/lib/ai/niche-visual-conventions';
import { BANNER_TEMPLATES } from '@/lib/validations/pinterest';
import { IMAGE_CONFIG } from '@/lib/prompts/image-generator';
import { promisePool } from '@/lib/utils/promise-pool';
import { checkRateLimit, rateLimitErrorResponse } from '@/lib/rate-limit';
import { generatePinImage, PinImageError } from '@/lib/pinterest/pin-image-generation';
import {
  ImageModelChoiceError,
  imageModelChoiceId,
  resolveImageModelChoice,
  type ResolvedImageModelChoice,
} from '@/lib/ai/image-models/catalog';
import { DEFAULT_IMAGE_MODEL_ID, incompatibilityReason } from '@/lib/ai/image-models/pricing';
import { pinModelRequirement } from '@/lib/pinterest/image-model-requirements';
import type { ApiResponse } from '@/types/api';
import type { Pin } from '@/types/database';

// The per-Pin pipeline (classic, AI Integrated, legacy composite, composer,
// AI-generated design) lives in lib/pinterest/pin-image-generation.ts (TASK-099).

// TASK-105: `imageModel` is a catalog id or "default" — never a key, an
// endpoint or a price. Unknown fields are refused.
const requestSchema = z
  .object({
    generationId: z.string().uuid(),
    pinIds: z.array(z.string().uuid()).max(IMAGE_CONFIG.maxBatchSize).optional(),
    imageModel: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,62}$/).optional(),
  })
  .strict();

const IMAGE_STATUSES_NOT_PROCESSING = ['none', 'completed', 'partial', 'failed'];

function errorResponse(status: number, message: string, code: string) {
  return NextResponse.json<ApiResponse<null>>({ data: null, error: { message, code } }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'Unauthorized', code: 'unauthorized' } },
      { status: 401 }
    );
  }

  // TASK-105: model, ownership and compatibility are checked before the
  // quota, so a refused request never consumes it (and never calls a provider).
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'Invalid JSON body', code: 'invalid_json' } },
      { status: 400 }
    );
  }

  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'Invalid request', code: 'invalid_request' } },
      { status: 400 }
    );
  }

  const { generationId, pinIds, imageModel: requestedModel } = parsed.data;

  const { data: generation } = await supabase
    .from('generations')
    .select('id, image_status, status, user_id, project_id, image_model_choice')
    .eq('id', generationId)
    .single();

  if (!generation) {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'Generation not found', code: 'not_found' } },
      { status: 404 }
    );
  }

  if (generation.user_id !== user.id) {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'You do not have access to this generation', code: 'forbidden' } },
      { status: 403 }
    );
  }

  const { data: project } = await supabase
    .from('projects')
    .select('niche')
    .eq('id', generation.project_id)
    .single();
  const allowedBannerTemplates =
    getNicheVisualConvention(project?.niche)?.allowedBannerTemplates ??
    DEFAULT_NICHE_CONVENTION.allowedBannerTemplates ??
    [...BANNER_TEMPLATES];

  if (generation.image_status === 'processing') {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'Image generation already in progress', code: 'conflict' } },
      { status: 409 }
    );
  }

  const isSelectiveRegeneration = pinIds && pinIds.length > 0;

  // TASK-105: a retry of the batch (no selection, after a partial or failed
  // run) keeps the model of the first request. Another model is a new,
  // explicit request: select the Pins to regenerate.
  const isRetry = !isSelectiveRegeneration && (generation.image_status === 'partial' || generation.image_status === 'failed');
  const frozenChoice = (generation as { image_model_choice?: string | null }).image_model_choice ?? DEFAULT_IMAGE_MODEL_ID;
  if (isRetry && requestedModel !== undefined && requestedModel !== frozenChoice) {
    return errorResponse(
      409,
      'A retry keeps the image model of the first request. Select the Pins to regenerate them with another model.',
      'image_model_locked'
    );
  }
  let modelChoice: ResolvedImageModelChoice;
  try {
    modelChoice = resolveImageModelChoice(isRetry ? frozenChoice : requestedModel);
  } catch (error) {
    if (error instanceof ImageModelChoiceError) return errorResponse(error.status, error.message, error.code);
    throw error;
  }

  let pinsQuery = supabase
    .from('pins')
    .select('*')
    .eq('generation_id', generationId)
    .order('created_at', { ascending: true })
    .limit(IMAGE_CONFIG.maxBatchSize);

  if (isSelectiveRegeneration) {
    pinsQuery = pinsQuery.in('id', pinIds);
  } else {
    pinsQuery = pinsQuery.is('media_url', null);
  }

  const { data: pins } = await pinsQuery;

  const pinsToProcess = (pins ?? []) as Pin[];

  if (pinsToProcess.length === 0) {
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'No pins need images', code: 'invalid_request' } },
      { status: 400 }
    );
  }

  if (modelChoice.kind === 'catalog') {
    const incompatible = incompatibilityReason(
      { id: modelChoice.entry.id, maxReferenceImages: modelChoice.entry.capabilities.maxReferenceImages },
      pinsToProcess.map(pinModelRequirement)
    );
    const unsupportedFormat = pinsToProcess.find(
      (pin) => !modelChoice.entry.capabilities.compatibleFormats.includes(pin.visual_format ?? 'photo')
    );
    if (incompatible || unsupportedFormat) {
      return errorResponse(
        400,
        incompatible ?? `${modelChoice.entry.displayName} is not configured for ${unsupportedFormat?.visual_format} Pins`,
        'image_model_incompatible'
      );
    }
  }

  const rateLimit = await checkRateLimit(user.id, user.email ?? '', 'pinterest/generate-images', 20, 3600, {
    enforceTrialLimit: true,
  });
  if (!rateLimit.allowed) {
    return rateLimitErrorResponse(rateLimit);
  }

  // TASK-049: resolved before any paid image call — a misconfigured R2 fails
  // here, explicitly, never after generation and never by falling back.
  let mediaStorage: MediaStorage;
  try {
    mediaStorage = createMediaStorage(supabase, 'generated-images');
  } catch (error) {
    console.error('[pinterest images] media storage unavailable:', error instanceof Error ? error.message : error);
    return NextResponse.json<ApiResponse<null>>(
      { data: null, error: { message: 'Media storage is not available', code: 'storage_unavailable' } },
      { status: 500 }
    );
  }

  // TASK-105: claimed atomically — a second click (or tab) finds the batch
  // already processing and stops before any paid call. The model choice is
  // stored with the claim so a later retry keeps it.
  const { data: claimed, error: claimError } = await supabase
    .from('generations')
    .update({ image_status: 'processing', image_model_choice: imageModelChoiceId(modelChoice) })
    .eq('id', generationId)
    .in('image_status', IMAGE_STATUSES_NOT_PROCESSING)
    .select('id');
  if (claimError) {
    console.error('[pinterest images] could not start the batch:', claimError.message);
    return errorResponse(500, 'Image generation could not be started', 'server_error');
  }
  if (Array.isArray(claimed) && claimed.length === 0) {
    return errorResponse(409, 'Image generation already in progress', 'conflict');
  }

  // Image generation stays concurrent, but template decisions are released
  // in pin order so repetition penalties cannot depend on provider latency.
  const selectionTurns = pinsToProcess.map(() => {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  });
  const selectionHistory: TemplateSelectionHistoryItem[] = [];
  const qualityHistory: PinQualityHistoryItem[] = [];

  const { successes, failures } = await promisePool(
    pinsToProcess,
    async (pin, index) => {
      const previousSelection =
        index === 0 ? Promise.resolve() : selectionTurns[index - 1].promise;
      let selectionReleased = false;
      const releaseSelection = () => {
        if (selectionReleased) return;
        selectionReleased = true;
        selectionTurns[index].resolve();
      };
      return generatePinImage(
        {
          supabase,
          mediaStorage,
          userId: user.id,
          generationId,
          niche: project?.niche ?? null,
          allowedBannerTemplates,
          imageModelChoice: modelChoice,
        },
        pin,
        { index, previousSelection, releaseSelection, selectionHistory, qualityHistory }
      );
    },
    IMAGE_CONFIG.concurrency
  );

  if (failures.length > 0) {
    console.warn(
      `[${IMAGE_PROMPT_ID}] ${failures.length} image(s) failed:`,
      failures.map((e) => e.message)
    );
  }
  // TASK-088: failures that name their Pin (AI-generated design) — shown to the user.
  const failedPins = failures
    .filter((error): error is PinImageError => error instanceof PinImageError)
    .map((error) => ({ pinId: error.pinId, message: error.message }));

  const imageStatus =
    successes.length === 0
      ? 'failed'
      : failures.length > 0
        ? 'partial'
        : 'completed';

  await supabase
    .from('generations')
    .update({ image_status: imageStatus })
    .eq('id', generationId);

  return NextResponse.json<
    ApiResponse<{
      imageStatus: string;
      imagesGenerated: number;
      imagesFailed: number;
      failedPins?: Array<{ pinId: string; message: string }>;
    }>
  >({
    data: {
      imageStatus,
      imagesGenerated: successes.length,
      imagesFailed: failures.length,
      ...(failedPins.length > 0 ? { failedPins } : {}),
    },
    error: null,
  });
}
