'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  IMAGE_REQUEST_QUOTA,
  describeEstimate,
  estimateImageCost,
  type ImageCallCount,
  type PublicImageModel,
} from '@/lib/ai/image-models/pricing';
import { describePinSizes } from '@/lib/pinterest/pin-image-size';
import type { PinImageRequirement } from '@/lib/pinterest/image-model-requirements';

/**
 * TASK-105: confirmation before a paid image request — model, images, format
 * and the size each kind of Pin will really get, quota and estimated cost. Cancel closes it and calls nothing; Continue is
 * disabled while the request starts, so a double click sends one request.
 */

interface ImageGenerationConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Existing paid-images sentence (v3.3.0). */
  description: string;
  model: PublicImageModel | undefined;
  count: ImageCallCount;
  /** The Pins of this request: their size is announced from the same policy the server applies. */
  requirements: PinImageRequirement[];
  /** Why Continue is not allowed (model unavailable or incompatible), or null. */
  blockedReason: string | null;
  confirming: boolean;
  onConfirm: () => void;
  /** Optional model selector shown in the dialog (single Pin). */
  children?: ReactNode;
}

export function ImageGenerationConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  model,
  count,
  requirements,
  blockedReason,
  confirming,
  onConfirm,
  children,
}: ImageGenerationConfirmDialogProps) {
  const estimate = model ? estimateImageCost(model.pricing, count) : null;
  const verifiedAt = model && model.pricing.type !== 'unknown' ? model.pricing.verifiedAt : null;
  const sizes = model ? describePinSizes(model.output, requirements) : [];
  return (
    <Dialog open={open} onOpenChange={(next) => !confirming && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription data-testid="paid-images-confirmation">{description}</DialogDescription>
        </DialogHeader>
        {children}
        {model && estimate && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="image-generation-summary">
            <dt className="text-muted-foreground">Model</dt>
            <dd className="min-w-0">
              <span className="font-medium">{model.displayName}</span>
              <span className="block break-words text-xs text-muted-foreground">
                {model.providerLabel} · {model.modelSummary}
              </span>
            </dd>
            <dt className="text-muted-foreground">Images</dt>
            <dd>
              {count.imageCalls} paid image{count.imageCalls === 1 ? '' : 's'}
              {count.referenceImages > 0 && (
                <span className="block text-xs text-muted-foreground">
                  {count.referenceImages} with a reference image
                </span>
              )}
            </dd>
            <dt className="text-muted-foreground">Format</dt>
            <dd className="min-w-0" data-testid="image-size-expectation">
              Pinterest 2:3 JPEG
              {sizes.map((line) => (
                <span key={line} className="block break-words text-xs text-muted-foreground">
                  {line}
                </span>
              ))}
              <span className="block text-xs text-muted-foreground">Request: {model.requestSummary}</span>
            </dd>
            <dt className="text-muted-foreground">Quota</dt>
            <dd>
              {IMAGE_REQUEST_QUOTA.unitsPerRequest} image request of {IMAGE_REQUEST_QUOTA.hourlyLimit} per hour
            </dd>
            <dt className="text-muted-foreground">Estimated cost</dt>
            <dd data-testid="image-cost-estimate">
              {describeEstimate(estimate)}
              <span className="block text-xs text-muted-foreground">
                {verifiedAt ? `Prices checked ${verifiedAt}. ` : ''}Estimate only: the provider bills the real cost.
              </span>
            </dd>
          </dl>
        )}
        {blockedReason && (
          <p className="text-sm text-destructive" role="alert">
            {blockedReason}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={confirming}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={confirming || blockedReason !== null || !model} loading={confirming}>
            Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
