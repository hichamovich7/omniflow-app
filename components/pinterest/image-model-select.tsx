'use client';

import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import {
  describePricing,
  incompatibilityReason,
  type PinModelRequirement,
  type PublicImageModel,
} from '@/lib/ai/image-models/pricing';
import { cn } from '@/lib/utils';

/**
 * TASK-105: "Image model" selector. Changing it only changes local state —
 * it never calls an API. Unavailable or incompatible models stay visible,
 * disabled, with the reason (no secret).
 */

interface ImageModelSelectProps {
  id?: string;
  models: PublicImageModel[];
  value: string;
  onValueChange: (modelId: string) => void;
  requirements: ReadonlyArray<PinModelRequirement>;
  disabled?: boolean;
  className?: string;
}

export function modelDisabledReason(model: PublicImageModel, requirements: ReadonlyArray<PinModelRequirement>): string | null {
  return model.unavailableReason ?? incompatibilityReason(model, requirements);
}

export function ImageModelSelect({ id, models, value, onValueChange, requirements, disabled, className }: ImageModelSelectProps) {
  const selected = models.find((model) => model.id === value) ?? models[0];
  return (
    <Select value={selected?.id ?? value} onValueChange={(next) => next && onValueChange(next as string)} disabled={disabled}>
      <SelectTrigger
        id={id}
        size="sm"
        aria-label="Image model"
        title={selected?.displayName}
        data-testid="image-model-select"
        // Wide enough for the longest model name on desktop; full row on mobile.
        className={cn('w-full min-w-0 sm:w-72', className)}
      >
        <span className="min-w-0 truncate">{selected?.displayName ?? 'Image model'}</span>
      </SelectTrigger>
      {/*
        The menu opens below the field (not over it), may be wider than the
        field on desktop, and never wider than the space left in the viewport
        (no horizontal scroll on mobile).
      */}
      <SelectContent
        alignItemWithTrigger={false}
        align="start"
        data-testid="image-model-menu"
        className="w-[min(26rem,var(--available-width))] min-w-[min(var(--anchor-width),var(--available-width))] max-w-(--available-width)"
      >
        {models.map((model) => {
          const reason = modelDisabledReason(model, requirements);
          return (
            <SelectItem
              key={model.id}
              value={model.id}
              disabled={reason !== null}
              // Long labels wrap; the check keeps its own space (pr-8 of SelectItem).
              className="items-start py-2 [&>:first-child]:min-w-0 [&>:first-child]:shrink [&>:first-child]:whitespace-normal [&>:last-child]:top-2.5"
            >
              <span className="flex min-w-0 flex-col items-start gap-0.5 break-words">
                <span className="font-medium leading-snug">{model.displayName}</span>
                <span className="text-xs leading-snug text-muted-foreground">
                  {model.providerLabel} · {describePricing(model.pricing)}
                </span>
                {reason && <span className="text-xs leading-snug text-muted-foreground">{reason}</span>}
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
