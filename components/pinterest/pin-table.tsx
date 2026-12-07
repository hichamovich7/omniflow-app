'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Sparkles, RefreshCw, Layers, FileText, LayoutTemplate, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { useSelection } from '@/components/editorial/selection-provider';
import { ImageVersionsDialog } from './image-versions-dialog';
import { RecomposePinDialog } from './recompose-pin-dialog';
import { PinDetailDialog } from './pin-detail-dialog';
import { PinBatchReviewDialog } from './pin-batch-review-dialog';
import { RegenerateTextButton } from './regenerate-text-button';
import { PinDiagnosticBadges, formatCreativeLabel } from './pin-diagnostic-badges';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  filterPinsByCreativeDiagnostics,
  type CreativeDiagnosticFilters,
} from '@/lib/pinterest/creative-diagnostics';
import { BANNER_TEMPLATES, type BannerTemplate } from '@/lib/validations/pinterest';
import { PINTEREST_ANGLES, type PinterestAngle } from '@/types/pinterest';
import type { Pin } from '@/types/database';
import type { WordPressUsageArticle } from '@/lib/queries/wordpress-usage';
import { describeImageFailures, paidImageCalls, paidImagesConfirmation, readPinVisualArchetype } from '@/lib/social/pin-display';
import { PinVisualFormatBadge } from './pin-visual-format';
import { DEFAULT_IMAGE_MODEL_ID, DEFAULT_ONLY_IMAGE_MODELS, type PublicImageModel } from '@/lib/ai/image-models/pricing';
import { imageCallCount, pinModelRequirement } from '@/lib/pinterest/image-model-requirements';
import { ImageModelSelect, modelDisabledReason } from './image-model-select';
import { ImageGenerationConfirmDialog } from './image-generation-confirm-dialog';

interface PinTableProps {
  pins: Pin[];
  generationId: string;
  imageVersionCounts: Record<string, number>;
  pinsWordPressUsage: Record<string, WordPressUsageArticle[]>;
  activeImageModels: Record<string, string | null>;
  boardNames: Record<string, string | null>;
  /** TASK-105: public image model catalog for "Regenerate image" (default routing only when absent). */
  imageModels?: PublicImageModel[];
}

function usageTooltip(articles: WordPressUsageArticle[]): string {
  if (articles.length === 1) return `Used in: ${articles[0].title}`;
  return `Used in ${articles.length} articles`;
}

function formatDate(dateString: string): string {
  const d = new Date(dateString);
  return (
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
    ', ' +
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
  );
}

