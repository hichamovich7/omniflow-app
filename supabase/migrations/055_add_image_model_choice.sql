-- ============================================
-- OmniFlow Migration 055
-- TASK-105: Image model choice for Pinterest images + per-image traceability
-- ============================================
--
-- generations.image_model_choice
--   Model choice of the last image request of the generation: 'default'
--   (pre-existing env routing) or an id of config/image-models.json. Written
--   in the same UPDATE that claims the batch (image_status = 'processing'), so
--   a later retry of the batch keeps the first model. NULL on generations
--   created before this migration — a retry then uses 'default', which is the
--   only routing that existed before.
--
-- pin_images (new columns, NULL on every existing row — never backfilled or
-- inferred: historical images keep only what was recorded at the time):
--   image_provider            adapter really called ('openrouter' | 'openai'),
--                             NULL when no image call was made (article photo)
--   image_model_choice        'default' or the catalog id requested
--   image_generation_params   what each call really sent (aspect ratio / size,
--                             resolution, quality, reference count), the
--                             catalog version and the estimate kind
--   image_cost_estimate_usd   server estimate from the catalog price, NULL
--                             when the price is variable (token) or unknown
--   image_cost_usd            real charge stated by the provider response
--                             (OpenRouter usage.cost), NULL when not stated
--
-- No RLS change: both tables keep their existing policies (owner through
-- generations.user_id). Additive only. Rollback at the end.

ALTER TABLE generations
  ADD COLUMN image_model_choice text;

ALTER TABLE pin_images
  ADD COLUMN image_provider text,
  ADD COLUMN image_model_choice text,
  ADD COLUMN image_generation_params jsonb,
  ADD COLUMN image_cost_estimate_usd numeric(10, 4),
  ADD COLUMN image_cost_usd numeric(12, 6);

ALTER TABLE pin_images
  ADD CONSTRAINT pin_images_cost_estimate_non_negative CHECK (image_cost_estimate_usd IS NULL OR image_cost_estimate_usd >= 0),
  ADD CONSTRAINT pin_images_cost_non_negative CHECK (image_cost_usd IS NULL OR image_cost_usd >= 0);

-- Rollback (manual):
-- ALTER TABLE pin_images
--   DROP CONSTRAINT IF EXISTS pin_images_cost_non_negative,
--   DROP CONSTRAINT IF EXISTS pin_images_cost_estimate_non_negative,
--   DROP COLUMN IF EXISTS image_cost_usd,
--   DROP COLUMN IF EXISTS image_cost_estimate_usd,
--   DROP COLUMN IF EXISTS image_generation_params,
--   DROP COLUMN IF EXISTS image_model_choice,
--   DROP COLUMN IF EXISTS image_provider;
-- ALTER TABLE generations DROP COLUMN IF EXISTS image_model_choice;
