'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImageIcon, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { describeImageFailures, paidImagesConfirmation } from '@/lib/social/pin-display';
import type { ImageStatus } from '@/types/database';
import { DEFAULT_IMAGE_MODEL_ID, type PublicImageModel } from '@/lib/ai/image-models/pricing';
import type { PinImageRequirement } from '@/lib/pinterest/image-model-requirements';
import { ImageModelSelect, modelDisabledReason } from './image-model-select';
import { ImageGenerationConfirmDialog } from './image-generation-confirm-dialog';

interface GenerateImagesButtonProps {
  generationId: string;
  imageStatus: ImageStatus;
  pinsWithoutImages: number;
  selectedPinIds?: Set<string>;
  allPinsHaveImages?: boolean;
  /** v3.3.0: paid image calls of the Pins this click generates (paidImageCalls) — asked for confirmation first. */
  paidImages: number;
  /** TASK-105: reference images among those calls (AI-generated designs). */
  referenceImages: number;
  /** TASK-105: what the Pins of this click need from a model, and the size they will get. */
  requirements: PinImageRequirement[];
  /** TASK-105: public image model catalog ("Default (current routing)" first). */
  imageModels: PublicImageModel[];
  /** TASK-105: model of the batch's first request — a retry keeps it. */
  lockedModelId: string | null;
}

export function GenerateImagesButton({
  generationId,
  imageStatus,
  pinsWithoutImages,
  selectedPinIds,
  allPinsHaveImages,
  paidImages,
  referenceImages,
  requirements,
  imageModels,
  lockedModelId,
}: GenerateImagesButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(imageStatus === 'processing');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [chosenModelId, setChosenModelId] = useState(DEFAULT_IMAGE_MODEL_ID);
  // One request per click, even on a double click (state updates are async).
  const inFlight = useRef(false);

  const hasSelection = selectedPinIds && selectedPinIds.size > 0;
  const isRegeneration = hasSelection && allPinsHaveImages;
  // A retry keeps the first request's model; another model = select the Pins.
  const isRetry = !hasSelection && (imageStatus === 'partial' || imageStatus === 'failed');
  const modelId = isRetry ? lockedModelId ?? DEFAULT_IMAGE_MODEL_ID : chosenModelId;
  const model = imageModels.find((candidate) => candidate.id === modelId);
  const blockedReason = model ? modelDisabledReason(model, requirements) : 'This image model is no longer available';

  if (imageStatus === 'completed' && !hasSelection) {
    return (
      <Button variant="outline" size="sm" disabled>
        <CheckCircle className="mr-1.5 h-3.5 w-3.5" />
        Images Ready
      </Button>
    );
  }

  const count = hasSelection ? selectedPinIds.size : pinsWithoutImages;

  async function handleGenerate() {
    if (inFlight.current || blockedReason) return;
    inFlight.current = true;
    setLoading(true);

    // The model is frozen in the request body: changing the selector now changes nothing.
    const body: Record<string, unknown> = { generationId, imageModel: modelId };
    if (hasSelection) {
      body.pinIds = Array.from(selectedPinIds);
    }

    let json: { data?: { imagesGenerated: number; imagesFailed: number; failedPins?: unknown[] }; error?: { message?: string } | null };
    let ok = false;
    try {
      const res = await fetch('/api/pinterest/generate-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      ok = res.ok;
      json = await res.json();
    } catch {
      json = { error: { message: 'Image generation failed' } };
    } finally {
      setConfirmOpen(false);
    }

    if (!ok || json.error || !json.data) {
      toast.error(json.error?.message ?? 'Image generation failed');
      setLoading(false);
      inFlight.current = false;
      router.refresh();
      return;
    }

    const { imagesGenerated, imagesFailed } = json.data;
    const namedFailure = json.data.failedPins?.length ? describeImageFailures(json.data) : null;

    if (namedFailure) {
      toast.warning(`Generated ${imagesGenerated} images. ${namedFailure}`);
    } else if (imagesFailed > 0) {
      toast.warning(`Generated ${imagesGenerated} images, ${imagesFailed} failed`);
    } else {
      toast.success(`${imagesGenerated} images generated`);
    }

    setLoading(false);
    inFlight.current = false;
    router.refresh();
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <ImageModelSelect
        models={imageModels}
        value={modelId}
        onValueChange={setChosenModelId}
        requirements={requirements}
        disabled={loading || isRetry}
      />
      <Button
        size="sm"
        loading={loading}
        onClick={() => (paidImages > 0 ? setConfirmOpen(true) : handleGenerate())}
        disabled={loading || count === 0 || blockedReason !== null}
        title={isRetry ? 'A retry keeps the image model of the first request' : undefined}
      >
        {isRegeneration ? (
          <>
            <RefreshCw data-icon="inline-start" />
            Regenerate ({count})
          </>
        ) : imageStatus === 'partial' || imageStatus === 'failed' ? (
          <>
            <AlertTriangle data-icon="inline-start" />
            Retry ({count})
          </>
        ) : (
          <>
            <ImageIcon data-icon="inline-start" />
            Generate Images ({count})
          </>
        )}
      </Button>
      <ImageGenerationConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isRetry ? 'Retry images with the same model?' : 'Generate images?'}
        description={paidImagesConfirmation(paidImages)}
        model={model}
        count={{ imageCalls: paidImages, referenceImages }}
        requirements={requirements}
        blockedReason={blockedReason}
        confirming={loading}
        onConfirm={handleGenerate}
      />
    </div>
  );
}
