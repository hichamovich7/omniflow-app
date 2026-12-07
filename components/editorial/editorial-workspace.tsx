'use client';

import { useMemo } from 'react';
import { EditorialSelectionProvider, useSelection } from './selection-provider';
import { SelectionToolbar } from './selection-toolbar';
import { SelectionActionBar } from './selection-action-bar';
import { PinTable } from '@/components/pinterest/pin-table';
import { ExportCsvButton } from '@/components/pinterest/export-csv-button';
import { GenerateImagesButton } from '@/components/pinterest/generate-images-button';
import { ScheduleDialog } from '@/components/pinterest/schedule-dialog';
import { GenerateWordPressButton } from '@/components/pinterest/generate-wordpress-button';
import { GenerateMediumButton } from '@/components/pinterest/generate-medium-button';
import { DestinationUrlDialog } from '@/components/pinterest/destination-url-dialog';
import { BulkRegenerateTextDialog } from '@/components/pinterest/bulk-regenerate-text-dialog';
import type { Pin, ImageStatus } from '@/types/database';
import type { WordPressUsageArticle } from '@/lib/queries/wordpress-usage';
import { paidImageCalls } from '@/lib/social/pin-display';
import { imageCallCount, pinModelRequirement } from '@/lib/pinterest/image-model-requirements';
import type { PublicImageModel } from '@/lib/ai/image-models/pricing';

interface EditorialWorkspaceProps {
  pins: Pin[];
  generationId: string;
  imageStatus: ImageStatus;
  pinsWithoutImages: number;
  hasSchedule: boolean;
  keyword: string;
  isCompleted: boolean;
  imageVersionCounts: Record<string, number>;
  pinsWordPressUsage: Record<string, WordPressUsageArticle[]>;
  activeImageModels: Record<string, string | null>;
  boardNames: Record<string, string | null>;
  /** The generation was made from a WordPress article (TASK-064: Medium summary available). */
  hasSourceArticle: boolean;
  /** TASK-105: public image model catalog, built on the server. */
  imageModels: PublicImageModel[];
  /** TASK-105: model of the last image request of this generation (a retry keeps it). */
  imageModelChoice: string | null;
}

export function EditorialWorkspace(props: EditorialWorkspaceProps) {
  return (
    <EditorialSelectionProvider>
      <EditorialWorkspaceContent {...props} />
    </EditorialSelectionProvider>
  );
}

function EditorialWorkspaceContent({
  pins,
  generationId,
  imageStatus,
  pinsWithoutImages,
  hasSchedule,
  keyword,
  isCompleted,
  imageVersionCounts,
  pinsWordPressUsage,
  activeImageModels,
  boardNames,
  hasSourceArticle,
  imageModels,
  imageModelChoice,
}: EditorialWorkspaceProps) {
  const { selectedIds, selectedCount } = useSelection();
  const allIds = useMemo(() => pins.map(p => p.id), [pins]);

  const allSelectedHaveImages = useMemo(() => {
    if (selectedCount === 0) return false;
    return Array.from(selectedIds).every(id => {
      const pin = pins.find(p => p.id === id);
      return pin?.media_url != null;
    });
  }, [selectedIds, selectedCount, pins]);

  // v3.3.0: paid calls of what each button generates — Pins without an image, or the selection.
  const paidWithoutImages = useMemo(() => paidImageCalls(pins.filter((pin) => !pin.media_url)), [pins]);
  const paidSelected = useMemo(() => paidImageCalls(pins.filter((pin) => selectedIds.has(pin.id))), [pins, selectedIds]);
  // TASK-105: reference images and model requirements of the same Pins.
  const withoutImages = useMemo(() => pins.filter((pin) => !pin.media_url), [pins]);
  const selectedPins = useMemo(() => pins.filter((pin) => selectedIds.has(pin.id)), [pins, selectedIds]);

  return (
    <>
      {isCompleted && pins.length > 0 && (
        <>
          {/* Default action bar — no selection */}
          {selectedCount === 0 && (
            <div className="flex flex-wrap items-center gap-2 pl-9">
              <GenerateImagesButton
                generationId={generationId}
                imageStatus={imageStatus}
                pinsWithoutImages={pinsWithoutImages}
                paidImages={paidWithoutImages}
                referenceImages={imageCallCount(withoutImages).referenceImages}
                requirements={withoutImages.map(pinModelRequirement)}
                imageModels={imageModels}
                lockedModelId={imageModelChoice}
              />
              <ScheduleDialog
                generationId={generationId}
                pinCount={pins.length}
                hasSchedule={hasSchedule}
              />
              <ExportCsvButton pins={pins} keyword={keyword} />
              <GenerateMediumButton generationId={generationId} hasArticle={hasSourceArticle} />
            </div>
          )}

          {/* Selection action bar — visible when items selected */}
          <SelectionActionBar>
            <GenerateImagesButton
              generationId={generationId}
              imageStatus={imageStatus}
              pinsWithoutImages={pinsWithoutImages}
              selectedPinIds={selectedIds}
              allPinsHaveImages={allSelectedHaveImages}
              paidImages={paidSelected}
              referenceImages={imageCallCount(selectedPins).referenceImages}
              requirements={selectedPins.map(pinModelRequirement)}
              imageModels={imageModels}
              lockedModelId={imageModelChoice}
            />
            <ScheduleDialog
              generationId={generationId}
              pinCount={pins.length}
              hasSchedule={hasSchedule}
              selectedPinIds={selectedIds}
            />
            <ExportCsvButton
              pins={pins}
              keyword={keyword}
              selectedPinIds={selectedIds}
            />
            <DestinationUrlDialog selectedPinIds={selectedIds} />
            <BulkRegenerateTextDialog selectedPinIds={selectedIds} pins={pins} />
            <GenerateWordPressButton selectedPinIds={selectedIds} />
            <GenerateMediumButton generationId={generationId} hasArticle={hasSourceArticle} />
          </SelectionActionBar>
        </>
      )}

      {pins.length > 0 && (
        <div className="space-y-3">
          <SelectionToolbar allIds={allIds} />
          <PinTable
            pins={pins}
            generationId={generationId}
            imageVersionCounts={imageVersionCounts}
            pinsWordPressUsage={pinsWordPressUsage}
            activeImageModels={activeImageModels}
            boardNames={boardNames}
            imageModels={imageModels}
          />
        </div>
      )}
    </>
  );
}