export function PinTable({ pins, generationId, imageVersionCounts, pinsWordPressUsage, activeImageModels, boardNames, imageModels = DEFAULT_ONLY_IMAGE_MODELS }: PinTableProps) {
  const { isSelected, toggle } = useSelection();
  const router = useRouter();
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  // TASK-105: "Regenerate image" asks for the model and confirms first.
  const [regeneratePin, setRegeneratePin] = useState<Pin | null>(null);
  const [regenerateModelId, setRegenerateModelId] = useState(DEFAULT_IMAGE_MODEL_ID);
  const regenerating = useRef(false);
  const [versionsPin, setVersionsPin] = useState<{ id: string; title: string } | null>(null);
  const [recomposePin, setRecomposePin] = useState<Pin | null>(null);
  const [detailPin, setDetailPin] = useState<Pin | null>(null);
  const [batchReviewOpen, setBatchReviewOpen] = useState(false);
  const [filters, setFilters] = useState<CreativeDiagnosticFilters>({
    quality: 'ALL',
    angle: 'ALL',
    template: 'ALL',
  });
  const filteredPins = useMemo(
    () => filterPinsByCreativeDiagnostics(pins, filters),
    [pins, filters]
  );

  function openRegenerate(pin: Pin) {
    if (paidImageCalls([pin]) === 0) {
      // No paid call (numbered Pin on the article photo): nothing to choose or confirm.
      void handleRegenerate(pin.id, DEFAULT_IMAGE_MODEL_ID);
      return;
    }
    setRegeneratePin(pin);
  }

  async function handleRegenerate(pinId: string, imageModel: string) {
    if (regenerating.current) return;
    regenerating.current = true;
    setRegeneratingId(pinId);
    try {
      const res = await fetch('/api/pinterest/generate-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generationId, pinIds: [pinId], imageModel }),
      });
      const json = await res.json();
      const failure = res.ok && !json.error ? describeImageFailures(json.data) : null;
      if (!res.ok || json.error) {
        toast.error(json.error?.message ?? 'Regeneration failed');
      } else if (failure) {
        // TASK-088: the Pin kept its previous image.
        toast.error(failure);
        router.refresh();
      } else {
        toast.success('New image version generated');
        router.refresh();
      }
    } catch {
      toast.error('Regeneration failed');
    } finally {
      regenerating.current = false;
      setRegeneratingId(null);
      setRegeneratePin(null);
    }
  }

  const regenerateModel = imageModels.find((model) => model.id === regenerateModelId);
  const regenerateRequirements = regeneratePin ? [pinModelRequirement(regeneratePin)] : [];

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-2" aria-label="Creative diagnostic filters">
          <div className="space-y-1">
            <label htmlFor="quality-filter" className="block text-xs font-medium text-muted-foreground">Quality</label>
            <Select
              value={filters.quality}
              onValueChange={(value) => value && setFilters((current) => ({
                ...current,
                quality: value as CreativeDiagnosticFilters['quality'],
              }))}
            >
              <SelectTrigger id="quality-filter" className="min-w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="PASS">PASS</SelectItem>
                <SelectItem value="WARN">WARN</SelectItem>
                <SelectItem value="NEEDS_REVIEW">RECOMPOSE / FAIL</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label htmlFor="angle-filter" className="block text-xs font-medium text-muted-foreground">Angle</label>
            <Select
              value={filters.angle}
              onValueChange={(value) => value && setFilters((current) => ({
                ...current,
                angle: value as PinterestAngle | 'ALL',
              }))}
            >
              <SelectTrigger id="angle-filter" className="min-w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All angles</SelectItem>
                {PINTEREST_ANGLES.map((angle) => (
                  <SelectItem key={angle} value={angle}>{formatCreativeLabel(angle)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label htmlFor="template-filter" className="block text-xs font-medium text-muted-foreground">Template</label>
            <Select
              value={filters.template}
              onValueChange={(value) => value && setFilters((current) => ({
                ...current,
                template: value as BannerTemplate | 'ALL',
              }))}
            >
              <SelectTrigger id="template-filter" className="min-w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All templates</SelectItem>
                {BANNER_TEMPLATES.map((template) => (
                  <SelectItem key={template} value={template}>{formatCreativeLabel(template)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="pb-2 text-xs text-muted-foreground" aria-live="polite">
            {filteredPins.length} of {pins.length}
          </span>
        </div>
        <Button type="button" variant="outline" onClick={() => setBatchReviewOpen(true)}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Batch Review
        </Button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPins.map((pin, i) => {
          const selected = isSelected(pin.id);
          const versionCount = imageVersionCounts[pin.id] ?? 0;
          const isRegenerating = regeneratingId === pin.id;
          const usage = pinsWordPressUsage[pin.id] ?? [];

          return (
            <div
              key={pin.id}
              data-testid="pin-card"
              role="button"
              tabIndex={0}
              onClick={() => setDetailPin(pin)}
              onKeyDown={(e) => {
                // Only the card itself: Enter/Space on its checkbox or image
                // actions must reach those controls, not open the detail.
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailPin(pin);
                }
              }}
              className={`group relative rounded-xl border bg-card overflow-hidden transition-all cursor-pointer hover:shadow-sm ${
                selected
                  ? 'border-primary/40 ring-1 ring-primary/20'
                  : 'border-border/60 hover:border-border'
              }`}
            >
              {/* Selection checkbox */}
              <label
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-3 top-3 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded border transition-all ${
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border/80 bg-card/90 opacity-0 group-hover:opacity-100'
                }`}
                aria-label={`Select pin: ${pin.title}`}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggle(pin.id)}
                  className="sr-only"
                />
                {selected && (
                  <svg className="h-3 w-3" viewBox="0 0 12 12" fill="none">
                    <path d="M2.5 6L5 8.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </label>

              {/* Image area */}
              <div className="relative">
                {pin.media_url ? (
                  <div className="relative">
                    <a
                      href={pin.media_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="relative aspect-2/3 w-full overflow-hidden bg-muted" data-testid="pin-grid-preview">
                        <Image
                          src={pin.media_url}
                          alt={pin.title}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                          data-testid="pin-grid-preview-image"
                        />
                      </div>
                    </a>

                    {/* Image action overlay */}
                    {/* Always visible below lg (touch); from lg revealed on hover or keyboard focus. */}
                    <div className="absolute right-2 top-2 z-10 flex gap-1 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100">
                      {pin.visual_format === 'text-overlay' && pin.overlay_text && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shadow-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRecomposePin(pin);
                          }}
                          aria-label={`Change layout for: ${pin.title}`}
                        >
                          <LayoutTemplate data-icon="inline-start" />
                          Change layout
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        className="shadow-sm"
                        loading={isRegenerating}
                        onClick={(e) => {
                          e.stopPropagation();
                          openRegenerate(pin);
                        }}
                        disabled={isRegenerating}
                        aria-label={`Regenerate image for: ${pin.title}`}
                      >
                        <RefreshCw data-icon="inline-start" />
                      </Button>
                      <RegenerateTextButton
                        pin={pin}
                        iconOnly
                        size="sm"
                        className="shadow-sm"
                        disabled={isRegenerating}
                      />
                      {versionCount > 1 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shadow-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVersionsPin({ id: pin.id, title: pin.title });
                          }}
                          aria-label={`View ${versionCount} image versions`}
                        >
                          <Layers data-icon="inline-start" />
                          {versionCount}
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex aspect-2/3 w-full items-center justify-center bg-muted/50">
                    <div className="text-center">
                      <Sparkles className="mx-auto h-5 w-5 text-muted-foreground/30" />
                      <p className="mt-1.5 text-xs text-muted-foreground">AI Generated</p>
                    </div>
                  </div>
                )}

                {/* WordPress usage indicator */}
                {usage.length > 0 && (
                  <div
                    className="absolute bottom-2 left-2 z-10 flex h-6 items-center gap-1 rounded-md bg-card/90 border border-border/80 px-1.5 text-muted-foreground"
                    title={usageTooltip(usage)}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {usage.length > 1 && (
                      <span className="text-xs font-medium">{usage.length}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Content */}
              <div className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[13px] font-medium leading-snug line-clamp-2">{pin.title}</h3>
                  <span className="shrink-0 flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                    {i + 1}
                  </span>
                </div>

                <p className="text-[12px] leading-relaxed text-muted-foreground line-clamp-3">
                  {pin.description}
                </p>

                <PinDiagnosticBadges pin={pin} />

                {readPinVisualArchetype(pin.image_analysis) && (
                  <Badge variant="secondary" className="w-fit" data-testid="pin-visual-archetype">
                    {readPinVisualArchetype(pin.image_analysis)}
                  </Badge>
                )}

                <PinVisualFormatBadge imageAnalysis={pin.image_analysis} />

                {/* Always visible, labeled, with or without an image (the overlay copy is hover-only on desktop). */}
                <div className="flex justify-end">
                  <RegenerateTextButton pin={pin} disabled={isRegenerating} />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <Badge variant="outline" className="min-w-0 justify-start">
                    <span className="truncate">
                      {boardNames[pin.id] ?? 'No board assigned'}
                      {pin.board_section && ` / ${pin.board_section}`}
                    </span>
                  </Badge>
                  {pin.publish_date && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDate(pin.publish_date)}
                    </span>
                  )}
                </div>

                {activeImageModels[pin.id] && (
                  <p
                    className="truncate font-mono text-xs text-muted-foreground"
                    title={`Generated with: ${activeImageModels[pin.id]}`}
                  >
                    {activeImageModels[pin.id]}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filteredPins.length === 0 && (
        <div className="rounded-xl border border-dashed py-12 text-center">
          <p className="text-sm font-medium">No Pins match these filters</p>
          <button
            type="button"
            className="mt-2 min-h-11 px-3 text-sm text-primary hover:underline"
            onClick={() => setFilters({ quality: 'ALL', angle: 'ALL', template: 'ALL' })}
          >
            Clear filters
          </button>
        </div>
      )}

      {versionsPin && (
        <ImageVersionsDialog
          pinId={versionsPin.id}
          pinTitle={versionsPin.title}
          onClose={() => setVersionsPin(null)}
        />
      )}

      {recomposePin && (
        <RecomposePinDialog
          pin={recomposePin}
          onClose={() => setRecomposePin(null)}
        />
      )}

      {batchReviewOpen && (
        <PinBatchReviewDialog
          pins={pins}
          onClose={() => setBatchReviewOpen(false)}
          onChangeLayout={(pin) => {
            setBatchReviewOpen(false);
            setRecomposePin(pin);
          }}
        />
      )}

      {detailPin && (
        <PinDetailDialog
          pin={detailPin}
          onClose={() => setDetailPin(null)}
          usage={pinsWordPressUsage[detailPin.id] ?? []}
          imageModel={activeImageModels[detailPin.id]}
        />
      )}

      <ImageGenerationConfirmDialog
        open={regeneratePin !== null}
        onOpenChange={(open) => !open && setRegeneratePin(null)}
        title="Regenerate this image?"
        description={paidImagesConfirmation(regeneratePin ? paidImageCalls([regeneratePin]) : 0)}
        model={regenerateModel}
        count={regeneratePin ? imageCallCount([regeneratePin]) : { imageCalls: 0, referenceImages: 0 }}
        requirements={regenerateRequirements}
        blockedReason={regenerateModel ? modelDisabledReason(regenerateModel, regenerateRequirements) : 'Choose an image model'}
        confirming={regeneratingId !== null}
        onConfirm={() => regeneratePin && handleRegenerate(regeneratePin.id, regenerateModelId)}
      >
        <div className="space-y-1">
          <label htmlFor="regenerate-image-model" className="block text-xs font-medium text-muted-foreground">
            Image model
          </label>
          <ImageModelSelect
            id="regenerate-image-model"
            models={imageModels}
            value={regenerateModelId}
            onValueChange={setRegenerateModelId}
            requirements={regenerateRequirements}
            disabled={regeneratingId !== null}
            className="sm:w-full sm:max-w-none"
          />
        </div>
      </ImageGenerationConfirmDialog>
    </>
  );
}
