import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getGenerationWithPins } from '@/lib/queries/generations';
import { getPinsWordPressUsage } from '@/lib/queries/wordpress-usage';
import { PageContainer } from '@/components/ui/page-container';
import { ResourceHeader } from '@/components/shared/resource-header';
import { EditorialWorkspace } from '@/components/editorial/editorial-workspace';
import { RegenerateGenerationButton } from '@/components/pinterest/regenerate-generation-button';
import { LANGUAGE_LABELS } from '@/types/pinterest';
import type { SupportedLanguage } from '@/types/pinterest';
import type { ImageStatus } from '@/types/database';
import { Sparkles } from 'lucide-react';
import { timeAgo } from '@/lib/utils/format-date';
import { StatusBadge } from '@/components/shared/status';
import { pinterestGenerationHasArticle } from '@/lib/social/social-content';
import { getPublicImageModels } from '@/lib/ai/image-models/catalog';
import { resolveImageModel } from '@/lib/ai/engine';

/** TASK-105: models the default routing uses today (photo, then text) — shown on the "Default" option. */
function defaultRoutedModels(): string[] {
  const models: string[] = [];
  for (const format of ['photo', 'ai-integrated'] as const) {
    try {
      models.push(resolveImageModel(format).model);
    } catch {
      // No text model configured: the default option names the photo model only.
    }
  }
  return models;
}

export default async function GenerationResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { generation, pins, imageVersionCounts, activeImageModels, boardNames } = await getGenerationWithPins(supabase, id);

  if (!generation) {
    redirect('/pinterest');
  }

  const langLabel = LANGUAGE_LABELS[generation.language as SupportedLanguage] ?? generation.language;
  const imageStatus = (generation.image_status ?? 'none') as ImageStatus;
  const pinsWithoutImages = pins.filter((p) => !p.media_url).length;
  const hasSchedule = pins.some((p) => p.publish_date);
  const isPartial = pins.length < generation.pins_requested;
  const wordpressUsageMap = await getPinsWordPressUsage(supabase, pins.map((p) => p.id));
  const pinsWordPressUsage = Object.fromEntries(wordpressUsageMap);
  // Browser-safe metadata only: no key, no key name, no endpoint.
  const { models: imageModels } = getPublicImageModels({ defaultModels: defaultRoutedModels() });

  return (
    <PageContainer>
      <ResourceHeader
        title={generation.keyword}
        backHref="/pinterest"
        backLabel="Back to generator"
        status={
          <>
            <StatusBadge status={generation.status} />
            {isPartial && <StatusBadge status="partial" />}
          </>
        }
        metadata={
          <>
            <span>{langLabel}</span>
            <span aria-hidden="true" className="text-border">·</span>
            <span>
              {isPartial
                ? `${pins.length} of ${generation.pins_requested} pins`
                : `${pins.length} pins`}
            </span>
            <span aria-hidden="true" className="text-border">·</span>
            <span>{generation.model_used}</span>
            <span aria-hidden="true" className="text-border">·</span>
            <span>{timeAgo(generation.created_at)}</span>
          </>
        }
      />

      {/* Editorial workspace */}
      {pins.length > 0 ? (
        <EditorialWorkspace
          pins={pins}
          generationId={generation.id}
          imageStatus={imageStatus}
          pinsWithoutImages={pinsWithoutImages}
          hasSchedule={hasSchedule}
          keyword={generation.keyword}
          isCompleted={generation.status === 'completed'}
          imageVersionCounts={imageVersionCounts}
          pinsWordPressUsage={pinsWordPressUsage}
          activeImageModels={activeImageModels}
          boardNames={boardNames}
          hasSourceArticle={pinterestGenerationHasArticle(generation)}
          imageModels={imageModels}
          imageModelChoice={generation.image_model_choice ?? null}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-border/60 py-20 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
            <Sparkles className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium">No pins generated</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {generation.error_message ?? "This generation didn't produce any results."}
          </p>
          <div className="mt-4 flex justify-center">
            <RegenerateGenerationButton
              projectId={generation.project_id}
              keyword={generation.keyword}
              language={generation.language}
              pinsRequested={generation.pins_requested}
            />
          </div>
        </div>
      )}
    </PageContainer>
  );
}
