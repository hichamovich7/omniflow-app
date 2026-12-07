# TASKS.md

# OmniFlow Development Tasks

---

# ACTIVE TASK

## [TASK-061] Real WordPress validation on R2 + production R2 activation (P0)

### Status: READY TO START (planned 2026-10-11 by the TASKS.md audit — not started; no code change planned unless a test fails)

### Goal

Validate in real conditions everything that changed in storage and WordPress publishing since 2026-10-06, then switch production to Cloudflare R2. The Pinterest side already runs on R2 locally (25 optimized 1000×1500 JPEG Pins under `images/pinterest/`, ≈ 280–330 KB each, checked read-only 2026-10-11); `images/wordpress/` is still empty — the WordPress side has never run on R2.

### Covers

TASK-049 (R2 storage), TASK-050 (image optimization — WordPress WebP), TASK-FIX-058 (publish idempotency + lock, migration 042), TASK-FIX-059 (publish time budget), TASK-FIX-060 (WordPress media reuse, migration 043).

### Preconditions

* Local `.env.local` with `MEDIA_STORAGE_PROVIDER=r2` and the six `R2_*` variables (already the case locally on 2026-10-11).
* Migrations 042 and 043 applied (verified 2026-10-11).
* A connected **test** WordPress site (WordPress ≥ 5.8 for WebP uploads) and access to its Media Library.
* Founder authorization for the AI cost: one WordPress article generation (featured + internal images).

### Scenario (in this order)

1. **Generate an article with R2 enabled** — `/wordpress/blog-post`, Keyword method, with internal images.
2. **Check the WebP files under `images/wordpress/`** — in the R2 bucket `omniflow-media`, `images/wordpress/<user>/<generation>/FEATURED.webp` (+ `IMAGE_N.webp`) exist; each opens at `https://media.n8nflow.org/images/wordpress/...` with `Content-Type: image/webp`, longest side ≤ 1600 px; the article page shows the images; the stored URLs start with `https://media.n8nflow.org/`.
3. **Publish as Draft** — Save as Draft. Expected: one WordPress post; in the Media Library, the featured and internal images arrive as `<slug>-featured.webp` / `<slug>-<n>.webp` (not `.png`); `wp_post_id` saved; `wordpress_media_assets` rows created with keys `storage:omniflow-media/images/wordpress/...`. Note the Media Library item count.
4. **Republish the same article** — Publish (or Save as Draft) again. Expected: the **same** post is updated (same `wp_post_id`), the Media Library count is **unchanged** (no new media; logs show `media_featured … result=reused`).
5. **Interrupt, then publish again** — start a publish and interrupt it (close the tab / cut the network during the request), then publish again. Expected: the article shows "Publication status is uncertain…" or the final status; the retry reconciles and updates the **same** post — never a duplicate post, never duplicated media.
6. **Two simultaneous publishes** — open the article in two tabs and click Publish in both within a few seconds. Expected: one runs, the other gets "Already publishing — wait and refresh" (`409 publish_in_progress`); one post, no duplicated media.
7. **Same post updated** — on WordPress: exactly one post for the article (check by slug), updated content / date, featured image set, no duplicate attachments.
8. **Configure the R2 variables on Vercel** (Production, server-side only, never `NEXT_PUBLIC_`): `R2_ENDPOINT`, `R2_BUCKET=omniflow-media`, `R2_PUBLIC_URL=https://media.n8nflow.org`, `R2_REGION=auto`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` — keep `MEDIA_STORAGE_PROVIDER=supabase` (or unset) at this step and redeploy.
9. **Activate R2 in production only after steps 1-7 pass** — set `MEDIA_STORAGE_PROVIDER=r2` on Vercel, redeploy, generate one Pin and check its URL starts with `https://media.n8nflow.org/images/pinterest/` and the thumbnail displays. Rollback = set the flag back to `supabase` and redeploy (existing R2 URLs keep working; nothing is migrated).

### Success Criteria

Steps 1-7 pass with one post per article and no duplicate media; WebP accepted and displayed by WordPress (if the host rejects WebP, switch the `wordpress-article` profile to the JPEG fallback in `lib/media/media-profiles.ts` — separate small fix); production runs with `MEDIA_STORAGE_PROVIDER=r2`. Results recorded in TESTING.md ("TASK-061") and this entry.

### Out of scope

Migration, backfill of old Supabase images, schema change, new feature, storage cleanup.

---

# STATUS BOARD (audit 2026-10-11)

Verified against `git log` (all work is committed and pushed to `main`), the live database schema (every table, column and storage bucket created by migrations **001-044** is present — checked read-only 2026-10-11 through the PostgREST schema; grants, RLS policies and SQL functions cannot be inspected that way) and the R2 bucket (read-only listing).

### Ready to test (code shipped, real-condition check pending)

* **TASK-FIX-090** — project_listicle grounding: a gallery section without its own project inherits the H1's global subject (`articleGlobalSubject()`: "10 Air-Dry Clay Pumpkin Painting Ideas…" → "air-dry clay pumpkin painting", anchor "pumpkin"; English only, null when no object word is left); brief field `globalSubject`, brief lines "Article global subject (from the H1)" + required subject; `checkGlobalSubject` = anchor + section variation (heading word or documented synonym); documented synonyms (`floral` ← floral / florals / wildflower(s) / flower details) prove a term only in project galleries; tips_guide / generic_article unchanged. Real post 642 saved as `tests/fixtures/pinterest/clay-pumpkin-painting-post.json`. Renderer suite 1619 passed (+7), TypeScript, ESLint, build, `git diff --check`; **Committed (30221b7), version 3.3.1, tag v3.3.1.** **Real test passed 2026-11-01** (post 642, 10 Pins, generation `56b03f27…`): 201 in 41 s, no `IMAGE_SUBJECT_MISMATCH`; 10 images (5 AI designs + 5 AI Integrated), all pumpkins with their section's finish — "Speckled Pumpkin" (section 4) and "Wildflower Pumpkin" (section 6) included; ≈ $2.00 — see TESTING.md (TASK-FIX-090).
* **v3.3.0 — TASK-088 + TASK-FIX-089 release** — AI-generated design is the default for the numbered Pins of a real project gallery (`DEFAULT_LISTICLE_TEXT_TREATMENT = "ai-design"`, Recommended in the form; OmniFlow overlay / Photo only under "Advanced", always kept when chosen); stored Pins keep their mode (no `textTreatment` = overlay, every new Pin stores it; Regenerate image reuses it); tips guides and other articles stay on AI Integrated, never `listicle_article_image`; tips prompts say tips / advice / techniques (never "ideas"); every global image generation confirms "This action will generate N paid images. Continue?" (`paidImageCalls`). Version 3.3.0 (v3.2.0 already tagged on 2026-10-31 for TASK-088). Renderer suite 1612 passed, TypeScript, build, `git diff --check`; ESLint clean except the untracked `.claude/hooks` script. **Real test passed 2026-11-01**: tips_guide (post 559, generation `316bf290…`) → 4 tip images, text says tips / advice; project_listicle (post 513, generation `847562f0…`) → `ai-design` by default, 2 numbered AI designs keeping the article photo's subject + 2 AI Integrated; 8 image calls ≈ $1.60 (form default of 4 Pins, not 2) — see TESTING.md (v3.3.0). **Committed (4b7b9a9), version 3.3.0, tag v3.3.0.**
* **TASK-FIX-089** — Pinterest article kind before the visual format: `project_listicle` / `tips_guide` / `generic_article` (`lib/pinterest/article-kind.ts`, EN/FR/DE/ES, a number alone never makes a gallery); only project galleries get `listicle_article_image`; tips guides keep the number in titles, get tip briefs (`focus: "tip"`, no project contract) and a tip check instead of "recognizable project" (`IMAGE_SUBJECT_MISMATCH` still active, `subject.tip`); badge Project ideas / Tips & tricks / Article, article-photo options hidden and paid-image warning for tips; `articleKind` in the 201 response; no migration. Offline tests pass (887 Pinterest renderer tests incl. 17 new + 1 UI source test), TypeScript, ESLint, production build, `git diff --check`; released in v3.3.0 (see above). **Real test passed 2026-11-01** (post 559 "25 Air Dry Clay Tips…": `tips_guide`, 201 in 26.6 s, no `listicle_article_image`, no "no recognizable project"; 4 AI Integrated images — kneading, score & slip, sealing, sanding — each shows a tip; 4 image calls instead of the 2 planned because a second request generated 3 Pins; ≈ $0.80; generation `dbcfdf79-d5fd-4bb6-8673-f4ad92dc188d`) — see TESTING.md (TASK-FIX-089).
* **TASK-088** — Pinterest numbered Pins: "Article image text treatment" — OmniFlow overlay (default, unchanged) / AI-generated design (experimental: the article photo as an `input_references` reference to `AI_IMAGE_MODEL_TEXT`, capability checked in OpenRouter's image catalog before the paid call, one call per Pin, no retry, no overlay afterwards, `aiTextUnverified`) / Photo only; `listicleTextTreatment` request field, optional `textTreatment` / `aiRender` in the v2 contract, `failedPins` in the generate-images response; titles / descriptions / keywords / links / UTM / boards / dates untouched; no migration: offline tests pass, committed (238b15e), version 3.2.0, tag v3.2.0, pushed 2026-10-31; **real test passed 2026-10-31** (local dev on real data, Clay post 513, 5 Pins → 3 numbered in AI design, images for 2: 1 call each, ≈ 20 s, 1000×1500, subject kept, "12" + visual title exact; generation `47c31917-269d-464b-b52b-bed4c0460c76`) — see TESTING.md (TASK-088).
* **TASK-087** — Pinterest numbered Pins: short per-idea visual title (`displayTitle`, from the section or the title, ≤ 42 characters, 2 lines, number in a badge, no AI), compact panel ≤ 30 %, safe crop (centred cover only when ≥ 80 % of the photo is kept, else the whole photo on a blurred copy; variants never zoom into a corner); contract `listicle_article_image` v2, v1 Pins unchanged; full title / description / keywords / links / UTM / boards / dates untouched: offline tests pass, committed (e7054f6), version 3.1.4, tag v3.1.4, pushed 2026-10-31; real check: regenerate the 12 Clay Pins (new generation) and review the 7 numbered images.
* **TASK-FIX-086** — the last near-duplicate after the title repair (production: 12 Pins, Pin 10 → Pin 1): the repair names the related title, states the word-overlap measure, asks for up to 3 candidates and keeps the first one the batch validator accepts (one request, no loop, threshold unchanged); the numbered-plan prompt asks titles not to copy the article title: offline tests pass, committed (9f327e5), version 3.1.3, tag v3.1.3, pushed 2026-10-31; **validated in production 2026-10-31** (v3.1.3 / 0ae19e2, Clay article "12 Green Air-Dry Clay Ideas…", AI Integrated, AI recommends, 12 Pins): 201 at the first click, 12 Pins saved, 12 distinct titles, 7 with 12, no `DUPLICATE_TITLE`, no image, no WordPress write (request `cdg1::iad1::kvml6-1793459092407-953df5fd3cae`, generation `39e75ad9-ae3e-4d2a-9fc2-f7c61e60bbc0`). Follow-ups seen in the same test (separate tasks): 4 numbered titles still repeat the article H1 with a suffix; on 2 landscape article photos (Pins 10, 11) the 2:3 cover crop of the numbered composition misses the subject (addressed by TASK-087).
* **TASK-FIX-085** — Pinterest near-duplicate titles: one targeted title repair when `DUPLICATE_TITLE` is the only failure (titles only; numbered titles keep the article count; strict `{"titles":[…]}` contract; refused answers keep the 422), batch revalidated, one insert; every strategy and flow; no image call: offline tests pass, committed (b387f21), version 3.1.2, tag v3.1.2, pushed 2026-10-31; real check: the 15-Pin batch that failed in production.
* **TASK-FIX-084** — Pinterest numbered Pins after the v3.1.0 production test: numbered plan also with AI Integrated "AI recommends" (≥ 50 % Listicle / Article Promise, other angles free; Manual unchanged), the requested Pin count / OmniFlow's `<pin_plan>` / sibling titles no longer proof of a number, disabled `integratedText` elements dropped before the schema check, structured 422 `invalid_pin_plan` with the exact path, no model text in the logs: offline tests pass, committed (f26ba59) and tagged v3.1.1 (pushed and deployed 2026-10-31); real check: same "15 ideas" article with AI Integrated (AI recommends), 15 Pins → ≥ 8 titles with 15.
* **TASK-083** — Pinterest number-aware titles + numbered Pins on article photos (count from the H1 / a reliable numbered list; ≥ 50 % Listicle / Article Promise titles with the exact number; new composer format `listicle_article_image` on the article's own photo, no image-model call; no migration): committed (4ec0bc2, tag v3.1.0), pushed and deployed to production 2026-10-31; production test found the gaps fixed by TASK-FIX-084.
* **TASK-082** — Pinterest "Regenerate text" fix (`invalid_schema`: text-only answer validated against the full generation schema → dedicated text-only contract) + bulk "Regenerate text for N Pins" in the selection bar: offline tests pass, manual check validated (2026-10-29), committed (9c52617), not pushed yet.
* **TASK-FIX-081** — Auto variety 500 "context is not defined" (production minifier broke shorthand keys inlined into `planVisualArchetypes()`): fixed with explicit keys, offline tests pass incl. the compiled bundle, **not committed**; real Auto variety run on an external WordPress post pending after deploy.
* **TASK-079** — Pinterest Template Composer (Hero, Materials & tools, Step-by-step; photo without text + deterministic article text; Auto variety uses the templates): offline tests pass, **not committed**; controlled real AI test (3-4 Pins, Auto variety) pending. **Step-by-step withdrawn 2026-10-29** (v1 and the v2 attempt did not produce a real tutorial): removed from the selector, the API and Auto variety, older Step-by-step Pins kept (read, shown, regenerated); **replaced by TASK-080** (Pinterest Detailed Tutorial Infographic, planned). Hero and Materials & tools unchanged.
* **TASK-078** — Pinterest Visual Style "Auto variety" (Phase A: visual archetypes + diversity planner, article Pins only, Classic default): offline tests pass, committed (`0b0f1a8`); controlled real AI test pending founder approval. Phase B (visual reference library, private Supabase bucket, next free migration — 047 is now TASK-091) **planned, not started**.
* **TASK-077** — Pinterest visual subject contract per section (multilingual concepts, primary subject before accessories, one image_prompt repair): offline tests pass, real AI test on post 2119 passed (5 Pins accepted on the first answer); committed and pushed (75710a9).

* **TASK-100** — Facebook scheduling (OmniFlow queue + cron route called every 5 minutes by the operator's VPS): deployed `250be4e`, incident fix `def5492` (default clock + lookup-only Retry); **real scheduled publication succeeded in production on 2026-11-15 after `def5492`**. Prerequisite applied: `service_role` needs `SELECT` and `UPDATE` on `public.social_publications` (the cron lists due rows and claims / updates them with the service-role client); granted by hand in production on 2026-11-15 — versioned since 2026-11-19 by migration **054** (applied by the founder 2026-11-19 — never replay it). First comment with the right link and absence of duplicate: **not recorded as explicitly checked yet**; recovery of the incident post via "Retry comment": **not tested** — TESTING.md.
* **TASK-068** — Facebook Content Studio + publication on Facebook Pages: committed (`a013a15`); production test 2026-11-13 ("Crochet Blog EN" → Page "Crochet Sweater Pattern"): publish now with the WordPress image + first comment with the right article link OK; other TESTING.md steps not recorded; scheduling not validated (TASK-100).
* **TASK-067** — Home Decor image subject check (no false "does not show the project" rejection on German / English Home Decor articles): offline tests pass, **not committed yet**; manual check with the German article in TESTING.md. Follow-up 2026-10-25 (post 1489, invented "shelves"): the Home Decor `<pin_plan>` now restricts furniture to the section's own and names the article-absent pieces; one live text attempt (7 Pins) passed with 0 issues; committed and pushed (4a78c94). Follow-up 2 (same day, reported again on 1489): Home Decor furniture is now grounded per section, plus one targeted image_prompt repair before the 422; live attempt 0 issues (no repair needed); **not committed**.
* **TASK-066** — understandable Pinterest strategy-safeguard errors: offline tests pass, committed and pushed (commit "fix(pinterest): explain strategy safeguard failures"); gated browser spec + optional manual check in TESTING.md.
* **TASK-061 scope:** TASK-049 (R2 — WordPress side), TASK-050 (WebP on WordPress), TASK-FIX-058, TASK-FIX-059, TASK-FIX-060.
* **TASK-062** — Medium summary from WordPress articles: offline tests pass, committed and pushed (commit "feat(medium): generate summaries with source images"); optional real test in TESTING.md.
* **TASK-063** — Medium in the sidebar + saved history (`/medium`, migration 045): offline tests pass, committed and pushed (commit "feat(medium): add project-linked content history"); **migration 045 to apply by hand**, then the real test in TESTING.md.
* **TASK-064** — Medium from Pins + New Medium summary on `/medium`: offline tests pass, committed and pushed (commit "feat(medium): generate content from Pins and the Medium page"); real test in TESTING.md (needs migration 045).
* **TASK-048** — real Pinterest CSV import (two-line test, see TESTING.md).
* **TASK-046** — founder manual check (6 / 7 Pins, two rewrites).

### Done — TASK-099 (2026-11-08, committed 26b7c6f)

* **TASK-099 — Coherent Pin regeneration: text + image prompt, or complete Pin.** Problem: "Regenerate text" changed the title / description / keywords but kept the old `image_prompt`, so a new title could stay tied to an old visual idea. Two explicit modes on `POST /api/pinterest/pins/[id]/regenerate-text` (body `{ mode }`, default `text-and-image-prompt`): **Regenerate text + image prompts** — one text call returns title, description, keywords and a brand-new `image_prompt` (written from the new text, the Pin's section and its angle; the stored prompt is never sent), saved in one update, **no image call**, image kept; **Regenerate complete Pins** — the same text call, then **at most one image call** from the new prompt through the existing per-Pin pipeline (moved unchanged to `lib/pinterest/pin-image-generation.ts`), and text + prompt + image written in one Pin-row update only after the image is stored; a failed image / refused update leaves the Pin as it was (rollback of the image activation) and names the Pin. Step-by-step Pins (one image per panel) are refused in the complete mode before any AI call (`multi_image_pin`, founder decision 2026-11-08); a numbered Pin on the article photo costs 0 paid images. New prompt checks: required, never the stored prompt, never the replaced title, no badge / article count on a non-numbered Pin of a numbered article (numbered Pins keep the current rules), plus the generation's article checks (`validateArticleGroundedPins` with the article kind: project_listicle, tips_guide, generic_article). No silent fallback to the old prompt or another model. Selection dialog: two explicit options; the complete mode shows the **exact number of paid images** before confirming (no monetary estimate — the product has no image price table; founder decision 2026-11-08). URLs, UTM, boards, sections, dates and status never change. Logs: reasons and field names only. Files: `lib/pinterest/regenerate-text.ts`, `lib/pinterest/pin-text.ts`, `lib/pinterest/pin-image-generation.ts` (new, moved from the `generate-images` route), `app/api/pinterest/generate-images/route.ts`, `app/api/pinterest/pins/[id]/regenerate-text/route.ts`, `lib/pinterest/regenerate-text-client.ts`, `lib/validations/pinterest.ts`, `lib/prompts/pinterest-pins.ts`, `lib/social/pinterest-from-article.ts` (error codes), `components/pinterest/bulk-regenerate-text-dialog.tsx`, `components/pinterest/regenerate-text-button.tsx`, `lib/guide/content.ts`; tests `pinterest-regenerate-package.spec.ts` (new, 24), `pinterest-regenerate-text.spec.ts`, `pinterest-regenerate-text-ui.spec.ts`, and the image-route specs pointed at the moved module (`media-optimization`, `media-storage-r2`, `pinterest-ai-integrated`, `pinterest-article-grounding`, `pinterest-composer`, `pinterest-creative-diagnostics`, `pinterest-image-metadata`, `pinterest-listicle`, `pinterest-text-importance-none`); docs API, UI_UX, TESTING, CHANGELOG. Full renderer **1797 passed** (was 1773), TypeScript, ESLint (touched files), production build, `git diff --check` OK. No migration (reuses `pins.image_prompt`), no `.env`, no version change. **Committed (26b7c6f).** Real check pending: one text + prompt regeneration and one complete regeneration (1 paid image).

### Done — TASK-FIX-098 (2026-11-06, committed 67ac051)

* **TASK-FIX-098 — Fewer numbered Pins in project galleries.** For a `project_listicle` article, about 30 % of the Pins are numbered (Listicle / Article Promise with the article's count) instead of at least 50 %: `numberedPinCount(n, { articleKind })` = `max(1, ceil(n × 0.30))` (1 → 1, 3 → 1, 5 → 2, 7 → 3, 10 → 3, 12 → 4, 15 → 5, 18 → 6, 20 → 6); `tips_guide`, `generic_article` (and no kind) keep `ceil(n/2)`. `buildListicleAnglePlan(n, { articleKind })` spreads the numbered slots evenly from Pin 1 (slot k at `ceil(k·n/K)`: 12 Pins → Pins 1, 4, 7, 10); at half the batch this is exactly the former every-other-slot plan. The route passes the article kind it already computes; the `ai-recommends` minimum is now the plan's own count (`validateListicleBatch`), so a gallery needs ≥ 30 %, any other article ≥ 50 % as before. Unchanged: number detection (`detectListicleNumber`), section assignment (one distinct section per Pin, TASK-FIX-096), `insufficient_article_sections`, title / description / keyword / board / section / URL / UTM / date handling, duplicate-title and invented-number checks, title repair, `listicle_article_image` only for galleries, image generation, AI models, contracts, database. The `LISTICLE_ANGLE_PLAN` message no longer says "half". Files: `lib/pinterest/listicle.ts`, `app/api/pinterest/generate/route.ts`, `lib/pinterest/strategy-errors.ts`, `lib/prompts/pinterest-pins.ts` (comment), `lib/guide/content.ts`; tests `pinterest-listicle.spec.ts` (+16: 30 % for 1–20 Pins, tips/generic unchanged, 12-Pin slots, minimum threshold, route 12 Pins → 4 numbered + 8 not, 10 Pins → 3, distinct sections), `pinterest-article-kind.spec.ts` (gallery 1 of 3 / 2 of 5; tips 3 of 5, no `listicle_article_image`), `pinterest-section-assignment.spec.ts`, `pinterest-generate-errors.spec.ts` (fixtures follow the gallery plan); docs API, UI_UX, TESTING, CHANGELOG. Full renderer **1773 passed** (was 1756), TypeScript, ESLint (touched files), production build, `git diff --check` OK. No migration, no `.env`, no version change. **Founder test OK (2026-11-06).** **Committed (67ac051).**

### Done — TASK-FIX-097 (2026-11-05, released in v3.7.1 with TASK-FIX-096)

* **TASK-FIX-097 — OpenAI Image 2.6 models.** `AI_IMAGE_MODEL_TEXT=openai/gpt-image-2.6-sunburst` (images with integrated text) and `AI_IMAGE_MODEL=openai/gpt-image-2.6-flare` with `AI_IMAGE_PROVIDER=openrouter` (images without text, speed first). Audit: the routing already matched — `resolveImageModel('ai-integrated' | 'text-overlay')` → `AI_IMAGE_MODEL_TEXT` (AI-generated design with the article photo as reference, AI Integrated incl. tips_guide, legacy text-overlay); `photo` / `photo-only` / composer photos / WordPress → `getRoleConfig('IMAGE')`; OmniFlow overlay and Photo only numbered Pins make no image call. No routing change. A first attempt to send `aspect_ratio` instead of `size` on no-text calls was reverted (it broke the locked "Legacy Composite and Photo Only provider payloads are unchanged" test; the real call showed flare honours `size: 1024x1536`). Only code change: the OpenRouter image error now names the model and the HTTP status (`lib/ai/providers/openrouter.ts`). Files: `lib/ai/providers/openrouter.ts`, new spec `tests/renderer/ai-image-model-routing.spec.ts` (13), `.env.example`, docs API, TESTING, CHANGELOG. Guide unchanged (it names no model). Full renderer **1756 passed** (was 1743), TypeScript, ESLint, production build, `git diff --check` OK. Real test: 2 paid calls (AI design with reference 39.5 s $0.051; no-text image 8.0 s $0.020), both 1000×1500, see TESTING.md. **Founder real test passed (2026-11-05, local, project `396f0b9c-…`):** excellent image and text quality with sunburst. Release **v3.7.1** (package.json / package-lock.json). **Committed (b9836e5), tag `v3.7.1`.** Before deploying: set the three variables on Vercel (`AI_IMAGE_PROVIDER=openrouter` is required for the flare id).
* Next free suffix: **098**.

### Done — TASK-FIX-096 (2026-11-03)

* **TASK-FIX-096 — Deterministic section assignment for project galleries.** Production failure on post 2360 "12 Easy Crochet Cardigan Patterns for Beginners" (12 Pins): Pins 1 and 2 on the same section (`DUPLICATE_SOURCE_SECTION`), Pin 9's title too close to Pin 1's (`DUPLICATE_TITLE`), nothing saved. Diagnosis (offline, real post saved as `tests/fixtures/pinterest/crochet-cardigan-patterns-post.json`): OmniFlow's own plan was already right (`s3`…`s14`, 12 distinct projects); the model copied a wrong `sourceSectionId` (ids `sN` do not match list numbers — project 2 is `s4`), and the server only checked uniqueness, not the slot. Fix: new pure `lib/pinterest/section-assignment.ts` (`listicleProjectSections`, `planListicleSectionAssignments`, `validateSectionAssignments`, log line); `planArticlePinSections` / `buildArticleGrounding` use it for `project_listicle` (`ArticleGrounding.sectionAssignments`); `<pin_plan>` lines carry id + list number + title, the prompt (`lockedSections`, still `pinterest-pins-v13`) asks for the three echoes; response schema accepts optional `sourceSectionIndex` / `sourceSectionTitle`; new safeguard reason `SOURCE_SECTION_MISMATCH` (slot id or number differs, retryable); `DUPLICATE_SOURCE_SECTION` always enforced for project galleries; more Pins than projects → 422 `insufficient_article_sections` before Vision, the generation row and any AI call. Title repair unchanged (only when every issue is `DUPLICATE_TITLE`, so a section failure is never sent to it). tips_guide, generic_article, Keyword, Research unchanged. No migration, no `.env`, no WordPress change, no new table, no version change. Files: `lib/pinterest/section-assignment.ts` (new), `lib/pinterest/article-briefs.ts`, `lib/pinterest/strategy.ts`, `lib/pinterest/strategy-errors.ts`, `lib/validations/pinterest.ts`, `lib/prompts/pinterest-pins.ts`, `app/api/pinterest/generate/route.ts`, `lib/guide/content.ts`, new spec `tests/renderer/pinterest-section-assignment.spec.ts` (27) + fixture; docs API, TESTING, CHANGELOG. Full renderer **1741 passed** (was 1714), TypeScript, ESLint (only the untracked `.claude/hooks/graphify-reminder.js` reports `require()`, unrelated), production build, `git diff --check` OK. **Founder real test 1 (2026-11-03, local `next dev`, post 2360, 12 Pins, no images):** `Section assignment: planned … 12 distinct` — **no section error any more**; the batch still failed on one `DUPLICATE_TITLE` (Pin 9 vs Pin 1) because the title repair call returned `provider_error`. Cause (from the dev log): the text model `openai/gpt-6-luna` reasons before answering and the repair allowed only 440 tokens (`200 + 80 × 3 × 1`) → empty content → `OpenRouter returned empty response` (no HTTP / stream error was logged, the call ended well before its 30 s timeout). Fix: `titleRepairMaxTokens()` = 2000 + 120 × 3 per Pin (2360 for one Pin; only produced tokens are billed); the `Title repair:` log line now carries `providerError` (`empty_response` / `timeout` / `http_error` / `stream_error` / `other`). +2 tests, full renderer **1743 passed**. Same budget risk noted, not changed: the image-prompt repair (`300 + 400 × n`). **Founder real test 2 passed (2026-11-03)** after the repair-budget fix. **Committed and pushed (59ff27b).**

### Done — TASK-095 (2026-11-02, v3.7.0)

* **TASK-095 — Visual readability pass (design + colors).** Founder request: sections and buttons hard to see; everything (buttons, messages, info, dashboards) must be easy to see. Mockup validated 2026-11-02 (artifact "OmniFlow lisibilité visuelle": before / after light / after dark / components). Done: tokens in `app/globals.css` (canvas `#eef2f7`, `--border` `#d5dde8`, new `--border-strong` `#8592a5` = `--input`, `--muted-foreground` `#566174`, `--subtle-foreground` `#626c7c`, soft surfaces, new `--info` / `--info-soft` / `--info-foreground`, `--selected` `#e6f0ff`; dark equivalents); `Button` outline / secondary on `--border-strong` + new `destructive-outline`; `Badge` borders ≈ 40 % and 600 text; `Alert` info on the info colors + new `success`; Pinterest Accounts redesigned (section chips, labelled account actions, count tiles, board blocks, legacy warning + "Attach to an account"); project workspace Pinterest block restyled. Allowed files: `app/globals.css`, `components/ui/{button,badge,alert}.tsx`, `components/pinterest-accounts/pinterest-accounts-manager.tsx`, `components/projects/project-pinterest-section.tsx`, tests, docs (DESIGN, UI_UX, TESTING, CHANGELOG). No behavior change, no migration; aria-labels unchanged. Full renderer **1714 passed**, TypeScript, ESLint, build, `git diff --check` OK. Approved by the founder 2026-11-02. **Committed (47e1660), version 3.7.0, tag v3.7.0.** Next steps (not started): apply the same look page by page — Dashboard / Command Center, Pinterest form, histories.

### Done — TASK-094 (2026-11-02, v3.6.0)

* **TASK-094 — Delete everywhere in the Pinterest structure.** Founder request: create / edit / delete / archive as the basic actions everywhere. Audit: projects, boards (`/boards` only), WordPress categories / articles / sites, generations, research had a delete; **Pinterest accounts, board sections and Content Streams had none** (archive / deactivate only), and boards had no delete on Pinterest Accounts. Founder choices: deleting an account **detaches** its boards and streams (legacy); a stream can be deleted **only once archived**. Done: `DELETE /api/pinterest-accounts/[id]` (streams → boards → account), `DELETE /api/board-sections/[id]`, `DELETE /api/content-streams/[id]` (409 `stream_not_archived`); `DeleteConfirmDialog` (consequences + SUPPRIMER) in `structure-dialogs.tsx`; Pinterest Accounts: delete account / board (existing `DeleteBoardsDialog`) / section; project workspace: delete on archived streams (`useProjectDialogs().deleteStream`). Decision recorded (DECISIONS 2026-11-02, supersedes "accounts never deleted"). Tests: 4 route tests + render assertions. Docs: API, UI_UX, DECISIONS, TESTING, CHANGELOG, Guide. No migration. Full renderer **1714 passed**, TypeScript, ESLint, build, `git diff --check` OK. Manual check passed by the founder 2026-11-02. **Committed (afdbcfc), version 3.6.0, tag v3.6.0.** Not in scope (proposed): deleting a single Pin (today Pins are deleted with their generation).

### Done — TASK-093 (2026-11-02, v3.5.0)

* **TASK-093 — Attach an existing board from "Add board".** Reported by the founder: on account "Cat Crochet Pattern" (project "Crochet Blog EN"), "Add board" → "Crochet Cat Patterns" ended on "A board with this name already exists in this project" — the board existed as a legacy board (no account), with no way to pick it from the dialog. Goal: (1) "New board" / "Existing board" switch in the board dialog (legacy boards of the project only); (2) a typed name already used in the project explains where the board is and offers "Attach to <account>" for a legacy board. Every project stays isolated (names unique per project; nothing shared). Allowed files: `components/pinterest-accounts/structure-dialogs.tsx`, the two callers, `lib/pinterest/board-attach.ts`, `app/api/boards/route.ts` (409), tests, docs, Guide. No migration, no new endpoint (attach = existing `PATCH /api/boards/[id]`). **Done:** `lib/pinterest/board-attach.ts` (`attachableBoards`, `boardNameConflict`), `BoardNameConflictNotice` + `BoardFormDialog` `projectBoards`, Pinterest Accounts page and project workspace pass the project's boards, `POST /api/boards` duplicate → 409 `duplicate_name`. Tests: `tests/renderer/board-attach.spec.ts` (9). Docs: API, UI_UX, TESTING, CHANGELOG, Guide. Full renderer **1710 passed**, TypeScript, ESLint, build, `git diff --check` OK. Manual check passed by the founder 2026-11-02. **Committed (4d8b36a), version 3.5.0, tag v3.5.0.** Next idea, not started: duplicate a project's Pinterest structure into a new project (separate task).

### Done — TASK-092 (2026-11-02, committed with TASK-091, v3.4.0)

* **TASK-092 — One-page project workspace + prefilled Content Streams.** Goal: every project setting on `/projects/[id]`, validated mockup order: header (Generate Pins / Generate article / Edit project), health strip, in-page navigation, then collapsible **Brand Profile → WordPress → Niche settings → Pinterest**, side column **Needs attention** + **Quick links**. WordPress block: connection, article counts, table Category → Content Stream → Pinterest account → Articles. Pinterest block: Account → Stream → destinations tree, free boards added in one click, "+ Stream" prefilled (account, every free board of the account, first one primary, suggested category). Needs attention: boards / streams without account, streams without category, categories without stream, each with its fix. No migration, no new endpoint (TASK-091 routes reused). Allowed files: project page, `components/projects/*`, `lib/projects/project-dashboard.ts`, tests, docs, Guide. Success: all settings reachable on one page, desktop + mobile, offline tests, TypeScript, ESLint, build, `git diff --check`. Built on top of the uncommitted TASK-091 working tree. **Done 2026-11-02:** `lib/projects/project-dashboard.ts`, `components/projects/{collapsible-section,project-dialogs,project-pinterest-section,project-todo-panel}.tsx`, project page rewritten, stream dialog `initialDraft`, `NicheSettingsSection embedded`; `content-streams-section.tsx` and `content-stream-card.tsx` removed (replaced by the Pinterest block). Tests: `project-workspace.spec.ts` (14), full renderer **1701 passed**, gated `tests/playwright/project-workspace.spec.ts` + 3 adapted specs (skipped without session); TypeScript, ESLint, production build, `git diff --check` OK. Docs: UI_UX, TESTING, CHANGELOG, Guide (no API / DATABASE change). Manual check passed by the founder 2026-11-02. **Committed together with TASK-091 (be3b592), version 3.4.0, tag v3.4.0.** Limit: "Generate article" opens `/wordpress/blog-post` without preselecting the project (the form has no `projectId` parameter); Brand Profile "Edit" opens the project form (no side panel).

### Done — TASK-091 (2026-11-02, committed with TASK-092, v3.4.0)

* **TASK-091 — Pinterest Account Architecture and Board/Section Management** (scope widened from "Multi-board Content Streams"). Project → Pinterest Account → Content Stream → Board → Section → Pin. **Migration 047** (`047_add_pinterest_accounts_and_sections.sql`, additive, **applied by hand 2026-11-02**): `pinterest_accounts`, `boards.pinterest_account_id` / `is_active` / `external_id` (composite FK = same project), `pinterest_board_sections` (unique name per board, case-insensitive), `content_streams.pinterest_account_id`, `content_stream_boards` extended (surrogate `id`, `section_id` with composite FK to its board, `is_primary` one per stream and active, `is_active`, `weight` 1–100, partial unique indexes; oldest existing link of each stream → primary), `pins.pinterest_account_id` / `pinterest_section_id` (`pins.board_id` reused); RLS: linked stream ⇒ boards of its account. Code: `lib/pinterest/destinations.ts` (server resolution + deterministic weighted distribution, no AI), `lib/pinterest/destination-picker.ts`, `lib/queries/pinterest-accounts.ts`, routes `/api/pinterest-accounts`, `/api/board-sections`, `/api/boards` + `/api/content-streams` extended (legacy `boardId` kept), `/api/pinterest/generate` (`pinterestAccountId` / `contentStreamId` / `boardId` / `boardSectionId`, checked before any AI call); page `/pinterest-accounts` (sidebar Pinterest → Accounts), Content Stream dialog destinations editor, Pinterest form dependent lists with inline "Add section" and Legacy mode. Tests: `pinterest-accounts.spec.ts` (65) + `pinterest-accounts-ui.spec.ts` (4), full renderer 1688 passed, gated desktop / mobile browser spec (skipped without session), migration verified on a real Postgres (PGlite, 44 checks, `tests/sql/047-pinterest-accounts.verify.mjs`); TypeScript, ESLint, build, `git diff --check` OK. Docs: DATABASE, API, UI_UX, TESTING, CHANGELOG, DECISIONS, Guide. 047 applied 2026-11-02; manual checks passed by the founder 2026-11-02. **Committed together with TASK-092 (be3b592), version 3.4.0, tag v3.4.0.**

### Planned

* ~~**TASK-091 — Multi-board Content Streams (planned 2026-11-02, not started).**~~ Implemented 2026-11-02 — see "Ready to test" above; the original plan is kept below for history. Goal: one Content Stream publishes to several Pinterest boards and board sections. Scope:
  * **Extend the existing `content_stream_boards`** instead of creating a second table. Checked 2026-11-02 (migrations 030 / 031, DATABASE.md): columns `content_stream_id`, `board_id`, `user_id`, `created_at`; PK `(content_stream_id, board_id)`; indexes on `board_id` and `user_id`; RLS hardened in 031 (owner only, board in the stream's own project); already N:N, but no section, no primary and no active flag. Used by `lib/queries/content-streams.ts`, `lib/queries/command-center.ts`, `lib/queries/niche-context.ts`, `lib/wordpress/pins-context.ts`, `app/(dashboard)/pinterest/create/page.tsx`, `app/(dashboard)/pinterest/from-wordpress/page.tsx` and `app/(dashboard)/projects/[id]/page.tsx`. Sections exist today only as the free text `pins.board_section` (migration 032).
  * Planned columns: an optional board section, a **primary** flag (at most one per stream) and an **active** flag. To decide at implementation: the key when one board is used with several sections (the current PK allows one row per board), and whether the RLS `WITH CHECK` needs a change. The migration is written **only when TASK-091 is implemented**; DATABASE.md updated with it.
  * Several boards and sections per Content Stream; **backward compatibility** with existing single-board streams (their current link becomes the primary active destination; nothing changes for them until edited).
  * Management of primary / active destinations in the Content Stream UI.
  * Pin distribution across the active destinations (rule to be decided at implementation).
  * Scheduler and Pinterest CSV updated to use each Pin's destination (board / section unchanged for single-board streams).
  * Tests: RLS (owner only), migration (existing rows, old streams), UI, scheduler / CSV and backward compatibility; the seven readers above keep working.
* **P1:** WordPress publish monitoring (view / alert for `uncertain`, `failed`, stuck `publishing`; scheduled-post check) — to be numbered when started; Facebook, in this order: **TASK-100** (scheduling — partially validated in production 2026-11-15), **TASK-101** (image variants — implemented 2026-11-15, migration 050 applied by the founder (reported 2026-11-18), manual test pending; extension 2026-11-18 "Create new post with this image" with TASK-103 scope — migrations 051 and 052 applied by the founder (2026-11-18)), **TASK-102** (several Pages per project + category suggestion — migrations 053 / 054 applied by the founder 2026-11-19, committed and pushed 2026-11-19, **real validation pending**), then **TASK-104** (publish on several Pages in one action — planned, depends on TASK-102); TASK-043 (edit Board section on existing Pins); TASK-065 (Pinterest CSV export tracking per Pin — documented only); TASK-011 Credits System (before any public opening).
* **P2:** TASK-103 (optional Facebook draft variants); storage audit / archiving (read-only orphan audit first); TASK-080 (Pinterest Detailed Tutorial Infographic, after TASK-079 — replaces the withdrawn Step-by-step format); TASK-042; TASK-030; TASK-028 Option 2.

### Blocked

* **TASK-047** — Crochet / Clay pattern & tutorial mode: waits for the founder's real examples.
* **TASK-012** — Billing & Stripe: depends on TASK-011.

### Obsolete

* **TASK-027** — Multi-Generator Architecture (deferred 2026-07-15, superseded by `lib/social/` and `lib/niche/`).

### Roadmap

* **P0:** TASK-061; TASK-048 CSV import test; release 3.1.0 (CHANGELOG `[Unreleased]` + `package.json` version — not done by the audit).
* **P1 / P2:** as listed above.

---

# TASK NUMBERING

* **One counter for both namespaces** (rule already stated for TASK-041, below): a new task takes the next suffix free in **both** `TASK-NNN` and `TASK-FIX-NNN`. Highest used suffix on 2026-10-29: 082 (TASK-082, Pinterest "Regenerate text" fix + bulk; TASK-FIX-081, Auto variety "context is not defined"; TASK-080 Pinterest Detailed Tutorial Infographic — planned) → **next task: 083**. Update 2026-11-01: highest used suffix **091** (TASK-091 Multi-board Content Streams, planned) → **next task: 092**. Update 2026-11-02: highest used suffix **092** (TASK-092 one-page project workspace) → **next task: 093**. Update 2026-11-02 (later): **093** used (attach an existing board) → **next task: 094**. **094** used (deletes in the Pinterest structure) → **next task: 095**. **095** used (visual readability pass) → **next task: 096**. **096** used (TASK-FIX-096, project-gallery section assignment, 2026-11-03) → **next task: 097**. **097** used (TASK-FIX-097, OpenAI Image 2.6 models, 2026-11-05) → **next task: 098**. **098** used (TASK-FIX-098, ~30 % numbered Pins in project galleries, 2026-11-06) → **next task: 099**. **099** used (TASK-099, coherent Pin regeneration, 2026-11-08) → **next task: 100**. Update 2026-11-13: **100-103** used (Facebook backlog: TASK-100 scheduling, TASK-101 image variants, TASK-102 several Pages per project, TASK-103 draft variants — planned) → **next task: 104**. Update 2026-11-19: **104** used (TASK-104 publication on several Facebook Pages in one action — planned) → **next task: 105**. Update 2026-12-07: **105** used (TASK-105 image model choice for Pinterest images) → **next task: 106**. TASK-078 Phase B (reference library) keeps the TASK-078 number.
* **Known collisions, kept as is** (renaming would break commit messages and code comments): TASK-045 / TASK-FIX-045, TASK-046 / TASK-FIX-046, TASK-047 / TASK-FIX-047, TASK-048 / TASK-FIX-048, TASK-049 / TASK-FIX-049, TASK-050 / TASK-FIX-050, TASK-051 / TASK-FIX-051. Always cite them with their full prefix.
* **TASK-038 alias:** commit `964bcc7` ("lifetime trial usage cap (TASK-038)") is **TASK-FIX-015**. TASK-038 was also the provisional number of TASK-041 (renumbered, see TASK-041). No task is tracked as TASK-038.
* **Migrations:** 001-044 exist, numbered without gap or duplicate, and are applied (tables / columns / buckets verified 2026-10-11); **045** (`social_content_generations`, TASK-063) written 2026-10-12, **not applied yet**; **046** (`social_connections`, `social_publications`, Facebook columns — TASK-068) written 2026-10-15, **not applied yet**; **047** (`pinterest_accounts`, `pinterest_board_sections`, `content_stream_boards` destinations — TASK-091) written 2026-11-02, **applied 2026-11-02**; **048** (`social_publications` scheduling — TASK-100) written 2026-11-13, applied by the founder 2026-11-13; **049 reserved for TASK-078 Phase B**; **050** (Facebook image variants — TASK-101) written 2026-11-15, applied by the founder (reported 2026-11-18); **051** (Facebook drafts created from an image — TASK-101 extension / TASK-103) written 2026-11-18, applied by the founder (reported 2026-11-18 — never replay or modify it); **052** (atomic reservation of a creation request — same task) written 2026-11-18, applied by the founder (reported 2026-11-18 — never replay or modify it); **053** (several Facebook Pages per project + category → Page suggestions — TASK-102) written 2026-11-19, **applied by the founder (reported 2026-11-19) — never replay or modify it**; **054** (service_role SELECT + UPDATE on `social_publications` — TASK-100 follow-up) written 2026-11-19, **applied by the founder (reported 2026-11-19) — never replay or modify it**; **055** (`generations.image_model_choice` + `pin_images` image traceability — TASK-105) written 2026-12-07, **applied by the founder (reported 2026-12-07, before the TASK-105 code is deployed — no impact on the deployed version, see TASK-105) — never replay or modify it**; **next free migration: 056**.

---

# RECENT IMPLEMENTATION LOG

Former content of the ACTIVE TASK list, kept for history. Every entry below is **committed and pushed to `main`** (commit noted) unless it says otherwise; statuses corrected by the 2026-10-11 audit. Migrations mentioned as "to apply by hand" are all applied, except 045 (TASK-063).

**[Committed — 9c52617]** TASK-082 (Pinterest "Regenerate text" fix + bulk text regeneration, 2026-10-29). Reported: `[pinterest-pins-v13] Regenerated Pin text plan rejected: invalid_schema` (583 characters, preview `{"pins":[{"title":"The Color Choice Behind This 2026 Crochet Sweater Idea"…`). Cause: `regeneratePinText()` (`lib/pinterest/regenerate-text.ts`) told the model, in the system prompt, to "rewrite only the title, description and keywords" and validated the answer with the **full generation schema** `openRouterPinsResponseSchema` (`angle`, `board`, `image_prompt`, `visualFormat` required, `keywords` a string); the model returned only the three text fields (the preview starts with `title`, not `angle`), keywords often as an array → always `invalid_schema`. Fix: the prompt gets a text-only output block (`textOnlyRewrite`, `lib/prompts/pinterest-pins.ts`); the answer is parsed with the same JSON extraction (`parsePinterestPlanWith`, `lib/pinterest/generation-plan.ts`) against the new strict `regeneratedPinTextResponseSchema` (exactly one Pin; title / description / keywords required; keywords array or comma string → trimmed "a, b"; unknown keys refused; the generation's image fields tolerated and discarded; echoed angle / section still checked). All content safeguards kept. Invalid answer → structured 422 naming the field + "The Pin was not modified.", retryable ("Try again" in the toast), nothing written; still one AI call — no automatic second attempt. Point 2 (visible button): already in the card body since TASK-076 (with / without image, desktop / mobile, Pin dialog, article result cards) — covered by tests, unchanged. Point 3: `components/pinterest/bulk-regenerate-text-dialog.tsx` in the `/pinterest/[id]` selection bar ("Regenerate text for N Pins", confirmation, sequential calls of the existing route via `lib/pinterest/regenerate-text-client.ts`, progress, continue on failure, stop on rate / trial limit, summary, retry of the Pins not regenerated). No migration, no new endpoint; images, links, boards, sections, dates untouched. Tests: `pinterest-regenerate-text.spec.ts` (34), `pinterest-regenerate-text-ui.spec.ts` (6). Manual check validated by the founder (2026-10-29); committed (9c52617), not pushed yet.

**[Ready to test — not committed]** TASK-FIX-081 (Auto variety 500 "context is not defined", 2026-10-29). Production (`/api/pinterest/generate`, WordPress article + Auto variety): `ReferenceError: context is not defined` at `Array.map`, right after the "Article image descriptions" log. Cause: not the source (tsc clean) but the production minifier, which inlined `eligibleArchetypes()` into the `sectionPlan.map()` callback of `planVisualArchetypes()` (`lib/pinterest/visual-archetypes.ts`) and kept the shorthand keys `{niche:K(n),context,section,brief,…}` after renaming the parameters; the inlined `resolveArchetype()` was compiled correctly. Reproduced offline by running the compiled chunk. Fix: one `archetypeInput()` helper with explicit keys used by both functions — no fallback, no logic change. The failure was during planning, before the `generations` row, the text call and the Pins insert: nothing partial was ever saved. Test: `pinterest-auto-variety-bundle.spec.ts` (5; the bundle case needs `next build`, red on the old build). No migration; UTM, CSV, Destination URL, scheduling, WordPress, TASK-080 untouched. Pending: deploy, then one real Auto variety run on an external WordPress post.

**[Withdrawn — not committed]** TASK-079 Step-by-step (2026-10-29). The Step-by-step format (v1: one photo + step cards; v2 attempt of 2026-10-28: per-step photos, 3 layouts, 4 image calls, 1 Pin) did not meet the goal — a real multi-panel tutorial infographic — and its v2 validation checked each step against its own section only ("…does not name amigurumi" on a "Continuous Body & Head" step). Founder decision: remove the option, do not fix the intermediate version, keep historical data. Done: `step-by-step` removed from `PINTEREST_VISUAL_STYLES` (400 before any AI call), the form card / cost warning / 1-Pin rule and the step planner (`lib/pinterest/composer/steps.ts`, step selection in `content.ts`) removed; eligibility and Auto variety only know Hero and Materials & tools (`OfferedTemplateType`). Kept for compatibility: the `step_by_step` v1 / v2 schema, display, rendering and Regenerate image of Pins stored before. Replaced by TASK-080 (design requirements recorded there). No migration; UTM, CSV, Destination URL, scheduling, WordPress untouched.

**[Ready to test — not committed]** TASK-079 (Pinterest Template Composer — Hero, Materials & tools, Step-by-step, 2026-10-28). Audit (read-only, before any change): no new table is needed — `pins.image_analysis` already carries private keys (`_articleSource`, `_pinterestAiIntegrated`…), so the contract fits there; composition can run in memory (no temporary file); `MediaStorage` (Supabase / R2) already has `upload` + `remove`; the Sharp/Pango renderer with bundled Inter fonts (`text-layout.ts`) and the 4.5:1 contrast target (`local-contrast.ts`) exist; one photo per Pin is enough for all three templates; article images stay reference-only (no server download: SSRF, rights, external posts); the default AI Integrated mode asks the model to draw text (1/10 measured fidelity), so composed Pins must start from a photo without text; the extractor keeps one `<li>` per line, so lists are exact; `generate-images` did not remove an uploaded file when the row write failed (handled for the composer path only). Founder decisions: Step-by-step = option D (one image, the finished project, 3–5 step cards with the article's exact text, no call per step); Auto variety uses the real templates when proven, else the TASK-078 archetype; Hero CTA only with a valid Destination URL; a composed format replaces AI Integrated / Legacy for the image (photo without text, AI Integrated settings hidden). Shipped: `lib/pinterest/composer/content.ts` (eligibility, verbatim extraction and deterministic shortening, EN/DE/FR/ES list and step recognition, Auto variety mapping, Zod contract `_pinterestComposer`, `verifyComposerText()`, photo-only instruction), `render.ts` (Hero / Materials / Steps layouts, 1000×1500, wrap + shrink, margins, opaque panels, contrast check, `ComposerRenderError`), `pipeline.ts` (render + `pinterest-pin` profile, CTA dropped without a destination); `visualStyle` gains `hero`, `materials-and-tools`, `step-by-step` (article + Photo only required); `/generate` refuses an unproven explicit format with 422 `visual_format_unavailable` before Vision / text / writes and stores the verified contract per Pin (`visual_format: photo-only`, no archetype); `generate-images` composer branch (one photo-only call, render, upload, row inactive → swap, rollback); `buildArticleGrounding()` plans `pinTemplates` and the `<pin_plan>` asks a composed Pin for one photo without text; `MATERIALS_HEADING` exported and `assignPinArchetypes()` made generic; "Visual format" selector (5 cards) in `pin-form.tsx`; `components/pinterest/pin-visual-format.tsx` (badge + details) in the Pin grid, Pin Details and article result cards; `readPinVisualFormat()` in `pin-display.ts`; User Guide section rewritten. Docs: API, UI_UX, DATABASE (`image_analysis` key), TESTING, CHANGELOG. Tests: `pinterest-composer.spec.ts` (38), `pinterest-composer-ui.spec.ts` (2), +5 route cases; TASK-078 tests adapted. No migration, no new dependency, no new endpoint. Limits: Step-by-step has no per-step image (one finished-project photo); steps written as an `<ol>` without "Step N" markers are not recognized; Tools only from a separate Tools section; text placement avoids the busier third but there is no subject detection; titles over 90 characters without a separator cannot be Hero; no "Change visual format" action yet; the Hero CTA is a fixed "save" phrase.

**[Ready to test — not committed]** TASK-078 Phase A (Pinterest Visual Creative Library — visual archetypes and Pin design variations, 2026-10-28). Audit (read-only, before any change): no reference library exists; the only reference is TASK-013 (Legacy Composite, one upload to the **public** Supabase bucket `reference-images`, URL in `generations.reference_image_url`, Vision limited to palette / materials / mood / lighting, copied into `pins.image_analysis`, no project / niche / tag link); production image adapters are text-to-image only (`input_references` exists only in the benchmark script, never exercised live — TASK-042); deterministic text composition exists only for banners (Legacy), there is no multi-panel renderer; AI Integrated on-image text fidelity is unverified; the article brief forced "single main subject" + "one or two styling props" and the niche profiles one framing; attribute extraction is English-only. Founder decisions: Classic stays the default with Auto variety as an option; Phase A for article Pins only; future library in a **private Supabase bucket** (the R2 bucket is public); Phase A only now — no migration, no library, no keyword-flow change. Shipped: new `lib/pinterest/visual-archetypes.ts` (12 archetypes, eligibility from the article — step section or EN/DE/FR/ES "Step / Row / Round" markers, materials / ingredients heading in EN/DE/FR/ES or ≥ 2 lexicon materials, ≥ 2 colors, explicit before/after or problem heading —, niche orders for Crochet, Clay, Home Decor, Recipes and default, deterministic planner without repeats before exhaustion and never twice in a row, slot assignment when the model reorders sections, `withVisualArchetype()` replacing the props allowance only for layouts that need it); `article-briefs.ts` (`PinVisualBrief.archetype`, `ArticleGrounding.pinArchetypes`, archetype lines after the subject contract, per-Pin archetype in `<pin_plan>`, malformed stored archetype dropped); `visualStyle` in `generatePinsSchema` (default `classic`, `auto-variety` without an article → 400); route passes it to `buildArticleGrounding()` and stores each Pin's archetype in its brief; "Visual style" toggle in `pin-form.tsx` (article sources only); archetype badge in `article-pin-results.tsx`, `pin-table.tsx`, `pin-detail-dialog.tsx` (`readPinVisualArchetype()` in `lib/social/pin-display.ts`). Not touched: safeguards, repair, UTM, CSV, Destination URL, scheduling, WordPress, storage / R2 / 1000×1500 JPEG, keyword prompts, niche rules. No migration, no new endpoint, no AI call added, no reference sent to the image model. Tests: new `pinterest-visual-archetypes.spec.ts` (23), `pinterest-visual-archetypes-ui.spec.ts` (1, Chromium), 3 route cases in `pinterest-generate-errors.spec.ts`. Limits: tools named in a materials layout are prompt-level only (the lexicon has no tool list); variety is lower on DE/FR/ES articles without a materials heading (English-only lexicon); no ingredients lexicon; `before_after` / `problem_solution` rarely eligible; no text inside images (Phase C: deterministic multi-panel composition). **Phase B (planned, not started):** table `pinterest_visual_references` (project, niche, category, sub-niche, tags, composition types, language, note, active, storage path, structured Vision analysis with closed enums and no copied text), private Supabase bucket with `auth.uid()` path RLS, migration **047**, CRUD routes, library page, generator choice "Auto / Project defaults / Library / Archetypes"; the reference only ever influences the brief as text, never the image model.

**[Committed — 75710a9]** TASK-077 (Pinterest article Pins: multilingual visual subject contract per section, 2026-10-28). Reported on WordPress post 2119 ("6 Festive Crochet Cat Patterns for Ornaments, Amigurumi & Gifts"): Pins refused or drawn as a kitten ornament / a hat instead of the amigurumi — the H1 subject was the first object named (`ornament`), section accessories (hat, scarf) could stand in for the project, and objects of one section were accepted as proof in another. Fix: new `lib/pinterest/subject-concepts.ts` — canonical concepts (id, role project / form / accessory, English `imageAnchor`, aliases in English, German, French and Spanish, niche-only heading hints such as "cat" → amigurumi in Crochet, supporting concepts; generic words — object, craft, decoration, clothing… — are never a concept). `lib/pinterest/article-briefs.ts`: every planned section gets a **visual subject contract** (`PinVisualBrief.subjectContract`: `primarySubjectId`, `requiredImageAnchors`, `allowedSupportingElements` from the section itself, `forbiddenElements` named only by other sections, `inheritedFromTitle`, fixed-template `evidence`). The primary subject comes from the section heading, else (step section naming no project) from the H1; in the H1 a project wins over a form or an accessory (`mainArticleObject` → `amigurumi`). Home Decor uses only its curated pieces (sofa, curtains, bar cart…) and never inherits the H1; room sections keep the TASK-067 room check. The brief tells the model to show the primary subject "as the visible, dominant main subject (write "amigurumi crochet toy")", lists supporting elements "only beside it, never instead of it" and the elements of other sections. Validation: `IMAGE_SUBJECT_MISMATCH` when the (English, negations removed) image_prompt does not name the primary subject — an accessory or form alone never counts; the issue carries `subject.required`, and the message adds "Required subject: amigurumi." with the action "Try again: the image must show amigurumi as its main subject…". Objects (projects, accessories) in an image_prompt must be proven by the Pin's own section; materials, colors, motifs, techniques stay article-wide. Repair (`lib/pinterest/image-prompt-repair.ts`): now for every article niche — when every failure is about the image_prompt (`UNGROUNDED_IMAGE_ELEMENTS`, or `IMAGE_SUBJECT_MISMATCH` on a section with a contract), **one** text call (30 s) names the anchor, removes accessories the section does not allow and keeps every other field; the whole batch is validated again; a failed / unparsable / still-invalid repair keeps the original 422 and **nothing is saved** (no Pin insert, generation `failed`). Briefs stored before this change (no `subjectContract`) keep the former checks. Not touched: UTM, Destination URL, WordPress, other prompts, database. No migration, no new endpoint. Real AI test (founder, post 2119): 5 Pins accepted on the first answer, no repair needed. User Guide: new "Pinterest visual checks" section in `lib/guide/content.ts` (no "Style reference only" label in the UI — Pinterest inspiration is not implemented). Tests: new `pinterest-subject-contract.spec.ts` (27, fixture `tests/fixtures/pinterest/crochet-cat-amigurumi-post.json`), new route cases in `pinterest-generate-errors.spec.ts` (faithful batch saved on the first answer; hat / ornament-only Pin repaired once then saved; failed repair → 422, nothing saved), `required` added to the grounding expectations; full renderer 1318/1319 (the one failure is the pre-existing CRLF case — see TESTING.md). Limits: Pinterest inspiration is a **"Style reference only — performance not verified"**: OmniFlow collects no Pinterest metrics (impressions, saves, clicks) and no table or migration exists for them; concepts cover the curated Crochet / Clay / Home Decor / Recipes vocabulary plus the existing lexicon objects only.

**[Ready to test — not committed]** TASK-076 (Pinterest "Regenerate text", 2026-10-24). Audit: "Regenerate image" (`PinTable` overlay → `POST /api/pinterest/generate-images` for one Pin) existed on the `/pinterest/[id]` grid (reached from History); the only text regeneration was "Regenerate this Pin" (`POST /api/pinterest/pins/[id]/regenerate`, article Pins only, client-sent source, also rewrites `image_prompt` / overlay / AI Integrated text). Source context per kind: keyword Pins — `generations.keyword` / `language`, project niche + niche settings, the board's Content Stream, Brand Profile (the Research `analysisId` is not stored, so a Research Pin is regenerated from its keyword only); OmniFlow article — `source_wordpress_generation_id`; existing WordPress post — `source_type` + `source_wordpress_site_id` / `source_wordpress_post_id` (migration 044); article Pins also keep their section + visual brief in `image_analysis`. No Pinterest generation is made "from Pins" (that flow exists only for WordPress / Medium, from Pins → article) — nothing extra to support. Ships `POST /api/pinterest/pins/[id]/regenerate-text` (no body; auth, ownership of Pin / generation / project, source resolved server-side, 409 `source_unavailable` when an article Pin lost its article, same `pinterest/regenerate-pin` 30/h bucket + trial cap after the checks), `lib/pinterest/regenerate-text.ts` (one FAST text call with the existing prompt, same angle, siblings; URLs stripped; prompt-scaffolding echo refused; safeguards: angle, numbers / claims, duplicate title, source section, new `UNGROUNDED_TEXT_ELEMENTS` on the text of article Pins via `findUngroundedTextTerms()`), `preparePinTextRegeneration` / `regenerateAndSavePinText` in `lib/pinterest/pin-text.ts` (writes `title`, `description`, `keywords` only), `RegenerateTextButton` (grid overlay after Regenerate image, Pin Details dialog, article result cards; ref guard against double clicks). Not touched: image, image prompt, overlay / AI Integrated text, link (UTM stay CSV-only), board / section, schedule, generation, other Pins, WordPress, other prompts. No migration, no AI call in tests. New spec `pinterest-regenerate-text.spec.ts` (19); full renderer 1278/1279 (the one failure is pre-existing, CRLF checkout — see TESTING.md); TypeScript, ESLint, build, `git diff --check` pass. Limits: Research Pins lose their content analysis (not persisted); the old article-only "Regenerate this Pin" is kept as is. Follow-up 2026-10-24 (button reported missing on `/pinterest/eb71c988-…`): the grid copy was an icon-only, hover-revealed (desktop) overlay button, absent on Pins without image — not a cache issue; every card now has a labeled, always-visible "Regenerate text" button (`pin-table.tsx` only; route, safeguards, prompts, image, UTM, Destination URL unchanged). Tests: `pinterest-regenerate-text-ui.spec.ts` (4, real `PinTable` render in Chromium) + gated browser spec.

**[Ready to test — not committed]** TASK-075 (Pinterest article Pins: step briefs require the project in the image, 2026-10-21). Production: post 1957, 7 Pins, HTTP 422 (normal safeguard failure, not a 500): "Pin 2 does not clearly represent the article section. Expected: cardigan. Detected: no recognizable project. Missing: cardigan." Audit: Pin 2 = `s6` "2. Make and measure a textured gauge swatch"; the TASK-073 H1 fallback applies to all 7 step Pins (expected `cardigan`). One controlled real call (same prompt as the route, 7 Pins, nothing saved, 20.9 s): only Pin 2 refused — its image prompt was "A single textured crochet gauge swatch sits front and center…", no cardigan nor alias. The validator was right (a swatch is not a cardigan; no alias added; generic words such as clothing / outfit / garment / fashion are not accepted); the brief made the step itself the main subject. Fix (prompt-level, `formatVisualBrief()` in `lib/pinterest/article-briefs.ts`): step briefs that take the H1 project (project check only) get "Required subject: the image description must explicitly mention cardigan and must show a cardigan — this step may be shown on it (a detail, a work in progress), but a sample, tool or material alone is not enough", in the text prompt's `<pin_plan>` and in the brief appended to the image prompt. Headed sections, Home Decor, Clay headed sections, safeguards, UTM, Destination URL, database and WordPress unchanged. If the model still ignores it, the 422 stays (invalid AI output). Tests: 4 new grounding cases + 1 route case (422, nothing saved).

**[Ready to test — not committed]** TASK-074 (Pinterest generate: AI timeout → structured 504, longer article text timeout, 2026-10-21). Production: `POST /api/pinterest/generate`, existing WordPress post 1957, 7 Pins, HTTP 500 after 66.6 s, only the image-description log line visible (Vercel logs not reachable from this session — no CLI). Audit: the route had no `maxDuration`; the OpenRouter text call aborts after its 60 s default (`lib/ai/providers/openrouter.ts`), and the resulting `AbortError` was not recognized by `classifyGenerationError()` → generic 500 `generation_failed` "Generation failed. Please try again." — 60 s + ~6 s of WordPress read, article parsing, Vision step and inserts matches the 66.6 s (probable cause, consistent with the code; to confirm in the Vercel log line "Generation failed: AI text call timed out"). One controlled real call (same prompt as the route, 7 Pins, AI Integrated defaults, 32.8k characters, 4,440 max tokens): 19.9 s with the local FAST model `openai/gpt-6-luna`, valid 7-Pin plan — the production FAST model may differ. Fix in `app/api/pinterest/generate/route.ts` only: `maxDuration = 180`; article-grounded text call `timeoutMs` 120 s (keyword / Research unchanged); timeout → HTTP 504 `ai_timeout` with a clear message, generation marked `failed`. No partial data: the generation row is marked `failed` (kept as history, as for 422), Pins are one insert statement, a retry creates its own generation. Prompts, safeguards (anti-invention, Crochet, Home Decor), UTM, Destination URL, database and WordPress unchanged. Tests: new `pinterest-generate-errors.spec.ts` (9, offline). Docs: API.md.

**[Ready to test — not committed]** TASK-073 (Pinterest article Pins: step sections expect the article's project, 2026-10-21). Audit of a rejected Pin 1 ("Pin 1 does not clearly represent the article section. Detected: cardigan.") on "Autumn Brioche Crochet Cardigan: Size Guide, Steps & 6 Color Ideas": the 7 planned sections are H3 steps ("1. Measure yourself and select a size"…) naming no project, so `expected` was `[]` and the project check fell back to "the image prompt must contain a word of the step heading" — a correct cardigan image was refused (the empty Expected line was hidden by the message). Not a section-plan, Home Decor, normalization, coatigan (TASK-072) or UTM (TASK-070) issue. Fix in `lib/pinterest/article-briefs.ts`: `mainArticleObject(title)` = the object named first in the H1 (an accessory named later never wins); when a section heading names no project, `mentionsSubject` / `projectSubjectReport` expect that object (message now "Expected: cardigan"), and the brief shows "cardigan of this article — step: …". Project check only (Crochet, Clay, other non-Home-Decor niches); Home Decor briefs and checks unchanged; a title without a recognizable project keeps the former step-word check. Ungrounded-element check unchanged (a tote the article never mentions is still flagged). No prompt, UTM, Destination URL, database or WordPress change. Tests: 12 offline cases in `pinterest-article-grounding.spec.ts` (Crochet steps, article vs invented colors, tote refused when the article never mentions it, Home Decor, Clay). Fix committed in dd9805b; tests hardened in 16f1cc9. No AI call.

**[Committed — 330e5a9]** TASK-072 (Pinterest article Pins: "coatigan" counts as a cardigan, 2026-10-20). Audit of a rejected Pin 10 (cardigan outfit article, section "19. A tied long cardigan as the outer layer"): the photo alt text says "coatigan", which reaches the visual brief; the image prompt reused it and the subject check found no `cardigan`, only the section's "tote" (`bag`) → `IMAGE_SUBJECT_MISMATCH` "expected: cardigan; detected: bag". Fix: `coatigan` / `coatigans` added as spellings of the canonical `cardigan` in `lib/wordpress/article-context/attributes.ts` (no new object). Accessory detection (tote → bag, belt, leather), prompts, UTM, Destination URL, database and WordPress unchanged. Not related to TASK-070. Tests: 5 new offline cases in `pinterest-article-grounding.spec.ts`. No AI call.

**[Ready to test — not committed]** TASK-071 (Pinterest Destination URL, 2026-10-19). Audit: `pins.link_url` existed (exported in the CSV, read by WordPress-from-Pins) but was never written; the article flows deliberately refused any link (TASK-044 / TASK-051 rule, reversed here at the founder's request). The existing `PATCH /api/pinterest/pins/[id]` (auth + `loadOwnedPin` ownership) is reused — no new endpoint. New client-safe `lib/pinterest/destination-url.ts` (http(s) only, no spaces / credentials, max 2048, blank = none; `resolvePinDestination`: typed URL, else the existing post's verified permalink, else none + warning for an existing post). `generatePinsSchema.destinationUrl` on every source (Research `websiteUrl` / `pinterestUrl` still refused with an article, message reworded); the generate route writes `link_url: destination.linkUrl` and returns `linkUrl` / `destinationWarning`, the URL never reaches `buildPinterestPinsPrompt()`. Existing post: `verifiedPostPermalink()` (same rule as the Medium CTA: `publish` + link inside the connected site) from the GET already made, shown in the summary card. PATCH accepts `{ linkUrl }` (`updatePinLinkSchema`, `updatePinLink()` writes link_url only). UI: "Destination URL (optional)" in `PinForm`, "Add destination URL" in the selection bar of `/pinterest/[id]`, "Edit destination URL" (Save / Remove URL) in the Pin detail dialog, link shown on the article result cards. UTM unchanged (CSV only). Not touched: prompts, Medium / Facebook, Pinterest import, WordPress (GET only), database schema. No migration, no AI call. Six older source-level specs that asserted "no link_url in the route / no URL field" now assert the new rule (one `link_url: destination.linkUrl`, one `#destination-url` field, never in the prompt). New spec `pinterest-destination-url.spec.ts` (21); full renderer 1229/1229; TypeScript, ESLint, build, `git diff --check` pass. Limits: OmniFlow articles get no automatic link (their permalink is not stored — typed URL only); for an existing post the permalink comes from the same GET as the content, so a WordPress read error still stops the generation (nothing written) instead of generating without link; a typed URL is used even when the post has a permalink; the bulk action sends one PATCH per selected Pin; Pins that now carry a link pass it to "Generate WordPress Article" from Pins as an authorized link (existing TASK behavior of `lib/wordpress/pins-context.ts`).

**[Ready to test — not committed]** TASK-070 (Pinterest CSV UTM tracking, 2026-10-19). Audit: the CSV is built only in the browser by `lib/csv/pinterest.ts` `generatePinterestCsv`, the "Link" cell read `pins.link_url` verbatim; two components call it and cover the four export paths — `ExportCsvButton` (generation page default bar, selection bar via `selectedPinIds`, board page) and `HistoryActions` (History row). New pure `lib/analytics/utm.ts` (`addPinterestUtm`, `pinterestUtmContent`): `utm_source=pinterest`, `utm_medium=organic`, `utm_content=pin-XX` (1-based CSV row), old `utm_source` / `utm_medium` / `utm_content` replaced, other parameters kept byte for byte, fragment kept, empty / relative / invalid / non-http(s) links unchanged. `generatePinterestCsv(pins, { utmTracking })` (off when omitted; Link cell now CSV-escaped); "Add UTM tracking" checkbox checked by default in both components. Not touched: `pins.link_url`, database, WordPress, Pinterest import, other platforms, API. No migration, no endpoint, no AI call. New spec `pinterest-utm.spec.ts` (15); full renderer 1208/1208; TypeScript, ESLint, build, `git diff --check` pass. Limits: the checkbox state is not remembered between visits; numbering follows the exported rows, so the same Pin can be `pin-01` in one CSV and `pin-03` in another (TASK-065 tracking unchanged, still planned).

**[Ready to test — not committed]** TASK-068 (Facebook Content Studio + publication on Facebook Pages, 2026-10-15). Phase 1 audit (no code): Facebook was `coming_soon`, already accepted by `social_content_generations`, no OAuth / token storage / publication anywhere; TASK-044 D9 forbade publishing. Founder validated the architecture and ten decisions (see the TASK-068 entry). Ships migration 046 (`social_connections` with the token column hidden from the session role, `social_publications`, Facebook columns), `lib/social/meta/*` (native fetch Graph client, Bearer + `appsecret_proof`, error mapping, `SOCIAL_TOKEN_ENCRYPTION_KEY`, encrypted OAuth cookies), generation `facebook-post-v1` from `WordPressArticleContext` + niche / Content Stream / Brand Profile, publication post → id saved → first comment with partial / unknown states and reconciliation, 12 endpoints, `/facebook` + `/facebook/[id]`, Studio card, sidebar entry, Guide section. New specs `facebook-content.spec.ts` (31) + browser `facebook.spec.ts` (7, gated); full renderer 1186/1186; TypeScript, ESLint, build, `git diff --check` pass. No AI call, no Meta call, no `.env` change, no commit.

**[Ready to test — not committed]** TASK-067 (Home Decor image subject check, 2026-10-14). Reported: a German Home Decor article failed with "Pin X · Image description: the image description does not show the project of its article section." Audit: `validateArticleGroundedPins` → `mentionsSubject()` looked for a crochet / clay project noun of the section heading (English lexicon), else for any heading word of 4+ letters inside the image prompt — but image prompts are always English, so German headings ("Küchenschränke in Salbeigrün") could never match (false rejects; "orange" passed only because it is the same word); in English it accepted a living room for a kitchen section or a "cozy" generic interior (false accepts); `UNGROUNDED_IMAGE_ELEMENTS` skipped every non-English article. Fix: the check depends on the niche (`subjectCheckForNiche()` → `ArticleGrounding.subjectCheck`, passed from the route and from single-Pin regeneration). Home Organization & Decor: new controlled vocabulary `lib/pinterest/home-decor-anchors.ts` (rooms, furniture / objects, colors, materials, styles, moods; English + German spellings, German normalization ä→ae ö→oe ü→ue ß→ss, inflections, compounds, `=` exact-only stems against look-alikes) — the image must show the section's room and ≥ 2 of its core anchors (all when fewer; a section without anchors needs 2 article anchors), and furniture / materials / chromatic colors absent from the article are refused in English and German (wood, linen, neutral colors and decor props stay allowed). The Pin plan lists each section's English anchors. Crochet, Clay and every other niche keep the project check unchanged. `IMAGE_SUBJECT_MISMATCH` message now says Expected / Detected / Missing (fixed-vocabulary `subject` report) and "Try again, or review the article section." No free translation, no migration, no endpoint, no prompt-format change for other niches, no URL, 2:3 / angles / boards unchanged, no AI call in tests. New spec `pinterest-home-decor-grounding.spec.ts` (17); full renderer 1155/1155; TypeScript, ESLint, build, `git diff --check` pass. Known limit: German "samt" (velvet) is also the preposition "samt" — it can only make velvet count as present.

**[Ready to test — committed and pushed (commit "fix(pinterest): explain strategy safeguard failures")]** TASK-066 (Understandable Pinterest strategy-safeguard errors, 2026-10-14). Audit: 11 distinct checks (`validatePinterestStrategyBatch` ×5 kinds, `validateDistinctAngles`, `validateArticleGroundedPins` ×4, the regeneration angle check) all ended in the same "AI returned Pinterest content that failed strategy safeguards. Try again." (422 `invalid_strategy_plan`), their detail only in server logs (which also quoted model output). Now: the issues carry `reason` / `pinIndex` / `field` / safe `details` (checks and thresholds unchanged); `buildStrategySafeguardError()` returns 422 `strategy_safeguard_failed` with `retryable`, `issueCount`, `issues[]` (code, 1-based Pin, related Pin, field, message, action) from `POST /api/pinterest/generate` (Keyword, OmniFlow article, existing WordPress post — one code path) and `POST /api/pinterest/pins/[id]/regenerate` (`SocialGenerationError.toApiError()`); `generations.error_message` gets a readable summary; logs only codes, step, Pin index, field, model, role. UI: `StrategySafeguardAlert` in `PinForm` ("Try again" only when retryable, resends the form), `toastApiError()` for single-Pin and history regeneration. Example codes not created because no such check exists (they would be new safeguards): `INVALID_JSON` / `MISSING_REQUIRED_FIELD` / `INVALID_ANGLE` / `INVALID_PIN_COUNT` (already covered by `invalid_pin_plan` — parser / Zod), `INVALID_LANGUAGE`, `UNSAFE_URL` / `INVENTED_URL` (URLs are stripped, not rejected), `IMAGE_BRIEF_MISSING`, `FORBIDDEN_CONTENT`. No migration, no endpoint, no AI call. New spec `pinterest-strategy-errors.spec.ts` (19) + gated browser spec (2, skipped locally); full renderer 1137/1138 (timing benchmark flaky under load, passes alone); TypeScript, ESLint, build, `git diff --check` pass.

**[Ready to test — committed and pushed (commit "feat(medium): generate content from Pins and the Medium page")]** TASK-064 (Generate Medium content from Pins and from the Medium page). Founder decisions (2026-10-12): the summary always comes from an **article** (TASK-062 rules) — Pins created from a keyword cannot be summarized (button disabled with an explanation); sources are picked **in place** on `/medium`. New `GenerateMediumButton` in both bars of a Pinterest generation (default and selection) → `POST /api/social/medium-summary` with `{ pinterestGenerationId }` → saved summary opened in `/medium/<id>` (unsaved → shown in a dialog). `/medium` gets "New Medium summary": From OmniFlow WordPress article / From existing WordPress article / From Pinterest Pins, each with an in-place picker (lists from `listMediumArticleOptions`, `listMediumSiteOptions`, `listMediumPinterestOptions`; `WordPressPostPicker` gains `onSelectPost`), then the existing panel; the history refreshes. No new endpoint, no migration, no prompt change, no Medium API, no WordPress write. New spec `medium-sources.spec.ts` (9); full renderer 1119/1119; TypeScript, ESLint, build, `git diff --check` pass.

**[Ready to test — committed and pushed (commit "feat(medium): add project-linked content history"); migration 045 not applied yet]** TASK-063 (Medium in the sidebar with project-linked history). New generic table `social_content_generations` (migration **045**: user, project, platform `medium` + `facebook` / `instagram` / `reels` / `tiktok` prepared, status, source type, OmniFlow generation / site / WordPress post id / Pinterest generation sources `ON DELETE SET NULL`, source title, language, title, subtitle, Markdown, HTML, word count, image, CTA; RLS on user + project + sources; no secret column). Every Medium summary that passes its checks is saved by `POST /api/social/medium-summary` and returned with its `id`; a failed save (or the missing table) returns the summary anyway with `id: null` and a warning. New source `{ pinterestGenerationId }` (the article of a Pinterest generation made from one; keyword generations refused). Sidebar **Medium** enabled; `/medium` (filters project / source / date / status, cards with preview, project, platform, source, date, status, image, CTA, actions Open / Copy Markdown / Copy HTML / Download Markdown / Regenerate / Delete with confirmation) and `/medium/[id]`; `DELETE /api/social/generations/[id]`. Facebook / LinkedIn stay disabled; no content generated for the other platforms. No Medium API, no WordPress write, Pinterest unchanged. New spec `social-content-history.spec.ts` (22); full renderer 1110/1110; TypeScript, ESLint, build, `git diff --check` pass. See TASK-063 below.

**[Ready to test — committed and pushed ("feat(medium): generate summaries with source images")]** TASK-062 (Medium summary from WordPress articles). "Generate Medium summary" in the Social Content Studio's Medium card (now `available`) and on `/pinterest/from-wordpress` once a post is selected. New `POST /api/social/medium-summary` (`{ wordpressArticleId }` or `{ wordpressPost: { siteId, postId } }`; auth, Zod, rate limit `social/medium-summary` 30/h + trial cap) and `lib/social/medium-summary.ts`: same ownership checks as TASK-051, the shared `WordPressArticleContext`, WordPress read with GET only; `generateText` FAST (`medium-summary-v1`) → title, subtitle, 300-600-word summary in the article language; checks (word range, numbers and — English — project details present in the article, language, verbatim copy) with one corrective retry; URLs written by the model removed; CTA added by code with the post's **exact** permalink, only when WordPress reports it `publish` on the connected site — otherwise no link + warning, never a guessed URL. **Image (2026-10-12):** the article's featured image, else its most relevant internal image, by its exact public HTTPS URL on the source site (OmniFlow article: also OmniFlow's public storage) — never generated, downloaded or re-hosted; alt from the image or the verified heading; none valid → no image + warning (`lib/social/medium-image.ts`). Result card: preview, word count, CTA URL, image URL, Copy Markdown / Copy HTML / Download Markdown / Regenerate summary. **Storage audit:** no social-history table exists (Pinterest history = `generations` + `pins`, Pin-shaped) → result not persisted, **no migration** (045 stays reserved for the TASK-044 social history). No Medium API, no Medium token, no WordPress write, no publication. New spec `medium-summary.spec.ts` (41 with the image); full renderer 1088/1088; TypeScript, ESLint, build, `git diff --check` pass. See TASK-062 below.

**[Completed — `7a86e2c`, `7b636d8`; migration 044 applied; real controlled test passed 2026-10-11]** TASK-051 (Pinterest from WordPress articles — shared `WordPressArticleContext`, Volet A + Volet B) is implemented, committed and pushed. **Volet B** (OmniFlow article → Pinterest): the article is now the source of truth — a shared, dependency-free extractor (`lib/wordpress/article-context/`) turns the body into sections (H1/H2/H3 + their own text, images, alt / captions), drops scripts / menus / ads / share / related-post blocks / hidden text, neutralizes instruction-like text and keeps only visual terms really present (materials, colors, techniques, patterns, shapes, textures, projects). Each Pin is assigned a real subject section before the AI call (5 of 10 → spread), gets a visual brief (Article subject … Forbidden elements) passed to the text prompt (`pinterest-pins-v13`, article flow only), stored on the Pin (`pins.image_analysis._articleSource`, no migration) and appended to the image prompt; a validator refuses Pins without a planned section, duplicated sections, an image that does not show its section's project, or project elements absent from the article (cowl, chunky, knit, wool, invented colors… — English articles). Article photos only become text (descriptive alt / caption first, else VISION, best-effort) — never an image-model reference. **Volet A** (existing WordPress post → Pinterest): new `/pinterest/from-wordpress` (site → search title / keyword → results with title, date, status, category, featured image → summary → existing form) and `GET /api/wordpress/sites/[id]/posts`; `POST /api/pinterest/generate` and Pin regeneration accept `wordpressPost: { siteId, postId }`; WordPress is read with GET only (401 / 403 / 404 / timeout / empty / protected handled). Traceability: **migration 044 (`generations.source_type`, `source_wordpress_site_id`, `source_wordpress_post_id`) — applied in Supabase by the founder on 2026-10-11**; written best-effort, `source_wordpress_generation_id` kept for OmniFlow articles. No destination URL, no board created, no WordPress write, no automatic Pinterest publication, images stay 1000×1500. New specs `pinterest-article-grounding.spec.ts` (29) and `pinterest-wordpress-post-source.spec.ts` (29); full renderer 1036/1037 (same pre-existing `pinterest-text-importance-none.spec.ts` failure). Access: a "Pin source" chooser (keyword / OmniFlow article / existing WordPress article) on the Pinterest generator pages and a dashboard quick action, disabled with a "Connect a WordPress site" link when no site is connected (committed and pushed `7b636d8`). **Real controlled test done 2026-10-11** (5 Pins on article 1527, board "crochet scarf pattern": five different scarves of the article, no cowl / chunky scarf, 1000×1500, no link, no WordPress write, ≈ 0.23 USD) — see TESTING.md. See TASK-051 below.

**[Completed (`3a62646`) — Pinterest validated in real use on R2; WordPress WebP → TASK-061]** TASK-050 (Image optimization before storage + media profiles) is implemented, committed and pushed. New `lib/media/media-profiles.ts` (single source of dimensions / formats / quality) and `lib/media/optimize-image.ts` (sharp: EXIF orientation, resize without enlargement, format + quality, metadata stripped, size limit, explicit failure). Active: **Pinterest Pin** 1000×1500 JPEG q88 (`.jpg`, `image/jpeg`), **WordPress article** longest side ≤ 1600 WebP q85 (`.webp`, `image/webp`) with an explicit JPEG fallback profile. Facebook / Instagram / TikTok / Reels profiles configured as `planned` only (refused by the optimizer). One stored variant per use; `.source` photos stay raw on Supabase (always `.source.png`); old images untouched. WordPress upload filenames now follow the real format. New spec `media-optimization.spec.ts` (20); 6 assertions of older specs adapted. See TASK-050 below.

**[Ready to test (`c02d523`) — WordPress on R2 and production activation → TASK-061]** TASK-049 (Cloudflare R2 media storage behind a feature flag) is implemented, committed and pushed. New `lib/storage/` (common `MediaStorage` interface, Supabase provider = the exact historical calls, R2 provider over a dependency-free SigV4 S3 client), selected by `MEDIA_STORAGE_PROVIDER` (`supabase` default, `r2`). With `r2`, new Pinterest images go to `images/pinterest/<user>/<generation>/<pin>/<version>.<ext>` and new WordPress images to `images/wordpress/<user>/<generation>/<MARKER>.png`, served from `https://media.n8nflow.org`; `.source` photos stay in Supabase; no migration, no backfill, old Supabase URLs untouched; a missing R2 config or failed upload is an explicit error (no fallback, no URL saved). New spec `media-storage-r2.spec.ts` (27); full renderer 958/959 (same pre-existing `pinterest-text-importance-none.spec.ts` failure); real R2 smoke test OK. See TASK-049 below.

**[Ready to test (`84643c6`, migration 043 applied) → TASK-061]** TASK-FIX-060 (P1 — WordPress media reuse) is implemented, committed and pushed. Goal: never upload the same image again to the same WordPress site — on a retry, a republish, another article or a rewritten version using it. New table `wordpress_media_assets` (migration 043 — **applied — verified 2026-10-11**; next free number after 042): one row per `(wordpress_site_id, source_asset_key)` (unique), with `source_hash`, `wp_media_id`, `wp_media_url`, `wordpress_site_url` and a claim column `upload_started_at`. Key from `lib/wordpress/media-source.ts` (`storage:<bucket>/<path>`, Supabase or CDN, never the public URL or the file name). `lib/wordpress/media-reuse.ts`: lookup → `GET /wp/v2/media/<id>` → reuse; 404 / not an image / other site URL → one new upload, mapping updated, nothing deleted; not mapped → claim inserted before uploading (concurrent publishes wait instead of duplicating, collision re-read, stale claim taken over), identical bytes reused via hash, mapping saved before the post. Featured and internal images, Keyword / Pins / URL / rewritten articles. Without 043: uploads as before + one log warning. No `.env` change, no AI call, prompts / content / Quality Gate / Rank Math untouched, no WordPress media deleted. TypeScript, ESLint (touched files), new spec 24/24, WordPress suites 403/403, full renderer 931/932 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. **Real test to do by the founder (now TASK-061):** see TESTING.md "WordPress media reuse". See CHANGELOG.md "TASK-FIX-060".

**[Ready to test (`eb8bd10`) → TASK-061]** TASK-FIX-059 (P0.1 — WordPress publish time budget) is implemented and committed. Cause (audit 2026-10-09): after TASK-FIX-058 the publish route ran sequential media uploads (featured image up to 48 s and fatal on timeout), tags and internal links before the post with no global ceiling, exceeding Vercel's 60 s — 504 "uncertain", then 409 for 90 s, every retry re-uploading everything. Fix: global budget from `maxDuration` (unchanged 60 s; preparation ≤ 25 s, post ≤ 45 s, secondary ≤ 51 s), media uploads 3 at a time and never blocking (featured image failed → post without `featured_media` + warning), tags 3 at a time, internal links in parallel with media, FAQ re-send / Rank Math only with time left, explicit warnings, status unchanged on success with warnings, `failed` only when the post was neither created nor updated, lock freed in `finally`, distinct client messages. Reconciliation / idempotency of TASK-FIX-058 kept. No migration, no `.env` change, no AI call. TypeScript, ESLint (touched files), new spec 20/20, full renderer 907/908 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. Not done (out of scope): media are still re-uploaded on each retry (no media id cache without a migration); the lock still overwrites `published` with `publishing` during a publish. **Real test to do by the founder (now TASK-061):** see TESTING.md "WordPress publish — time budget". See CHANGELOG.md "TASK-FIX-059".

**[Ready to test (`adf4097`, migration 042 applied) → TASK-061]** TASK-FIX-058 (P0 — WordPress publish idempotency) is implemented, committed and pushed. Cause (audit 2026-10-06): `wp_post_id` was saved only after the FAQ re-send and Rank Math, no fetch timeouts, no lookup before creation, no concurrency guard, and the Publish control crashed on non-JSON responses — a lost answer showed a failure and the retry created a duplicate. Fix: reconciliation by exact slug + raw title (never a slug-only match, never an id held by another article), immediate `wp_post_id` save, timeouts + error kinds, `uncertain` outcome (`504 publish_uncertain`) instead of a false failure, per-article lock (`publish_status = 'publishing'` + `publish_started_at`, `409 publish_in_progress`, stale after 90 s), robust client (`finally`, double-click guard), structured step / duration logs. **Migration 042 (`042_add_wordpress_publish_lock.sql`) had to be applied by hand in the Supabase SQL Editor (applied — verified 2026-10-11)** — before it, the lock is skipped (logged) and everything else works. Existing duplicates are not deleted. Upload / tag parallelization is P1 (not done). TypeScript, ESLint (touched files), new spec 34/34, full renderer 887/888 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. **Real test to do by the founder (now TASK-061):** publish, interrupt the answer, publish again → the same WordPress post must be updated; then, after 042, the two-tab concurrency check. No AI call, no `.env` change. See CHANGELOG.md "TASK-FIX-058".

**[Ready to test (`bbbcd5d`) — real Pinterest CSV import pending]** TASK-048 (Fix Pinterest scheduling timezone conversion) is implemented and committed. Reported case: 13:00 chosen → 15:00 shown → CSV `2026-09-22T15:00:00` → 17:00 on Pinterest. Cause confirmed: the server built the date with its own zone (UTC) and the CSV wrote the browser's local hour without offset, which Pinterest reads as UTC. Fix: the client sends the wall time + its IANA zone, the server converts to UTC once (`lib/scheduling/timezone.ts`), the CSV writes the UTC instant (`YYYY-MM-DDTHH:mm:ss`, UTC). Dashboard buckets Pins by Europe/Madrid day. No migration; old Pins not modified. New spec `pinterest-schedule-timezone.spec.ts` (24). **Real Pinterest import test still to do by the founder.** See TASK-048 below.

**[Completed (`102fe8e`) — founder manual check pending]** TASK-046 (Custom number of Pinterest Pins + Rewrite WordPress article) is implemented and committed. Only these two improvements; third improvement: TBD; no other feature included. **Pins:** any whole number from 1 to 30 ("Custom…" in the Pins select; presets and defaults 10 / 5 unchanged; 0, negatives, decimals and > 30 refused client- and server-side), used by Pinterest normal, from a WordPress article and Regenerate; balanced angle plan (every angle before any repeat) in the prompt and the strategy check, near-copies refused above 5 Pins; no destination URL added. **Rewrite article** on `/wordpress/[id]` (completed articles): confirmation dialog, new `POST /api/wordpress/[id]/rewrite` creates a **new version** (new generation + article rows, original options copied, same H1 / H2 outline / images copied to the new storage folder / slug / meta / category / links), FAQ regenerated or kept, Quality Gate re-run, previous version never modified, never published. No migration. New specs `pinterest-custom-pin-count.spec.ts` (16) and `wordpress-rewrite-article.spec.ts` (28), browser spec skipped without session; full renderer 829/830 (same pre-existing `pinterest-text-importance-none.spec.ts` failure). No real AI call made. See TASK-046 below and CHANGELOG.md.

**[Completed (`fceedb0`, migration 041 applied)]** TASK-045 (Phase 2 — Per-project niche settings) is implemented and committed. Seven fields (tone, audience, keywords, sub-niches / Content Streams, Pinterest angles, visual style, CTA) pre-filled from the niche profile on `/projects/[id]` ("Niche settings"), customizable (Recommended / Custom / Disabled, Add custom value, Reset field / Reset to defaults, Create new Content Stream), saved in `projects.niche_settings` (migration 041 — **applied — verified 2026-10-11**) and applied to every WordPress and Pinterest prompt after source facts and explicit options. Works before the migration (defaults; only saving reports it). New specs `niche-settings.spec.ts` (renderer, 27) and `tests/playwright/niche-settings.spec.ts` (4, skipped without session). See TASK-045 below and CHANGELOG.md. Migration 041 applied (verified 2026-10-11).

**[Completed (`ef5feff`)]** Niche Profiles — Phase 1 (Shared Core + Niche-Specific Configuration) is implemented and committed. Typed profiles in `lib/niche/` (Crochet, Clay Crafts & DIY, Home Organization & Decor, Food & Recipes + generic fallback; aliases such as `Clay`, `Home Decor`, `Recipes`, no duplicate profile), `resolveNicheContext()` (generic → niche → Content Stream sub-niche; unknown niche accepted with its label; no niche and no stream → no block), delimited `<niche_context>` + `<wordpress_rules>` / `<pinterest_rules>` + `<visual_rules>` blocks with the context priority order. Reaches WordPress outline + article for keyword, Pins and URL (category / Pins streams), Pinterest normal (board stream), from article (category stream) and Pin regeneration; visual rules reach WordPress image prompts and Pin `image_prompt`. Visual conventions alias/case-tolerant + new Clay "Modern Handmade" entry (same overlay/template behavior as before). Contradictions fixed (board without niche, light mood, Home Decor examples, "easy"/"beginner" as voice only, Brand Profile below source facts and explicit options, internal links added by the server). Prompt ids bumped. No migration, no UI, no destination URL change. New spec `tests/renderer/niche-profiles.spec.ts` (38), Clay spec updated; see CHANGELOG.md "Niche Profiles — Phase 1". Phase 2 (per-project customization, migration 041) not started.

**[Completed (`e95024a`)]** Dashboard Content streams — sort by Status is implemented, committed and pushed. The Status header of `/dashboard` "Content streams" (and a "Status" button above the mobile cards) cycles most urgent first → least urgent first → original order; stable for equal statuses; remembered per browser in `localStorage`. Planned section unchanged. No database, API or AI change. TypeScript, ESLint (touched files), new spec 10/10, full renderer 720/721 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. Not checked in a browser (no authenticated session). See CHANGELOG.md "Dashboard Content streams — sort by Status".

**[Completed (`6cb5fa1`, `5811012`)]** "Clay Crafts & DIY" niche is implemented, committed and pushed. Added to the curated niche suggestions (`NICHE_SUGGESTIONS`, `components/projects/project-form.tsx`), stored by label like every other niche (`projects.niche` is free text — `clay-crafts-diy` is documentary only). No visual convention entry: falls back to `DEFAULT_NICHE_CONVENTION`. No migration, API or AI change. TypeScript, ESLint (touched files), new spec 7/7, full renderer 709/710 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. See CHANGELOG.md "Clay Crafts & DIY".

**[Completed (`e572759`)]** WordPress Categories — compact, expandable project cards is implemented, committed and pushed. `/wordpress/categories` cards are compact by default (name, domain, connection status, category count, main actions) and expand on demand (chevron with `aria-expanded` / `aria-controls` / Show-Hide details label, or click on the summary) to show the unchanged category list and WordPress mapping; Expand all / Collapse all; state per project in `localStorage` with in-memory fallback. No database, API or AI change. TypeScript, ESLint (touched files), the new offline spec (9/9), full renderer 702/703 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. **Browser spec `tests/playwright/wordpress-categories-cards.spec.ts` not run** (no `PLAYWRIGHT_STORAGE_STATE`) — founder to check the page in a browser (desktop + mobile). See CHANGELOG.md "WordPress Categories — compact, expandable project cards".

**[Completed (`7e0caf9`)]** Guide update (Connecting WordPress with an Application Password) is implemented, committed and pushed. New `/guide` section "Connecting WordPress" (`lib/guide/content.ts`) with the Application Password setup (real WordPress username vs. the password's label, generated password never the login password, never shared, HTTPS main URL without `/wp-admin`) and troubleshooting ("combination rejected", `curl.exe` in PowerShell). Guide and docs only — connection code untouched. New spec `tests/renderer/guide-wordpress-connection.spec.ts` 5/5, TypeScript and ESLint (touched files) pass. See CHANGELOG.md "Guide — Connecting WordPress".

**[Completed (`ca96813`)]** TASK-044 follow-up (Pinterest History — source WordPress article badge) is implemented, committed and pushed. On `/history`, Pinterest generations created from a WordPress article (`generations.source_wordpress_generation_id`) show a "From WordPress · <title>" link badge to `/wordpress/[id]`, or "WordPress article unavailable" when the source is not readable; keyword / legacy generations are unchanged. Batched lookup (`lib/queries/wordpress-source.ts`, max 3 queries per page, explicit `user_id` + RLS). The "Pins → WordPress" badge, pins, articles and CSV exporter are untouched; no migration. TypeScript, ESLint (touched files), new spec 15/15, full renderer 688/689 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), build and `git diff --check` pass. See CHANGELOG.md "Pinterest History — source WordPress article badge".

**[Completed (`3873570`)]** TASK-044 phase 2 (Social Content Studio — Pinterest page pre-filled from a WordPress article) is implemented and committed. "Generate Pinterest content" on `/wordpress/[id]` opens `/pinterest/create?source=wordpress&articleId=<id>`: the existing Pinterest form pre-filled from the article (project fixed, language selectable, 5 Pins by default up to the existing max 30, real boards only filtered by Content Stream, board name suggested but never created, every existing generation mode / option), no AI call before "Generate Pins". `POST /api/pinterest/generate` gains optional `wordpressArticleId` (ownership, completion, same project; article in the existing `analysisContext`; URLs rejected / stripped; distinct angles below 5; no board creation; source id saved best-effort). Pins are saved in `generations` / `pins` and shown as cards (copy, edit via new `PATCH /api/pinterest/pins/[id]`, single regeneration via new `POST /api/pinterest/pins/[id]/regenerate`, image per Pin, "Generate all images" with confirmation). **No destination URL** anywhere; CSV exporter unchanged. **Migration 040 (`generations.source_wordpress_generation_id`) is applied (verified 2026-10-11)**; generation also worked before it. Phase 1 endpoint removed. TypeScript, ESLint (touched files), the rewritten offline spec (45/45), full renderer 673/674 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass; browser specs skipped (no session). No real AI call made. See CHANGELOG.md "TASK-044, 2026-09-27" phase 2.

**[Completed (`15f9733`)]** TASK-FIX-057 (WordPress SEO — featured image alt text + verified outbound links) is implemented, committed and pushed. **Outbound links — root cause:** `addExternalLink()` rejected real sources and had no fallback: bare Node `fetch` (no User-Agent) → 403 on CDN/WAF-protected sites; anchor required character-for-character; one search whose model-typed URL was never checked against the search's real results; manual URL / research-note URLs / URL-method source never used as candidates; fenced JSON broke `JSON.parse`. No HTML transformation removed links and all three generators call the step. **Fix:** priority existing provided link → manual URLs → research notes / source URL → web search → one fallback search; internal / image / tracking URLs refused; real GET check; URL must be among the search's `url_citation` results; tolerant anchor then relevant phrase; no source → article unchanged. Quality Gate `outbound_link` (warning + fix, internal links not counted, never blocking). **Alt text:** `alt_text` on every `/wp/v2/media` upload (featured = H1 + keyword once, internal = stored alt text), follow-up update if ignored, warning if not saved; no AI call, stored article unchanged. No migration. TypeScript, ESLint (touched files), the new offline spec (22/22), WordPress specs, full renderer 651/652 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure), production build and `git diff --check` pass. **Not checked live** (no real generation / WordPress publish run): founder to generate one article per method and publish a draft, then check the link, the Quality report and Rank Math. See CHANGELOG.md "TASK-FIX-057".

**[Completed (`1f341b9`)]** TASK-FIX-056 (WordPress `/wordpress/blog-post` — "Invalid input: expected string, received array" on every keyword generation) is implemented, committed and pushed. **Root cause:** `manualExternalUrls` — the form validated with `generateArticleSchema`, whose field transforms the comma-separated string into a `string[]`, then sent `parsed.data`; the route re-parsed that array with the same string-only schema. Broken since TASK-FIX-037 for every keyword-method submit, even with the field empty (`[]`). **Fix:** the field accepts a string or a `string[]` (`normalizeManualExternalUrls()`, same trimmed list, same 10 URL / 500 char / valid URL rules), so the schema is idempotent; the stored value (`manual_external_urls`, comma-joined) and the prompt are unchanged. The routes `generate` and `generate-from-url` now return a readable message for the first invalid field (`formatArticleValidationError()`, `lib/wordpress/article-form-validation.ts`) instead of the raw Zod text. **Required fields:** `*` + screen-reader "(required)" + `aria-required` on Project, Language, Primary keyword (renamed from "Keyword"), URL / Pasted Text and the confirmation checkbox; legend "Fields marked * are required."; `noValidate` form, inline error under each invalid field, no request sent, first invalid field focused (Advanced Options opens when needed), errors kept until fixed. Article Size, Research Notes and the other options stay optional (making them required would change what the product accepts — founder decision). **"Let AI complete missing fields" is not implemented** — see the Backlog entry. No migration, prompt, model, Pins-method or credit change. TypeScript, ESLint (touched files), the new offline spec (29/29), the full renderer suite 629/630 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure) and the production build pass. **The real controlled generation was not run** (no authenticated session in the agent's environment) — founder to run one generation from `/wordpress/blog-post` and check outline, article, FAQ, Quality Gate and the review page. See CHANGELOG.md "TASK-FIX-056".

**[Completed (`d364efa`)]** TASK-044 phase 1 (Social Content Studio — Pinterest from a WordPress article) is implemented, committed and pushed. On `/wordpress/[id]` (completed articles only) a "Social Content Studio" section lists six platforms from the central config `lib/social/platforms.ts`: **Pinterest `available`** — "Generate Pinterest content" calls the new `POST /api/wordpress/[id]/social` (`{ platform: "pinterest" }`), which checks auth, UUID, article + project ownership and completion, then rate limit `wordpress/social` + trial cap, and runs the existing Pinterest generator unchanged (`buildPinterestPinsPrompt` pinterest-pins-v10, 5 Pins, photo-only, plan parser + strategy safeguards with the article as evidence) with the article (H1, content excerpt, resolved keyword, meta title/description, SEO keywords, language, featured image, Brand Profile) in its `analysisContext`; result shown with loading / error states and per-Pin Copy. **Facebook `coming_soon`; Instagram, Reels, TikTok, Medium `planned`** — disabled, no handler, accessible message; no API/AI call, no DB write. Content only: no persistence, no Pinterest publication, article never modified; no migration, no credits, no history, no other platform generator. TypeScript, ESLint (touched files), the new offline spec (23/23), the full renderer suite 600/601 (same pre-existing, unrelated `pinterest-text-importance-none.spec.ts` failure) and the production build pass; the gated browser spec needs `PLAYWRIGHT_STORAGE_STATE` + `PLAYWRIGHT_WP_ARTICLE_ID`. No real AI call made. See CHANGELOG.md "TASK-044".

**[Completed (`5fb360b`, migration 039 applied)]** TASK-FIX-055 (WordPress — structured FAQ + FAQPage schema: the FAQ items rendered into `content` at generation time are also saved on the new `wordpress_articles.faq` jsonb column — same validated array, same step, best-effort write after the insert; `[]` when no FAQ was rendered, NULL for older articles, which fall back to a read-only parse of their H3 FAQ section, never written back. On publish, OmniFlow adds exactly one FAQPage `<script type="application/ld+json">` after the body (after internal links), built server-side from the saved Q/A only, as escaped plain text with no URL but `@context`; none when `include_faq` is false, the FAQ is empty/invalid/absent, the HTML already has a Rank Math/Yoast FAQ block or FAQPage, or the Q/A are not visible in the content. Rank Math only outputs FAQPage for its own FAQ block / hand-added schema, which OmniFlow never sends. If WordPress strips the script (kses) the post is re-sent without it + warning, so the JSON never becomes visible text. New `faqSchema` field in the publish response. Visible FAQ, Copy Markdown / Copy HTML, Quality Gate, internal links, tags, focus keyword and slug unchanged; no prompt, model or generation change; no AI call) is implemented and committed. Migration **039** (`039_add_wordpress_article_faq.sql`) had to be applied by hand in the Supabase SQL Editor (applied — verified 2026-10-11) — until then only the column write is lost (logged), generation and publish keep working. TypeScript, ESLint (touched files), the new offline spec (23/23), the WordPress suites (195/195) and the production build pass; full renderer 577/578 with the same pre-existing, unrelated Pinterest failure. Not yet checked on the real WordPress site (script kept by kses, Rich Results test). See CHANGELOG.md "TASK-FIX-055".

**[Completed (`207b2bb`, migration 038 applied)]** TASK-FIX-054 (Publishing coverage — manual external activity blocked, even on today's cell). **Root cause:** migration 038 was not applied to the Supabase database (`column content_stream_publishing_activity.status does not exist`, checked read-only on 2026-09-26). Every `PUT` writes `status`, so every save — today included — failed with a generic `500 server_error` ("Failed to save publishing activity"), and the dashboard read of manual activity failed silently (empty grid markers). **Fix:** apply `supabase/migrations/038_add_publishing_activity_status.sql` by hand in the Supabase SQL Editor (not done by the agent: no DDL access). Code: the missing column now returns `503 schema_outdated` with an actionable message shown in the modal (network errors too, no stuck "Saving..."); "today" of the coverage grid, the This week plan, the activity read cutoff and the API's future-day rule are the **Europe/Madrid** calendar day (`PROJECT_TIME_ZONE`, `toDayKeyInTimeZone`), compared as `YYYY-MM-DD` strings, never against a UTC `toISOString()` day; date validation is zone-independent. Any real date is accepted (past / today = `published`, future = `expected` only); ownership, RLS, stream and date checks unchanged; edit / delete on every date. Pins bucketing (`pins.publish_date`) is unchanged. New offline spec `tests/renderer/publishing-activity-madrid.spec.ts` (17 cases, also under `TZ=UTC`); TypeScript and ESLint (touched files) pass; full renderer 554/555 with one pre-existing unrelated failure (`pinterest-text-importance-none.spec.ts`, `pin-form.tsx` untouched). Live check after applying 038 still to do.

**[Completed (`f5f3d7c`)]** TASK-FIX-053 (Publishing coverage — expected external activity on future days: every coverage cell is clickable; a future day saves an `expected` entry — "Expected externally", hollow dashed marker, never shown or counted as published — that only improves that day's coverage forecast; once the day has come it can be confirmed as `published`, kept expected, edited or deleted; confirmed and expected counters are shown apart ("Confirmed externally" / "Expected externally")) is implemented, committed and pushed. Migration **038** adds `content_stream_publishing_activity.status` (`published` default / `expected`, CHECK) — **it had to be applied by hand in the Supabase SQL Editor (applied — verified 2026-10-11)**; until then the dashboard reads no manual activity and saves fail. RLS, grants and the unique stream/day key are unchanged; 035 and every other migration are untouched. New `DELETE /api/content-streams/[id]/publishing-activity?activityDate=`; `PUT` takes an optional `status` (future = expected, `published` refused on a future day). No `pins` change, no Pinterest call. TypeScript, ESLint (touched files), the new offline spec (26/26), related suites and the production build pass; full renderer 537/538 with the same pre-existing, unrelated Pinterest failure. `tests/renderer/wordpress-quality-report.spec.ts` no longer requires 037 to be the last migration. Live RLS and the real browser click (gated case) are not yet checked. See CHANGELOG.md "TASK-FIX-053".

**[Completed (`51a6d4e`)]** TASK-FIX-052 (WordPress export — internal links in Copy Markdown / Copy HTML: "Include internal links" option, on by default when a WordPress site is connected; on click, the new read-only `POST /api/wordpress/[id]/export` applies the TASK-FIX-051 selection to the HTML or Markdown export — `<a href>` or `[anchor](url)` links, never HTML in Markdown, tags looked up but never created — and the client copies the result; never computed while rendering `/wordpress/[id]`; stored article never modified; no posts / no relevant post / WordPress error → original export copied with an informative or warning toast) is implemented and committed. The copy buttons are now also shown when a site is connected. No migration, prompt, model, Rank Math, tag, image, Quality Gate, Pinterest or Social Content Studio change; no AI call. TypeScript, ESLint (touched files), the new offline spec (28/28), the WordPress internal-links and publish SEO specs (79/79) and the production build pass; full renderer 511/512 with the same pre-existing, unrelated Pinterest failure. Clipboard behavior in a real browser and a real WordPress site are not yet checked. See CHANGELOG.md "TASK-FIX-052".

**[Completed (`51a6d4e`)]** TASK-FIX-051 (WordPress publish — automatic internal links: before Save as Draft / Publish Now / Schedule, the site's published posts are loaded through `/wp-json/wp/v2/posts` with summary `_fields` only, filtered to same-site canonical links and never the post being updated, scored deterministically on primary keyword, SEO keywords, title and H2/H3 words, categories and tags, and up to 3 / 5 links are inserted in body paragraphs by a text-node-only HTML tokenizer — never in headings, FAQ, images or existing links; `internalLinks` report in the publish response; never blocking) is implemented and committed. No migration, prompt, model, Rank Math, tag, image, Quality Gate, Pinterest or Social Content Studio change; no AI call. The stored article and the Copy Markdown / Copy HTML exports are unchanged (links only in the content sent to WordPress). TypeScript, ESLint (touched files), the new offline spec (43/43) and the production build pass; full renderer 483/484 with the same pre-existing, unrelated Pinterest failure. Offline tests only — not yet checked against a real WordPress site. See CHANGELOG.md "TASK-FIX-051".

**[Completed (`8e842d6`)]** TASK-FIX-050 (WordPress publish fix after the live test — Rank Math focus keyword resolved per method: user keyword, URL-method resolved keyword, or for Pins the source Pinterest generation keyword instead of the pin-title label; tags from `seo_keywords` + selected Pins' keywords + focus keyword; warnings when no focus keyword or no tag) is implemented, committed and pushed. No migration, prompt, model, image, Quality Gate, Pinterest or Social Content Studio change. TypeScript, ESLint (touched files), the SEO spec (36/36) and the production build pass; full renderer 440/441 with the same pre-existing, unrelated Pinterest failure. Validated by the offline tests and the founder's manual test. La validation d'écriture réelle sur Rank Math et la vérification finale des tags sur le site WordPress n'ont pas été exécutées, afin d'éviter une consommation supplémentaire d'API payante. Les tests offline et les mocks couvrent le comportement attendu. À vérifier ultérieurement si un problème Rank Math ou tags est signalé. See CHANGELOG.md "TASK-FIX-050".

**[Completed (`8e842d6`)]** TASK-FIX-049 (WordPress publish: H1 as post title, explicit `slug`, `meta_description` as `excerpt`, up to 8 tags from `keyword` + `seo_keywords` looked up or created on WordPress, and a non-blocking Rank Math adapter writing meta title / description / focus keyword through the verified `POST /wp-json/rankmath/v1/updateMeta`) is committed together with TASK-FIX-050, which it is the base of. No migration, prompt, model, image, Quality Gate, Pinterest or Social Content Studio change. TypeScript, ESLint (touched files), the new offline spec (22/22) and the production build pass; full renderer 426/427 with the same pre-existing, unrelated Pinterest failure. See the TASK-FIX-050 note on the live Rank Math check. See CHANGELOG.md "TASK-FIX-049".

**[Completed (`eff4662`)]** TASK-FIX-048 (collapsible Quality report on `/wordpress/[id]` — open for warnings/issues/no report, collapsed when all checks passed, state remembered per generation — and an optional single External URL for method A, stored in the existing `manual_external_urls`, linked at most once and only if relevant, allowed by the Quality Gate) is implemented, committed and pushed. Method B, migrations, models, Quality Gate rules, CSV and Pinterest unchanged. TypeScript, ESLint (touched files), the two specs (42/42) and the production build pass; full Playwright 404 passed / 88 skipped (browser, no storage state) / 1 pre-existing Pinterest failure. Manual check of the card toggle recommended. See CHANGELOG.md "TASK-FIX-048".

**[Completed (`eff4662`)]** TASK-FIX-047 (WordPress method A — Pins → article coherence: full Pin context — `overlay_text`, `image_analysis` style summary, board, board section, Content Stream, `link_url` — delimited as data in the outline and article prompts, required outline `promise` passed to the article with coherence rules, Pin `link_url` as the only Pin URL) is implemented, committed and pushed. Method B (`/wordpress`), models, migrations, Quality Gate rules, CSV, Social Content Studio and Pinterest images are unchanged. TypeScript, ESLint (touched files), the new offline spec (18/18), WordPress specs (95/95) and the production build pass; full renderer 392/393 with the same pre-existing, unrelated Pinterest failure. See CHANGELOG.md "TASK-FIX-047".

**[Completed (`46564d5`, migration 037 applied)]** TASK-FIX-046 (WordPress Quality Report V1 on the review page — migration **037** adds nullable `wordpress_generations.quality_report jsonb`, saved best-effort by the three generation routes, read and Zod-validated by `getWordPressArticleByGenerationId()`, shown read-only on `/wordpress/[id]`) is implemented and committed. **Migration 037 is applied (verified 2026-10-11)**; until then generations still complete and the page shows "No quality report". No Quality Gate check/threshold, prompt, model, Pinterest, CSV or Social Content Studio change. TypeScript, ESLint (touched files), the new offline spec (12/12) and the production build pass; full renderer 374/375 with the same pre-existing, unrelated Pinterest failure. See CHANGELOG.md "TASK-FIX-046".

**[Completed (`ca19b2c`)]** TASK-FIX-045 (WordPress Article Quality Gate V1 — 17 deterministic post-generation checks in `lib/wordpress/quality-check.ts`, report logged and returned as `data.quality` by the three generation routes, not persisted, never blocking) is implemented and committed. No prompt, model, Pinterest, CSV, migration or Social Content Studio change. TypeScript, ESLint (touched files), the new offline spec (21/21) and the production build pass; full renderer 362/363 with the same pre-existing, unrelated Pinterest failure as TASK-FIX-044. See CHANGELOG.md "TASK-FIX-045".

**[Completed (`8e254b7`, `e1ee07d`)]** TASK-FIX-044 (WordPress pipeline P0 quality fixes — real keyword/Brand Profile/research context in the article prompt, `generations.keyword` first for Pins, no web-search or invented URL instruction, size- and toggle-aware rules, anti-fabrication and editorial rules, visible FAQ) is implemented, committed and pushed. No model, `.env`, Pinterest image/generator, credit, migration, CSV or Social Content Studio change. TypeScript, ESLint (touched files), WordPress renderer specs (44/44) and the production build pass; full renderer 341/342 with one pre-existing, unrelated Pinterest failure (`pinterest-text-importance-none.spec.ts`, also failing without this change). See CHANGELOG.md "TASK-FIX-044".

**[Completed (`e85ef9f`, v3.0.0)]** TASK-FIX-043 (Content Streams piloting — manual publishing activity + `Planned` stream status) is completed and released as **v3.0.0** (2026-09-26). Migrations **035 `content_stream_publishing_activity`** and **036 (`planned` added to the `content_streams.status` CHECK)** were applied by hand in the Supabase SQL Editor, in that order, and validated with real tests by the founder; 033/034 are untouched. (1) In the dashboard "Publishing coverage" grid, today's cell opens a "Publishing activity" modal (count, "Mark target met" = `target_pins_per_day`, source manual/external, note) saved through `PUT /api/content-streams/[id]/publishing-activity` (auth, Zod, ownership, future dates refused; upsert on `user_id + content_stream_id + activity_date`, RLS `WITH CHECK` on stream ownership). Today's level = Pins planned in OmniFlow + external count; external activity only fills today's gap in the buffer, never future days, and never touches `pins`, the Created / Planned counters or any Pinterest statistic. Interpretation note: the spec's "OmniFlow confirmed count" has no source (OmniFlow never confirms a publication), so today's OmniFlow count is the Pins planned for today. (2) `planned` status: prepared for later, not started — never an active project, never urgent, never recommended/focus, no coverage row, no weekly target; listed in a "Planned" section of the dashboard's Content streams; Planned → Warming / Active allowed. No Pinterest/OAuth call, AI generator, CSV or renderer change; no `pinterest_accounts` table. TypeScript, ESLint (touched files), the new offline spec (29 cases) with the related suites (130/130) and the production build pass; two gated browser cases were added (skip without `PLAYWRIGHT_STORAGE_STATE`). See CHANGELOG.md "TASK-FIX-043".

**[Completed (`a98c34c`, migrations 033 / 034 applied)]** TASK-FIX-042 (Operational Command Center — `/dashboard` rebuilt as a daily Command Center: Today's workspace focus, Content streams table, 14-day Publishing coverage, ranked Recommended next actions, Sunday analytics review routine, This week view) is implemented, committed and pushed (migrations applied). Migrations **033 `tasks`** and **034 `task_occurrences`** (Command Center Phase 2b + minimal 2c, founder-approved 2026-09-25) had to be applied by hand in the SQL Editor (applied — verified 2026-10-11) before priorities / the Sunday review can be saved. Every existing KPI, Weekly Progress metric, Quick Action, Recent Activity and the credits badge is kept; values are real (coverage/missing pins from `pins.publish_date` and content stream targets, local-calendar days) or shown as "Not tracked yet" — `command-center-mock.ts` and the mocked Active Projects are removed. No Pinterest generation, provider, CSV, renderer or generation-route change; no `pinterest_accounts` table. TypeScript, ESLint (touched files), 55 new/updated offline tests and the production build pass. See docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md §15 and CHANGELOG.md "TASK-FIX-042".

**[Completed (`e2033c9`, migration 032 applied)]** TASK-FIX-041 (Pinterest Board Section) is implemented, committed and pushed (migrations applied): an optional `Board section (optional)` text field in `/pinterest`, placed immediately after Board, empty by default, requiring Board to be filled (`Select a board before entering a board section.` otherwise). Migration 032 adds nullable `pins.board_section text` (additive only, no backfill, no DB CHECK — validated at the Zod layer, same convention as migrations 018/025/026/027). `boardSection` is trimmed, max 100 chars, empty string becomes `null`, rejects `/` (Pinterest's own Board/Section separator), `\`, line breaks and control characters. The generate route persists the same `boardSection` on every pin of the batch, same convention as `board` (never AI-suggested per pin, never touching the real Board name). CSV export (`lib/csv/pinterest.ts`) writes `Board/Section` (or `Board` alone) into the existing `Pinterest board` column — never a separate `Board_Section` column. No Board/Section is created in Supabase or sent to Pinterest by OmniFlow — Pinterest creates it at CSV import time. TypeScript, ESLint, the offline renderer suite (216/216) and the production build pass. See CHANGELOG.md "Add: optional Board Section for Pinterest CSV export". 2026-09-23 continuation: the board_section value is now surfaced (display-only) in the Pin table's board badge (`Board / Section`) and as filter chips (All / each section / No section) above the pin grid on a Board's detail page (`components/boards/board-pin-grid.tsx`) — no new query, no edit capability (see TASK-043 for that). See CHANGELOG.md "Add: Board Section display in the Pin table and Board detail page".

**[Completed (`84c9283`)]** TASK-041 Phase 2 (Pinterest AI Integrated — generation modes in `/pinterest`) is implemented, validated, committed and pushed: `AI Integrated` (default, recommended), `Photo Only` and `Legacy Composite` (unchanged SVG/Sharp renderer, kept for compatibility and history). The model is never user-selectable — it stays server-owned via `AI_IMAGE_PROVIDER` / `AI_IMAGE_MODEL` / `AI_IMAGE_MODEL_TEXT`. No route, table, migration, provider or dependency was added; the resolved contract lives in `pins.image_analysis._pinterestAiIntegrated`. The 2026-09-21 continuation clarified mode labels in Pin details/review and restricted layout diagnostics to legacy Pins. TypeScript, ESLint, the offline renderer suite (178/178) and the production build pass; no paid image call was made. Correction 2026-09-21: `AI Integrated` no longer accepts a reference image (it was never sent to the image model, only analyzed by Vision) — the form shows a "coming soon" note and the server rejects it before Vision; `Photo Only` stays reference-free; `Legacy Composite` keeps the TASK-013 mechanism. TASK-042 remains the full implementation. See `docs/tasks/TASK-041-PINTEREST-AI-INTEGRATED-PHASE-2.md`.

**[Completed (`84c9283`)]** TASK-041 (Pinterest AI Integrated — Phases 1/1.1/1.2 model benchmark, safe preflight and limited real run) is implemented, committed and pushed. Phase 1.2 completed the explicitly authorized 8-call benchmark: two fixtures × four exact models, 8/8 images generated, zero references, zero retries, provider-returned total cost $0.5239775, with originals/metadata/summary and a human-review HTML comparison stored under the Git-ignored `.benchmark-output/`. It does not change `/pinterest`, production routes, database, credits, or the SVG/Sharp legacy renderer. See `docs/tasks/TASK-041-PINTEREST-AI-INTEGRATED-PHASE-1.md`. Do not run another `--execute` without new explicit user authorization .

**[Completed (`7cb52b7`)]** TASK-FIX-040 (WordPress Generator reorg + visual finish + surface hierarchy pass — `/wordpress/blog-post`, a first targeted UX/UI pass, not part of the Command Center Phase 2 phase numbering below) is implemented, committed and pushed: Project Context / Article Source / Article Settings / Advanced Options (collapsed by default) / Generation Summary, each now a real card (`rounded-2xl border border-border bg-card shadow-sm`) with a numbered step, a violet-tinted icon and header, a visible title and description, sitting inside a `bg-muted/60` workspace panel — replacing both the previous always-visible layout and the single giant `bg-card` wrapper that made every section blend together. No field removed, no default value, validation rule, Zod schema, API payload, prompt, rate limit, generation, saving, or publishing change. The WordPress connection status and any Content Stream(s) matching the selected category are surfaced read-only (informational only, derived from the existing `content_streams.wordpress_category_id` column — no new relation, no article↔Content Stream link created). TypeScript, ESLint, the offline test suite (138/138), and the production build all pass; the gated browser tests (10) correctly skip without `PLAYWRIGHT_STORAGE_STATE` (not bypassed). See docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md §14d for the cross-reference note (this is a separate task, not a Phase 2 sub-phase — "Phase 2b" already names something else there: persistent manual tasks).

**[Completed (`c0a99e0`, `ebab582`, `b7da2b9`; migrations 030 / 031 applied)]** TASK-FIX-039 (Command Center Phase 2) — design doc's 8 open decisions are resolved (founder, 2026-09-16). **Phase 2a** (migration 030: `content_streams` + `content_stream_boards`, RLS hardened via migration 031 — confirmed applied live) and **Phase 2a.1** (a small Content Streams management UI inside each project's own page: create/edit/archive, `app/api/content-streams/*` routes, the "one board per active stream" rule enforced both client- and server-side) are implemented. No `tasks`/`task_occurrences`/`pinterest_accounts` table, no automatic recommendation, no Next Best Action, no Pinterest/WordPress logic change — Phases 2b–2e remain design-only. TypeScript, ESLint, the offline test suite (129/129), and the production build all pass; the new gated browser tests for the Phase 2a.1 UI correctly skip without `PLAYWRIGHT_STORAGE_STATE` (not bypassed). See docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md (§14/§14a/§14b/§14c) for the full record.

**[Completed (`67633a1`, `b56489b`)]** TASK-FIX-038 (Command Center MVP, now including Phase 1.1 — UI Consolidation and a Phase 1.1 Hotfix: real KPI links to /history, /wordpress/history and /projects; a fixed always-false condition that hid the "Add priority" button; "Next action" restructured into an always-visible two-line block; and the fabricated "POD" Active Project card removed) is implemented, committed and pushed (validation closed by the 2026-10-11 audit: in daily use since, extended by later tasks). See docs/tasks/TASK-COMMAND-CENTER-MVP.md and "Completed Tasks" below for full scope.

**[Completed (`0ad998d`, migration 029 applied)]** TASK-FIX-037 (WordPress "Refonte Phase 4" — External Linking block, manual URLs only: no automatic Firecrawl search yet, see Backlog note below) is implemented, committed and pushed (validation closed by the 2026-10-11 audit: in daily use since, extended by later tasks). See "Completed Tasks" below for full scope.

**[Completed (`1b2ac56`)]** TASK-FIX-036 (WordPress "Refonte Phase 3" — SEO Keywords block: tag input + "Générer avec l'IA" suggestion on "1-Click Blog Post") is implemented, committed and pushed (validation closed by the 2026-10-11 audit: in daily use since, extended by later tasks). See "Completed Tasks" below for full scope; see DECISIONS.md 2026-09-13 (5) for the storage/tag-input/framing rationale.

**[Completed (`044fa03`)]** Phase 9 (Pinterest Creative Diagnostics & Batch Review) is implemented, committed and pushed. It adds compact creative indicators, local filters, a 5/10-Pin review dialog, descriptive batch diversity diagnostics and a direct hand-off to the existing Change layout flow. Quality metadata is carried in the existing `image_analysis` JSON text value; no schema, provider, credit, Vision API or marketing-scoring change is included.

**[Completed (`3cb58e4`)]** TASK-FIX-035 (WordPress "Refonte Phase 2" — Structure block: Introductory Hook Brief + 9 three-state toggles on "1-Click Blog Post") is implemented, committed and pushed (validation closed by the 2026-10-11 audit: in daily use since, extended by later tasks). See "Completed Tasks" below for full scope; see DECISIONS.md 2026-09-13 (3)/(4) for the schema-convention and absence-guarantee rationale.

TASK-FIX-034 (WordPress "Refonte Phase 1" — homepage grid of generator cards + Core Settings block on "1-Click Blog Post") completed, committed (`dddb124`), and pushed to `main` 2026-09-13. See "Completed Tasks" below for full scope; see DECISIONS.md 2026-09-13 (2) for the route-restructuring rationale.

Phase 8 (Pinterest Live Recomposition Preview) was committed and pushed as `aec597f`.

Implemented scope: read-only in-memory preview route; 300 ms debounce; stale request cancellation; live rendered preview; visible `PASS`/`WARN`/`RECOMPOSE`/`FAIL` feedback and issue reasons; and `Apply` gating to the current valid preview. No DB schema, provider, credit, Strategy Engine or WordPress change is part of Phase 8.

Phase 7 (Pinterest Manual Recomposition) was committed as `eea6bd5`. Its source-companion and additive versioning behavior remain unchanged.

Phase 6 was manually validated and committed as `f3ad8f8`. Its Quality Gate remains unchanged and is reused by Phase 7.

Phase 5 was manually validated and committed as `e49576f`. Its deterministic scoring, batch variation and existing-column persistence remain unchanged.

TASK-FIX-028 / Phase 4 (Pinterest Strategy Engine) completed and committed as `1763a0f`. Its five-angle validation, grounded claims, title diversity, and prompt v9 remain unchanged.

TASK-FIX-030 (Remove silent Gemini fallback on `AI_IMAGE_MODEL_TEXT`) completed 2026-09-12 — see DECISIONS.md and CHANGELOG.md. `resolveImageModel('text-overlay')` now requires `AI_IMAGE_MODEL_TEXT` explicitly and throws if unset/empty; no more hardcoded `google/gemini-3.1-flash-image` fallback. `photo` routing unchanged.

TASK-FIX-027 / Phase 3 (Pinterest Templates v2) completed and manually validated 2026-09-12. Phase 4 must not begin automatically.

Implemented scope: role-aware Headline/CTA variants; `editorial`, `minimal`, `split`, and `magazine` families; eight static SVG assets; controlled Inter typography; Phase 2 contrast/safe-area reuse; deterministic visual contact sheet; and five new renderer tests (27/27 total). No Strategy Engine, angle scoring, template auto-selector, provider, route contract, schema, credits, storage, history, CSV, or old-image mutation.

TASK-FIX-026 / Phase 2 (Pinterest Local Contrast + Simple Safe Areas) completed, manually validated, committed, and pushed 2026-09-12 as `9b5f98e`. Its history remains unchanged.

Implemented scope: Sharp-only local luminance/contrast/variance/edge-density analysis; 5% horizontal and 4% vertical safe areas; top/bottom headline candidates with the lower candidate reserved above the fixed CTA; automatic `#FFFFFF`/`#141414`; bounded local overlay only when both raw candidates miss 4.5:1; explicit neutral `clean-band` and `BannerCompositionError` fallbacks; eight controlled fixtures; 22/22 offline renderer tests; visual comparisons; and an isolated +58.5 ms benchmark. No semantic vision, schema, provider, credits, route-contract, storage, history, CSV, or old-image mutation.

TASK-FIX-025 / Phase 1 (Pinterest Rendering Reliability — measured typography, template text boxes, preview fidelity, and offline renderer tests) completed and manually validated 2026-09-12. Phase 2 was subsequently completed and manually validated 2026-09-12.

All tasks through TASK-026 are completed. TASK-023 and TASK-024 also completed out of order (TASK-023 — Firecrawl was set up first, making it the natural next step; TASK-024 completed right after, closing the Research → Analyze → Generate loop). TASK-026 (Navigation Refactor) completed next, ahead of TASK-027, since it only touched the sidebar's data structure with zero route changes. TASK-029 (Rate Limit Bypass Admin Panel) completed 2026-07-14. TASK-027 (Multi-Generator Architecture) DEFERRED 2026-07-15 — see DECISIONS.md — TASK-028 built directly on top of the existing generic pieces instead. TASK-028 Option 1 (Keyword → SEO Article) completed 2026-07-15; Option 3 completed later as TASK-037 (2026-08-12); Option 2 remains PLANNED. TASK-030 (Admin Dashboard) added to roadmap as PLANNED. TASK-031 (Dashboard Multi-Platform Restructure) completed 2026-07-20. TASK-032 (WordPress Categories) completed 2026-07-26. TASK-033 (Projects: truncation fix, Niche, Default Language) completed 2026-07-26. TASK-034 (Niche Visual Conventions + Text Overlay Routing) completed 2026-07-27. TASK-035 (WordPress REST API Publishing) completed 2026-07-28. TASK-FIX-006 (Import WordPress categories instead of requiring a manual one first) completed 2026-08-02. TASK-FIX-007 (WordPress send status clarity + post-hoc category assignment) completed 2026-08-02. TASK-FIX-008 (Remove duplicate H1 on WordPress-published articles) completed 2026-08-02. TASK-FIX-009 (Remove the 3-internal-image cap on the pins→article flow) completed 2026-08-02. TASK-FIX-010 (Scope the WordPress History Category filter to the selected Project) completed 2026-08-02. TASK-FIX-011 (Fix Project/Language overlap on the WordPress Generate form) completed 2026-08-02. TASK-036 (Project Detail Page + clickable Project cards + expandable Brand Profile) completed 2026-08-02. TASK-013 (Image Analysis — reference image style extraction) completed 2026-08-02, out of DEFERRED. TASK-037 (WordPress Generator Option 3: External Source → Original SEO Article — link or pasted text used as research context only, never rewritten/paraphrased closely) completed 2026-08-12, reframed from its original "rewrite a blog post" description before implementation (see DECISIONS.md). TASK-FIX-012 (User avatar dropdown menu — Settings link, Credits display, Sign Out) completed 2026-08-28. TASK-FIX-013 (Collapsible Pinterest/WordPress sidebar groups) completed 2026-08-28. TASK-FIX-014 ("Save the Pin" banner on every generated pin image) completed 2026-08-28. TASK-FIX-015 (Lifetime trial usage cap per account) completed 2026-08-28. TASK-FIX-016 (Dark mode — ThemeProvider wiring, theme-aware toasts, Light/Dark/System toggle in the user menu) completed 2026-08-29. TASK-FIX-017 (Pinterest ICPC framework for title/description, pinterest-pins-v5 → v6) completed 2026-09-02, validated with a real gpt-5-mini generation (10/10 pins, no spoiler, 5 angles represented) — see Completed Tasks. TASK-FIX-018 (per-image AI model traceability, pin_images.image_model) completed 2026-09-02. TASK-FIX-019 (deterministic code-composited "Save the Pin" CTA banner via sharp, replacing the AI-prompt version measured at 1/10 success) completed 2026-09-02 — see Completed Tasks. TASK-FIX-020 (guardrail against illegible incidental text on decor props — notebooks, books, labels — pinterest-pins-v7) completed 2026-09-02. TASK-FIX-021 (automatic accent-color extraction + deterministic top title banner, generalizing the CTA compositing) completed 2026-09-02 — see Completed Tasks. TASK-FIX-022 (fixed two root-cause bugs in extractAccentColor(): near-black saturation artifact winning over representative colors, and resize-blur erasing small saturated regions) completed 2026-09-02 — see Completed Tasks. TASK-FIX-023 (banner height tightened to actual text size + top banner margin reduced to near-zero, fixing subject overlap) completed 2026-09-02 — see Completed Tasks. TASK-FIX-024 (multi-template banner compositing — static SVG shapes, AI-chosen per banner, clamped server-side by niche) implemented 2026-09-12, not yet validated on a real batch by the user — see Completed Tasks.

---

# NICHE PRIORITIES

* Current priority niches: **Crochet, Clay (Clay Crafts & DIY), Home Decor (Home Organization & Decor), Recipes (Food & Recipes)**. Future niches: TBD.
* Every new feature is tested first on these four niches.
* Architecture: **Shared Core + Niche-Specific Configuration** (`lib/niche/`, DECISIONS.md 2026-09-28). A future niche is added as one profile entry — no major refactor, no separate project per niche; a niche stays a reusable context.
* Existing projects and data stay compatible: `projects.niche` remains free text (never an enum), unknown niches use the generic profile, projects without a niche keep their prompts unchanged.
* Phase 2 (TASK-045, implemented): per-project niche settings for seven fields in `projects.niche_settings` (migration 041), pre-filled Recommended / Custom / Disabled editor on the project page, new sub-niche = new Content Stream.

---

# PRODUCT VISION

OmniFlow is an intelligent content workspace.

The product flow for every platform:

```txt
Research → Analyze → Generate → Review → Images → Schedule → Export
```

Pinterest is the first module implementing the complete flow.

WordPress will reuse the entire architecture afterwards.

---

# ROADMAP

Ordered by strategic priority and phased delivery.

## [TASK-018] Security Hardening

TASK-018 completed — see Completed Tasks below.

---

## FASE 1 — Pinterest Professional Workflow

TASK-022 completed — see Completed Tasks below.

---

## FASE 2 — Intelligent Content Research

TASK-023 completed — see Completed Tasks below.

TASK-024 completed — see Completed Tasks below.

---

TASK-025 completed — see Completed Tasks below.

---

## FASE 3 — Platform Architecture

TASK-026 completed — see Completed Tasks below.

---

### [TASK-027] Multi-Generator Architecture

#### Status: OBSOLETE (deferred 2026-07-15; closed by the 2026-10-11 audit — superseded by the shared `lib/social/` and `lib/niche/` configuration)

#### Goal

Crear una arquitectura reutilizable para futuros generadores.

#### Note

Decisión 2026-07-15 (ver DECISIONS.md): no se trata como tarea separada antes de WordPress. Se pasa directamente a TASK-028, reutilizando pragmáticamente la infraestructura ya genérica (Brand Profile, Content Analyzer, Navigation, Editorial Workflow) y aceptando duplicación razonable en la parte específica del generador. Se reconsiderará una vez WordPress esté construido, cuando los patrones comunes reales entre Pinterest y WordPress sean visibles en el código.

#### Reuses

```txt
Brand Profile (TASK-022)
Content Analyzer (TASK-024)
Navigation (TASK-026)
Editorial Workflow (TASK-020)
```

#### Success Criteria

Un nuevo generador puede añadirse reutilizando Brand Profile, Content Analyzer, Navigation y Editorial Workflow.

---

## FASE 4 — WordPress

### [TASK-028] WordPress Generator

#### Status: Options 1 and 4 completed (2026-07-15, 2026-07-17) — Option 3 completed as TASK-037 (2026-08-12) — Option 2 PLANNED

#### Note

No depende de TASK-027 (decisión 2026-07-15, ver DECISIONS.md) — reutiliza directamente Brand Profile y Navigation, con duplicación razonable en la parte específica del generador (prompts, tablas, ruta API). Content Analyzer y Editorial Workflow (selección) siguen siendo reutilizables mais no están conectados por Option 1 (generación por keyword directo, sin pasar por Research/Analyze). Option 4 sí conecta Editorial Workflow selection (TASK-020).

2026-07-18: fix de fiabilidad (Options 1 y 4) — `title`/`metaTitle`/`slug`/`metaDescription` del outline se truncan de forma determinista a un límite de palabra completa antes de la validación Zod, en vez de dejar que el modelo cuente caracteres. Eliminó el falso "AI returned an invalid outline format" que aparecía cuando el modelo superaba el límite (visto en alemán, no específico a ese idioma). Ver DECISIONS.md 2026-07-18.

#### Option 1 — Keyword → SEO Article (DONE)

```txt
Input: Keyword, Project, Language
Generation: outline (Zod-validated) → full article from outline (Zod-validated) → 1 featured image + 2-3 internal images (role IMAGE)
Content stored as Markdown (source of truth), {{IMAGE_N}} markers resolved to real URLs before storage
Export: Copy Markdown, Copy HTML (via `marked`), Download .md — no direct WordPress REST API publishing
```

Text role centralized to `FAST` in `lib/wordpress/generate-article.ts` (`TEXT_ROLE` constant) — single place to switch to `SMART` if quality requires it.

#### Option 2 — Image → SEO Article (PLANNED, not implemented)

```txt
Input: reference image instead of / alongside a keyword
Depends on: TASK-013 (Image Analysis) — VISION role wiring
```

#### Option 3 / TASK-037 — External Source → Original SEO Article (DONE 2026-08-12)

Tracked as its own numbered task, TASK-037, same convention as TASK-032/TASK-035/TASK-036 (WordPress-related work that gets its own entry in Completed Tasks rather than staying folded only into this Option list) — full write-up under "[TASK-037]" in Completed Tasks below.

```txt
Input: an external source (a URL to scrape, or text pasted directly) used ONLY as
research context — the topics, angles, and key points it covers, never as text to
rewrite, optimize, or paraphrase closely. The generated article must be structurally
and formally independent of the source (its own outline, its own wording, its own
structure) — same guarantee as Option 1/4, just seeded by external research instead
of a bare keyword or selected pins.
Reframed 2026-08-12 (see DECISIONS.md) from the original "rewrite or SEO-optimize
the blog post" framing — that framing risked unauthorized reproduction of the
source and a near-duplicate-content SEO penalty. Same rationale as the Image
Analysis anti-copyright guardrail (TASK-013, DECISIONS.md 2026-08-02 (4)).
Could reuse Research (TASK-023) source_type: 'blog'/'website' fetching (the same
Firecrawl scrape provider), but not the Content Analyzer (TASK-024) — that
analyzer's output (theme/audience/tone/category/summary) is a voice-alignment
classifier, not a topics/angles extractor, and carries no anti-reproduction
instruction. A dedicated summary prompt is used instead.
```

#### Option 4 — Selected Pins → Unified Article (DONE 2026-07-17)

```txt
Input: 1+ Pinterest pins selected from an Editorial Workflow generation (Pinterest module), via SelectionActionBar → "Generate WordPress Article"
Project and Language are derived server-side from the selected pins (their shared generation → project_id, and pins.language) — no manual Project/Language selectors in this mode. All selected pins must belong to the same generation, or the request is rejected (400).
Generation: outline synthesized from the pins' combined theme (lib/ai/prompts/wordpress-from-pins-prompt.ts) — one cohesive article, not a concatenation — then the full article is written from that outline using the exact same 10-block article prompt as Option 1 (lib/ai/prompts/wordpress-article-prompt.ts), unchanged.
Featured image: newly generated via generateImage() (role IMAGE), from a prompt describing the article's unified theme — never a reused pin image.
Internal images (up to 3): the active pin_images image of up to 3 of the selected pins, copied by URL as-is — no generateImage() call, no re-upload. See DECISIONS.md 2026-07-17 for why this split (fresh featured image, reused internal images).
addExternalLink() runs the same as Option 1: best-effort single external link, inserted after the article is written and before image marker resolution.
< 3 pins selected: allowed, but the UI warns before navigating ("may lack enough source material") and the API logs a warning; not a hard block.
source_type: 'pins', source_pin_ids: uuid[] on wordpress_generations records provenance.
Route: POST /api/wordpress/generate-from-pins (separate from Option 1's /api/wordpress/generate — different input shape, ownership check is pins-based instead of project-based).
```

#### Reuses (Option 1)

```txt
Brand Profile (TASK-022) — buildBrandProfileContext(), unchanged
Navigation (TASK-026) — sidebar entry unhidden
AI Engine (generateText, generateImage) — unchanged, no new provider code
Historial independiente — wordpress_generations / wordpress_articles / wordpress_article_images (migration 012), separate from generations/pins
```

Not yet wired into Option 1: Content Analyzer (TASK-024) — the keyword-only flow doesn't go through Research/Analyze. Editorial Workflow selection (TASK-020) is now wired, but only by Option 4.

#### Success Criteria

Usuario puede generar un artículo SEO completo desde un keyword, con imagen destacada e imágenes internas, y exportarlo en Markdown o HTML. (Cumplido por Option 1.) Usuario puede seleccionar pins de Pinterest y generar un artículo SEO unificado, con imagen destacada nueva e imágenes internas reutilizadas de los pins. (Cumplido por Option 4.) Options 2 y 3 quedan PLANNED.

#### [TASK-FIX-034] WordPress Homepage + Core Settings (Refonte Phase 1)

##### Status: Completed, committed (`dddb124`) and pushed to `main` 2026-09-13

Nueva página de inicio en `/wordpress` (grid de 4 cards de generadores — solo "1-Click Blog Post" activo, "Bulk Article Generation"/"Super Page"/"Rewriter Tool" deshabilitados, mismo tratamiento visual que las entradas Facebook/LinkedIn/Medium del sidebar). El formulario Option 1/Option 3 existente se movió sin cambios a `/wordpress/blog-post` (ver DECISIONS.md 2026-09-13 (2)). Option 1 gana un bloque "Core Settings" opcional: Article Type, Article Size, Tone of Voice, Point of View, Target Country — los cinco por defecto en "None", reproduciendo exactamente el comportamiento previo cuando no se tocan. Migration 026 añade las 5 columnas nullable a `wordpress_generations`. Sin cambios en Option 3, Option 4, TASK-035 (publishing), ni en el rol IMAGE.

#### [TASK-FIX-035] WordPress Structure Block (Refonte Phase 2)

##### Status: Completed (committed and pushed 2026-09-13; manual validation closed by the 2026-10-11 audit — in daily use since)

Segundo bloque opcional en "1-Click Blog Post" (modo Keyword únicamente), debajo de Core Settings: un Introductory Hook Brief (textarea + 5 presets) y 9 toggles de 3 estados (Conclusion, Tables, H3, Lists, Italics, Quotes, Key Takeaways, FAQ, Bold), todos por defecto en "Non défini" — comportamiento previo inalterado si no se tocan. Migration 027 añade `hook_brief` (text) + 9 columnas booleanas `include_*` a `wordpress_generations`, misma convención de columnas planas que Phase 1 (ver DECISIONS.md 2026-09-13 (3) para la comparación con `settings jsonb` consolidado). Key Takeaways/FAQ="Non" es una garantía dura vía schema Zod (array forzado a longitud 0); Bold/Italics/Quotes/H3/Lists="Non" son prohibiciones explícitas a nivel de prompt, no un sanitizer determinista de código (ver DECISIONS.md 2026-09-13 (4)). Sin cambios en Option 3, Option 4, TASK-035 (publishing), ni en el rol IMAGE.

#### [TASK-FIX-036] WordPress SEO Keywords Block (Refonte Phase 3)

##### Status: Completed (committed and pushed 2026-09-13; manual validation closed by the 2026-10-11 audit — in daily use since)

Tercer bloque opcional en "1-Click Blog Post" (modo Keyword únicamente), debajo de Structure: un tag input "Keywords to include in the text" (hasta 15 mots-clés, 60 caracteres cada uno — ningún componente tag/chip reutilizable existía en el proyecto, ver DECISIONS.md 2026-09-13 (5)) y un botón "Générer avec l'IA" que sugiere mots-clés vía `POST /api/wordpress/suggest-keywords` (rol FAST, presentado honestamente como brainstorm IA, no como un outil NLP/SERP real). Migration 028 añade `seo_keywords` (text nullable, comma-separated, misma convención que `pins.keywords` — no un array Postgres) a `wordpress_generations`. Lista vacía = comportamiento previo inalterado; lista no vacía = instruction en `wordpress-article-prompt.ts` para tisser chaque mot-clé naturellement au moins une fois. Sin cambios en Core Settings, Structure, Option 3, Option 4, TASK-035 (publishing), ni en el rol IMAGE.

##### Manual Validation (closed 2026-10-11 — kept for reference)

Not tested — no Supabase/OpenRouter access in the development environment. Left to the user:

* Générer sans toucher SEO Keywords → résultat identique à avant Phase 3
* Ajouter 3-4 mots-clés manuels → vérifier leur présence dans le texte généré
* Tester le bouton "Générer avec l'IA" → vérifier que les suggestions sont cohérentes avec le Main Keyword

#### [TASK-FIX-037] WordPress External Linking Block — Manual URLs (Refonte Phase 4)

##### Status: Completed (committed and pushed 2026-09-13; manual validation closed by the 2026-10-11 audit — in daily use since)

Cuarto bloque opcional en "1-Click Blog Post" (modo Keyword únicamente), debajo de SEO Keywords: un campo de texto simple "Manual URLs" (comma-separated, validación de formato URL por entrada, hasta 10 URLs). Migration 029 añade `manual_external_urls` (text nullable, comma-separated, misma convención que `seo_keywords`) a `wordpress_generations`. Puramente aditivo: el mecanismo automático existente `addExternalLink()` (`lib/ai/services/external-link.ts`, búsqueda web vía OpenRouter, 0-1 enlace, incondicional en las Options 1/3/4) permanece completamente intocado y sigue ejecutándose exactamente igual, sin ninguna condición ligada a este nuevo campo. Lista vacía = comportamiento previo inalterado (incluido el comportamiento habitual de `addExternalLink()`); lista no vacía = instruction adicional en `wordpress-article-prompt.ts` para insertar cada URL como lien Markdown allí donde sea contextualmente relevante. Sin cambios en Core Settings, Structure, SEO Keywords, Option 3, Option 4, TASK-035 (publishing), ni en el rol IMAGE.

##### Manual Validation (closed 2026-10-11 — kept for reference)

Not tested — no Supabase/OpenRouter access in the development environment. Left to the user:

* Générer sans toucher Manual URLs → résultat identique à avant Phase 4, y compris le comportement habituel d'`addExternalLink()`
* Ajouter 2-3 URLs séparées par virgules → confirmer leur présence en tant que liens dans le texte généré, en plus du lien habituel d'`addExternalLink()`

##### Backlog (no activo)

Future: evaluate exposing AI model choice (Claude/DeepSeek/GPT/...) to users once the SaaS is more mature — currently role-based only (Rule #11, Roles Not Providers). Not an active task; revisit once the product has more traction.

Future: Automatic external linking via Firecrawl `/search` (candidate URLs found from the Main Keyword, not just user-typed ones) — coexistence with the existing `addExternalLink()` (OpenRouter web_search) to be decided when this is actually built, not guessed now. Not an active task.

---

## [TASK-011] Credits System

### Status: PLANNED

### Goal

Implementar lógica de créditos.

### Features

```txt
credit_transactions table (DATABASE.md already defines schema)
Balance check before generation
Credit deduction after generation
Transaction recording
Credits page functional
superadmin bypass
```

### Success Criteria

No permitir generación sin créditos (excepto superadmin).

---

## [TASK-012] Billing & Stripe

### Status: PLANNED

### Depends On

TASK-011 (Credits System)

### Goal

Permitir compra de créditos.

### Features

```txt
subscriptions table (DATABASE.md already defines schema)
Stripe Checkout
Webhook Processing
Credit Refill
Pricing page
```

### Success Criteria

Compra real funcionando.

---

## [TASK-013] Image Analysis

TASK-013 completed — see Completed Tasks below.

---

## [TASK-030] Admin Dashboard (Users & Roles Management)

### Status: PLANNED

### Goal

Extender el panel admin actual (`/admin/bypass`) a un dashboard real de gestión de usuarios y roles.

### Scope

```txt
Consolidar el control de acceso admin sobre profiles.role (user/admin/superadmin,
ya decidido en DECISIONS.md) en lugar del sistema actual ADMIN_EMAIL + rate_limit_bypass
Página /admin/users: listado de usuarios, actividad (generaciones, proyectos),
gestión de roles (otorgar/revocar permisos admin)
Vista de créditos por usuario — depende de TASK-011 (Credits System),
añadir solo una vez completado TASK-011
```

### Depends On

Ninguna dependencia obligatoria para empezar. La vista de créditos por usuario espera a TASK-011 (Credits System).

### Success Criteria

Control de acceso admin basado en `profiles.role`; `/admin/users` permite ver actividad de usuarios y gestionar roles; vista de créditos añadida solo tras TASK-011.

---

## [TASK-042] Pinterest AI Integrated — One Reference Image per Generation

### Status: PLANNED (documented follow-up of TASK-041 Phase 2 — not started, not the active task)

### Goal

Let the user optionally attach a single reference image to an `AI Integrated` Pinterest generation and send it to the server-configured image model as a visual reference (style, composition or subject — never a copy of the image or its text). No reference means the current `AI Integrated` behavior: same prompt, same provider payload, no Vision call, no additional cost.

### Scope

```txt
One reference per generation; AI Integrated only (never Photo Only / Legacy Composite)
Model/provider stay server-owned (AI_IMAGE_PROVIDER / AI_IMAGE_MODEL / AI_IMAGE_MODEL_TEXT) — no public selector
Strict server validation: real file type, size, dimensions, ownership; metadata stripped
No key, durable/signed URL, path or private content in any API response, log or error
Pin detail shows that a reference was used, without exposing its content
No reference library, no shared folder, no migration in the initial task
Legacy renderer (SVG/Sharp) and historical generations untouched
```

### Depends On

TASK-041 Phase 2. Builds on, without replacing, the existing TASK-013 reference upload (Vision style analysis).

### Open Decisions

Storage (temporary vs persistent), retention, weight limit, accepted formats, dimension bounds, behavior when the configured model does not support references, interaction with the existing Vision analysis, and others — see `docs/tasks/TASK-042-PINTEREST-AI-REFERENCE-PER-GENERATION.md`.

### Success Criteria

An AI Integrated generation with one valid reference sends it to the provider and follows its guidance without copying it; without a reference nothing changes; legacy paths and history are unchanged; no sensitive data is exposed; tests, TypeScript, ESLint and build pass; documentation and the in-app Guide are updated. Full detail: `docs/tasks/TASK-042-PINTEREST-AI-REFERENCE-PER-GENERATION.md`.

---

## [TASK-043] Pinterest Board Section — Edit On Existing Pins

### Status: PLANNED (documented follow-up of TASK-FIX-041 — not started, not the active task)

### Goal

Let the user add or change `board_section` on a Pin that already exists (generated before or after TASK-FIX-041), instead of only being able to set it at generation time. Requested 2026-09-23 after TASK-FIX-041 shipped, since old Pins have no way to get a section applied retroactively.

### Scope

```txt
Small inline edit control (input + Save) in the Pin detail view (components/pinterest/pin-detail-dialog.tsx)
New PATCH /api/pinterest/pins/[id] route — updates board_section only, never board
Reuses the exact same boardSection Zod validation as generation (trim, max 100,
forbidden "/", "\", line breaks/control chars, empty string -> null)
Ownership check via the pin's generation_id -> generations.user_id chain
Since pins.board is NOT NULL, every existing pin already has a board — no
"section without board" case to handle for this edit path
board / board_id remain non-editable, unchanged — same as today
CSV export, database schema (beyond the already-shipped board_section column),
image generation, providers and scheduling untouched
```

### Depends On

TASK-FIX-041 (Pinterest Board Section — CHANGELOG.md "Add: optional Board Section for Pinterest CSV export"), which added the `board_section` column and its validation rules.

### Success Criteria

A user can open an existing Pin's detail, add or edit its Board section, and save it; the CSV export immediately reflects `Board/Section` for that Pin; invalid input (forbidden characters, over max length) is rejected with the same message as at generation time; `board`/`board_id` are never modified by this path; tests, TypeScript, ESLint and build pass; `docs/API.md`, `docs/UI_UX.md`, `docs/DATABASE.md` (if needed) and the in-app Guide are updated.

---

## [TASK-044] Social Content Studio from WordPress Article

### Status: PHASES 1-2 COMPLETED (2026-09-27, committed and pushed; extended by TASK-051 on 2026-10-11); Medium shipped (TASK-062-064); Facebook shipped by TASK-068 (2026-10-15, D9 lifted for Facebook Pages only); Instagram / Reels / TikTok PLANNED

Phase 2: the Pinterest card links to `/pinterest/create?source=wordpress&articleId=<id>` (existing `PinForm` + `POST /api/pinterest/generate` with `wordpressArticleId`), Pins saved in `generations` / `pins`, real boards only (no creation), Content Stream filter, result cards with copy / edit (`PATCH /api/pinterest/pins/[id]`) / single-Pin regeneration (`POST /api/pinterest/pins/[id]/regenerate`) / images on demand, migration 040 (`generations.source_wordpress_generation_id`). No destination URL anywhere (D11 decided: the user adds links manually in the CSV). Phase 1 endpoint `POST /api/wordpress/[id]/social` removed. Resolves D5 (storage via the existing Pinterest tables) and D7 (editing) for Pinterest.

Phase 1 platforms (`lib/social/platforms.ts`):

```txt
pinterest   available     text Pins generated from the article (no persistence, no publish)
facebook    coming_soon   displayed, disabled
instagram   planned       displayed, disabled
reels       planned       displayed, disabled
tiktok      planned       displayed, disabled
medium      planned       displayed, disabled
```

Phase 1 resolves D1 (section on `/wordpress/[id]`, no sub-page yet), D3/D4 (text only, featured image reused for display, no `pins` rows), D6 (rate limit + trial cap, no credits), D10 (article language) for Pinterest. Still open for later phases: storage/history (D5, migration), editing (D7), export formats (D8), article URL as Pin destination link (D11), variants (D2), the other platforms' generators.

### Goal

Add a **Generate Social Content** button on the detail page of a generated WordPress article (`/wordpress/[id]`) that turns the article into platform-adapted content — Pinterest, Facebook, Instagram, Instagram Reel, TikTok, Medium, optionally LinkedIn — for review, editing, copy and export. Content only: never automatic publishing, never a modification of the original article.

### Scope

```txt
Entry point: an existing, completed article owned by the caller — nowhere else
Platform multi-select + bounded number of variants
Article title, content, keywords, images and URL pulled server-side
Per-platform format/tone/length; article language
Reel/TikTok v1: hook, short script, scenes, on-screen text, voice-over, caption, hashtags, CTA — no video generation
Review, edit, copy, export; history persisted — in `social_content_generations` (migration 045, created by TASK-063 for Medium, platforms `facebook` / `instagram` / `reels` / `tiktok` already accepted); **migration 046 reserved** for any schema change these phases need
Reuses lib/ai (generateText), rate limit/trial cap, Pinterest content rules and CSV contract
Read-only access to wordpress_articles / wordpress_article_images / wordpress-images
```

### Depends On

TASK-028 (WordPress Generator). Credit consumption depends on TASK-011 (Credits System, PLANNED). AI model choice follows the 2026-09-26 audit (`docs/tasks/AUDIT-WORDPRESS-PIPELINE-AND-MODELS-2026-09-26.md`) — no model change in this task.

### Open Decisions

17 decisions (UI surface, grouped vs per-platform calls, variants, image reuse vs new images, Pinterest image from the article, storage, credits, editing, export formats, later publishing, language, article URL, model per platform, limits/cost, Medium duplicate content, RLS, Reel duration) — see `docs/tasks/TASK-044-SOCIAL-CONTENT-STUDIO-FROM-WORDPRESS-ARTICLE.md`.

### Success Criteria

A completed article shows Generate Social Content; selected platforms produce reviewable, editable, copyable, exportable content in the article's language; nothing is published; the original article and its images are unchanged; history is persisted under RLS; unit, API and Playwright tests pass; TypeScript, ESLint and build pass; DATABASE/API/UI_UX/TESTING/DECISIONS/CHANGELOG docs and the in-app Guide are updated. Full detail: `docs/tasks/TASK-044-SOCIAL-CONTENT-STUDIO-FROM-WORDPRESS-ARTICLE.md`.

---

## [TASK-045] Phase 2 — Per-project niche settings

### Status: COMPLETED (2026-09-28 — offline tests passed, validated by the user; committed and pushed `fceedb0`; migration 041 applied)

### Goal

Let each project customize the niche rules the AI uses for WordPress and Pinterest, on top of the Phase 1 profiles (Shared Core + Niche-Specific Configuration, `lib/niche/`), without turning the project into an AI-profile editor.

### Supported fields (seven, no more)

```txt
tone             shared (WordPress + Pinterest)
audience         shared
keywords         shared (priority keywords & topics)
subNiches        Content Streams — recommended sub-niches can be disabled; new ones = new Content Stream
pinterestAngles  Pinterest only
visualStyle      image prompts (WordPress + Pinterest images)
cta              Pinterest only (the WordPress soft CTA is unchanged)
```

### What ships

* Migration `041_add_project_niche_settings.sql`: nullable `projects.niche_settings jsonb`, no RLS change, no backfill. **Must be applied manually in the Supabase SQL Editor** (applied — verified 2026-10-11). Until then the app works with the recommended values; only "Save niche settings" returns `migration_required` with a clear message.
* Versioned JSON storing only the user's customizations (`lib/niche/settings.ts`, Zod); recommended values stay in the profiles, so profile updates never overwrite custom values.
* Values are **pre-filled** from the niche profile and **customizable**: every value is labeled **Recommended / Custom / Disabled**; disable / enable, "Add custom value" (no links), remove, "Reset field", "Reset to defaults", "Create new Content Stream" (existing dialog).
* **Content Streams serve as sub-niches** (no new table).
* Resolution: safety → explicit options → source facts → project settings → Content Stream → niche → Brand Profile → generic (`resolveNicheContext({ niche, contentStreams, settings })`), in WordPress outline / article (keyword, Pins, URL), Pinterest (normal, from article, Pin regeneration) and image prompts.
* **Compatible with existing data**: `NULL` (all existing rows) = exactly the Phase 1 prompts; unknown niches editable with the generic profile; invalid / future-version JSON read as defaults.
* `PUT /api/projects/[id]/niche-settings` (auth, UUID, ownership, Zod, writes only `niche_settings`).

### Success Criteria

Recommended values visible and editable for known, unknown and empty niches; saved customizations survive reloads and reach every generation path; resetting restores the profile; nothing breaks before the migration is applied. Validated by `tests/renderer/niche-settings.spec.ts` (27) + the Phase 1 specs; browser spec written, skipped without `PLAYWRIGHT_STORAGE_STATE`.

---

## [TASK-046] Custom number of Pinterest Pins + Rewrite WordPress article

### Status: COMPLETED (2026-10-04 — offline tests pass; committed and pushed `102fe8e`; founder manual check pending; browser spec skipped without session)

### Scope (this task only)

```txt
1. Custom number of Pinterest Pins
2. Rewrite WordPress article
3. Third improvement: TBD (not started, not part of this task)
```

No other feature is included.

### Allowed files

Pinterest form / validation / strategy / prompt (`components/pinterest/pin-form.tsx`, `lib/validations/pinterest.ts`, `lib/pinterest/strategy.ts`, `lib/prompts/pinterest-pins.ts`, `types/pinterest.ts`); WordPress review page and the new rewrite route / helpers / prompt / button (`app/(dashboard)/wordpress/[id]/page.tsx`, `app/api/wordpress/[id]/rewrite/route.ts`, `lib/wordpress/rewrite-article.ts`, `lib/wordpress/rewrite-view.ts`, `lib/ai/prompts/wordpress-rewrite-prompt.ts`, `lib/validations/wordpress-rewrite.ts`, `components/wordpress/rewrite-article-button.tsx`); shared voice / formatting helpers extracted from `lib/ai/prompts/wordpress-article-prompt.ts` (identical output); tests; docs; in-app Guide.

### 1. Custom number of Pinterest Pins

* Any whole number from 1 to 30 (`pinsRequestedSchema`); presets 1, 3, 5, 7, 8, 10, 20, 30 kept as shortcuts plus "Custom…" with a number field; defaults unchanged (10, or 5 from an article). 0, negatives, decimals, > 30 and non-numbers refused (inline message, no request; 400 on the API).
* Used by Pinterest normal, Pinterest from a WordPress article (same form and route) and Regenerate (re-sends the stored count). Single-Pin regeneration is unchanged (one Pin).
* Five main angles kept. Balanced batches (Legacy Composite, Photo Only, AI Integrated "Balanced"): the prompt assigns each pin its angle from the round-robin plan (`buildPinterestAnglePlan()`); the strategy check accepts `floor(n/5)`–`ceil(n/5)` Pins per angle for any n (exactly 1 for 5 and 2 for 10 as before, all different below 5). Pins sharing an angle are compared pairwise for near-copies (previously only for 10). AI recommends / Manual keep their freedom.
* Validation, quality and no-destination-URL rules unchanged; `link_url` / `website_url` never added. Image generation rules untouched. Prompt id `pinterest-pins-v12`.

### 2. Rewrite WordPress article

* "Rewrite article" card on `/wordpress/[id]` for completed articles; the button opens a confirmation dialog, nothing is sent before Confirm.
* `POST /api/wordpress/[id]/rewrite` (`{ confirm: true }`): auth, UUID, ownership, completed article, rate limit + trial cap. Creates a **new version**: a new `wordpress_generations` row with every original option (brief, language, tone, POV, country, size, structure toggles, SEO keywords, manual URLs, research notes, source fields) and a new `wordpress_articles` row. Niche, Content Stream and project niche settings resolved as at generation time.
* Reused outline = the existing article (same H1, same H2 sections in order). One text call rewrites every paragraph; images, slug, meta title, meta description, category and links kept. Images in the previous version's storage folder are copied to the new folder (deleting either version never breaks the other); a failed copy keeps the old URL with a warning.
* FAQ regenerated (same questions, new answers) when it can be read as Q/A, kept verbatim otherwise; saved with `saveArticleFaq()`. Quality Gate re-run and saved on the new generation.
* Never published: no WordPress call, no `wp_post_id`, default publish status. Clear state: "Rewriting…", status line, dialog locked, inline error + toast; a failure marks only the new generation `failed`.
* Previous version never modified or deleted; the new page links back to it (`?rewrittenFrom=`). Older articles (no FAQ column, no options, no image rows) supported.
* No migration: versions are separate generations in the existing history (no link column is needed to keep them recoverable).

### Success Criteria

Custom counts 1-30 accepted everywhere and invalid ones refused; angles balanced with real variants; no URL added. Rewrite asks for confirmation, reuses the original context, keeps images / slug / meta, regenerates FAQ and Quality Gate, keeps the old version, never publishes, shows its state and errors, works on older articles. Validated by `tests/renderer/pinterest-custom-pin-count.spec.ts` (16) and `tests/renderer/wordpress-rewrite-article.spec.ts` (28); `tests/playwright/pins-count-and-article-rewrite.spec.ts` (3 × 2 projects) written, skipped without `PLAYWRIGHT_STORAGE_STATE` / `PLAYWRIGHT_WP_ARTICLE_ID`. TypeScript, ESLint, full renderer (829/830, pre-existing failure only), production build and `git diff --check` pass.

### Manual check (founder)

Generate 6 Pins (keyword flow) and 7 Pins from an article; rewrite one keyword article and one Pins article, compare the two versions, check the Quality report and that nothing appears on WordPress.

---

## [TASK-047] Pattern & Tutorial Content Mode for Crochet and Clay

### Status: BLOCKED (2026-10-04 — not started; blocked until the founder provides real Crochet and Clay examples, see Depends On)

Documentation only for now: no code, no migration, no prompt change, no AI call. The specification below is the starting point; it must be reviewed and validated with real Crochet and Clay use cases before any implementation is planned.

### Goal

Let OmniFlow generate WordPress articles as detailed tutorials or original patterns — materials, tools, calculations and structured steps — for the Crochet and Clay niches, without ever inventing information silently.

### Three levels

1. **Tutorial article**
   * The keyword can be enough.
   * The AI writes a general tutorial.
   * Any unconfirmed detail is presented as a suggestion or assumption.
2. **Pattern draft**
   * The keyword can be enough.
   * The AI may choose default parameters: size; yarn or material; hook or tools; colors; dimensions; structure; difficulty level.
   * Assumptions are shown clearly.
   * Calculated values are distinguished from values provided by the user.
3. **Detailed pattern**
   * Uses the parameters provided by the user.
   * Checks the mathematical calculations.
   * Checks the consistency of stitches, rounds, dimensions, increases and decreases.
   * States that the pattern is AI-generated and not physically tested, unless proven otherwise.

### Crochet content

Materials; yarn type and weight; hook size; gauge / tension; dimensions; abbreviations; head, body, legs, ears and tail; stitch and round counts; increases and decreases; assembly; finishing; tips and common mistakes.

### Clay content

Clay type; materials; tools; dimensions; preparation; modeling; drying or baking; painting; varnish or protection; assembly; safety; common mistakes; possible variations.

### Core rule — no silent invention

The AI must not invent information silently. It may calculate a value or propose an assumption only when the required parameters are available. Every value is labelled as one of:

```txt
user source        provided by the user
calculated value   derived deterministically from user / default parameters
AI assumption      a default chosen by the AI, shown as such
to be confirmed    unknown or unverifiable — the reader must check it
```

**Clay:** baking / curing temperatures and durations always depend on the exact clay type and the manufacturer's instructions — never stated as universal values.

### Planned for later (not part of the first step)

* A WordPress article type `Tutorial` or `Pattern`.
* Crochet- and Clay-specific prompts.
* Structured schemas for patterns.
* A deterministic calculation engine (stitch counts, increases / decreases, dimensions).
* Automatic step validation.
* A UI with pre-filled, customizable parameters.
* A specialized Quality Gate for patterns.
* The classic SEO article mode stays available and unchanged.

### Constraints (this planning step)

No code change, no migration, no change to existing prompts, no AI call, nothing committed or pushed.

### Depends On

Validation of the Crochet and Clay needs with the founder (real examples of expected tutorials and patterns). Builds on TASK-028 (WordPress Generator) and the Niche Profiles (Phase 1, TASK-045 Phase 2) for the Crochet and Clay niche context.

### Success Criteria (to be refined before implementation)

Each level produces a structured, readable article; every value carries its label (user source / calculated / AI assumption / to be confirmed); detailed patterns pass a deterministic consistency check; Clay baking instructions always defer to the manufacturer; the classic SEO article mode is unaffected.

---

## [TASK-048] Fix Pinterest scheduling timezone conversion

### Status: READY TO TEST (2026-10-04 — offline tests pass; committed and pushed `bbbcd5d`; real Pinterest import test pending)

### Problem

Real case: the user chooses **13:00** in OmniFlow → the interface shows **15:00** after confirming → the CSV contains `2026-09-22T15:00:00` → Pinterest shows **17:00**.

### Cause (confirmed in the code)

1. The client sent `startDate` + `startTime` without a time zone.
2. The server built the date with `new Date(y, m, d, h, min)` — the server machine's zone (UTC on Vercel) — so 13:00 was stored as `13:00Z` in `pins.publish_date` (`timestamptz`).
3. The interface converted that instant back to local time: 15:00 in Madrid (UTC+2).
4. The CSV used local getters: `15:00:00` without offset.
5. Pinterest reads an offset-less value as UTC and showed it in Madrid: 17:00.

### Fix

* **Zone**: an explicit IANA zone — projects have no zone setting (adding one would need a migration, not required), so the **browser's zone at input** (`Intl…resolvedOptions().timeZone`). Never the server's zone, never "already UTC".
* **Client** (`components/pinterest/schedule-dialog.tsx`): sends `startDate`, `startTime` (HH:mm or HH:mm:ss) and `timeZone`; the preview is computed and shown in that zone ("Times in Europe/Madrid"); default start date from the browser calendar.
* **Server** (`PATCH /api/pinterest/schedule`, `lib/validations/schedule.ts`, new `lib/scheduling/timezone.ts`): `timeZone` required and validated; the wall time is converted to UTC exactly once and the instant stored in `publish_date` (database unchanged). Days mode keeps the same wall time each day across summer / winter time; a skipped time (spring forward) is refused, a repeated one (autumn) takes its first occurrence.
* **Display**: the stored UTC instant is shown in the browser's zone (pin table, preview) → 13:00.
* **CSV** (`lib/csv/pinterest.ts`): `YYYY-MM-DDTHH:mm:ss` written **in UTC** (UTC getters) — one conversion only. 13:00 Madrid → `2026-09-22T11:00:00`.
* **Dashboard / Content Streams coverage**: Pins bucketed by their Europe/Madrid day (`PROJECT_TIME_ZONE`, same as "today"), planned-Pins query with one day of margin.

```txt
Before: 13:00 typed → stored 13:00Z → shown 15:00 → CSV 15:00:00 → Pinterest 17:00
After:  13:00 Europe/Madrid → stored 2026-09-22T11:00:00Z → shown 13:00 → CSV 2026-09-22T11:00:00 → Pinterest 13:00 (expected)
```

### CSV format

Kept: `YYYY-MM-DDTHH:mm:ss`, no suffix, now **UTC**. Basis: the reported case shows Pinterest reads an offset-less value as UTC (15:00:00 → 17:00 in Madrid). Pinterest's public documentation does not state the zone. **The controlled two-line import test (UTC row vs. former local row) has not been run** — no Pinterest access from the agent; procedure in TESTING.md. Until it is done, the CSV format is supported by the reported case only.

### Old Pins

Not modified: no migration, no backfill. Pins scheduled before the fix keep `publish_date` = typed time stored as UTC; they now show +2 h (summer) in OmniFlow and the CSV writes their stored UTC value (13:00 typed → CSV 13:00:00 → 15:00 on Pinterest instead of 17:00). Re-applying the schedule fixes them.

### Success Criteria

13:00 chosen → 13:00 in OmniFlow, `11:00:00` (summer) in the CSV, 13:00 on Pinterest. Offline: `tests/renderer/pinterest-schedule-timezone.spec.ts` (24). Manual: choose 13:00, confirm, check OmniFlow, download the CSV, import a test line in Pinterest, check 13:00.

---

## [TASK-049] Cloudflare R2 media storage behind a feature flag

### Status: READY TO TEST (2026-10-11 — committed and pushed `c02d523`; offline tests and real R2 smoke test OK; Pinterest images stored on R2 in local real use; WordPress on R2 + production activation → TASK-061)

### Goal

Store new public media on Cloudflare R2 (bucket `omniflow-media`, public domain `https://media.n8nflow.org`) progressively, without a global migration and without breaking existing Supabase URLs.

### Allowed scope

* New `lib/storage/` (interface, Supabase provider, R2 provider, S3 client, config, keys).
* Upload / read / delete call sites of public Pinterest and WordPress images.
* `next.config.ts` (`next/image` remote pattern), `.env.example` placeholders, docs.
* Out of scope: migration / backfill, schema change, prompts, image quality / format, reference images, a private R2 bucket for `.source`, video pipelines (only their key prefixes exist).

### Design

* `MEDIA_STORAGE_PROVIDER` = `supabase` (default, unset or empty) | `r2`; any other value is a configuration error.
* R2 settings are server-only: `R2_ENDPOINT`, `R2_BUCKET`, `R2_PUBLIC_URL`, `R2_REGION` (default `auto`), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. Errors name missing variables, never values.
* `createMediaStorage(supabase, bucket)` returns the active provider; with `r2` and an incomplete config it **throws** — no silent fallback to Supabase. It is built before any paid AI call (Pinterest image route before `processing`; WordPress generators at their first line).
* R2 client: `lib/storage/s3-client.ts`, AWS Signature V4 over `fetch` + `node:crypto` (PutObject, GetObject, DeleteObject, ListObjectsV2, path-style). No new dependency; `@aws-sdk/client-s3` can replace it later behind the same `S3ObjectClient` interface. Errors carry only the HTTP status and S3 error code.
* Object keys (`lib/storage/keys.ts`), folders are virtual:

```txt
images/pinterest/{userId}/{generationId}/{pinId}/{version}.{ext}
images/wordpress/{userId}/{generationId}/{MARKER}.png
images/facebook/{userId}/{contentId}/        (prefix only)
videos/reels/{userId}/{contentId}/           (prefix only)
videos/facebook/{userId}/{contentId}/        (prefix only)
videos/tiktok/{userId}/{contentId}/          (prefix only)
```

* Supabase paths are unchanged (`<user>/<pin>/<version>.<ext>`, `<user>/<generation>/<MARKER>.png`). A stored key starting with `images/` or `videos/` is an R2 key (`isR2MediaKey`) — the location of an object is read from its key / URL, never from the current flag.
* `.source` recomposition photos are private and always stay in the Supabase `generated-images` bucket; an R2 image key maps back to `<user>/<pin>/<version>.source.<ext>` (`getPinSourceStoragePath`).
* Pinterest: generation and manual recomposition upload through the storage; `pin_images.storage_path` = the key, `url` / `pins.media_url` = the provider's public URL, written only after a successful upload. Deleting a version / generation removes R2 objects (best-effort) and Supabase sources.
* WordPress: Keyword, Pins (featured) and URL methods upload through `storeArticleImage()`; deleting an article removes `images/wordpress/<user>/<generation>/` from R2 (best-effort); "Rewrite article" copies R2 images inside R2. Media reuse keys R2 URLs as `storage:omniflow-media/<key>` (`mediaSourceOptions()`), Supabase keys unchanged.
* Reference images (user uploads) stay on Supabase (not in the requested prefixes).

### Success Criteria

* Default behavior identical (Supabase provider makes the exact historical calls; existing specs pass).
* `MEDIA_STORAGE_PROVIDER=r2` → new Pinterest / WordPress images on `https://media.n8nflow.org/images/...`.
* R2 misconfigured or upload failing → explicit error, no URL saved, no fallback.
* No secret in logs or in the browser bundle; no `NEXT_PUBLIC_` R2 variable.
* Offline: `tests/renderer/media-storage-r2.spec.ts` (27). Real smoke test (no AI): temp file uploaded, read via the public domain, deleted.

### Remaining

* Manual end-to-end check with `MEDIA_STORAGE_PROVIDER=r2` (one Pinterest generation and one WordPress article + publish) — costs AI credits, not run by the agent.
* Set the R2 variables in Vercel before switching the flag in production.

---

## [TASK-050] Image optimization before storage + extensible media profiles

### Status: COMPLETED for Pinterest, READY TO TEST for WordPress (2026-10-11 — committed and pushed `3a62646`; 25 real Pins stored as 1000×1500 JPEG ≈ 280-330 KB on R2; WordPress WebP → TASK-061)

### Goal

Convert, resize and compress every **new** public image before it is stored (Supabase or R2), with one central, per-platform configuration ready for future social formats.

### Allowed scope

* New `lib/media/media-profiles.ts`, `lib/media/optimize-image.ts`.
* Image storage call sites: Pinterest generation and manual recomposition, WordPress article images (Keyword / Pins featured / URL), WordPress publish filenames.
* `getPinSourceStoragePath()` naming, `R2_MEDIA_PREFIXES` (`images/instagram`), docs, Guide.
* Out of scope: migrating / re-encoding existing images, converting `.source` photos, prompts, generated image size requested from the provider, producing any Facebook / Instagram / TikTok / Reels image, recomposition preview (not stored).

### Profiles

| Profile | Status | Size | Format | Quality | Max | Transparency | Ext / type |
|---|---|---|---|---|---|---|---|
| `pinterest-pin` | active | exactly 1000×1500, `cover`, refused if > 1 % off 2:3 | JPEG (mozjpeg, 4:4:4) | 88 (≥ 76) | 2 MB | flattened on white | `.jpg` / `image/jpeg` |
| `wordpress-article` | active | longest side ≤ 1600, `inside` | WebP | 85 (≥ 70) | 1.5 MB | kept | `.webp` / `image/webp` |
| `wordpress-article-jpeg` | active (fallback only) | same | JPEG | 85 (≥ 70) | 1.5 MB | flattened | `.jpg` / `image/jpeg` |
| `facebook-feed-portrait` | planned | 1080×1359 | JPEG | 88 | 4 MB | flattened | `images/facebook/` |
| `facebook-feed-square` | planned | 1080×1080 | JPEG | 88 | 4 MB | flattened | `images/facebook/` |
| `facebook-story` | planned | 1080×1920 | JPEG | 88 | 4 MB | flattened | `images/facebook/` |
| `facebook-cover` | planned | 851×315 | JPEG | 88 | 4 MB | flattened | `images/facebook/` |
| `instagram-post-portrait` | planned | 1080×1350 | JPEG | 88 | 4 MB | flattened | `images/instagram/` |
| `instagram-post-square` | planned | 1080×1080 | JPEG | 88 | 4 MB | flattened | `images/instagram/` |
| `instagram-story-reel` | planned | 1080×1920 | JPEG | 88 | 4 MB | flattened | `images/instagram/` |
| `tiktok-vertical` | planned | 1080×1920 | JPEG | 88 | 4 MB | flattened | `videos/tiktok/` |
| `reels-vertical` | planned | 1080×1920 | JPEG | 88 | 4 MB | flattened | `videos/reels/` |

### Rules

* `optimizeImage(buffer, profileId)`: EXIF orientation applied, resized **down only** (a smaller image keeps its size), metadata (EXIF / XMP / ICC / C2PA) dropped, quality lowered in steps of 6 down to `minQuality` only to fit `maxBytes`, then an explicit error. Returns buffer, extension, content type, width, height, bytes. The input buffer is never modified.
* Failure → the image fails (Pin marked failed, article image skipped / featured missing as before, recomposition 500 `storage_error`). The raw PNG is **never** stored instead. The WebP → JPEG fallback is used only when WebP encoding itself fails, and is logged.
* `planned` profiles are refused by the optimizer: no variant is produced until a feature explicitly asks for one. Exactly one stored variant per use (Pinterest Pin, WordPress image).
* Keys stay immutable and carry the real extension: `<user>/<pin>/<version>.jpg` (Supabase) / `images/pinterest/<user>/<generation>/<pin>/<version>.jpg` (R2); `<user>/<generation>/<MARKER>.webp` / `images/wordpress/<user>/<generation>/<MARKER>.webp`.
* `.source` photos: unchanged bytes on Supabase, always named `<user>/<pin>/<version>.source.png` (identical to every existing source, which all belonged to `.png` images).
* WordPress publish: upload filename extension read from the image URL (`mediaFilename()`) — `.webp` / `.jpg` for new images, `.png` for old ones — so name and Content-Type match. Media reuse is keyed by object (bucket + path) and content hash: an existing object never changes extension, so no duplicate is created; old PNG mappings stay valid.
* Logs: one technical line per image (profile, sizes, format, quality) — never keys or secrets.

### Success Criteria

Offline `tests/renderer/media-optimization.spec.ts` (20) + adapted older specs; full renderer suite; TypeScript, ESLint, build, `git diff --check`; R2 smoke test with an optimized fixture (1000×1500 `image/jpeg` read from `https://media.n8nflow.org`, then deleted).

### Remaining

* Manual check on real generated images (costs AI credits): Pin legibility at 1000×1500 JPEG, WebP featured image in a real WordPress Media Library (WordPress ≥ 5.8; some hosts lack WebP thumbnail support — switch `wordpress-article` to the JPEG profile if needed).
* Pinterest CSV / bulk upload with `.jpg` URLs to confirm on the founder's account.

---

## [TASK-051] Pinterest from WordPress articles — shared WordPressArticleContext (existing posts + OmniFlow articles)

### Status: COMPLETED (2026-10-11 — offline tests pass; committed and pushed `7a86e2c`, `7b636d8`; migration 044 applied by the founder; real controlled test passed)

### Goal

Pinterest Pins built from a WordPress article must show what the article really presents. Two complementary sources share one model:

* **Volet A — new source:** an existing post of a connected WordPress site (never generated by OmniFlow) → Pinterest.
* **Volet B — improvement:** an OmniFlow-generated article → Pinterest, with the article as the source of truth for every Pin and its image.

### Audit findings (why images were generic)

1. The image model only ever received `pin.image_prompt` (+ style / negative presets) — no article context at the image step.
2. The text model saw the first 6000 characters of the Markdown, flattened: on a 10-pattern list the last five patterns never reached it, and the section structure was lost.
3. The image_prompt instructions pushed invention (3-5 supporting objects, sample materials "white oak, brushed brass", a 2-3 color palette, vary objects and palette between Pins).
4. No Pin was tied to a section; the strategy check validated titles / descriptions only, never image_prompt.
5. Article photos and alt texts were unused (only `featured_image_prompt`).
6. The image provider (OpenRouter `/api/v1/images`, `openai/gpt-image-2.5-flare`, text+image→image) does accept `input_references`, but article photos can be third-party (Yarnspirations on the test article): decision **option B** — photos become text only, never image references.

### Architecture

* `lib/wordpress/article-context/` — `WordPressArticleContext` (`sourceType` `omniflow_article` | `external_wordpress_post`, site / post / article ids, title, excerpt, plainText, headings, sections with kind `intro` / `subject` / `support` / `faq`, materials, colors, techniques, patterns, shapes, textures, objects, visualDetails, featured + internal images, alt texts, categories, tags, language, `permalink` for traceability only). HTML walker (no dependency), section extraction, lexicon-based visual attributes (a capitalized color followed by a name — "Red Heart" — is a brand, not a color), prompt formatter bounded at 9000 characters that never drops a heading, instruction neutralization (no angle bracket; instruction-like sentences replaced). Markdown (OmniFlow) goes through `marked`, then the same extractor.
* `lib/pinterest/article-briefs.ts` — section plan per Pin, visual brief (`Article subject / Source section / Pattern or project represented / Materials / Colors / Techniques / Shape / Texture / Visual details / Allowed elements / Forbidden elements`), `<pin_plan>` prompt block, grounded-Pin validator, `_articleSource` metadata, `appendArticleVisualBrief()` for the image prompt.
* `lib/pinterest/article-vision.ts` — descriptive alt / caption first, else one VISION call per planned section photo (≤ 5, 25 s each, allowed hosts: the connected site + OmniFlow storage), JSON → text; failures fall back to text; only counts are logged.
* `lib/wordpress/post-reader.ts` — `searchWordPressPosts()` / `getWordPressPost()`, GET only, user-facing errors (`unauthorized`, `forbidden`, `not_found`, `timeout`, `network`, `invalid_response`, `empty_content`), 3 MB ceiling.
* `lib/social/pinterest-from-wordpress-post.ts` — owned connection (password decrypted server-side only) + owned project → the same `ArticlePinterestSource` (Content Streams through mapped WordPress categories, project niche settings).

### Allowed scope

The files above; `POST /api/pinterest/generate`, `POST /api/pinterest/generate-images` (brief appended), `POST /api/pinterest/pins/[id]/regenerate`, new `GET /api/wordpress/sites/[id]/posts`, `/pinterest/from-wordpress` + `WordPressPostPicker`, `PinForm` / `ArticleSourceSummary` / `ArticlePinResults` (source-generic), `/pinterest` entry link, history source badge, `lib/prompts/pinterest-pins.ts` (`articleGrounded`, v13), schemas, migration 044, docs, Guide. Out of scope: publishing to Pinterest, writing to WordPress, destination URLs, board creation, image-to-image, changing the keyword flow.

### Rules kept

Niche rules, Content Streams (board stream + article category stream), the five angles and their distribution, custom Pin count (1-30), board choice (real boards only, never created), Quality Gate, 1024×1536 generation → 1000×1500 JPEG, every generation mode, Brand Profile. Keyword-flow prompt text unchanged apart from the id.

### Migration 044 (applied in Supabase by the founder, 2026-10-11)

`supabase/migrations/044_add_generations_source_type.sql`: `generations.source_type` (`omniflow_article` | `external_wordpress_post`, NULL = keyword), `source_wordpress_site_id` (FK `wordpress_sites`, ON DELETE SET NULL), `source_wordpress_post_id` (bigint > 0, only with `external_wordpress_post`). Additive, no backfill. Written best-effort after the generation: everything works before it is applied (the history shows the existing-post badge only after).

### Success Criteria

* Offline: `tests/renderer/pinterest-article-grounding.spec.ts` (29) and `tests/renderer/pinterest-wordpress-post-source.spec.ts` (28); adapted `social-content-studio`, `pinterest-generation-plan`, `pinterest-history-wordpress-source` specs; full renderer suite; TypeScript, ESLint, build, `git diff --check`.
* Real controlled test (authorized, AI credits accepted): article `https://crochet.ciencia-y-tecnologia.com/colorful-crochet-scarf-patterns/` (post 1527), Crochet project, existing Crochet board, 5 Pins, existing angles; 5 different scarves really in the article, no cowl / chunky scarf, `link_url` / `website_url` empty, 1000×1500, saved in history, no WordPress write, no Pinterest publication. See TESTING.md "Pinterest from WordPress articles".

### Remaining

* Real controlled test — **passed 2026-10-11** (see TESTING.md "Pinterest from WordPress articles"): 5 Pins / 5 scarves of the article, visually faithful to each section's photo, ≈ 0.23 USD. Board pre-selection fixed on the way (generic words and plurals).
* The image model can still add a small finishing detail absent from the brief (fringe on one Pin): the checks cover the prompts, not the pixels.
* The service-role keys of `.env.local` are refused by the database (`permission denied for table`) — scripts must use a user session.
* The vocabulary check runs on English articles only (English lexicon); other languages keep the section checks and the brief.

---

## [TASK-062] Medium summary from WordPress articles

### Status: READY TO TEST (2026-10-12 — offline tests pass; committed and pushed, commit "feat(medium): generate summaries with source images"; optional real test in TESTING.md)

### Goal

Turn a WordPress article — an OmniFlow article or an existing post of a connected site — into a short Medium piece (title, subtitle, 300-600-word summary, CTA to the original article) to copy or download. Never published automatically, never a Medium API call, never a change to the source article.

### What ships

* `lib/social/medium-summary.ts` — loaders (`loadOmniflowArticleMediumSource`, `loadWordPressPostMediumSource`: ownership of generation / connection / project, GET only), `validateMediumPermalink` (post `publish` + link inside the connected site, via `toAllowedInternalUrl`), prompt `medium-summary-v1` (article as data, no URL), output cleaning (links / URLs / HTML removed), `checkMediumSummary` (300-600 words, numbers present in the article, TASK-051 checked vocabulary on English articles, language, ≤ 30 % verbatim 10-word sequences), one corrective retry, `assembleMediumSummary` (Markdown + HTML, CTA in the article language with the exact permalink as the only link).
* `lib/social/medium-image.ts` (2026-10-12) — image candidates (featured, then internal with their section), `isPublicArticleImageUrl` (HTTPS, allowed host, no IP / local host / signed URL / credentials, Supabase only under `/object/public/`), `selectMediumImage` (featured first, else relevance), alt from the image or the verified heading / title. The image is placed after the subtitle (`![alt](url)` / `<img src alt>`), its URL shown in the result card.
* `POST /api/social/medium-summary` (`lib/validations/medium-summary.ts`).
* `components/social/medium-summary-panel.tsx` (+ `lib/social/medium-summary-filename.ts`) — in the Studio's Medium card (`lib/social/platforms.ts`: Medium `available`) and on `/pinterest/from-wordpress` (selected post).
* Docs: API, UI_UX, TESTING, PROJECT, CHANGELOG, in-app Guide.

### Decisions

* **No persistence, no migration (2026-10-11):** the existing history (`generations` / `pins`) is Pinterest-specific; a Medium summary was a temporary, copyable result. **Superseded by TASK-063** (2026-10-12): summaries are now saved in `social_content_generations` (migration 045).
* **Permalink:** only WordPress's own `link` of a published post on the connected site; an OmniFlow article gets it through one GET of its `wp_post_id`. Unavailable → summary without link + warning.
* **Language:** OmniFlow article = generation language; existing post = detected from its text (en / fr / es / de stopwords), else the project's default language.
* **Image:** only an image already in the article, by its exact URL — no AI image, no copy to R2 / Supabase (first version). Existing post: its own site only (a Jetpack `i0.wp.com` or other CDN copy is refused). OmniFlow article: the WordPress post's images when it was read, else OmniFlow's public storage.
* **Credits:** like the other generators before TASK-011 — hourly rate limit + lifetime trial cap, no credit transaction.

### Remaining

* Real test with one published and one unpublished article, and one existing post (TESTING.md "Medium summary").
* The fact check covers numbers in every language and project details on English articles only (English lexicon, as TASK-051); other claims rely on the prompt.

---

## [TASK-063] Medium in the sidebar with project-linked history

### Status: READY TO TEST (2026-10-12 — offline tests pass; committed and pushed (commit "feat(medium): add project-linked content history"); **migration 045 to apply by hand** in the Supabase SQL Editor, then the real test in TESTING.md)

### Goal

Give Medium its own section: a sidebar entry, a history page `/medium` and a detail page `/medium/[id]`, with every generated summary saved with its project and source — on a generic table ready for Facebook, Instagram, Reels and TikTok (not activated).

### What ships

* `supabase/migrations/045_add_social_content_generations.sql` — table `social_content_generations` (see DATABASE.md), RLS (`USING user_id`, `WITH CHECK` project + sources owned), indexes, `updated_at` trigger.
* `lib/social/social-content.ts` — platforms (`medium` active; `facebook`, `instagram`, `reels`, `tiktok` prepared), source types, row type, `mediumSummaryRow`, `regenerateRequestFor`, `sourceHref`, `contentPreview`, filters (`parseSocialContentFilters`, `periodStart`).
* `lib/queries/social-content.ts` — insert (missing table detected), list (user + platform + filters, 20 per page), get, delete (user-scoped).
* `lib/social/medium-summary.ts` — each source carries a `ref` (project + source ids); `loadPinterestGenerationMediumSource`; `saveMediumSummary` (failure → summary kept, `id: null`, warning). `lib/validations/medium-summary.ts` — `{ pinterestGenerationId }`.
* `POST /api/social/medium-summary` saves and returns `id`; new `DELETE /api/social/generations/[id]`.
* UI: sidebar Medium enabled; `/medium` + `loading.tsx`, `/medium/[id]`; `components/social/` — `medium-history-filters`, `social-content-meta`, `social-content-actions` (delete confirmation dialog), `medium-summary-result` (shared result view with the "Saved to your Medium history" link), `medium-export` (copy / download / request helpers); `medium-summary-panel` uses them.

### Decisions

* **Column `source_wordpress_article_id` = the WordPress post id (bigint)** on `source_wordpress_site_id`; the OmniFlow article is `source_wordpress_generation_id` (uuid, added to the requested columns). A published OmniFlow article also stores its site + post id.
* **Pinterest source**: summarizes the article the Pinterest generation was made from (no article → refused). No entry point was added to the Pinterest pages ("do not modify Pinterest"): it is used by Regenerate and available to the API.
* **Regenerate = a new history entry** (the previous one is kept), like Pinterest generations.
* **Status** `completed` / `failed`: only validated summaries are saved (`completed`); `failed` is allowed by the schema for future use.
* Deleting a source keeps the saved content (sources `SET NULL`, Regenerate disabled); deleting the project deletes it (CASCADE).

### Remaining

* Apply migration 045 (Supabase SQL Editor), then the real test (TESTING.md "Medium history").

---

## [TASK-065] Pinterest CSV export tracking per Pin

### Status: PLANNED (documented 2026-10-14 after a read-only audit — not started, no code, no migration)

### Goal

Make the Pinterest state of every Pin explicit, so a Pin scheduled in OmniFlow but never exported (or modified after its export) can no longer pass for "planned on Pinterest". The founder sometimes generates Pins and forgets to schedule them or to export the CSV, and the dashboard cannot tell the difference today. The states to distinguish are:

* Pin generated;
* Pin not scheduled;
* Pin scheduled in OmniFlow;
* Pin scheduled but CSV not exported;
* Pin exported;
* CSV outdated after a change to the Pin;
* old Pin whose export state is unknown.

### Audit findings (2026-10-14, read-only)

* **The CSV export is not recorded anywhere.** It has no API route: it is built and downloaded in the browser (`lib/csv/pinterest.ts` `generatePinterestCsv` + `downloadCsv`) from three entry points:
  * `components/pinterest/export-csv-button.tsx` — the generation page (whole generation or selection) and the board page;
  * `components/history/history-actions.tsx` — the whole generation.
* **"Scheduled" only means `pins.publish_date` is set.** `pins` has no `scheduled_at` column. `publish_date` is written only by `PATCH /api/pinterest/schedule`. The dashboard counters (`countPinLifecycle` in `lib/queries/command-center.ts`: Created / Planned / Planned date passed / Unscheduled) and the coverage grid (`lib/dashboard/build-content-coverage.ts`) read nothing else. So a Pin scheduled in OmniFlow counts as planned even when its CSV was never exported.
* **An export can contain a whole generation, a selection of Pins or a whole board**, so one CSV can mix several generations. The export state must therefore be tracked **per Pin**, not per generation.
* **`updated_at` cannot detect an outdated export.** Writing the export fields would itself bump it through the `pins_updated_at` trigger. Several paths change a Pin after an export:
  * text edit (`lib/pinterest/pin-text.ts`);
  * regeneration;
  * image replacement / recomposition / generation;
  * scheduling.

  A content fingerprint compared with the stored one catches all of these without touching them.

### Recommended solution (to confirm when the task starts)

* **Reuse the `pins` table — no new table.** Add two nullable columns in a new migration:
  * `last_exported_at timestamptz`;
  * `last_export_hash text`.

  Take the next free number when the task starts. 046 is reserved for TASK-044, so the number is probably 047 — check the "Task numbering" section first.
* **On a successful CSV export**, store `last_exported_at` and `last_export_hash` for every exported Pin:
  * the hash is a stable fingerprint of the values exactly as written in the CSV: title, description, keywords / tags, board (`Board/Section` cell), media URL, link URL, publish date (UTC, as formatted for the CSV);
  * nothing is stored if building the CSV fails;
  * CSV columns and format unchanged.
* **Outdated export:** compare the fingerprint of the Pin's current content with `last_export_hash`. Different → "Export outdated", with an "Export again" recommendation.
* **Old Pins** must never count as exported by default. The way to mark them ("Export status unknown") is to decide at implementation time: a sentinel `last_export_hash` set by the migration on existing rows, or a cut-off date.
* **One shared status function** used by the history, the generation page and the dashboard, so the counters follow the same rules everywhere.

### Planned statuses

| Status | Rule |
|---|---|
| `Not scheduled` | no `publish_date` |
| `Scheduled — CSV not exported` | `publish_date` set, no export recorded |
| `Exported` | current content fingerprint = `last_export_hash` |
| `Export outdated` | Pin changed after its last export (fingerprints differ) |
| `Export status unknown` | old Pin created before export tracking, with no export information |

### Dashboard

* **The coverage grid keeps counting the Pins scheduled in OmniFlow** (`publish_date`). Scheduling and coverage rules do not change.
* **A separate mention** shows how many scheduled Pins are not exported yet. It is never subtracted from the coverage.
* Badges per status and filters (All / Not scheduled / Scheduled not exported / Exported / Export outdated / Export status unknown) in the Pinterest history and on the dashboard.

### Limit (permanent)

OmniFlow can only confirm that it **generated** the CSV, never that the CSV was actually imported into Pinterest, since OmniFlow does not connect to Pinterest. No status may ever read "Published on Pinterest".

### Out of scope

Pinterest prompts, Pin generation, scheduling rules, CSV columns / format, images, WordPress, Medium, any new table, any data deletion.

---

# MVP RELEASE CHECKLIST

```txt
Auth Working                    ✅
Projects Working                ✅
Pinterest Generation Working    ✅
AI Image Generation Working     ✅
Scheduling Working              ✅
CSV Export Working               ✅
History Working                 ✅
Security Hardening              ✅
Credits Working                 ⬚ TASK-011
Stripe Working                  ⬚ TASK-012
```

---

## [TASK-068] Facebook Content Studio + publication on Facebook Pages

### Status: PARTIALLY VALIDATED IN PRODUCTION (2026-11-13 — committed `a013a15` on 2026-10-18; immediate publication + first comment checked in production, see "Production test 2026-11-13"; the other steps of the TESTING.md real test are not recorded yet). Follow-ups: TASK-100 (scheduling), TASK-101 (image variants), TASK-102 (several Pages per project), TASK-103 (optional draft variants).

### Goal

Generate a Facebook Page post from a WordPress article (OmniFlow article, existing WordPress post, or Pins made from an article), review and edit it, connect a Facebook Page per project through the official Meta API, and publish it manually — optionally with the article link as the Page's first comment. Facebook Pages only (no profile, no group, no Instagram), no scheduling, the WordPress article is never modified.

### Founder decisions (2026-10-15, after the Phase 1 audit)

1. TASK-044 D9 lifted for Facebook Pages only (DECISIONS.md 2026-10-15).
2. Migration 046: `social_connections` + `social_publications` + Facebook columns on `social_content_generations`.
3. Photo post with the article image, then optionally the exact permalink in the first comment.
4. Link choices: First comment / Main post / No link; without a permalink, only No link.
5. Separate `SOCIAL_TOKEN_ENCRYPTION_KEY`.
6. One Facebook Page per project.
7. Same generation limits as Medium; separate publication limit.
8. `business_management` only if Meta requires it for the Page (on explicit request after an empty Page list).
9. Native `fetch`, no new npm dependency.

### What ships

* **Migration 046** (`supabase/migrations/046_add_social_connections_and_publications.sql`) — see DATABASE.md. Token column not readable by the `authenticated` role (REVOKE ALL + column grants); UNIQUE (project, platform) and UNIQUE (content, Page).
* **Meta client** (`lib/social/meta/`): `config.ts` (env, minimal scopes, redirect URI), `graph-client.ts` (native fetch, 15 s timeout, Bearer header + `appsecret_proof`, Page endpoints only), `errors.ts` (codes → kinds + plain messages, logs with codes only), `token-crypto.ts`, `oauth-session.ts` (encrypted httpOnly state / pending cookies).
* **Generation** (`lib/social/facebook-post.ts`, prompt `facebook-post-v1`, `lib/social/facebook-text.ts`): Medium loaders + niche, niche settings, Content Stream, Brand Profile; checks (length, numbers, vocabulary, language, verbatim, link wording); one corrective retry; saved with `platform = facebook`.
* **Publication** (`lib/social/facebook-publish.ts`, `lib/queries/social-publications.ts`, `lib/queries/social-connections.ts`, `lib/social/facebook-server.ts`, `lib/social/facebook-retry-route.ts`): post → id saved → comment; partial / unknown states; reconciliation by exact text before any retry.
* **Endpoints**: `POST /api/social/facebook-post`, `PATCH /api/social/generations/[id]`, `POST /api/social/generations/[id]/publish`, `POST /api/social/publications/[id]/retry`, `…/retry-comment`, `GET /api/social/connections`, `DELETE /api/social/connections/[id]`, `POST /api/social/connections/[id]/verify`, `GET /api/social/connections/facebook/oauth/start`, `…/oauth/callback`, `GET …/facebook/pages`, `POST …/facebook/select` (API.md).
* **UI**: sidebar Facebook enabled; Studio Facebook card (`facebook-post-panel`); `/facebook` (Page connections + picker, New Facebook post, history with publication status) and `/facebook/[id]` (`facebook-post-workspace`: edit, link option, preview, publish with confirmation, Retry, Retry comment, Delete); Instagram / Reels / TikTok "Coming soon". `NewMediumSummary` and `MediumHistoryFilters` gained optional props to be reused (Medium unchanged).
* `.env.example`: `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_API_VERSION`, `SOCIAL_TOKEN_ENCRYPTION_KEY`. `lib/wordpress/crypto.ts`: optional key name (WordPress unchanged). `lib/supabase/admin.ts`: documented second use.
* Docs: API, DATABASE, UI_UX, TESTING, DECISIONS, PROJECT, DEPLOYMENT (Meta app setup), CHANGELOG, in-app Guide ("Connecting Facebook" + "Facebook Pages").

### Tests

New `tests/renderer/facebook-content.spec.ts` (31, offline — Supabase, WordPress and Meta simulated) and `tests/playwright/facebook.spec.ts` (7, API mocked, gated on a session). Updated: `social-content-studio.spec.ts`, `social-content-history.spec.ts`, `wordpress-social-content.spec.ts` (Facebook now enabled). Full renderer **1186/1186**; TypeScript, ESLint, `next build`, `git diff --check` pass. Browser specs skipped locally (no session). No AI call, no Meta call.

### Remaining (founder)

1. Apply migration 045 (if not yet) then 046 in the Supabase SQL Editor.
2. Create the Meta app (Business type), add Facebook Login, declare the redirect URI `<NEXT_PUBLIC_APP_URL>/api/social/connections/facebook/oauth/callback` (and the localhost one for local tests), request the five Page permissions; keep Standard Access for the founder's own Pages (Advanced Access + App Review + Business Verification before other users).
3. Add `META_APP_ID`, `META_APP_SECRET`, `SOCIAL_TOKEN_ENCRYPTION_KEY` (`openssl rand -hex 32`) to `.env.local` / Vercel.
4. With founder approval only: the real test of TESTING.md "Facebook Pages (TASK-068)" on a test Page (one text generation).

### Known limits

* Fact checks: numbers in every language; project vocabulary on English articles only (as Medium / TASK-051); other claims rely on the prompt.
* `/me/accounts` reads the first 100 Pages.
* A comment whose creation timed out is matched by exact text among the 50 latest comments.
* Disconnecting deletes OmniFlow's token only; removing the app on Facebook's side is done by the person.

### Production test 2026-11-13 (founder, manual)

* Project **"Crochet Blog EN"** connected to the Facebook Page **"Crochet Sweater Pattern"**.
* Immediate publication ("Publish now") of a generated post with the **WordPress article image**: photo post published on the Page.
* First comment option on: the first comment was published by the Page; the link in it was checked and opens the **right article**.
* Covered by this test: TESTING.md "Facebook Pages (TASK-068)" steps 1 and 5 (connection, publish now + first comment). Not recorded: steps 2-4 and 6-9 (Verify, URL refusal on edit, no second publication, Main post / No link, disconnect, WordPress article unchanged).
* **Scheduling is not validated** — implemented offline by TASK-100 (2026-11-13), not tested in production.

---

## [TASK-100] Facebook scheduling — date, time, time zone, reschedule, cancel

### Status: PARTIALLY VALIDATED IN PRODUCTION (2026-11-15 — deployed `250be4e` on 2026-11-13; incident fix `def5492` committed and pushed 2026-11-15; **real scheduled publication succeeded in production on 2026-11-15 after `def5492`** — see "Production test 2026-11-15" below. Still open: first comment with the right link and no duplicate (validated only once explicitly checked), recovery of the incident post via "Retry comment" (not tested), the other steps of TESTING.md "Facebook scheduling (TASK-100)"). Replaced the unnumbered "Facebook scheduling (after TASK-068 — separate task)" P1 line.

### Goal

Schedule a reviewed Facebook post on its Page instead of publishing it now: pick the date, time and time zone, then reschedule or cancel it, and see its status and errors. The first comment (article link) is only added once the post is really published.

### Scope

* On `/facebook/[id]`, next to "Publish now": "Schedule" with date, time and time zone (default: the browser's time zone, shown explicitly in the confirmation dialog with the target Page).
* Reschedule (new date / time / time zone) and Cancel while the post is not published yet.
* Status and errors visible on `/facebook/[id]` and in the `/facebook` history (scheduled for …, publishing, published, published without comment, failed, cancelled) with OmniFlow's plain-language messages (existing TASK-068 error mapping).
* First comment: requested only after the post is effectively published (post id saved first, same order as TASK-068). If the comment fails, the existing "Retry comment" retries the comment only — the post is never published again.
* Mechanism to decide at implementation (Meta native scheduled posts vs an OmniFlow scheduler); both must respect the rule above for the first comment. Any schema change (scheduled time, time zone, `scheduled` / `cancelled` statuses on `social_publications`) takes the next free migration at that time and is documented in DATABASE.md.

### Acceptance criteria

* A post can be scheduled with an explicit date, time and time zone; the confirmation shows the Page and the local time; a past date is refused.
* A scheduled post can be rescheduled or cancelled before publication; a cancelled post is not published.
* The status and the last error are shown on the detail page and in the history.
* The first comment is never created before the post is published; a failed comment can be retried with "Retry comment" without a second post on the Page.
* Immediate publication (TASK-068, validated 2026-11-13) behaves exactly as before.
* Offline tests cover time-zone conversion, reschedule / cancel and the post → comment order; real test with founder approval only.

### Out of scope

Pages other than the connected one (TASK-102), recurring schedules, bulk scheduling, Instagram.

### Mechanism chosen (2026-11-13): OmniFlow queue, not Meta native scheduling

Meta docs checked 2026-11-13 (Graph API v25.0, still supported; v27.0 latest): a natively scheduled **photo** post needs a temporary photo deleted by Meta after ~24 h if unpublished; rescheduling a scheduled post is not documented; comments cannot be scheduled; no webhook on publication. A native post would also go out after a disconnect in OmniFlow. So: a `scheduled` row in `social_publications` + a cron route running the unchanged TASK-068 post → comment step (DECISIONS.md 2026-11-13).

### What ships

* **Migration 048** (`supabase/migrations/048_add_social_publication_scheduling.sql`): statuses `scheduled` / `cancelled`, `scheduled_at` (UTC), `scheduled_timezone` (IANA, display), CHECK scheduled ⇒ both set, partial index on due rows. Additive; RLS unchanged; still one Page per project (UNIQUE (project, platform) untouched).
* `lib/social/schedule-time.ts` (client-safe, Intl only): wall-clock date + time in an explicit zone → UTC; clock-change gap refused; past / < 5 min / > 90 days refused; display helpers.
* `lib/social/facebook-schedule.ts`: schedule (same `publicationContent()` as Publish now), reschedule, cancel (conditional updates on `scheduled`), cron run (`runDueFacebookSchedules`: claim scheduled → publishing, re-check the row's connection — missing / other Page / other project / expired / revoked / deleted content / Meta not configured → `failed`, nothing sent — then `runClaimedScheduledPost`).
* `lib/social/facebook-publish.ts`: `publicationContent()` extracted (Publish now unchanged), `runClaimedScheduledPost()`; Publish now / Retry refuse a `scheduled` row; a `cancelled` row is sent only by an explicit Publish now (current text).
* `lib/queries/social-publications.ts`: `ScheduleStore` (`transition`, `claimScheduled`, owner + status + no-post filters), `listDueScheduledPublications` (cron, service role); `claimPost` also accepts `cancelled`.
* Endpoints: `POST /api/social/generations/[id]/schedule`, `PATCH /api/social/publications/[id]/schedule`, `POST /api/social/publications/[id]/cancel`, `GET /api/cron/facebook-scheduled` (`CRON_SECRET`, `lib/social/cron-auth.ts`); the proxy lets `/api/cron/` through without a session (`lib/supabase/middleware.ts`); called by an external scheduler (VPS, every 5 minutes), no Vercel cron; `.env.example` `CRON_SECRET`.
* UI: `/facebook/[id]` Schedule dialog (date, time, time zone, Page + time + UTC before confirmation), Scheduled alert, Reschedule, Cancel schedule, error when the Page changed; `/facebook` history shows the scheduled time.
* Docs: API, DATABASE, UI_UX, DEPLOYMENT, DECISIONS, TESTING, CHANGELOG, in-app Guide ("Facebook Pages").

### Tests (2026-11-13)

New `tests/renderer/facebook-scheduling.spec.ts` (28, Meta simulated): date / zone, reschedule, cancel, concurrency (3 parallel runs → 1 post), Page disconnected / replaced, comment failure without duplicate, uncertain result, no token in logs, Publish now non-regression. `facebook-content.spec.ts` (31) unchanged and passing. Full renderer **1825/1825**; TypeScript, ESLint (touched files), `git diff --check` pass. No Meta call, no real publication.

### Production incident (reported 2026-11-15) and fix

* **Observed:** the cron run claimed the due row and sent `POST /{page}/photos` (the post is on the Page), then `GET` of the permalink, then a `TypeError`; no `POST /comments`. The route answered 200 with `due: 1, ran: 0, errors: 1`. In OmniFlow the row stays "Publishing…", comment pending.
* **Cause (confirmed in the code):** the cron route passes no clock; `runOne` forwarded `now: undefined`, and `{ now: () => new Date(), ...depsIn }` in `facebook-publish.ts` let that undefined override the default → `now()` threw in `adoptPost` **before** the post id was saved. Publish now / Retry were not affected (their routes pass no `now` key). The tests always injected a clock, so they missed it.
* **Fix (`lib/social/facebook-publish.ts`):**
  * `withDefaults()` applies the default clock even when `now` is explicitly undefined, in the 4 entry points (`publishFacebookContent`, `retryFacebookPost`, `runClaimedScheduledPost`, `retryFacebookComment`); an injected clock is kept.
  * `runPostStep`: only the Facebook create call is inside the error handler; once the post exists nothing can mark the row `failed` (which would allow a new post).
  * `retryFacebookPost` on an uncertain row (`unknown`, or `publishing` with a stale lock): **lookup only** — exact-text match on the Page → id adopted, then the comment; not found → stays `unknown` (`error_code` `post_not_found`, plain-language warning), lookup failed → stays `unknown`; **never a second `POST /photos`**. A `failed` row (Facebook refused) is still sent again; the first Publish now (no attempt yet) is unchanged.
  * Routes `publish` and `retry` return that warning (`lib/social/facebook-retry-route.ts`, `app/api/social/generations/[id]/publish/route.ts`).
* **Behavior change (TASK-068):** "Retry" after a timeout whose post is not found no longer posts again — the person checks the Page and tries later, or asks support to link the post.
* **Tests:** `facebook-scheduling.spec.ts` 28 → **33** (cron without `now` and with `now: undefined` → id saved, 1 `POST /photos`, 1 `POST /comments`; the 4 entry points with `now: undefined` + injected clock kept; failure after the Facebook post before the id is saved → next cron runs and Retry never post again, whether the lookup finds nothing, fails or finds the post; Retry comment on a recovered row → 0 post, an existing comment is not sent again). `facebook-content.spec.ts` (31): test 21 updated to the new rule. With the old code, 3 of the new tests fail. Full renderer **1830/1830**; TypeScript, ESLint (touched files), `git diff --check` pass. No Meta call.
* **Production row of the incident:** not modified. Recovery (link the confirmed Facebook id, then "Retry comment" only) is a separate manual step with founder approval — never "Retry" on that row before it.

### Production test 2026-11-15 (after `def5492`)

* **Validated:** a scheduled post was published on the Page by the cron route at its scheduled time (real test, founder).
* **Not recorded as explicitly checked:** the first comment by the Page with the exact article link; exactly one post (no duplicate). To mark as validated only after an explicit check (TESTING.md step 6).
* **Not tested:** recovery of the incident post (link the confirmed id by hand, then "Retry comment" — TESTING.md step 11); reschedule / cancel / disconnected Page / logs (steps 1-5, 7-10).
* **Prerequisite applied in production:** `service_role` needs `SELECT` and `UPDATE` on `public.social_publications` (the cron lists due rows and claims / updates them with the service-role client); granted by hand in production on 2026-11-15 — **no migration versions these grants**. A new environment needs the same grants until a migration adds them.

### Remaining (founder)

0. ~~Commit + deploy the incident fix~~ — `def5492` (2026-11-15). Still to do: explicitly check first comment + no duplicate on the 2026-11-15 post; recover the incident row (link the confirmed id, then "Retry comment" only); remaining TESTING.md steps.
1. ~~Apply migration 048~~ — done by the founder (2026-11-13).
2. ~~Add `CRON_SECRET` on Vercel Production~~ — done (2026-11-13). Enable the VPS crontab (every 5 minutes, DEPLOYMENT.md "Facebook scheduling") only for the approved manual test.
3. With founder approval only: manual test in TESTING.md "Facebook scheduling (TASK-100)", then record the results here.

### Known limits

* Precision ≈ 5 minutes (VPS trigger); at most 5 due posts per run (more wait for the next run).
* A run killed mid-post leaves `publishing`; after 90 s the person sees "Retry", which only looks the post up on the Page (exact text): found → adopted; not found or unreadable → `unknown`, nothing posted. A post that really exists but is not found (text changed by Facebook, outside the window / 25 latest posts) needs a manual link by support.
* The cron never retries a failed comment or an unknown post on its own — "Retry comment" / "Retry" stay manual.
* To change the text of a scheduled post: cancel, edit, schedule again.

---

## [TASK-101] Facebook image variants for one article

### Status: READY TO TEST (2026-11-15 — implemented, offline tests pass; migration 050 applied by the founder (reported 2026-11-18); committed and pushed 2026-11-18; **manual test pending** — no real AI / Meta call made yet)

### What ships (2026-11-15)

* **Migration 050** (`supabase/migrations/050_add_facebook_image_variants.sql` — 049 stays reserved for TASK-078): table `social_content_image_variants` (RLS: own rows; insert only on the caller's own Facebook draft; no update), columns `source_image_url` / `source_image_alt` (WordPress image kept apart, backfilled for existing Facebook drafts — their `image_url` is never rewritten) and `selected_image_variant_id` on `social_content_generations`; function `reserve_trial_usage()` (atomic all-or-nothing reservation of N trial units).
* `image_url` stays **the selected image**: Publish now and Schedule send it (`publicationContent()`); TASK-100 flow unchanged.
* `lib/social/facebook-image-variants.ts` (client-safe core, injected deps): 3 distinct angles (hero, lifestyle, detail), prompt from the title + plain excerpt (no URL, no reference image in V1), `generateFacebookImageVariants()` (lock check → quota reservation → parallel calls → partial failure kept), `selectFacebookImage()` (variant of this draft and user only; back to WordPress), `imageChangeLocked()` (`scheduled` / `publishing` / `published` / `partial`).
* `lib/social/facebook-variant-storage.ts`: `facebook-feed-portrait` (now **active**: 4:5 JPEG 1024x1280, centred crop of the 1024x1536 provider image) under `images/facebook/` (R2) or `generated-images` (Supabase).
* `lib/rate-limit.ts` `reserveTrialUnits()` (1 unit per image call launched, admin / bypass short-circuits, fails closed); `lib/queries/facebook-image-variants.ts` (user-filtered store).
* Endpoints: `POST /api/social/generations/[id]/image-variants`, `PATCH /api/social/generations/[id]/image` (`lib/social/facebook-image-variants-route.ts`); Zod schemas in `lib/validations/facebook.ts`.
* UI: "Post image" block on `/facebook/[id]` (`components/social/facebook-image-variants.tsx`) — preview, selection, back to WordPress, generation dialog with the number of image calls before confirmation.
* Docs: DATABASE, API, UI_UX, DECISIONS, TESTING, CHANGELOG, in-app Guide ("Facebook Pages").

### Tests (2026-11-15)

New `tests/renderer/facebook-image-variants.spec.ts` (18, AI / storage / Meta simulated, no network): WordPress default without AI call; 1-3 distinct angles, quota reserved once before any call, image unchanged after generation, no network; invalid count; partial failure; quota refused / unreadable → 0 call; two concurrent requests cannot pass the cap; select / switch / back to WordPress (old draft, new draft, text-only draft); variant of another draft / user refused, another user's draft not found; locked statuses; Publish now and the scheduled run send the selected image; 2:3 → 4:5 JPEG storage keys; route / migration / UI source checks. `media-optimization.spec.ts` (20) updated (facebook-feed-portrait active). Targeted Facebook + media suites **102/102** (image variants 18, media 20, scheduling 33, content 31); full renderer **1848/1848**; TypeScript, ESLint (touched files), `git diff --check` pass. No real AI, storage or Meta call.

### Remaining (founder)

1. ~~Apply migration 050~~ — applied by the founder (reported 2026-11-18); never replay it.
2. ~~Commit + deploy~~ (2026-11-18); then the manual test in TESTING.md "Facebook image variants (TASK-101)" (real image calls count toward the trial quota).

### Extension 2026-11-18 — a new post from each image (with the relevant scope of TASK-103)

Status: **implemented offline; migrations 051 and 052 applied by the founder (2026-11-18)**; commit + deploy approved 2026-11-18; real validation (manual test) by the founder after the deployment.

* **Generate image variants** stays available on a published / scheduled post (it never changes the post); **Use this image** stays locked there.
* **Create new post with this image** on every image (WordPress image and variants, also the variant a post was itself created with): a NEW draft of the same article (same project and source columns) with its own text, CTA and first comment written from the re-read article for the image's visual angle (`wordpress` / `hero` / `lifestyle` / `detail`), knowing the earlier posts of the article (`<previous_posts>`; a near-copy is sent back once — `checkDistinctFromPrevious`). The image is reused by URL: no image call, no image quota, no file copy; the original variant stays on its draft.
* Cost shown before confirmation: 1 text generation (up to 2 AI text calls), counted by the existing limits (`social/facebook-post`, trial cap) — checked before the article read and the AI call.
* Idempotency: one `requestId` per confirmation, **reserved atomically before the quota and any AI call** (`social_draft_creation_requests`, migration 052, PRIMARY KEY (user_id, request_id)). Two identical requests at the same time → at most one billed text generation and one draft; the second gets `409 request_in_progress` while the first runs, then the finished draft. A request id is billed at most once: it is released only when nothing was consumed (quota refused); once the quota is counted it stays consumed — a `pending` reservation is never taken over (after 120 s → `409 request_expired`, no second AI call even if the first call still runs), and a save error after a successful AI call is retried in place (3 inserts, no new AI call). Second guard: UNIQUE `(user_id, creation_request_id)` on the draft (051).
* Article → drafts → publications: each draft is edited, published or scheduled on its own (TASK-068 / TASK-100 flows unchanged); several drafts of one article can be published on the same Page; a retry of one draft never posts twice (UNIQUE (draft, Page), 046).
* History: `/facebook?group=article` groups posts by article; cards show Page, date, status and Facebook link; `/facebook/[id]` lists "Posts from this article".
* Files: migration `051_add_facebook_derived_drafts.sql`; `lib/social/facebook-derived-posts.ts` (core), `lib/social/facebook-derived-posts-route.ts`, `app/api/social/generations/[id]/derived-posts/route.ts`, `lib/queries/facebook-article-posts.ts`, `lib/social/facebook-article-posts.ts` (grouping, labels, cost text), `components/social/facebook-article-posts.tsx`; changed `lib/social/facebook-post.ts` (optional `visualAngle` / `previousPosts`; unchanged without them), `lib/social/facebook-image-variants.ts`, `lib/queries/facebook-image-variants.ts`, `lib/validations/facebook.ts`, `lib/social/social-content.ts`, `components/social/facebook-image-variants.tsx`, `components/social/facebook-requests.ts`, `app/(dashboard)/facebook/page.tsx`, `app/(dashboard)/facebook/[id]/page.tsx`, Guide; tests `facebook-derived-posts.spec.ts` (new) and `facebook-image-variants.spec.ts` (lock rule updated).
* TASK-103 scope covered: several drafts per article with distinct angle and text, same fact checks, nothing published during generation, limits per draft. Not covered: the count selector on first generation (drafts are created one image at a time).
* Offline results 2026-11-18 (final, before the commit — billed-once rule): `facebook-derived-posts.spec.ts` 21/21; full renderer **1869/1869** (pinterest-composer included); TypeScript, `next build`, ESLint (touched files), `git diff --check` pass. Previous run (atomic reservation): `facebook-derived-posts.spec.ts` 18/18; full renderer **1866/1866**; TypeScript, `next build`, ESLint (touched files), `git diff --check` pass. Earlier run (before the reservation): `facebook-derived-posts.spec.ts` 15/15; Facebook + media + Studio suites 147/147 before the new file; full renderer 1862/1863 — the one failure (`pinterest-composer.spec.ts` "older Step-by-step v2 Pins … render") passes alone (42/42) and touches no changed file (rendering under full-suite load); TypeScript, ESLint (touched files), `next build`, `git diff --check` pass. No real AI call, publication or schedule made by the agent; the manual test is done by the founder after the deployment.
* Remaining (founder): ~~apply migrations 051 and 052~~ (done — never replay them); ~~commit + deploy~~ (approved 2026-11-18); then the real validation in TESTING.md "Facebook posts from an image".
* **Real test reported by the founder (2026-11-19):** a new Facebook draft was created successfully from an existing image ("Create new post with this image"). Publication / scheduling of that new draft is **not** validated yet; the other steps of the TESTING.md table are not recorded individually. Observed UI problems: "Create new post with this image" buttons overflowing the cards, inconsistent sizes / alignment, unclear hierarchy → fixed below.
* **UI redesign of "Post image" (2026-11-19, display only — commit + push to `main` approved by the founder; real visual check pending after deploy):** `components/social/facebook-image-variants.tsx` (cards with 4:5 image, 2-line title, actions aligned at the bottom; grid following the panel width; blue full-width **Create new post**; outlined **Use this image** only while selection is allowed; **Selected image** badge + border; **Generate images** apart in the header; status-specific lock line — scheduled / being published / already on Facebook, no cancel suggestion for a published post; icons on alerts, loading spinners, ≥ 44 px buttons below `md`), `components/social/facebook-post-workspace.tsx` (passes `publicationStatus` for the message only), Guide. No API, quota, AI, storage, publication, scheduling, migration or dependency change; cost confirmations, request ids and `disabled` rules unchanged. Tests: Facebook suites 103/103 (derived posts, image variants, scheduling, content); TypeScript, ESLint (touched files), `git diff --check` pass. Visual check at 375 / 768 / 1440 px with a static harness of the same markup (draft, scheduled, publishing, published; long title): 0 overflowing element vs 9–10 before at 375 and 1440 px; the real authenticated page still needs a founder check after deploy.

### Known limits (V1)

* No visual reference (the WordPress image is not sent to the model); angles are fixed (hero, lifestyle, detail).
* Posts created from an image: if the original draft is deleted, its variants are deleted (CASCADE) — the new posts keep their `image_url` (the file stays) but lose the link to the variant (`origin_image_variant_id` set to NULL).
* A failed image still counts as 1 unit (the call was launched).
* Stored variant files are not deleted when a draft is deleted (rows are, by CASCADE).
* `unknown` / `failed` / `cancelled` publications do not lock the image (only the four statuses above).

### Goal

Let the person choose the image attached to a Facebook draft: keep the WordPress article image (current behavior) or generate several alternative images for the same article, preview them and pick one.

### Scope

* The WordPress article image stays an option (and the default).
* "Generate image variants" for one article: several alternatives (count to define at implementation), stored with the `facebook-*` media profiles of TASK-050 (currently `planned`) under `images/facebook/`.
* Preview of every option; selecting one attaches it to the draft (`post_image_url` at publication).
* Generation never publishes anything on Facebook and never modifies the WordPress article.
* Independent from draft variants (TASK-103).

### Acceptance criteria

* The WordPress image is always selectable, even after variants were generated.
* Several variants can be generated for the same article, previewed and one selected for the draft.
* The selected image is the one sent at publication (immediate or scheduled).
* No Facebook call and no WordPress write during generation.
* Credits / rate limits follow the existing image-generation rules (CLAUDE.md credit order once TASK-011 exists).

---

## [TASK-102] Several Facebook Pages per project + Page suggestion by WordPress category

### Status: READY TO TEST (2026-11-19 — offline tests pass; **migrations 053 and 054 applied by the founder** in the Supabase SQL Editor (reported 2026-11-19; checks: mapping table / columns / FK and service_role SELECT read-only by the agent through PostgREST, UNIQUE key and service_role UPDATE confirmed by the founder with the DEPLOYMENT.md queries); committed and pushed to `main` 2026-11-19 (see "Deployment 2026-11-19"); **real validation pending** — TESTING.md checklist, founder approval required; no real Meta call, publication or schedule made by the agent). Documented 2026-11-13 as P1. Replaces TASK-068 decision 6 (one Page per project) — DECISIONS.md 2026-11-19.

### Goal

Connect several Facebook Pages to one project, choose the target Page for each publication, and get a suggested Page from the article's WordPress category (e.g. category "Sweaters" → Page "Crochet Sweater Pattern").

### Scope

* Keep existing connections working unchanged (the current Page becomes one of the project's Pages; e.g. "Crochet Blog EN" → "Crochet Sweater Pattern").
* Page selector per publication on `/facebook/[id]`.
* Mapping WordPress category → Facebook Page per project (managed on `/facebook` or the project page), used to pre-select a Page; the person can always change it.
* The target Page is shown before confirmation (publish now and schedule).
* Schema change (relax the UNIQUE constraint + category mapping) in the next free migration at implementation time, documented in DATABASE.md; RLS / token protections of migration 046 unchanged.

### Acceptance criteria

* Existing connections and published history still work without reconnecting.
* Several Pages can be connected to one project; each publication targets the chosen Page.
* For an article in a mapped category, the mapped Page is pre-selected; without a mapping, no silent choice is made.
* The confirmation dialog always names the target Page.
* Ownership checks cover the Page (a person can only publish to their own project's connected Pages).

### What ships (2026-11-19)

* **Migration 053** (`supabase/migrations/053_add_facebook_multiple_pages.sql` — 049 stays reserved, 046-052 untouched): `social_connections` UNIQUE (project_id, platform, external_account_id) instead of (project_id, platform) — existing rows unchanged; table `facebook_page_category_mappings` (project, WordPress category → Page id; UNIQUE (project, category); RLS with project / category / connected Page of the same project).
* `lib/social/facebook-pages.ts` (client-safe rules): `suggestFacebookPage()` (only Page / mapped category / ambiguous / none — never a silent choice), `otherPagePublication()` (one draft → one Page), `currentPublication()`, `resolvePublicationConnection()` (own connection, or the SAME Page reconnected in the same project — never another Page).
* Queries: `lib/queries/social-connections.ts` (upsert per Page, `listProjectFacebookConnections`, `findProjectPageConnection`), `lib/queries/facebook-page-mappings.ts` (new), `lib/queries/social-publications.ts` (`listPublicationsForGeneration`, current row per draft).
* Routes: publish / schedule refuse a second Page (`409 other_page_publication`, fails closed); retry / retry-comment / reschedule use the publication's own Page (`publicationConnection()` in `lib/social/facebook-server.ts`, relinks after a reconnect of the same Page); select = add or refresh a Page; new `PUT /api/projects/[id]/facebook-page-categories`. Cron unchanged (a deleted connection blocks the scheduled post until Reschedule).
* UI: `/facebook` — several Pages per project ("Add another Page", per-Page Verify / Reconnect / Disconnect, picker "Already connected" / Reconnect); `/facebook/[id]` — "Facebook Page" selector with the suggestion message, target Page in preview / dialogs, frozen Page once a publication holds it, Retry / Retry comment / Reschedule bound to that Page, alerts for a disconnected / reconnected Page; project page — "Facebook Pages" section with the category → Page list.
* Docs: DATABASE, API, UI_UX, DECISIONS, TESTING (+ real test checklist), PROJECT, CHANGELOG, in-app Guide ("Connecting Facebook", "Facebook Pages").

### Tests (2026-11-19)

New `tests/renderer/facebook-multi-pages.spec.ts` (17, Meta simulated, in-memory Supabase): second Page added / reconnect without duplicate / legacy row; cross-user / cross-project refusals (connections, publication resolution, mappings); Publish now and scheduled run → post + comment only on the chosen Page; one draft → one Page; suggestion rules and draft categories; mapping changed after scheduling → same Page; disconnect / reconnect → nothing sent, history kept, explicit Reschedule, Retry comment on the same post of the same Page. Results: 17/17; Facebook + Social suites 207/207; full renderer **1886/1886**; TypeScript, ESLint (touched files), `next build`, `git diff --check` pass (details in TESTING.md "Several Facebook Pages per project (TASK-102)").

### Follow-up 2026-11-19 (before deployment)

* Scope kept: one target Page per draft. The `409 other_page_publication` refusal is explained on `/facebook/[id]` (amber alert "Nothing was published: this post already has its Page." + the server message + why + **Create new post with this image**, a link to the "Post image" block `#facebook-post-image`); a post that holds its Page shows the same way out under the Page line when the project has 2+ Pages.
* Migration **054** versions the cron's `service_role` rights (exactly `SELECT, UPDATE` on `public.social_publications`); rights check added to the deployment test (TESTING.md step 0, DEPLOYMENT.md queries).
* Audit of the old (project_id, platform) uniqueness: the only code relying on it was the select route's upsert (now `project_id,platform,external_account_id`) and the detail page's `getProjectFacebookConnection()` (`maybeSingle()` by project — removed, replaced by `listProjectFacebookConnections()`); no other query, route, component or script reads one connection per project (publish / schedule / verify / disconnect / cron / retries all use the connection id).
* PGlite check of 053 + 054 (`tests/sql/053-054-facebook-pages-grants.verify.mjs`): 35/35.
* Tests: `facebook-multi-pages.spec.ts` 18/18; Facebook + Social suites 208/208; TypeScript, ESLint (touched files), `git diff --check` pass.

### Deployment 2026-11-19

* Migrations 054 and 053 applied by the founder before the deployment (never replay them). Commit `feat(facebook): several Facebook Pages per project (TASK-102)` pushed to `main` on 2026-11-19 (its SHA is the commit adding this line — `git log --grep TASK-102`); Vercel Production deployment of that commit triggered by the push.
* Real validation **not done yet**: TESTING.md "Several Facebook Pages per project (TASK-102)", starting with step 0 (rights check) then step 1 (existing connection still listed and Connected).

### Deployment order (founder) — exact (as planned; steps 1-3 done 2026-11-19)

1. Apply migration **054** (no change in production — rights already granted by hand; idempotent) and run the rights check (DEPLOYMENT.md).
2. Read-only pre-check: the UNIQUE key of `social_connections` is `social_connections_project_platform_key`.
3. Apply migration **053** (never replay 046-052). Until step 4, with the old code, only connecting / reconnecting a Page fails (`500 save_failed`, nothing written); everything else is unaffected.
4. Deploy TASK-102 immediately after.
5. With founder approval only: the real test checklist of TESTING.md "Several Facebook Pages per project (TASK-102)" (step 0 = rights check), then record the results here.

### Known limits

* Draft categories come from the OmniFlow article and the Content Stream saved with the draft; an existing WordPress post without a Content Stream gets no category suggestion (the person chooses when the project has several Pages).
* One draft → one Page (by design for TASK-102): another Page needs another draft ("Create new post with this image") until TASK-104.
* A scheduled post whose Page was disconnected then reconnected is not sent until "Reschedule" confirms it; if its time passes first, it becomes "failed" (page_disconnected) and can be scheduled again.

---

## [TASK-105] Image model choice for Pinterest images

### Status: IMPLEMENTED LOCALLY (2026-12-07) — offline tests pass; **migration 055 applied by the founder (reported 2026-12-07) — never replay or modify it**; committed and pushed with its documentation on 2026-12-07 (founder authorization; deployment status in the commit report); **real validation partial**: FLUX 3 Image only (two founder calls, database metadata verified — follow-up 3); the size policy after the correction and the other models are not validated in real (one image per model, founder approval each time).

### Goal

Choose the AI image model in the Pinterest image step: an "Image model" selector next to "Generate Images" (batch, selection regeneration) and in the "Regenerate image" dialog of a single Pin. Text models are unchanged.

### Decisions (founder, 2026-12-07)

* Catalog v1: the two current models (`openai/gpt-image-2.6-flare`, `openai/gpt-image-2.6-sunburst`) + `google/gemini-nano-banana-2.1`, `black-forest-labs/flux-3-image`, `bytedance-seed/seedream-5-5` — all OpenRouter (no new provider, no new adapter), resolution **1K** for the three new ones.
* **"Default (current routing)"** stays the default: flare for images without text, sunburst for text / AI design, exactly as before. An explicit model is used for **every** image call of the request; a Pin needing a capability the model lacks is refused before any call.
* Token-priced models are shown as **Variable** with the official $/M rates; the real cost comes from OpenRouter's `usage.cost`.
* **Catalog 2026-12-07.1** (founder request, same day): + `black-forest-labs/flux-3-1-image`, `recraft/recraft-v2`, `microsoft/mai-image-2.7-flash`, `qwen/qwen-image-2.1-turbo`, `qwen/qwen-image-2.1-pro` (all OpenRouter, existing adapter). `bytedance-seed/seedream-5-5` and `google/gemini-nano-banana-2.1` were already in the catalog — not duplicated. All seven requested ids exist on OpenRouter; none was replaced.
* **Seedream 5.5: "Variable / to be confirmed"** (founder, 2026-12-07): OpenRouter lists $0.02/image and a `high_resolution` variant at $0.035; which tier a 1K request is billed at is not stated by an official source, so no figure is shown or recorded (pricing type `to_confirm`) until it is.
* Migration **055** for per-image traceability and the frozen choice per generation.

### Implementation

* `config/image-models.json` (versioned catalog) validated by `lib/ai/image-models/catalog.ts` (Zod, strict: no URL or key field; key referenced by variable name from a per-provider allowlist; 2:3 required; parameters within `allowedParameters`; dated price with https source). `lib/ai/image-models/pricing.ts` (pure): public model shape, estimate, labels, compatibility.
* Shared wrapper: `generateImage()` accepts an optional server-resolved `modelChoice` and a `trace` (`lib/ai/services/image.ts`); the OpenRouter adapter sends `resolution` when configured and reports `usage.cost`. Facebook and WordPress call it unchanged (default routing).
* `POST /api/pinterest/generate-images`: optional `imageModel`; checks order auth → body (strict) → ownership → model (catalog, enabled, key) → Pins → compatibility → **then** rate limit → storage → atomic claim (`image_status` → processing + `generations.image_model_choice`). A batch retry keeps the stored model (`409 image_model_locked` otherwise); a selection is a new request and may change it.
* `pin_images`: provider, choice, parameters really sent, estimate (null when variable / unknown), real cost (null when not stated). Existing images untouched.
* UI: `components/pinterest/image-model-select.tsx`, `image-generation-confirm-dialog.tsx`; `generate-images-button.tsx`, `pin-table.tsx`, `editorial-workspace.tsx`, page `/pinterest/[id]` builds the public catalog on the server.

### Follow-up (2026-12-07, after the founder applied 055)

* **Migration 055 in production (checked 2026-12-07, read-only: SQL file + code deployed at `1ae213e`).** Applied by the founder while the TASK-105 code is **not deployed**. Impact on the version still in production: **none**. The migration only adds nullable columns without default (no rewrite, no backfill) and two CHECKs that only test the new columns; it creates or changes no function, trigger, view, grant or policy (RLS of `generations` / `pin_images` unchanged, the existing table grants cover the new columns). The deployed code writes `pin_images` with named columns (`pin-image-generation.ts`, recompose route: `image_model` copied, nothing else) and `generations` with named columns; `select('*')` reads only get extra keys nobody reads. So the old code never writes the new columns, the CHECKs cannot fire, and Pinterest image generation keeps working exactly as before. Rows written by the old code keep the new columns NULL, like historical rows; the new code reads a NULL `generations.image_model_choice` as `default`, the only routing the old code used — so a later retry stays consistent. Never replay 055 nor modify its file; no rollback.
* **Seedream estimate:** new pricing type `to_confirm` (catalog schema: `note` + dated https source, no figure allowed) → estimate kind `to_confirm`, labels "Variable / to be confirmed", `image_cost_estimate_usd` NULL, `image_generation_params.estimateKind = "to_confirm"`. To switch it to `per_image`: an official source (endpoint record or OpenRouter docs) must say which tier a 1K request uses — an observed `usage.cost` is evidence to record here, not a source by itself.
* **Real cost:** stays NULL when the response has no numeric `usage.cost` ≥ 0 (absent, null, string, negative, NaN), never 0 and never the estimate; a Pin with several calls gets a real cost only when every call stated one; a stated `0` is kept as 0 (provider fact). Estimate and real cost are separate columns and are never copied into each other.
* **Double click:** tested with **two concurrent server requests** that both read the generation as `none` before either claims it (fake reads return snapshots, delayed) — two claim attempts, one 200 + one 409 `conflict`, one paid call; also for a single-Pin regeneration with two different models (one call, one model recorded). Mutation check: with the claim condition removed, both tests fail.
* **Real validation clarified** (TESTING.md): catalog entry chosen ≠ model really called ≠ "Default (current routing)"; testing Default does not validate explicit Flare / Sunburst (different code path and record). First step: **one image with one extra model (FLUX 3 Image), then stop for founder validation**.
* **ESLint scope:** project code (tracked files and the new TASK-105 files) clean with `--ignore-pattern ".claude/**"`; a full `npx eslint .` reports 2 `no-require-imports` errors only in the founder's **untracked** `.claude/hooks/graphify-reminder.js` — out of scope, not modified.

### Follow-up 2 (2026-12-07): readable selector + 5 more models

* **Selector:** the field is `sm:w-72` (full row on mobile) and shows the full name as a tooltip; the menu opens below the field (`alignItemWithTrigger={false}`, `align="start"`), may be wider than the field (up to 26rem) and is bounded by `--available-width` (no horizontal scroll); labels wrap (the shared `SelectItem` keeps `pr-8` for the check, the check is aligned to the first line). Only `components/pinterest/image-model-select.tsx` changed; the shared `components/ui/select.tsx` is untouched; keyboard behaviour is Base UI's.
* **Catalog 2026-12-07.1** — checked on the official OpenRouter metadata (`GET /api/v1/images/models` and `/api/v1/images/models/{id}/endpoints`, public, no generation) and the OpenRouter image request reference (only `model` is required; `resolution` is a tier, pixel sizes derived per provider):

| Catalog id | OpenRouter id | Request | References | Price (2026-12-07) |
| --- | --- | --- | --- | --- |
| `flux-3.1-image` | `black-forest-labs/flux-3-1-image` | 2:3, `resolution 1K`, `quality high` | 10 | $0.015 / image (`high_1k`; references not billed) |
| `recraft-v2` | `recraft/recraft-v2` | 2:3 only (no resolution / quality parameter) | **0** → disabled with the reason for AI-generated design Pins | $0.022 / image |
| `mai-image-2.7-flash` | `microsoft/mai-image-2.7-flash` (Azure) | 2:3 only | 5 | Variable: $1.75 / M text input, $2.5 / M image input, $10 / M image output tokens |
| `qwen-image-2.1-turbo` | `qwen/qwen-image-2.1-turbo` | 2:3, `resolution 1K` | 10 | $0.0184 / image (references $0) |
| `qwen-image-2.1-pro` | `qwen/qwen-image-2.1-pro` | 2:3, `resolution 1K` | 10 | $0.046 / image (references $0) |

  No price was ambiguous for these five at the chosen request (FLUX 3.1 sends `quality: high` explicitly so the `high_1k` variant applies). Output pixel size: **not confirmed** for any of them (see the open issue below).
* **Real tests — FLUX 3 Image, done on purpose by the founder (reported 2026-12-07; local server, production Supabase + R2, generation `65df3026-…`):** two paid calls, image obtained, OpenRouter activity confirmed by the founder, **0.048 USD each, 0.096 USD in total**. What the agent saw itself (dev server log): call 1 on the AI-generated design Pin `e0554e80-…` returned **832×1248** and the AI-design check refused it (`expected 1000x1500`, previous image kept, nothing stored); call 2 on Pin `1d042662-…` (photo path) was **stored at 832×1248** (`pinterest-pin 832x1248 → 832x1248 jpeg q88 130KB`), i.e. under the 1000×1500 Pinterest target. **Not verified with evidence:** the `pin_images` / `generations` metadata in the database (the founder's read-only SQL of TESTING.md not run yet), and every other model (none validated in real). **Size issue found by these calls:** at "1K" + 2:3, FLUX 3 returns 832×1248 and the `pinterest-pin` profile never enlarges — fixed by follow-up 3 below (one size policy, announced before the call).
* Tests: `image-model-choice.spec.ts` **50** (catalog of 10 without duplicate, prices / references of the 5 added, each added model → its own id and only its published parameters, Recraft refused for a reference before any request and disabled with the reason, Qwen Image 2.1 Pro chosen for a batch → called and recorded, selector layout markers).

### Follow-up 3 (2026-12-07): one output size policy for every Pinterest mode

* **Cause of the two FLUX results** (both 832×1248, server log): the request sends `aspect_ratio 2:3` + `resolution 1K` and no pixel size — "1K" is a provider tier, not 1024 px; BFL returned ~1 MP (832×1248). The `pinterest-pin` profile resizes with `withoutEnlargement`, so an image smaller than 1000×1500 keeps its size. Call 1 (AI-generated design) then hit an extra exact `1000x1500` check that only that path had (written when every model returned 1024×1536) → refused **after** the paid call. Call 2 (photo path) had no size check → stored at 832×1248 while the confirmation said "stored 1000×1500". Two paths, two rules, and a confirmation that promised a size nothing guaranteed.
* **Policy (`lib/pinterest/pin-image-size.ts`, shared by the confirmation and the server):** target 1000×1500 (profile unchanged); a model image is stored at **min(received, target) per side** — larger → reduced (centred cover inside the existing 1 % 2:3 tolerance), smaller → kept at its own size, **never enlarged**; not 2:3 → refused, as before. The media profiles and the other platforms are untouched.

| Mode | Stored pixels | Before the call (confirmation) | After the call |
| --- | --- | --- | --- |
| Classic / Photo only / AI Integrated (model image) | min(received, 1000×1500) | 1000×1500 when the request sends 1024×1536 (Default and GPT entries, non-AI-Integrated); the size observed in tests when real calls showed one (FLUX 3: "Size observed in tests: 832×1248 … Not guaranteed for later calls") — neither a requested nor an observed size is presented as a provider guarantee; otherwise "Final size not guaranteed" | received size read from the bytes; stored file checked = min(received, target) |
| AI-generated design (numbered Pin, model image) | same as above — **no longer refused when smaller** | same as above (AI Integrated calls never send a pixel size) | same check (replaces the exact 1000×1500 check) |
| Composed Pins (Hero, Step-by-step, Materials…) | always 1000×1500 (OmniFlow layout) | "OmniFlow renders the layout at 1000×1500; each model photo is fitted into its panel (enlarged if smaller)" — existing composer rule, now stated | existing exact check; every received photo size recorded |
| Numbered Pin on its article photo | 1000×1500 (no image call) | nothing to announce | unchanged |

  No mode now requires a model image of exactly 1000×1500, so no model is blocked for size; the confirmation states what each kind of Pin in the request will get.
* **Higher tier:** not configured. OpenRouter publishes tier names and prices, not pixel sizes (FLUX 3: 768 $0.041, 1K $0.048, 1.5K $0.07, 2K $0.10, 4K $0.607 — read 2026-12-07); no documented tier is known to reach 1000×1500, so no paid tier change was made. FLUX 3 at 1.5K ($0.07, +46 %) is a candidate to verify with **one** real call, with founder approval.
* **Catalog 2026-12-07.2:** optional `observedOutput` per entry (size, tier it was seen with — must equal `request.resolution` —, date, number of calls, source). Only FLUX 3 has one: 832×1248 at 1K, 2 calls (founder tests). Estimates unchanged (no tier changed).
* **Records:** `pin_images.image_generation_params.dimensions` = `{ target, output, received[], stored, targetMet }` (jsonb of 055, **no migration**); requested parameters stay in `calls[].params` (size, or aspect ratio + tier). `received` is read from the provider bytes, `stored` is the stored file.
* **After a successful call:** nothing regenerates automatically (one call per image, the batch "Retry" is a user action). A Pin that fails after paid calls now logs one line: number of calls, received sizes, provider cost or "not stated", "nothing stored, not retried automatically". **Keeping the provider result to resume without a second charge — examined, not built:** it would need a private holding object (R2), a pointer and an expiry, an owner-checked resume action and UI; it only helps transient failures (storage / database), not a wrong ratio, which would fail again the same way. Recorded as backlog **TASK-106** (not implemented).
* Tests (offline, no paid call): `image-model-choice.spec.ts` **62** (policy vs the real optimizer for 832×1248, 1000×1500, 1024×1536, 2048×3072, mixed and wrong ratios; Pin kinds; announcement per model and mode; route with FLUX at 832×1248 / 1000×1500 / 2048×3072 / 1024×1024 — requested, received and stored recorded, announced = stored, wrong ratio logged without retry; default routing 1024×1536 → 1000×1500); `pinterest-listicle.spec.ts` +4 (AI-generated design at 832×1248 / 1000×1500 / 2048×3072 stored as announced, wrong ratio logged, one call); `pinterest-composer.spec.ts` +3 (Step-by-step layout always 1000×1500 with 832×1248, 2048×3072 or square photos, all received sizes recorded). Full renderer run alone (no ESLint or other process in parallel, 2026-12-07): **1956 passed, 0 failed** (an earlier run with a browser check in parallel had 1955 + the `pinterest-local-contrast` timing ratio at 4.25× vs. limit 4×; 3.10× in the clean run). TypeScript, ESLint (changed files), `git diff --check` pass.
* **Confirmation checked on the real local UI (2026-12-07, no generation):** generation `65df3026-…`, 12 Pins selected, FLUX 3 Image and Default, at 1440 and 375 px — dialog inside the viewport, no horizontal overflow; FLUX 3: "Size observed in tests: 832×1248 (2 real calls …), below 1000×1500. Not guaranteed for later calls …", Request 2:3 · 1K, ~$0.576 for 12 images; Default: "Final size not guaranteed …" (these 12 Pins are AI Integrated: no pixel size is sent). Every request to the generation route was blocked in the browser (none attempted); only Cancel was clicked. The "requested 1024×1536" line has no Pin of that kind on this page — covered offline only.
* **Database metadata of the FLUX 3 test verified by the founder (read-only SQL of TESTING.md, 2026-12-07):** Pin `1d042662-6e74-4531-82da-fd25fd001f2f` — version 2 active and used as the Pin media (`is_pin_media = true`), `image_model = black-forest-labs/flux-3-image`, `image_provider = openrouter`, `image_model_choice = flux-3-image`, 1 call, estimate **0.0480 USD**, real cost **0.048000 USD**; its previous version kept, inactive. Pin `e0554e80-7562-4e27-ab27-0e88325730e9` — only its initial version: **no version created by the refused call**. `dimensions` NULL, as expected (both calls predate follow-up 3). **Still not validated in real:** the `dimensions` record and the size policy after the correction (no call made since), and every other model.

### Out of scope (v1)

Selector for Facebook / WordPress images, the Social Content Studio Pinterest cards (`article-pin-results.tsx`) and "Regenerate complete Pins" (all keep the default routing, recorded as `default`); credits (TASK-011).

### Validation

Offline: `tests/renderer/image-model-choice.spec.ts` (**46**, was 39) + full renderer suite **1933 passed** (1887 before TASK-105), TypeScript, ESLint (project scope, see above), production build, `git diff --check`. Real test: TESTING.md "TASK-105 real validation" — FLUX 3 Image done (two founder calls, metadata verified 2026-12-07); after-correction sizes and the other models not done; migration 055 already applied; one image per model, founder approval before each.

---

## [TASK-106] Recover a paid image result after a storage or database failure

### Status: BACKLOG (added 2026-12-07 at the founder's request — not started, no code; do not implement before the founder schedules it)

### Problem

A Pinterest image call is billed as soon as the provider answers. If what follows fails — media processing (other than a refused size or ratio), the upload to R2, the `pin_images` insert or the `pins` update — nothing is stored and the paid result is lost: the user can only regenerate, which is a second charge. Since TASK-105 follow-up 3 the server logs the paid calls of such a failure (count, received sizes, provider cost), but keeps nothing to resume from.

### Expected scope (to confirm before starting)

* Keep the provider result of a failed Pin for a short time in private storage (never public, never sent to the browser), with its owner, Pin, generation, model choice, call trace and cost.
* An owner-checked "Resume" action that finishes storing from the kept result, with no new image call and no new charge; the kept result expires and is deleted.
* Only for transient failures (storage, database). A result refused by the policy (not 2:3, size check) is not resumable: resuming would fail the same way.
* Recorded like any image (`image_generation_params`, real cost of the original call, never billed twice); quota and rate limit unchanged.

### Open questions

Holding place (R2 private prefix or Supabase private bucket), retention time, whether a table or a column is needed (migration — founder approval), UI placement (batch result, single Pin), what happens when the Pin was regenerated or deleted meanwhile.

### Origin

TASK-105 follow-up 3 ("After a successful call", resume examined, not built).

---

## [TASK-104] Publication on several Facebook Pages in one action

### Status: PLANNED (next — documented 2026-11-19; depends on TASK-102; not started, no code)

### Goal

Publish or schedule one reviewed Facebook post on several of the project's connected Pages in a single confirmation, with a separate result and history per Page.

### Scope

* Select several Pages (among the project's connected Pages) on `/facebook/[id]`; the confirmation lists every target Page.
* Publish now, or schedule (same date / time / time zone for every Page), on each selected Page.
* Result and history per Page: one `social_publications` row per (draft, Page) — status, Facebook link, first comment and errors per Page.
* Retry only the failures: Retry / Retry comment act on the failed Pages only and never post again on a Page where the post (or comment) already succeeded (UNIQUE (draft, Page), lookup before any resend — TASK-068 / TASK-100 rules).
* Lifts the TASK-102 rule "one draft → one Page" only for this explicit multi-Page action; the suggestion by category stays a pre-selection.
* **Same content, no AI**: publishing one reviewed post on several Pages reuses the same saved text, call to action, first comment and image — it never regenerates the text and never consumes AI quota (only the existing `social/facebook-publish` limit applies, no trial unit). Different texts per Page stay the job of "Create new post with this image".
* **Independent per Page**: each Page gets its own `social_publications` row — its own status, Facebook link, first comment, errors, schedule (reschedule / cancel per Page) and its own Retry / Retry comment; a failure or a retry on one Page never touches the others.

### Acceptance criteria

* N selected Pages → at most one post (and one first comment) per Page; a partial failure leaves the successes untouched.
* No text generation and no AI quota consumed by the multi-Page action (same saved content on every Page).
* The history shows each Page's result; retries target the failed Pages only, with no duplicate on the others.
* Ownership: every Page is checked server-side (user + project), tokens stay on the server.
* Offline tests with Meta simulated; real test with founder approval only.

### Out of scope

Different texts / images per Page (use separate drafts), cross-project publication, Instagram.

---

## [TASK-103] Facebook draft variants (optional)

### Status: PARTIALLY COVERED (2026-11-18) by the TASK-101 extension "Create new post with this image" (several drafts per article, each with its own angle and text, same checks, nothing published, limits per draft — see TASK-101). Still open: the count selector at first generation.

### Goal

Choose how many Facebook drafts to generate for one article, each with a distinct text and angle.

### Scope

* Count selector on generation (limit to define at implementation); one saved draft per variant in `social_content_generations`.
* Distinct angles and texts (no near-duplicates), same fact checks as `facebook-post-v1`.
* Independent from image variants (TASK-101): each draft keeps the default image choice.

### Acceptance criteria

* N drafts are generated and saved for one article; each has a visibly different angle and text.
* Every draft passes the existing checks (language, numbers, no invented facts, link wording).
* Nothing is published during generation.
* Generation limits apply per draft.

---

## [TASK-069] Legal pages (Terms, Privacy, GDPR, Cookies, Data Deletion, Legal Notice)

### Status: READY TO TEST (2026-10-18 — offline tests pass; operator placeholders to fill by the founder)

### Goal

Give OmniFlow the legal pages a SaaS needs — and that Meta requires before the Facebook app can go Live — public, linked from a footer.

### Founder decisions (2026-10-18)

1. Operator: individual entrepreneur; name, address, registration, contact email as `[…]` placeholders for now.
2. English pages.
3. Pages: Terms of Service, Privacy Policy, GDPR, Cookie Policy, Data Deletion, Legal Notice.

### What ships

* `lib/legal/routes.ts` (route list + `isLegalPath`), `lib/legal/content.ts` (operator placeholders, `LEGAL_LAST_UPDATED`, the six pages as data), `components/legal/legal-document.tsx`, `components/layout/site-footer.tsx`.
* `app/(legal)/` layout + six pages. `lib/supabase/middleware.ts`: legal paths pass through for everyone (no `/login` redirect when signed out, no `/dashboard` redirect when signed in).
* Footer on the auth layout; legal links in the sidebar footer; consent line on `/register`.
* Docs: UI_UX, TESTING, DEPLOYMENT (Meta legal URLs), CHANGELOG; Guide "Privacy & Legal".

### Success Criteria

* The six pages open signed out and signed in; links visible on `/login`, `/register`, legal pages and the sidebar.
* Content matches the code (processors, Facebook scopes, cookies, storage keys) — `tests/renderer/legal-pages.spec.ts`.

### Remaining (founder)

1. Replace the `[…]` values of `legalOperator` in `lib/legal/content.ts` (name, address, registration, VAT, email, country) and check the host addresses in the Legal Notice.
2. Have the texts reviewed by a legal professional if possible — they are a sound base, not legal advice.
3. Enter the Privacy Policy, Terms and Data deletion instructions URLs in the Meta app (DEPLOYMENT.md step 8).
4. Update the pages whenever a provider, payments or a new platform connection is added.

## [TASK-080] Pinterest Detailed Tutorial Infographic

### Status: PLANNED (future — documented 2026-10-28, not started, not the active task; no code, no migration). Replaces the withdrawn TASK-079 Step-by-step format (2026-10-29); the option stays unavailable until this task is really implemented and tested.

### Priority

P2 — after TASK-079 (Template Composer, incl. the Step-by-step improvement) is committed and validated in real conditions.

### Goal

An advanced Pinterest format that produces a multi-panel tutorial infographic for an article — the kind of visual sheet used for amigurumi / crochet patterns, Clay projects, recipes, DIY and "materials + steps" guides. It may contain: main title, finished-project image, Materials or Ingredients, Tools, 6–10 visual steps with step numbers and exact instructions, assembly, final result, optional CTA.

### Planned architecture

* The image model generates **only** pictures: the finished project, the step images, objects and scenes. It never writes instructions, numbers or long text.
* OmniFlow composes the final 1000×1500 image deterministically (Sharp / SVG, reusing `lib/pinterest/composer/`) and adds titles, numbers, materials, tools, instructions, boxes, arrows, labels and the CTA.

### Rules

* The article is the source of truth; every text comes verbatim from the article — no invented number, material, tool, step or technique.
* Each panel keeps its source section; the main subject stays visible.
* 1000×1500 output; EN, DE, FR and ES; readable on a phone.
* Panel count adapted to the real content: compact 6–8 panels recommended for Pinterest; a detailed 10–16 panel version may be studied later.
* A cost confirmation is shown before any generation that uses several image calls.

### Planned phases

1. **Audit & architecture** — image-model capabilities, existing Sharp/SVG composer, data model, step selection, layout system, maximum cost per Pin.
2. **Deterministic composition** — multi-panel template, reliable text rendering, materials and tools, titles and numbers, step panels, final result.
3. **Image generation** — one image per important step, subject check per section, invented-element check, in-memory intermediate images (cleanup), final storage on Supabase or R2.
4. **Interface** — explicit option in the Pinterest generator, estimated number of image calls, confirmation before generation, format preview, regenerate the infographic.

### Design requirements (founder, 2026-10-29)

Learned from the withdrawn Step-by-step: its v2 checked each step against its own section only, so a step section that does not repeat the project name (e.g. "Continuous Body & Head") was refused ("…does not name amigurumi"), and the result read as a list of titles, not a tutorial.

* The H1 / the article's main subject defines the **global project**; every step section **inherits** it — "Continuous Body & Head" is a step of the amigurumi, the section does not need to repeat "amigurumi".
* Steps are chosen among the real making actions; Overview, Materials, Tools, Abbreviations and Notes are never visual steps.
* Every panel has a `sectionId`.
* Step images are generated separately, one per step.
* All text is added by OmniFlow, never by the image model; materials, numbers and instructions come exactly from the article; nothing is invented.
* Option name: **Pinterest Detailed Tutorial Infographic**; unavailable in the selector until implemented and tested.

### Depends On

TASK-079 (Template Composer: Hero, Materials & tools, deterministic text rendering), TASK-077 (visual subject contract per section), TASK-049 / TASK-050 (R2 storage, `pinterest-pin` optimization). Related: TASK-047 (Crochet / Clay pattern mode), TASK-011 (Credits — multi-call cost).

### Out of scope

UTM, CSV export, Destination URL, scheduling, Pinterest publication, Facebook, Medium, WordPress, Pinterest scraping, automatic copy of Pinterest images, Pinterest metrics.

### Success Criteria

To be defined in Phase 1 (audit).

# COMPLETED TASKS

## [TASK-FIX-050] WordPress publish — focus keyword and tags per method — 2026-09-26

Status: implemented and committed; validated by the offline tests and the founder's manual test.

* Note: La validation d'écriture réelle sur Rank Math et la vérification finale des tags sur le site WordPress n'ont pas été exécutées, afin d'éviter une consommation supplémentaire d'API payante. Les tests offline et les mocks couvrent le comportement attendu. À vérifier ultérieurement si un problème Rank Math ou tags est signalé.

* Goal: correct Rank Math focus keyword and non-empty tags for every generation method, from stored data only.
* Files: `lib/wordpress/tags.ts`, `lib/wordpress/publish-post.ts`, `lib/queries/wordpress.ts` (`getPinsSeoSource()`), `app/api/wordpress/[id]/publish/route.ts`, `tests/renderer/wordpress-publish-seo.spec.ts`, docs (API, CHANGELOG, TASKS), `lib/guide/content.ts`.
* Decisions: tag source order seo_keywords → Pin keywords → focus keyword (spec order); Pins focus keyword only when all selected Pins share one Pinterest keyword; URL keyword trusted only on a completed generation.
* Remaining: with max 8 tags, the first Pin's keywords can fill most slots; the URL method has no seo_keywords, so it usually gets a single tag.

## [TASK-FIX-049] WordPress publish — slug, excerpt, tags, Rank Math — 2026-09-26

Status: implemented and committed with TASK-FIX-050 (see its note on the live Rank Math check).

* Goal: send a complete WordPress post (H1 title, slug, excerpt, categories, tags, featured image, status/date) and Rank Math SEO meta without ever blocking the publish on Rank Math.
* Files: `lib/wordpress/rest-client.ts` (excerpt/slug/tags fields, `findOrCreateTag()`), new `lib/wordpress/tags.ts`, new `lib/wordpress/seo/rank-math.ts`, new `lib/wordpress/publish-post.ts`, `app/api/wordpress/[id]/publish/route.ts`, `components/wordpress/publish-control.tsx` (warning toasts), new `tests/renderer/wordpress-publish-seo.spec.ts`, docs (API, CHANGELOG, TASKS), `lib/guide/content.ts`.
* Decisions: meta_title goes to Rank Math only; excerpt = meta_description (no separate field); no tag minimum; Pins-method `keyword` (pin-title label) not used as tag/focus keyword; canonical URL supported by the adapter but never derived.
* Remaining: live Rank Math write check; outline keywords are not persisted, so Pins/URL articles often get few tags; internal links and Yoast out of scope.

## [TASK-FIX-046] WordPress Quality Report V1 on the review page — 2026-09-26

Status: implemented and committed (`46564d5`); migration 037 applied (verified 2026-10-11).

* Goal: persist the Quality Gate V1 report with the generation, return it from the detail read, show it on `/wordpress/[id]`, informational only.
* Files: new `supabase/migrations/037_add_wordpress_quality_report.sql`, new `lib/wordpress/quality-report.ts` (Zod schema, parse, best-effort save), new `lib/wordpress/quality-report-view.ts` (display model), new `components/wordpress/article-quality-report.tsx`, `app/(dashboard)/wordpress/[id]/page.tsx`, `lib/queries/wordpress.ts`, `types/wordpress.ts`, the three `app/api/wordpress/generate*/route.ts`, new `tests/renderer/wordpress-quality-report.spec.ts`.
* Decision: stored on `wordpress_generations` (the generation row already carries every generation option and its RLS covers the row); no `GET` endpoint added — the review page is a Server Component reading through `getWordPressArticleByGenerationId()`, which is the detail read path.
* Remaining: live check after applying 037 (RLS write + real render); the card is not shown in WordPress History.

## [TASK-FIX-045] WordPress Article Quality Gate V1 — 2026-09-26

Status: implemented and committed; thresholds to tune after real generations.

* Goal: flag quality problems of a generated WordPress article with deterministic checks before review/export.
* Files: new `lib/wordpress/quality-check.ts`, `lib/wordpress/generate-article.ts`, `generate-article-from-url.ts`, the three `app/api/wordpress/generate*/route.ts`, `lib/ai/services/text.ts` + `lib/ai/providers/openrouter.ts` (optional `onFinish` for `finish_reason`), new `tests/renderer/wordpress-quality-check.spec.ts`.
* Success criteria met offline: every requested check implemented with passed / warning / failed, aggregated status, report attached to all three methods and returned by the routes, truncation detected from the real `finish_reason`.
* Remaining: the report is not persisted nor shown on `/wordpress/[id]` (needs a migration + UI); the language check is a stopword heuristic (EN/DE/ES/FR); generic-phrase list is short and English-first.

## [TASK-FIX-044] WordPress pipeline P0 quality fixes — 2026-09-26

Status: implemented, committed and pushed (`8e254b7`); quality validated through the later WordPress work (TASK-FIX-045…057).

* Goal: fix the P0 quality issues found by `docs/tasks/AUDIT-WORDPRESS-PIPELINE-AND-MODELS-2026-09-26.md` without changing the model, `.env`, Pinterest images/generator, credits, migrations, CSV or the Social Content Studio.
* Files: `lib/ai/prompts/seo-guidelines.ts`, `wordpress-outline-prompt.ts`, `wordpress-from-pins-prompt.ts`, `wordpress-article-prompt.ts`, `lib/ai/services/external-link.ts`, `lib/wordpress/generate-article.ts`, `generate-article-from-url.ts`, new `lib/wordpress/faq-section.ts`, `app/api/wordpress/generate-from-pins/route.ts` (reads `generations.keyword`), new `tests/renderer/wordpress-pipeline-quality.spec.ts`.
* Success criteria met offline: real keyword + Brand Profile reach the article prompt; `generations.keyword` wins for Pins with `deriveThemeKeyword()` as fallback; no web-search instruction and no invented URL allowed in any WordPress prompt; anti-fabrication rules present; small/medium/large ranges respected; FAQ/H3 toggles respected; FAQ visible exactly once when enabled, absent when disabled; Pinterest images untouched; no Keyword/Pins regression.
* Remaining: `wordpress_generations.keyword` for Pins still stores the joined pin titles (display label); the FAQ is not yet persisted as structured data nor emitted as FAQPage schema (needs a migration); anti-fabrication is prompt-level only (no automated fact check).

## [TASK-FIX-042] Operational Command Center — 2026-09-25

Status: implemented, committed and pushed (`a98c34c`); migrations 033 / 034 applied (verified 2026-10-11).

* Goal: answer daily "which stream/board do I work on today, which board is covered and until when, where is the buffer short, when is the Sunday review due" from real data, keeping every existing metric and action.
* Allowed scope: dashboard page + components, `lib/dashboard/*`, new `tasks`/`task_occurrences` tables + `/api/tasks*` routes (founder decision), docs. Pinterest generation, AI providers, CSV, renderer and generation routes untouched.
* Success criteria met offline: `required_buffer = pins/day × buffer days`, `missing = max(0, required − planned)`; coverage date from real planned dates; a board covered until Oct 5 is On track with no recommendation; under-buffer streams are Needs content / Create now; the stream that runs out first is the focus; the Sunday review shows Due Sunday / Due soon / Overdue and stays Overdue until completed; created / planned / planned-date-passed / unscheduled are separate; no mock data; Today's Priorities persisted.
* Validation: `tsc` pass, ESLint pass, 55/55 new/updated offline specs (also under TZ=UTC and Europe/Paris), full Playwright 276 pass / 84 skipped (auth-gated) / 2 pre-existing unrelated Pinterest failures, `next build` pass, `git diff --check` clean.
* Record: docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md §15.

## [TASK-041] Pinterest AI Integrated — Phase 2 Generation Modes — 2026-09-20

* `/pinterest` now offers a Generation mode: `AI Integrated` (default, Recommended), `Photo Only`, and `Legacy Composite` (badged Legacy). AI Integrated exposes Creative format, Pinterest strategy (+ manual Angle), Headline / Subtitle / CTA text modes (Generate with AI / Use exact text / None where allowed), Maximum text lines, per-field importance, and a read-only Effective language inherited from the project.
* Strict server contract: `generatePinsSchema` is a discriminated union on `generationMode` (missing value = `legacy-composite`, so old payloads are unchanged). No client field can select a provider or model.
* AI Integrated pins persist `visual_format = ai-integrated` and the resolved final text under `image_analysis._pinterestAiIntegrated`; the image prompt quotes the approved strings and bans any other text, logo or watermark. Sharp re-encodes the returned file to strip embedded metadata (EXIF, XMP, C2PA — TASK-FIX-033) and validates it (readable format, 2:3 ±0.01, non-empty); no SVG/Sharp text or banner is ever drawn on the new paths.
* Follow-up (2026-09-23): importance `None` for Headline / Subtitle / CTA disables the element (not generated, not persisted — `text.<element>` is `null` — not rendered, no line consumed); exact text + `None` and all-three-disabled are rejected with 400. See `docs/CHANGELOG.md`, `docs/API.md`.
* `Photo Only` persists `visual_format = photo-only` (no text, no banner). Legacy `photo` / `text-overlay` branches, recomposition gating and Quality Gate are untouched.
* No migration (`pins.visual_format` is unconstrained text), no new route/table/provider/package, no `.env.local` change. Guide, API, DATABASE, UI_UX, PROJECT and TESTING documentation updated.
* Validation: tsc, ESLint, renderer 178/178 (29 AI Integrated offline cases; provider calls use a stubbed `fetch`), production build. No paid image request.
* Correction 2026-09-21: the TASK-013 reference upload is removed from `AI Integrated` (replaced by a "coming soon" note) and rejected server-side for `ai-integrated` / `photo-only` before any Vision call; `Legacy Composite` unchanged. See the addendum in the Phase 2 task file.
* Phase 2 continuation (2026-09-21): Pin cards/details/review display clear mode labels; AI Integrated and Photo Only never display unavailable legacy templates or Quality Gate states. Batch Review layout metrics apply only to Legacy Composite Pins. Historical Pins without `_pinterestAiIntegrated` remain readable.
* Form reorganization 2026-09-21: `/pinterest` is grouped into Project context → Board → Keyword → Generation mode → AI Integrated settings with one help sentence per section (presentation only; no field, default, validation, payload or route change). See `docs/UI_UX.md`.
* Production fix: `POST /api/pinterest/generate` no longer `JSON.parse`s the planning response directly. A truncated plan (`Unterminated string in JSON at position 11038` for 7 German AI Integrated pins, cut by the output-token ceiling) is now rejected by `parsePinterestGenerationPlan()` with HTTP 422 `invalid_pin_plan` before any pin or image work; AI Integrated gets a larger output budget for `integratedText`. See `docs/CHANGELOG.md`.
* Metadata fix: AI Integrated and Photo Only images no longer keep the provider's embedded metadata (the C2PA `caBX` manifest was present in the configured model's output): `sanitizeFinalPinterestImage()` re-encodes them before storage (lossless for PNG), and the unused `preserveOriginal` adapter option was removed. Images already stored are unchanged. See the Phase 2 task file addendum.
* Full record: `docs/tasks/TASK-041-PINTEREST-AI-INTEGRATED-PHASE-2.md`.

## [TASK-041] Pinterest AI Integrated — Phase 1/1.1 Model Benchmark + Safe Preflight — 2026-09-20

* Added `scripts/pinterest-ai-benchmark.ts`, a standalone Node 22 TypeScript runner with strict dry-run default and explicit `--execute` opt-in.
* Candidate models come only from the active image environment configuration or exact repeated `--model provider:model-id` arguments; duplicate ids are removed and no aliases are invented.
* Execute mode performs OpenRouter model discovery before generation, checks advertised 2:3/reference/quality capabilities, sends `quality=high` when supported and never sends `low`.
* Added the four requested Crochet/Home Decor fixtures with exact EN/DE typography and no invented CTA for fixtures that do not define one.
* Provider images are saved unchanged under Git-ignored `.benchmark-output/`; Sharp only records technical metadata and never composes text.
* Added nullable human evaluation fields and PASS/NEEDS_REVIEW/FAIL calculation. A generated image starts at NEEDS_REVIEW; technical ratio inspection alone can never mark it PASS.
* Added offline coverage for CLI parsing, fixtures, configured-model deduplication, dry-run network isolation and evaluation calculation.
* No database, migration, credit, UI, production route, prompt-engine or legacy renderer change. No paid execution, commit or push.
* Phase 1.1 adds a discovery-only `--preflight`, fixture-scoped references, four-model shortlist, endpoint capability validation, per-model parameter resolution and future-cost estimation. All four exact slugs passed the live discovery preflight on 2026-09-20; no image endpoint was called.
* Phase 1.2 adds explicit fixture filtering, a required hard `--max-calls` ceiling, per-result manual-review criteria, `benchmark-summary.json`, and a local comparison page. The authorized run attempted exactly 8 calls, generated 8 images, recorded 0 failures and returned a total provider cost of $0.5239775. No reference or retry was used.
* Renumbered from the provisional TASK-038 to TASK-041 because TASK-FIX-038, TASK-FIX-039 and TASK-FIX-040 already occupy those numeric suffixes; 041 is the first suffix free across both task namespaces.
* Full implementation record: `docs/tasks/TASK-041-PINTEREST-AI-INTEGRATED-PHASE-1.md`.

## [TASK-FIX-040] WordPress Generator Reorg — 2026-09-16

* First targeted UX/UI pass on `/wordpress/blog-post` (`app/(dashboard)/wordpress/blog-post/page.tsx`, `components/wordpress/article-form.tsx`) — pure reorg + read-only additions, zero change to defaults, validation, prompts, Zod schemas, API payloads, rate limiting, generation, saving, or publishing. Not a Command Center Phase 2 sub-phase (that document's own "Phase 2b" already names something else — persistent manual tasks); cross-referenced from `docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md` §14d only because it surfaces Content Streams read-only
* New visual order: Project Context (Project, WordPress connection status, Language, Category, matching Content Stream(s)) → Article Source (Keyword/External Source, unchanged) → Article Settings (Article Type/Size/Tone of Voice, always visible) → Advanced Options (Point of View, Target Country, Hook Brief, Structure, SEO Keywords, External Linking — collapsed by default, `Collapsible`) → Generation Summary (read-only recap) → submit
* `article-form.tsx` (~920 lines) split into 5 presentational components: `article-form-project-context.tsx`, `article-form-source.tsx`, `article-form-settings.tsx`, `article-form-advanced.tsx`, `article-form-summary.tsx` — all state and both `handleSubmit`/`handleSuggestKeywords` handlers stay in `article-form.tsx`, unchanged; label maps centralized in `lib/wordpress/article-form-labels.ts`
* WordPress connection status and matching Content Stream(s) are both read-only, informational, server-fetched props — `app/(dashboard)/wordpress/blog-post/page.tsx` fetches `wordpress_sites`/`content_streams` once for every owned project (`.in('project_id', ...)`, RLS-scoped), so switching Project client-side never triggers a new fetch; two pure lookups (`lib/wordpress/project-context.ts`: `findSiteForProject`, `findContentStreamsForCategory`) resolve the current selection. No new relation created — the Content Stream match is derived solely from the existing `content_streams.wordpress_category_id` column (Phase 2a); several matching streams are all shown, never one picked arbitrarily
* **Visual finish (same task, same day):** the reorg above initially kept the pre-existing single giant `bg-card` wrapper around the whole form, which made Project Context/Article Settings/Advanced Options blend into both the form and each other (reported directly from screenshots). Fixed by giving each of the 5 blocks its own real card — new `components/wordpress/article-form-section-card.tsx` (`ArticleFormSectionCard` + shared `SectionHeading`: step number, `bg-primary/10` violet icon square, title, description, content separated by a `border-t`) — reused by all 5 sections instead of the previous plain `bg-muted/20`/plain-text headers. Project Context and Generation Summary get a `border-primary/30` + `ring-primary/10` accent (one accent color, not a new palette per section). Advanced Options' `Collapsible` trigger reuses the same `SectionHeading` inside a real `<button>` with visible hover/focus-visible states and a rotating chevron; its own Structure/SEO Keywords/External Linking sub-boxes moved from `bg-card/60` (invisible once nested inside a `bg-card` parent) to `bg-muted/30`. WordPress connection status split into a labeled "WordPress" row + badge + separate (non-dominating) URL line. Generation Summary restyled as a label/value grid with unset values shown in neutral `text-muted-foreground` (never destructive/warning). Error box gained a `border-l-4 border-l-destructive` accent; submit button is `w-full sm:w-auto` (full-width on mobile, no sticky footer). Hero's vertical padding trimmed slightly (`pt-8 sm:pt-16` → `pt-6 sm:pt-10`). Only Tailwind/shadcn semantic tokens used, no hex, dark mode unaffected (all tokens already have dark-mode variants)
* **Accessibility pass (same task), guided by the `ui-ux-pro-max` skill** (`.claude/skills/ui-ux-pro-max`, read in full before making any change): ran `--design-system` (top-level pattern/style matches were landing-page-oriented and not directly applicable to an internal form, but confirmed the app's existing violet `primary` already matches the tool's own "AI purple" recommendation for this product type — no palette change needed) plus targeted `--domain ux`/`style`/`stack shadcn` searches. Applied: step numbers and Generation Summary labels bumped from `text-muted-foreground/50`/`/70` to full `text-muted-foreground` (contrast risk on small text); every purely decorative icon this task introduced marked `aria-hidden="true"` (each already has a visible label or its button already has an `aria-label`); Advanced Options' chevron gained `motion-reduce:transition-none`; "Connect WordPress" link gained an explicit `focus-visible:ring-2`. Verified already-compliant, no change needed: `SelectTrigger`'s existing disabled/focus-visible styling, status conveyed via badge text not color alone, sequential `h1`→`h2` heading order. Deliberately **not** applied (would exceed this task's no-functional-change scope): migrating to shadcn's `Form`/`react-hook-form` pattern, and `cursor-pointer` on the new trigger button (would be inconsistent — no `Button` in the app sets this today)
* **Surface hierarchy pass (same task):** the visual finish still left `bg-background`/`bg-card` too close in value to read as separate layers on their own (both ~0.97–1.0 lightness in this app's tokens). Added a 4th surface level instead of touching either shared token: the 5 steps now sit inside one `bg-muted/60` "workspace" panel in `article-form.tsx` (reusing `bg-muted`'s already-slightly-violet-hued value, not a new tint); card borders/dividers bumped `border-border/60` → full `border-border`, and each card header gained its own `bg-primary/5` fill (previously transparent). New `FIELD_SURFACE_CLASS`/`SELECT_SURFACE_CLASS` exports from `article-form-section-card.tsx` applied via each field's own `className` prop (a per-usage override, no shared `Input`/`Textarea`/`Select` component edited) give every field in Project Context/Article Source/Article Settings a visible secondary fill; `CategorySelect` gained one optional, backward-compatible `triggerClassName` prop for the same purpose. Advanced Options' closed header now matches the other cards' tint; Generation Summary's 5 values became individual tiles instead of a flat label/value list. Still zero hex, zero new color, same single violet accent.
* Tests: TypeScript OK, ESLint OK (0 issues), offline renderer suite 138/138 (129 previous + 9 new for `findSiteForProject`/`findContentStreamsForCategory`, `tests/renderer/wordpress-project-context.spec.ts` — unaffected by either visual pass, pure functions untouched), production build OK (no new API route, `/wordpress/blog-post` unchanged in the route list), gated `tests/playwright/wordpress-blog-post.spec.ts` (10 tests — 2 added for the visual finish: full-width mobile submit button, `aria-expanded`/keyboard focus on the Advanced Options trigger) correctly skips without `PLAYWRIGHT_STORAGE_STATE`, not bypassed
* Not covered by the browser suite (depends on the test account's real data, no seed data allowed): which specific project has a connected WordPress site or a category mapped to a Content Stream — those 3 scenarios use `test.skip()` guards that only run when the test account happens to already have that state

## [TASK-FIX-039] Command Center Phase 2a.1 — Content Streams Management UI — 2026-09-16

* A small CRUD UI for `content_streams` inside each project's own page (`/projects/[id]`) — no new migration, no `tasks` table, no automatic recommendation, no Next Best Action, no Pinterest/WordPress logic change. Full writeup: `docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md` §14c
* New `app/api/content-streams/route.ts` (create + optional board link), `[id]/route.ts` (edit, including a board change), `[id]/archive/route.ts` (archive only, soft status change, never a physical delete) — every route re-verifies the session and re-checks ownership server-side, never trusting a client-sent `project_id`/`board_id`/`wordpress_category_id`
* New `components/projects/{content-streams-section,content-stream-card,content-stream-form-dialog,archive-content-stream-dialog}.tsx` — reuses existing Shadcn primitives (`Dialog`, `Select`, `Badge`), the existing `delete-project-dialog.tsx` confirmation shape, and `sonner` toasts; a partial create (stream saved, board link failed) is reported as a warning toast, never a plain success
* Board rule for the current "1 account = 1 board" experiment: a board already linked to another non-archived stream is disabled in the picker (client) and rejected with `409 board_taken` (server) — enforced by one shared pure function, `findBoardOccupant()` (`lib/queries/content-streams.ts`), called from both sides so the two can't drift apart; the `content_stream_boards` schema itself stays N:N, unchanged
* Tests: TypeScript OK, ESLint OK (one `react-hooks/set-state-in-effect` and one unescaped-apostrophe issue found and fixed during development), offline renderer suite 129/129 (117 previous + 12 new for `findBoardOccupant`/`parseOptionalNonNegativeInt`), full Playwright suite 129 passed / 52 skipped (new gated `tests/playwright/content-streams.spec.ts` correctly skips without `PLAYWRIGHT_STORAGE_STATE`, not bypassed), production build OK (`/api/content-streams` + 2 sub-routes appear, `/projects/[id]` unchanged in the route list)
* Not covered by the browser suite (no way to seed cross-project fixtures, and seeding is out of scope): "category from another project rejected," "board from another project rejected," "board already used by an active stream rejected" — all three already covered as offline tests of the exact functions the API routes call (`isCategoryInProject`, `isBoardInProject`, `findBoardOccupant`), signaled explicitly rather than silently skipped

## [TASK-FIX-039] Command Center Phase 2 — Discovery & Design — 2026-09-16

* Discovery/design only, per the founder's explicit scope: no migration, no schema change, no component modified. Full writeup: `docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md`
* **Method note**: Graphify (referenced by `.claude/hooks/graphify-reminder.js` / `.opencode/plugins/graphify.js`) is not actually available in this environment — no `graphify-out/graph.json`, no CLI. Signaled rather than worked around; classical inspection (migrations, types, queries, pages, docs) was used as the fallback, exactly as the brief allowed
* Confirmed by direct inspection (not assumed): `projects` has no direct WordPress/Pinterest columns — it reaches WordPress via `wordpress_sites.project_id` (UNIQUE, one per project) and `wordpress_categories.project_id` (one-to-many), and reaches Pinterest only via `boards.project_id` (one-to-many) — there is no Pinterest account/profile table anywhere, and `docs/DATABASE.md`'s own "Future Tables (Not MVP)" list explicitly names `pinterest_accounts` as "Do NOT create yet"
* Confirmed `pins.publish_date` is OmniFlow's own scheduling *intent* for CSV export only — never sent to Pinterest (no OAuth/API integration exists) — so scheduled-count/next/last/days-covered are all honestly computable from Supabase, while real board activity/engagement is not and was not fabricated
* Proposed minimal model: `content_streams` + `content_stream_boards` (join table, references `wordpress_categories`/`boards` by id only, never duplicates their names), `tasks`, `task_occurrences` — flat columns (no JSONB), following the project's own established precedent (`docs/DECISIONS.md` 2026-09-13)
* RLS proposal follows the existing denormalized `user_id` convention (`wordpress_sites`/`wordpress_categories`/`boards`), not the subquery convention
* Task state machine (Accept/Edit/Schedule/Postpone/Skip/Complete/Make recurring/Pin to Today) documented with every brief-mandated rule mapped to a specific mechanism — including a DB-level `CHECK` preventing a `suggested` (unaccepted) task from ever being pinned
* Recurrence handled with zero cron/Inngest dependency (occurrences created lazily on first interaction), consistent with RULES.md Rule #15 ("Inngest esta previsto pero no implementado")
* Next Best Action documented as a conceptual, tunable scoring function over existing/proposed fields only — explicitly ranks candidates and never auto-pins or auto-schedules
* 8 explicit open decisions flagged for founder review before any implementation phase begins (notably: whether to unblock `pinterest_account_id` with a placeholder table despite the standing "do not create yet" guidance — recommended against for now)
* Also flagged as a discovered risk (not fixed in this task): the Phase 1.1 Command Center's `resolveActiveProjects()` name-matching hack must be retired once real Content Streams/Tasks data exists, replaced by real id-based joins

## [TASK-FIX-038] Command Center MVP — Phase 1.1 Hotfix — 2026-09-15

* Same task, no new task number — a direct fix for 4 visual defects the founder observed after testing Phase 1.1 in the browser. Full root-cause writeup per bug in `docs/tasks/TASK-COMMAND-CENTER-MVP.md` ("Phase 1.1 Hotfix")
* **Real KPIs weren't clickable**: `buildCommandCenterKpis()` only ever set `href` on the `projects` KPI. Routes were inspected in `app/(dashboard)/` before wiring anything (none invented): `Pins Created` → `/history` (existing Pinterest History page), `Articles Generated` → `/wordpress/history` (existing WordPress History page), `Projects` → `/projects` (unchanged). `Generations` intentionally stays without an `href` — no combined Pinterest+WordPress history route exists. `components/dashboard/kpi-card.tsx` gained a discreet `ArrowUpRight` open-affordance (matching the app's existing clickable-card convention) plus explicit `cursor-pointer`, shown only on real, linked KPIs
* **"Add priority" never appeared**: a real logic bug, not styling — `today-priorities.tsx`'s button was gated behind `canAddMore = items.length < MAX_PRIORITIES`, and since the 3 mock priorities already equal `MAX_PRIORITIES` (3) on first render, `canAddMore` was `false` on every single load, for every user. Fixed by removing that gate entirely (button always renders except mid-edit) and removing the matching internal cap in `addPriority()`. Restyled from a subtle text link into a visibly bordered secondary button with a `Plus` icon
* **"Next action" not visible**: contrast tokens were already correct (verified again against `--foreground`/`--card` in `app/globals.css`); the real defect was format — restructured `project-progress-card.tsx` into the exact two-line block requested (`Next action` label, then the value), still defined once in the shared body JSX used by both the linked and non-linked card variants, so matching only ever controls the `Link`/`div` wrapper, never this block
* **POD showed up with no real POD project**: removed the fabricated `{ id: 'pod', name: 'POD', ... }` entry from `MOCK_ACTIVE_PROJECTS` (`lib/dashboard/command-center-mock.ts`). Active Projects now shows exactly CrochetSal and Home Decor DE — no replacement placeholder added, and no third real Supabase project is auto-added without reliable progress data. `MOCK_DAY_SUMMARY`'s project count corrected from 3 to 2 as a direct consequence. `command-center-section.tsx`'s Active Projects grid adjusted from `lg:grid-cols-3` to `sm:grid-cols-2` for the 2 remaining cards
* New `tests/renderer/dashboard-command-center.spec.ts` (offline, no browser/auth): 6 passing data-contract tests verifying KPI `href`s, POD's absence from `MOCK_ACTIVE_PROJECTS`, and that name-matching only ever withholds `href` — never `status`/`progressPercent`/`nextAction`
* `tests/playwright/ui-foundations.spec.ts`: new gated assertions checking real computed visibility/attributes rather than string presence — KPI link roles + exact `href` values, mock/routeless KPIs verified to have no anchor ancestor, the Add-priority button clicked through end-to-end (visible → enabled → click → type → submit → new item appears), and "Next action" visible on both remaining cards
* No Supabase migration, no Pinterest/WordPress logic change, no new dependency, `.claude/`/`.opencode/`/`AGENTS.md` untouched
* **Not visually verified against a live authenticated session** (same environment limitation as Phase 1.1). Verified instead: TypeScript OK, ESLint OK (scoped to every touched file — the same unrelated pre-existing untracked `.claude/hooks/graphify-reminder.js` still fails a whole-repo lint, not touched here), production build OK, offline Pinterest renderer suite 87/87 (81 pre-existing + 6 new), new Playwright browser assertions correctly skip without `PLAYWRIGHT_STORAGE_STATE` on both `chromium` and `mobile-chrome` (not bypassed). Manual validation left to the user: click each real KPI and confirm it navigates, click "+ Add priority" and confirm it visibly works, confirm "Next action" reads clearly on both cards, and confirm POD no longer appears

---

## [TASK-FIX-038] Command Center MVP — Phase 1.1 — UI Consolidation — 2026-09-15

* Scope requested by the founder as a follow-up on the same task (no new task number created — see "Phase 1.1" in `docs/tasks/TASK-COMMAND-CENTER-MVP.md`): consolidate `/dashboard` visually, remove duplicated information between the Phase 1 Command Center and the pre-existing Metrics strip, and merge in real Supabase data where a reliable match exists — without any Supabase migration and without losing any real metric
* Final hierarchy: `DashboardHeader` (greeting, date, day summary, Credits badge) → trial usage banner → Command Center (KPI grid → Today's Priorities + Active Projects → Weekly Progress) → Quick Actions (5 cards) → Recent Activity
* `types/dashboard.ts`: `CommandCenterKpi` gained `source: 'mock' | 'real'` and an optional `href`; `ProjectProgress` gained an optional `href`; `WeeklyProgressStats` restructured from 4 bare numbers into 4 `{ label, current, target, unit }` records
* `lib/dashboard/build-command-center.ts` (new): `buildCommandCenterKpis()` merges the 3 remaining mock goal KPIs (Monthly Revenue, Tasks Completed, Digital Products) with 4 real ones (Pins Created, Articles Generated, Projects, Generations) built from the Dashboard page's existing Supabase counts; `resolveActiveProjects()` case-insensitively matches each mocked Active Project's name against the user's real `projects` rows and attaches a `/projects/[id]` href only on an exact match — never a fabricated link
* `lib/dashboard/format-metric.ts` (new): the shared currency/count formatter, replacing two copies of the same ternary in `KpiCard` and `WeeklyProgress`
* `lib/dashboard/command-center-mock.ts`: dropped the mocked "Content Published" KPI (a vague duplicate of what real Pins Created/Articles Generated now show precisely); remaining `MOCK_KPIS` tagged `source: 'mock'`; `MOCK_WEEKLY_PROGRESS` restructured with per-metric targets (Articles Published 3/4, Pins Created 21/49, Products Launched 0/1, Revenue 240 €/1 000 €)
* `app/(dashboard)/dashboard/page.tsx`: the `projects` query changed from a `head: true` count to a real `id, name` row fetch (needed for Active Projects name-matching); the old 5-stat Metrics `<div>` grid (Generations, Pins Created, Articles Generated, Projects, Credits) was removed — every one of its underlying Supabase queries was kept, only the duplicate render was deleted; the 2 header CTA buttons (Generate Pinterest Pins / Generate WordPress Article) moved into 2 new Quick Action cards, for 5 total (New Project, Generate Pinterest Pins, Generate WordPress Article, Pinterest History, WordPress History) — each action now appears exactly once on the page
* `components/dashboard/dashboard-header.tsx`: dropped the `actions` CTA-buttons prop, added a `credits` prop rendered as a badge next to the greeting (via `ResourceHeader`'s `status` slot) — the only place Credits is now shown
* `components/dashboard/kpi-card.tsx`: renders a small "Preview" label for `source: 'mock'` KPIs, and becomes a `Link` when `href` is set (Projects → `/projects`)
* `components/dashboard/today-priorities.tsx`: converted to a Client Component — clicking a priority toggles a local `done` visual state (strikethrough + check icon), a discreet "+ Add priority" button (shown only under 3 items) reveals an inline input that appends a local-only item, and a caption ("Preview only — changes aren't saved yet.") makes the lack of persistence explicit. No Supabase call, no API route, no `localStorage`
* `components/dashboard/project-progress-card.tsx`: added a section header ("Active Projects" + "View all projects" link, in `command-center-section.tsx`); becomes a `Link` only when `project.href` is set; fixed the low-contrast "Next action" line (was `text-secondary` throughout, now a muted label prefix + full-contrast `text-foreground` value) with `wrap-break-word` so long actions never clip
* `components/dashboard/weekly-progress.tsx`: each metric now renders `current / target` plus its own compact progress bar
* `components/dashboard/command-center-section.tsx`: now receives `kpis` and `activeProjects` as props (resolved by the page) instead of importing all-mock data directly, keeping the mock/real merge logic out of presentational components (Rule #14)
* `docs/UI_UX.md` (rewritten Command Center subsection), `docs/tasks/TASK-COMMAND-CENTER-MVP.md` (new "Phase 1.1" section), `lib/guide/content.ts` (Command Center guide section updated) updated
* `tests/playwright/ui-foundations.spec.ts`: replaced the Phase 1 smoke test (which asserted the now-removed "Content Published" KPI) with assertions for the merged KPI grid, Today's Priorities + the "Preview only" caption, Active Projects + "View all projects", a dedicated no-duplication check (`Pins Created`/`Articles Generated`/`Projects`/Credits each render exactly once inside `<main>`), a Quick Actions exactly-once check (5 actions), and a Recent Activity presence check — all gated behind `PLAYWRIGHT_STORAGE_STATE` the same way as every other case in that file
* **Not visually verified against a live authenticated session** — no Supabase session available in this agent's environment; `/dashboard` was confirmed to still correctly 307-redirect an unauthenticated request to `/login`. Verified instead: TypeScript OK, ESLint OK (scoped to every file this task touched — an unrelated pre-existing untracked file, `.claude/hooks/graphify-reminder.js`, fails a whole-repo lint with `no-require-imports`, not modified by this task), production build OK, full offline Pinterest renderer suite unaffected (81/81), new/updated Playwright assertions correctly skip without `PLAYWRIGHT_STORAGE_STATE` (not bypassed). Manual validation left to the user: open `/dashboard`, confirm the new hierarchy renders with no duplicated information, check dark mode and desktop/tablet/mobile layouts, and confirm the Active Projects cards only link out when a matching real project actually exists for the logged-in account

---

## [TASK-FIX-038] Command Center MVP — 2026-09-15

* Scope requested by the founder: a first visual prototype of a "Command Center" dashboard section centralizing projects, goals, daily tasks and results, using mocked data only. No Supabase migration, no Pinterest/WordPress business logic touched. Isolated planning doc: `docs/tasks/TASK-COMMAND-CENTER-MVP.md`
* `types/dashboard.ts`: `CommandCenterKpi`, `PriorityItem`, `ProjectProgress` (+ `ProjectStatus`), `WeeklyProgressStats`, `DaySummary` — shapes deliberately mirroring what a future Supabase-backed version would look like, so the mock data can be swapped later without changing component props
* `lib/dashboard/command-center-mock.ts`: the single centralized mock data file (`MOCK_DAY_SUMMARY`, `MOCK_KPIS`, `MOCK_TODAY_PRIORITIES`, `MOCK_ACTIVE_PROJECTS`, `MOCK_WEEKLY_PROGRESS`) — the only place this task's data lives
* New presentational components under `components/dashboard/` (kebab-case files, `rounded-xl border border-border/60 bg-surface` div cards — matching the codebase's actual dominant card convention, not the underused shadcn `Card` primitive): `dashboard-header.tsx` (greeting + date + day summary, wraps the existing `ResourceHeader`), `kpi-card.tsx`, `today-priorities.tsx`, `project-progress-card.tsx` (status badge, progress bar, main KPI, next action), `weekly-progress.tsx`, and `command-center-section.tsx` composing all of the above
* `app/(dashboard)/dashboard/page.tsx`: the existing hero block now renders through `DashboardHeader` (same CTA buttons, unchanged behavior) with today's date and the mocked day summary added; `<CommandCenterSection />` is inserted right after it, before the trial usage banner. The pre-existing Quick Actions, Metrics, and Recent Activity sections are completely unchanged
* `docs/UI_UX.md` (new "Command Center" subsection under Dashboard), `docs/tasks/TASK-COMMAND-CENTER-MVP.md`, `lib/guide/content.ts` (new "Command Center" guide section) updated
* `tests/playwright/ui-foundations.spec.ts`: two new smoke assertions (desktop sections visible; mobile viewport renders the same headings), gated behind `PLAYWRIGHT_STORAGE_STATE` the same way as every existing case in that file
* **Not visually verified against a live authenticated session** — no Supabase session available in this agent's environment; `/dashboard` was confirmed to still correctly redirect unauthenticated requests to `/login` (no crash). Verified instead: TypeScript OK, ESLint OK (project-wide), production build OK, full offline Pinterest renderer suite unaffected (81/81), new Playwright assertions correctly skip without `PLAYWRIGHT_STORAGE_STATE`. Manual validation left to the user: open `/dashboard`, confirm the Command Center section renders as expected, check dark mode and mobile/desktop responsive layout, and confirm every pre-existing dashboard section and route still works

---

## [TASK-FIX-035] WordPress Structure Block (Refonte Phase 2) — 2026-09-13

* Scope agreed with the founder: a second optional block, "Structure", added to the "1-Click Blog Post" generator (Option 1, Keyword mode only), below Core Settings (TASK-FIX-034). Nothing else — zero change to Core Settings, Option 3, Option 4, TASK-035 (publishing), or the IMAGE role
* **Schema convention** (DECISIONS.md 2026-09-13 (3)): evaluated flat nullable columns vs. a consolidated `settings jsonb`, given Phase 3/4 will add more optional settings. Kept flat columns, matching Phase 1 and the zero JSONB precedent across all 26 prior migrations — treated as an architecture-pattern decision (Rule #3), not a routine schema extension, and deferred consolidation until the real shape of 3-4 phases' worth of settings is actually known (same reasoning already used for TASK-027's deferral)
* Migration 027: `wordpress_generations` gains `hook_brief` (text) + 9 nullable `boolean` columns (`include_conclusion`, `include_tables`, `include_h3`, `include_lists`, `include_italics`, `include_quotes`, `include_key_takeaways`, `include_faq`, `include_bold`) — a nullable boolean's 3 states (`true`/`false`/`null`) map directly onto "Oui"/"Non"/"Non défini", no CHECK or extra enum needed
* `lib/validations/wordpress.ts`: `generateArticleSchema` gains `hookBrief` (string, max 500) and 9 `z.boolean().optional()` fields. `buildWordpressOutlineSchema()`/`buildWordpressArticleResponseSchema()` (the latter newly extracted the same way TASK-FIX-034 extracted the outline builder) both gain `keyTakeawaysRange`/`faqRange` params — called with no args (or with both ranges at their `DEFAULT_*` values) they reproduce the exact pre-existing 4-6 validation; `DISABLED_ARRAY_RANGE` (`{min:0,max:0}`) is used only when the corresponding toggle is explicitly `false`, giving Key Takeaways="Non"/FAQ="Non" a genuine Zod-enforced guarantee of absence (the outline step itself fails validation if the model returns anything non-empty), not just a prompt request
* `lib/ai/prompts/wordpress-outline-prompt.ts`: new optional `hookBrief`/`includeConclusion`/`includeKeyTakeaways`/`includeFaq` context. Hook Brief adds a planning-stage note shaping title/quickAnswerAngle. The fixed-structure block-list sentence ("The article follows a fixed N-block structure (...)") is now built from an array and drops Key Takeaways/FAQ/Conclusion by name when disabled instead of a hardcoded "10-block" string. The `keyTakeawaysThemes`/`faqQuestions` instruction lines switch to "return an empty array — do not plan this section" when their toggle is `false`; every branch collapses to the exact original text when toggles are unset
* `lib/ai/prompts/wordpress-article-prompt.ts` (the larger change): (1) **Tables** — a new `resolvedIncludeTable` overrides the outline's own topic-driven `includeComparisonTable` judgment only when the toggle is explicitly set, covering both directions (force a table into a topic the outline didn't plan one for, or forbid tables — including ad-hoc ones outside the dedicated section — even if the outline wanted one); undefined leaves the outline's judgment untouched, identical to the pre-existing two-branch instruction. (2) **H3/Lists/Italics/Quotes/Bold** — a new "Formatting directives" block; `false` is always phrased as an explicit ban naming the literal Markdown syntax ("no `**double asterisks**`"), not a soft "not required", since the goal is to force absence, not merely avoid requesting presence (Lists explicitly carves out Key Takeaways/Common Mistakes, which keep their own fixed list format regardless of this toggle). (3) **Hook Brief** overrides the generic "a question, a scenario, or a fact" opening-angle instruction with the user's specific text, keeping the "never restate the H1" constraint. (4) **Conclusion/Key Takeaways/FAQ presence** — the previously hardcoded 1-10 numbered structure list is now built from an array so steps can be added or omitted with automatic renumbering (including the "insert image markers at steps X, Y, Z" cross-reference, which is computed live rather than hardcoded as "2, 5, or 6" so it stays correct when Key Takeaways shifts the numbering). Verified by inspection line-by-line that every branch reproduces the exact original wording, ordering, and step count when every Structure field is left unset
* `lib/wordpress/generate-article.ts`: `generateWordPressArticle()` accepts the 10 new optional/nullable fields, resolves `keyTakeawaysRange`/`faqRange` once, and always calls the parameterized schema builders (`buildWordpressOutlineSchema({...})`/`buildWordpressArticleResponseSchema({...})`) instead of branching on the bare singletons — when every new field is unset this produces byte-for-byte the same validation as before TASK-FIX-034/035
* `app/api/wordpress/generate/route.ts`: parses, persists (`hook_brief`, `include_*`), and forwards the 10 fields; Option 3/4 routes/schemas untouched, so they never populate these columns
* `components/wordpress/article-form.tsx`: new "Structure" block (Keyword mode only) below Core Settings — an Introductory Hook Brief textarea (500-char cap, live counter) with 5 preset buttons that pre-fill it (still freely editable after), plus a small reusable `StructureToggle` 3-state select (Non défini/Oui/Non) used for all 9 toggles
* `docs/UI_UX.md` (new "Structure" subsection under "WordPress Generator — 1-Click Blog Post"), `docs/DATABASE.md`, `docs/DECISIONS.md` (2026-09-13 (3) schema convention, (4) absence-guarantee split), `lib/guide/content.ts` updated
* **Not tested by the agent against a real generation** — no live Supabase/OpenRouter credentials in this environment, so the brief's Étape 0 request (generate 1-2 real test articles to observe natural model defaults before wording the "Non" instructions) could not be carried out empirically; "Non" instructions were written as explicit syntax bans on prompt-engineering-best-practice grounds instead, and Key Takeaways/FAQ get a hard schema-level guarantee where a prompt-only approach isn't verifiable (see DECISIONS.md 2026-09-13 (4)). Verified instead: TypeScript OK, ESLint OK on every changed file (one pre-existing, unrelated ESLint error in `components/pinterest/recompose-pin-dialog.tsx` — uncommitted Phase 7 Pinterest work, not touched by this task), production build OK. Manual validation left to the user: (1) generate with Structure untouched and confirm the result is unchanged from before this task, (2) generate with FAQ=Oui + Tables=Oui + Bold=Non and confirm a FAQ section exists, at least one Markdown table appears, and no bold text appears anywhere, (3) try each Hook Brief preset button and confirm the pre-filled text matches

---

## [TASK-FIX-034] WordPress Homepage + Core Settings (Refonte Phase 1) — 2026-09-13

* Scope agreed with the founder: (A) a new WordPress home page as a grid of generator cards, (B) an enriched "Core Settings" block on the "1-Click Blog Post" generator (Option 1, keyword → article). Nothing else — no Structure/SEO Keywords/Media Hub/Internal-External Linking/Syndication blocks, no AI model choice exposed to users (Rule #11 stays intact; see the Backlog note under FASE 4 above)
* **Route restructuring** (see DECISIONS.md 2026-09-13 (2)): the existing combined Option 1 + Option 3 form (`components/wordpress/article-form.tsx`) moved unchanged to a new route `app/(dashboard)/wordpress/blog-post/page.tsx`. `app/(dashboard)/wordpress/page.tsx` now renders a 4-card grid ("1-Click Blog Post" active → `/wordpress/blog-post`; "Bulk Article Generation", "Super Page", "Rewriter Tool" disabled placeholders, same visual treatment as the sidebar's disabled Facebook/LinkedIn/Medium entries — grayed, "Soon" tag, no route). The `?pinIds=` branch (Option 4) is untouched and still lives at `/wordpress`, checked before the grid renders, so a Pinterest-selection link never sees it. Direct "create an article now" CTAs (dashboard's "Generate WordPress Article" button, WordPress History's empty-state "Go to Generator", the article page's back arrow and its generation-not-found fallback) were repointed to `/wordpress/blog-post` so they keep their one-click behavior instead of adding an extra hop through the hub; the sidebar's "WordPress → Generate" link intentionally still points at `/wordpress` (the hub)
* Migration 026: `wordpress_generations` gains 5 nullable columns — `article_type`, `article_size`, `tone_of_voice`, `point_of_view`, `target_country`. No DB CHECK, validated at the Zod layer, same convention as `visual_format`/`title_banner_template`
* `lib/validations/wordpress.ts`: `ARTICLE_TYPES`, `ARTICLE_SIZES`, `TONES_OF_VOICE`, `POINTS_OF_VIEW`, `TARGET_COUNTRIES` (fixed lists) plus `ARTICLE_SIZE_CONFIG` (section-count/word-count range per size tier). `generateArticleSchema` gains the 5 optional fields. `wordpressOutlineSchema` is now `buildWordpressOutlineSchema(sectionsRange?)` called with no args — byte-for-byte the same schema as before (8-10 sections) — so Option 3/4 (which still call the zero-arg form via `wordpressOutlineSchema`/`buildWordpressPinsOutlineSchema`) are unaffected
* `lib/ai/prompts/wordpress-outline-prompt.ts` / `wordpress-article-prompt.ts`: 5 new optional context fields. Article Type nudges how Main Content H2 sections are framed (step-by-step for How-to, numbered items for Listicle, pros/cons + verdict for Product review, inverted-pyramid for News, criteria-based for Comparison) without altering the fixed 10-block AEO skeleton. Article Size drives the section-count range and word-count target passed into both prompts. Tone of Voice and Point of View are sentence-level voice instructions on the article body, explicitly distinct from and layered on top of the Brand Profile. Target Country steers examples/references/units. Every one of the 5 fields is optional and unused branches reproduce the exact prior prompt text (verified by inspection: identical string output when all are `undefined`)
* `lib/wordpress/generate-article.ts`: `generateWordPressArticle()` accepts the 5 optional fields, builds a size-specific outline schema only when `articleSize` is set (falls back to the untouched default otherwise), and bumps the article generation's `maxTokens` from `ARTICLE_MAX_TOKENS` (8000) to a new `ARTICLE_MAX_TOKENS_LARGE` (11000) only for the `large` tier (~3600-5000 words) to avoid truncating the JSON response — every other tier, including no size chosen, keeps the original constant unchanged
* `app/api/wordpress/generate/route.ts`: parses, persists, and forwards the 5 fields; `generateArticleFromUrlSchema`/`generateArticleFromPinsSchema` and their routes are untouched, so Option 3/4 never populate these columns
* `components/wordpress/article-form.tsx`: new "Core Settings" block (5 selects, all defaulting to "None") rendered only in Keyword mode, below the existing Project/Language/Category row — invisible and inert in External Source mode
* `types/wordpress.ts`: `WordPressGeneration` gains the 5 nullable fields; `WordPressGenerationInsert` keeps them optional
* `docs/UI_UX.md` (new "WordPress Home" section + rewritten "WordPress Generator — 1-Click Blog Post" section with a "Core Settings" subsection), `docs/DATABASE.md`, `docs/DECISIONS.md` (2026-09-13 (2)), `lib/guide/content.ts` updated
* **Not tested by the agent against a real generation** — no live Supabase/OpenRouter credentials in this environment. Verified instead: TypeScript OK, ESLint OK, production build OK (`/wordpress` and `/wordpress/blog-post` both compile as separate routes). Manual validation left to the user: (1) generate via "1-Click Blog Post" with Core Settings untouched and confirm the result is unchanged from before this task, (2) generate with Article Type=Listicle + Article Size=Small + Tone=Witty and confirm the structure/length/tone reflect those choices, (3) confirm the 3 placeholder cards on the WordPress home are non-clickable

---

## [TASK-FIX-033] Strip C2PA Metadata — 2026-09-13

* `lib/ai/providers/openai.ts` `generateImage()`: the raw buffer received from OpenAI (`b64_json` or downloaded from `url`) is now re-encoded through `sharp(...).png().toBuffer()` before being returned, instead of being returned as-is
* Sharp only preserves metadata when `.withMetadata()` is explicitly called, so this re-encode strips all embedded metadata by default — including gpt-image-1's embedded C2PA content-credentials manifest, plus any EXIF/XMP
* Same output format already used by the rest of the pipeline (`lib/pinterest/compositing.ts` also outputs `.png()`, Supabase upload already sets `contentType: 'image/png'`) — no format change
* `sharp` was already a project dependency (used throughout `lib/pinterest/*`), so no new dependency was added
* Scoped to the OpenAI provider only (`lib/ai/providers/openai.ts`) — `lib/ai/providers/openrouter.ts` (text-overlay image routing, TASK-034) is untouched, `lib/ai/services/image.ts`, `app/api/pinterest/generate-images/route.ts`, Supabase Storage upload logic, and the `pins`/`pin_images` schema are all unchanged
* No API, schema, or route-contract change — purely an internal buffer transformation inside the existing AI Engine provider boundary (Rule #10)
* `docs/ARCHITECTURE.md` "Image Generation Flow" diagram gained a "Metadata Stripped" step between "Generated Image" and "Supabase Storage"
* Validation: TypeScript OK, ESLint OK, production build OK

---

## [TASK-FIX-032] Board Badge Reflects Live State — 2026-09-13

* Bug: the pin Board badge on the Results page (`components/pinterest/pin-table.tsx`) rendered `pins.board`, the AI-generated text frozen at generation time — deleting or renaming a board left the old name on screen (confirmed with a deleted board, "Beginner Crochet Tips", still showing on its pins)
* `lib/queries/generations.ts` `getGenerationWithPins()`: pins query now embeds `boards(name)` and returns a new `boardNames: Record<string, string | null>` map (same sibling-map pattern as the existing `imageVersionCounts`/`activeImageModels`), keyed by pin id, resolved live via `board_id`
* `components/pinterest/pin-table.tsx` Board badge now renders `boardNames[pin.id] ?? 'No board assigned'` instead of `pin.board`; `boardNames` threaded through `components/editorial/editorial-workspace.tsx` and `app/(dashboard)/pinterest/[id]/page.tsx`
* `components/boards/board-pin-card.tsx` (Board Detail page) never rendered a Board badge to begin with — every pin there already belongs to the one board named in the page header — so it needed no change
* `pins.board` (AI-generated text), `lib/csv/pinterest.ts` (CSV export), and `findOrCreateBoardIds()` are untouched by design — CSV keeps exporting the original generation-time text
* No DB migration, route, or schema change — `pins.board_id` (nullable, `ON DELETE SET NULL`) already existed since the original Boards migration
* `docs/UI_UX.md` "Pin Grid" section's Board badge bullet updated to describe the live join and the "No board assigned" fallback
* Validation: TypeScript OK, ESLint OK, production build OK. Manual verification (delete a board → pins show "No board assigned"; rename a board → pins show the new name without regenerating; CSV export still contains the original board text) left to the user, since it requires an authenticated session against real data

---

## [TASK-FIX-031] Boards Filters & Pagination — 2026-09-13

* Bug: `/boards` listed every board across all projects on a single unpaginated page, with no way to filter — each card already showed its project name but nothing let the user filter on it, unlike History (TASK-FIX-002) which already solved the identical problem
* `app/(dashboard)/boards/page.tsx`: reads `project`/`search`/`page` search params, applies `project_id` and `name ILIKE '%search%'` filters before `.range()` pagination (20 per page, `{ count: 'exact' }`) — same pattern as `app/(dashboard)/history/page.tsx`
* New `components/boards/board-filters.tsx` (Client Component): Project select ("All Projects" default) + debounced name search input, mirrors `history-filters.tsx`; updates query params and resets to page 1 on any filter change
* New `components/boards/board-pagination.tsx` (Server Component): Previous/Next preserving all current query params, hidden when only one page — near-identical copy of `history-pagination.tsx` adapted to `/boards`
* Out-of-range page redirects server-side to the last valid page, same logic as History
* Empty states split: "No matching results" (with Clear filters) when filters exclude everything vs. the original "No boards yet" when there are truly zero boards
* Zero regression on TASK-025: "New Board" button and per-card Edit/Delete (`board-actions.tsx`) unchanged
* No DB migration, no new API route — `GET /api/boards` remains NOT IMPLEMENTED, board listing stays a direct server-side Supabase query (same convention as Projects/History)
* `docs/UI_UX.md` "Boards" section gained "Filters" and "Pagination" subsections, matching the detail level already documented under "History"
* Validation: TypeScript OK, ESLint OK, production build OK. Manual verification (Project filter isolates that project's boards, case-insensitive name search, pagination no longer dumping all boards at once) confirmed by the user

---

## [TASK-FIX-025] Pinterest Rendering Reliability — 2026-09-12

* Kept the existing SVG + Sharp pipeline, PNG export, five template names, routes, storage, `pin_images`, `media_url`, versions, CSV export, and legacy `'clean-band'` fallback for pre-migration Pins.
* Added explicit 1024-reference text-area metadata per template in `lib/pinterest/banner-templates/index.ts`: x/y/width/height, horizontal and vertical padding, alignment, and separate HEADLINE/CTA font limits, weight, line count, and line height.
* Added `lib/pinterest/text-layout.ts`: Sharp/Pango measurement with versioned Inter TTF files, word-boundary wrapping, balanced lines, measured bounds, minimum-size enforcement, and explicit `BannerCompositionError` when no valid composition exists.
* HEADLINE and CTA are now distinct roles: headline is dominant and supports up to 2–3 lines according to the template; CTA is SemiBold, smaller, and one line.
* `pill` and `corner-tag` fit against their real interior width; text that cannot fit uses an explicit `clean-band` fallback rather than overflowing.
* Removed text nodes from the five shape SVGs. `compositeBanner()` now composites the shape and measured text lines in the image-pixel coordinate system, eliminating the 1024-viewBox double-scaling risk and supporting 1024×1536 plus 1000×1500 proportionally.
* Preview components now preserve the full 2:3 image with `object-contain` and no conflicting max-height crop; the Text in Images descriptions clarify that Never disables the headline but not the always-on Save CTA.
* Added four static offline SVG fixtures, 10 renderer tests, before/after comparison artifacts, a five-template visual matrix, and authenticated desktop/mobile Playwright preview coverage. No AI, external request, Supabase mutation, schema change, route change, provider change, commit, or push.
* Validation completed: TypeScript OK, ESLint OK, renderer 10/10, global Playwright 10 passed / 18 skipped, production build OK, `git diff --check` OK, and a real manual render OK.
* Remaining limitation: the renderer does not yet inspect the local brightness, contrast, or visual complexity of the generated photo. Phase 2 will add local Sharp-only analysis, proportional safe areas, two candidate zones, automatic light/dark text, and a subtle overlay fallback; semantic subject detection remains out of scope.

## [TASK-FIX-024] Multi-template banner compositing (static SVG shapes, AI-chosen, code-executed) — 2026-09-12

* Extends the deterministic banner compositing (TASK-FIX-018/019/020/021/022/023) with 5 selectable shapes instead of the single solid-rectangle band: `clean-band`, `ribbon`, `pill`, `torn-paper`, `corner-tag`. Still never asked from the image model — same guarantee as before, just more visual variety
* `lib/pinterest/banner-templates/*.svg`: one static SVG file per shape, each authored on a fixed 1024-wide reference canvas (matching `IMAGE_CONFIG.size`) with its own intrinsic height (`viewBox`) and shape/text geometry — `{{TEXT}}`/`{{ACCENT_COLOR}}`/`{{TEXT_COLOR}}`/`{{FONT_SIZE}}` tokens substituted at render time. No procedural shape generation in code, no per-template positioning logic — adding a 6th shape later means adding one more SVG file, not new code
* `lib/pinterest/banner-templates/index.ts`: loads all 5 files eagerly via literal `readFileSync` calls (not a dynamic `${template}.svg` lookup) so Next.js's serverless file-tracing (`@vercel/nft`) can see and bundle them; also exposes `getTemplateAspectRatio()` (parsed from each file's own `viewBox`) and `BANNER_TEMPLATE_DESCRIPTIONS` for the prompt
* `lib/pinterest/compositing.ts`: `compositeBanner()` takes a new required `template` param, loads the matching source, fills in tokens, and composites it at the top or bottom edge. Font-size shrink-to-fit (TASK-FIX-023) unchanged; banner **height is now the template's own aspect ratio** rather than derived from the rendered text — an explicit tradeoff (geometry now owned by the static file, not computed per pin), accepted as the cost of the "no per-template positioning logic" requirement
* `lib/validations/pinterest.ts`: new `BANNER_TEMPLATES` enum; `pinResponseSchema` gains **two** independent optional fields — `titleBannerTemplate` and `ctaBannerTemplate` — not one, since the top title-hook banner (only exists when `visualFormat = text-overlay`) and the bottom CTA banner (always composited) are chosen independently. Confirmed with the user during scoping, since the original request named a single `bannerTemplate` field but also required independent per-banner choice
* Migration 025: `pins.title_banner_template` / `pins.cta_banner_template` (text nullable, no DB CHECK — same convention as `visual_format`/`overlay_text`, migration 018)
* `lib/ai/niche-visual-conventions.ts`: `allowedBannerTemplates?: BannerTemplate[]` on `NicheVisualConvention`. `DEFAULT_NICHE_CONVENTION` excludes `torn-paper`; `Personal Finance / Budgeting` restricted to `['clean-band', 'corner-tag']`; `Crochet` allows all 5
* `lib/prompts/pinterest-pins.ts` (`pinterest-pins-v7` → `v8`): FAST role asked for `ctaBannerTemplate` (every pin) and `titleBannerTemplate` (text-overlay pins only), listing only the niche's eligible shapes with a short description each, and steering away from `pill` for text longer than 2-4 words
* `app/api/pinterest/generate/route.ts`: `clampBannerTemplate()` overwrites any AI-chosen template outside the niche's `allowedBannerTemplates` before persisting — defense in depth, same principle as the existing `allowTextOverlay` clamp, but this one is an actual post-hoc override rather than prompt-instruction-only
* `app/api/pinterest/generate-images/route.ts`: passes `pin.cta_banner_template`/`pin.title_banner_template` through to `compositeBanner()`, falling back to `'clean-band'` for pins created before migration 025 (`null` values)
* **Not tested by the agent on a real batch** — explicit user instruction. Verified instead with a local script (`tsx`, no AI/DB calls) calling `compositeBanner()` directly against a synthetic gradient background for all 5 shapes plus the neutral-fallback style; renders shown to the user for review before any real generation. Known limitation surfaced by that preview: `corner-tag`'s usable width (~420/1024) visually overflows with long text — expected, mitigated by prompt guidance rather than a code-side width cap
* `docs/DECISIONS.md` (2026-09-12), `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/CHANGELOG.md` updated. `lib/guide/content.ts` **not** updated — this is an internal image-rendering change with no new user-facing control (banner shape is fully AI-decided, no UI toggle), consistent with TASK-FIX-018 through 023 also not touching the Guide

---

## [TASK-FIX-023] Banner height tightened to actual text + top banner near-zero margin — 2026-09-02

* Real-pin bug report: on "Quick Crochet Secrets" (rabbit plush), the top banner partially overlapped the rabbit's ears, and both banners looked disproportionately thick relative to their text
* No subject-detection built (explicitly out of scope, too complex for the need) — instead: shrink the band to hug the text, and rely on the existing framing conventions (`niche-visual-conventions.ts`) that already keep the extreme top edge generally clear of the subject, combined with a near-flush top placement
* `lib/pinterest/compositing.ts`: `bannerHeight` no longer a fixed fraction of image height — now `fontSize × 1.1 (line-height) + 2 × verticalPadding` (`verticalPadding = height × 0.012`), computed from the *final* font size (after the existing overflow-shrink), so a short CTA also gets a proportionally thin band. Top banner margin cut to `height × 0.008` (near-flush); bottom (CTA) margin unchanged at `height × 0.035` (already validated with no overlap)
* Measured on a real 1696×2528 pin (same dimensions as the reported one): banner height 227px (8.9%) → ~166px (6.6%), ~27% thinner. Top margin 88px → 20px, ~77% reduction
* **Verified with a real regeneration** (same project/keyword as the original report, 5 pins, text-overlay forced): the exact rabbit pin wasn't reproduced (image generation has no seed control, subject is free each call), but all 5 regenerated pins show visibly thinner, near-flush-top banners with zero subject overlap across varied compositions (yarn balls, folded blanket, granny square, coasters) — the fix is structural (thinner band + near-zero margin), not subject-specific, so it transfers to the rabbit case even without reproducing it identically
* `docs/DECISIONS.md` (2026-09-02 (6)), `docs/CHANGELOG.md` updated. No DB/schema change, no `lib/guide/content.ts` change (internal rendering fix)

---

## [TASK-FIX-022] Fix two root-cause bugs in extractAccentColor() — 2026-09-02

* Real-pin bug report (TASK-FIX-021's own output): on a "Quick Crochet Secrets" pin, both banners rendered in a dull brown-taupe blending into the wood-table background, despite vivid colors (mint, rose yarn) visible in the photo
* **Diagnosis run before any fix** (algorithm replayed bucket-by-bucket on the exact reported pin): the winning bucket was `rgb(51,28,8)` — a dark wood-grain shadow fragment — saturation 0.744, lightness 0.116, population **28/2752 sampled pixels (1.0%)**, score 0.513. A far more representative wood bucket, `rgb(120,93,70)` at **200 px (7.3%)**, scored only 0.360 — losing to the 1%-population fragment. Three root causes identified: (1) HSL saturation is unstable near black — a small absolute channel spread yields deceptively high relative saturation for what is really a shadow, not a vibrant color; the old `MIN_LIGHTNESS=0.08` let l=0.116 slip through; (2) saturation's 0.6 score weight had no population floor to counterbalance it, so a few dozen pixels could outscore a 200px region; (3) separately, the old `sharp.resize(64,64)` downsample blurred small saturated objects — a yarn ball ~150-200px wide in a 1696px-wide photo survived resize as only 4-7 blended pixels, measured max saturation 0.18 (mint) / 0.26 (rose), both under the winning fragment's 0.744
* Fix, in `lib/pinterest/color-extraction.ts`:
  1. `MIN_LIGHTNESS` raised 0.08 → 0.15
  2. Saturation dampened by lightness confidence before scoring: `dampenedSaturation = s * (1 - |l-0.5|×2)` — a near-black/white bucket can no longer dominate structurally, even if it clears the lightness floor
  3. Hard population floor `MIN_POPULATION_RATIO = 0.02` (2%) — a bucket below this share is excluded from scoring entirely, not just down-weighted. Confirmed: 28/2752 = 1.02% would have been excluded outright
  4. Resize-based downsampling replaced with direct point-sampling on the full-resolution raw buffer — a 96×96 grid (~9,200 real pixels, no interpolation/blur) instead of `sharp.resize(64,64)` before quantization
* **Re-tested on the exact reported pin**: new winner `rgb(164,127,95)` — a warm wood-brown, 241/9216 samples (2.6%), saturation 0.276, lightness 0.508 (near-median), contrast with black 5.79:1. The old winner's equivalent bucket now scores 0.234, far from winning. The yarn balls still fall under the 2% floor even with true point-sampling (max real bucket measured: 22/9216 = 0.24%) — confirming they're genuinely too small a fraction of the frame to dominate a full-width banner, not a resolution artifact; the new winner is an honestly representative wood-tone instead, matching the acceptance bar set by the user ("at minimum a more representative wood zone")
* Banner height/position (raised separately in the same user report, points 3-4) intentionally NOT touched — out of scope for this fix, to be handled after this correction is validated
* `docs/DECISIONS.md` (2026-09-02 (5)), `docs/CHANGELOG.md` updated. No DB/schema change, no `lib/guide/content.ts` change (internal rendering fix, not a new user-facing capability)

---

## [TASK-FIX-021] Automatic accent-color extraction + deterministic top title banner — 2026-09-02

* Extends TASK-FIX-019's deterministic CTA banner: derives an accent color from each generated image instead of a fixed neutral dark background, and applies the same code-side compositing to the title hook (`overlayText`, `text-overlay` pins only) at the top — that text was still AI-rendered until now, exposed to the same unreliability already measured at 1/10 for the CTA banner
* **Library check before coding**: `sharp` (already a direct dependency) exposes `.stats().dominant` — tested against real generated images first, consistently returned a neutral gray/beige (`{r:152,g:152,b:152}`, `{r:232,g:232,b:232}`...), the single most-common histogram color (usually a wall), not a vibrant accent. `node-vibrant` would fix that, but its Node image backend (`@vibrant/image-node`) depends on `Jimp` purely to decode pixels — duplicating what `sharp` already does natively and faster. Decision, confirmed with the user before implementation: write the quantize-then-score-by-saturation algorithm directly on `sharp`'s raw pixel output (downsample 64×64, bucket-quantize, score = saturation×0.6 + mid-lightness score×0.2 + population score×0.2 — same target-scoring spirit as Android Palette/Vibrant.js, without their dependency). **Zero new library added**
* New `lib/pinterest/color-extraction.ts` — `extractAccentColor(imageBuffer)`: one extraction per image, on the raw buffer *before* any compositing (compositing already-added banners would bias the histogram toward dark gray). Text color (`#ffffff` or `#141414`) chosen via WCAG 2.0 relative luminance + contrast ratio against white/black — never a guess. Explicit fallback to `accentColor: null` (→ existing neutral gray/black style, TASK-FIX-019 behavior unchanged) when: extraction throws, no sufficiently saturated candidate exists, the color is too close to pure white/black (lightness < 0.08 or > 0.92), or the best achievable contrast (white or black) is below 3:1 (WCAG AA large/bold text minimum)
* `compositeCtaBanner` generalized to `compositeBanner(imageBuffer, text, position: 'top' | 'bottom', accentColor, textColor)` (`lib/pinterest/compositing.ts`) — one shared function, same banner style (height, margin, font, overflow-shrink), only position and color vary
* `app/api/pinterest/generate-images/route.ts`: one `extractAccentColor()` call per generated image, reused for both `compositeBanner()` calls — bottom (CTA, every pin) then top (title hook, `visual_format === 'text-overlay'` only — same condition the removed AI instruction used)
* `lib/ai/prompt-engine/engine.ts`/`presets.ts`: the title-hook rendering instruction removed from the image prompt (symmetric to TASK-FIX-019's CTA removal). `NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` deleted as dead code — now identical to `NEGATIVE_CONSTRAINTS` once both text elements moved to code, so a single constant covers both visualFormats. `IMAGE_PROMPT_ID` → `pinterest-image-v5`
* **Verified with two real end-to-end tests, not simulations**:
  1. 10 pins, pure `photo` mode (no `overlay_text`, so no top banner expected): bottom banner 10/10, a real extracted color every time (zero fallback triggered), colors visually coherent with each photo (gold, olive, vivid orange, brick red, cream), contrast always excellent (>9:1 in every case observed)
  2. 5 pins, `text-overlay` mode forced (Crochet niche): **5/5 with both banners** (top: title hook: bottom: CTA), same extracted color reused for both on each pin, all legible and correct, no truncation, CTA variant rotation confirmed working
* This same test batch also re-validated TASK-FIX-020 (below) — the two fixes were live together and tested in the same real generation
* `docs/DECISIONS.md` (2026-09-02 (4)), `docs/CHANGELOG.md` updated. No DB/schema change, no `lib/guide/content.ts` change (visual rendering detail, not a new user-facing capability — the CTA/title-on-image behavior itself was already documented)

---

## [TASK-FIX-020] Guardrail against illegible incidental text on decor props — 2026-09-02

* Distinct from explicit text (title, CTA banner — already fixed by TASK-FIX-018/019): generated images kept showing illegible pseudo-text on scene props never explicitly asked to carry text — book spines ("EHIRIKGTUNA", "I-MASSOM"), a candle jar label — observed in prior tests. Root cause: the `image_prompt` instruction ([pinterest-pins.ts:120](../lib/prompts/pinterest-pins.ts)) freely allowed "3-5 supporting objects or details" with no state qualifier, and the "Personal Finance / Budgeting" niche styleGuidance literally suggested "a notebook, printed charts or graphs" — objects that, once positively described as carrying content, push the image model to hallucinate text on them even though the blanket negative constraint ("no text of any kind") already technically forbids it. A negative ban alone isn't enough when the positive prompt describes the object in a state that implies text
* New Rules bullet ([pinterest-pins.ts:136](../lib/prompts/pinterest-pins.ts)): any prop that customarily carries writing (notebook, book, magazine, label, tag, sign, chart, paper) must be described in a state that implies no legible text ("closed notebook", "blank-spined books") rather than a state that implies it ("notebook with handwritten notes", "chart with numbers") — even without quoting the text itself. `PROMPT_ID` → `pinterest-pins-v7`
* `NICHE_VISUAL_CONVENTIONS['Personal Finance / Budgeting'].styleGuidance` corrected to match: "notebook" → "closed notebook (cover only)", "printed charts or graphs" → "abstract bar-chart, no numbers or labels", "banknotes" removed (currency inherently carries text/numbers, no phrasing avoids that)
* `overlayText`, CTA banner compositing, niche framing/variation rules: untouched, checked line-by-line before editing
* **Verified with a real test** (same generation as TASK-FIX-021 above): clear improvement, not a full elimination — of 10 real photo-mode images, 7 had no incidental text at all, 3 had minor residual marks (background book spine, candle label) markedly subtler than the pre-fix baseline ("EHIRIKGTUNA"/"I-MASSOM"). The image model retains some tendency to hallucinate pseudo-text on flat surfaces even without a positive description inviting it — a known, accepted limitation to keep watching, not a fix failure
* `docs/DECISIONS.md` (2026-09-02 (3)), `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — internal prompt-quality fix, not a new capability

---

## [TASK-FIX-019] Deterministic code-composited "Save the Pin" CTA banner (replaces AI-prompt version) — 2026-09-02

* Direct follow-up to TASK-FIX-018: with per-image model traceability in place, a real test on 10 pins in pure `photo` mode (all confirmed `black-forest-labs/flux.2-pro` via `image_model`) measured the actual success rate of asking the image model to render the "Save the Pin" banner (introduced 2026-08-28 (2)): **1/10** — 7/10 banner missing entirely, 2/10 present but corrupted or truncated (one case also hallucinated a fake Pinterest-style logo despite the explicit no-logo constraint). Full breakdown in `docs/DECISIONS.md` 2026-09-02 (2)
* Same principle already applied elsewhere in this codebase for an unreliable AI-declarative-instruction problem: the WordPress external link (2026-07-15/17) moved from trusting the model's own claim to a real server-side HTTP check. Here, the equivalent fix is to stop asking the model to render this text at all
* `lib/ai/prompt-engine/engine.ts`: the CTA banner instruction line removed from the image prompt. `lib/ai/prompt-engine/presets.ts`: `NEGATIVE_CONSTRAINTS`/`NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` reverted to ban all text not explicitly requested (photo: no text at all; text-overlay: only the `overlayText` headline, unchanged). `IMAGE_PROMPT_ID` → `pinterest-image-v4`
* New `lib/pinterest/compositing.ts` (`compositeCtaBanner(imageBuffer, text)`): reads the image's real dimensions via `sharp().metadata()`, composites an SVG banner (semi-opaque dark backdrop `rgba(17,17,17,0.62)`, bold white centered text) at a position/size always derived from the same ratios. Includes an overflow-safety heuristic that shrinks the font size when the estimated text width would exceed the banner — directly targets the truncation failure mode measured above (a fixed-width composited banner has the same overflow risk in principle; this guards against it deterministically instead of hoping)
* New `lib/pinterest/cta-messages.ts`: 4 short CTA variants per language (en/de/es/fr), static translated strings, never AI-generated. `pickCtaMessage(language, index)` rotates through them using the pin's position in the generation batch (`promisePool`'s existing `index` argument — no new data needed), same principle as the title-angle variation rule (v6). Old `lib/ai/prompt-engine/save-pin-message.ts` (single fixed message per language) deleted — fully superseded, zero remaining references
* `app/api/pinterest/generate-images/route.ts`: `compositeCtaBanner()` called on every generated image, both `visualFormat` `photo` and `text-overlay`, right after `generateImage()` and before the Storage upload — unconditional, no toggle, replacing the old in-prompt mechanism entirely
* `sharp` added to `package.json` direct dependencies — checked first and confirmed it was only present transitively via `next` (its internal image optimizer), never declared or imported by application code. Now imported directly in `lib/pinterest/compositing.ts`, so declaring it explicitly is required (a transitive dependency of a third-party package is not a stable thing to import against)
* **Verified with a real end-to-end regeneration, not a synthetic test**: same running app, same real user session, regenerated the exact same 10 pins from TASK-FIX-018's test ("cozy living room decor ideas", German, pure photo mode) via the real "Regenerate" flow (`POST /api/pinterest/generate-images` with all 10 `pinIds`), confirmed `image_model = black-forest-labs/flux.2-pro` on all 10 again. Downloaded and visually inspected all 10 resulting images (not a sample): **10/10 banners present, legible, and textually correct** — a clean jump from the 1/10 baseline. All 4 CTA variants observed rotating across the batch, confirming `pickCtaMessage()` works as intended
* Side observation, not a regression from this change: the visual card order shown to the user differs slightly between the original generation and the post-regeneration page reload for these particular 10 pins — traced to the original bulk insert giving several pins the exact same `created_at` timestamp, which Postgres does not order deterministically on ties. Pre-existing behavior (`ORDER BY created_at` with no tiebreaker, already used by both the pin listing query and the image-generation route), unrelated to CTA compositing or rotation, not fixed here since out of scope
* `docs/DATABASE.md` untouched by this task (no schema change) — `pin_images.image_model` documentation already covered under TASK-FIX-018 below
* `docs/DECISIONS.md`, `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — the CTA banner was already documented there as an always-on feature (TASK-FIX-014); its rendering mechanism changing under the hood doesn't change what the user-facing Guide describes

---

## [TASK-FIX-018] Per-image AI model traceability (`pin_images.image_model`) — 2026-09-02

* No existing column tracked which AI model generated a specific pin image — `generations.model_used` only tracks the text model (FAST role) for the whole generation. Triggered by an illegible "Save the Pin" banner observed on a `photo`-mode pin, where it wasn't possible to confirm with certainty which model produced that specific image rather than assuming from current env vars (which can change over time)
* Migration 024: `pin_images.image_model text`, nullable (existing rows unaffected)
* `lib/ai/services/image.ts`: routing logic (`AI_IMAGE_MODEL` vs `AI_IMAGE_MODEL_TEXT` by `visualFormat`) extracted into exported `resolveImageModel(visualFormat)`, used internally by `generateImage()` (unchanged behavior) and called separately by the route right before `generateImage()` to capture the exact value to persist — a pure function of env vars + `visualFormat`, so both calls are guaranteed identical, not a guess
* `app/api/pinterest/generate-images/route.ts`: `image_model` included in every `pin_images` insert. `types/database.ts`: `PinImage.image_model` added
* `lib/queries/generations.ts`: new `activeImageModels` map (joined on `pin_images.is_active`), threaded through `EditorialWorkspace` → `PinTable`/`PinDetailDialog`
* UI: `PinDetailDialog` shows "Generated with: {model}" next to the Image Prompt section; `pin-table.tsx` shows a compact monospace label on each card (with a native tooltip)
* No other `generateImage()` call site affected (WordPress's `lib/wordpress/generate-article*.ts`) — `generateImage()`'s own signature is unchanged, only a new helper function was added alongside it
* Used immediately by TASK-FIX-019 above to confirm all 10 test images actually went through flux.2-pro before diagnosing the CTA banner defect
* `docs/DATABASE.md`, `docs/DECISIONS.md`, `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — internal diagnostic/traceability data, not a user-facing capability

---

## [TASK-FIX-017] Pinterest ICPC framework for title/description (pinterest-pins-v5 → v6) — 2026-09-02

* Context: high impressions but low outbound clicks on generated pins — titles and descriptions were already answering their own promise in the text (the exact number/technique/answer was given away before the click), leaving no reason to leave Pinterest. Full rationale in `docs/DECISIONS.md` (2026-09-01)
* `lib/prompts/pinterest-pins.ts`, `PROMPT_ID` bumped `pinterest-pins-v5` → `pinterest-pins-v6`. Four scoped changes to the `Rules` block only:
  1. Title rule replaced with 5 named angles + one concrete example each (Curiosity, Problem→Solution, Listicle, Discovery, Article Promise) — main keyword still required naturally, 100-char limit unchanged
  2. New variation rule: the title angle must vary across the pins of a single generation, each angle used at most twice before repeating — same pattern as the existing image_prompt variation rule, applied to title angle instead
  3. Description rule replaced with the ICPC instruction: give enough to attract interest, never state the specific technique/number/answer the article reveals, end on an open loop only the click resolves; CTA must point toward discovery ("see how", "find out which"), never restate the content — 500-char limit unchanged
  4. New anti-leak guardrail appended to the Rules block: an explicit "before finalizing, verify title+description never together reveal the full answer — rewrite the description if they do" check
* Explicitly out of scope, verified untouched: niche `framingMode`/`styleGuidance` rules, text-overlay field instructions, image_prompt variation rule, and the entire `keywords` field (its field spec, no-duplicates rule, language rule, and JSON schema) — the Pinterest-internal keyword/SEO signal is independent of title/description and must not regress from this change
* **Validated with a real generation, not just a code review**: logged into the running app as a real user (Playwright-driven browser, real Supabase auth) and submitted the actual Pinterest Generator form — a genuine `POST /api/pinterest/generate` call through `generateText({ role: 'FAST' })`, i.e. real OpenRouter, real `gpt-5-mini` (`AI_FAST_MODEL`), real credits/generation/transaction flow, no mocking. One batch of 10 pins, keyword "modern kitchen ideas" (generated in German — the test account's default project language), German pin: `PROMPT_ID = pinterest-pins-v6`
* **Result, scraped from the real rendered page (all 10, not a sample)**: 10/10 titles+descriptions had no giveaway — no description named the specific technique, material, or number the article reveals; every description ended on an open loop ("klicken Sie, um ... zu entdecken/sehen/finden"). All 5 angles appeared across the batch (Problem→Solution, Listicle, Discovery, Curiosity, Article Promise), though distribution wasn't perfectly even (Listicle-leaning titles appeared ~4 times by a subjective read, since the model isn't asked to self-label its angle — noted as a known soft spot, not a failure, since the "no more than twice before repeating" rule is about avoiding an obviously repeated formula, which held). Main keyword concept present naturally in all 10 titles (translated, since output language ≠ input keyword language — expected, unrelated to this change). Keywords field: 10-15 relevant items per pin in the correct language, no duplicates observed — confirmed unaffected
* Baseline for comparison: if a future `pinterest-pins-v7` revisits this framework, this entry's 10/10 real-test numbers (angle distribution, spoiler count) are the number to beat, not just "the new prompt reads better"
* Checkpoint before this change: git tag `20260901` on `8dceaf7`, pushed to `origin`
* `docs/DECISIONS.md` (2026-09-01), `docs/CHANGELOG.md`, `lib/guide/content.ts` (Generate/Pinterest section — new bullet on the title/description click framework) updated. No DB/schema change, no new endpoint, no `docs/API.md`/`docs/DATABASE.md` change

---

## [TASK-FIX-015] Lifetime trial usage cap per account — 2026-08-28

* Numbering note (audit 2026-10-11): committed as `964bcc7` with the provisional label "TASK-038" in its message — the canonical id is **TASK-FIX-015**. See "Task numbering" at the top.

* Lightweight, deliberately distinct from the future Credits System (TASK-011/012, still PLANNED, not built here) — protects against cost accumulation on test/trial accounts, doesn't attempt to replace future monetization. Full cost-math rationale and the distinction from Credits in `docs/DECISIONS.md` (2026-08-28 (3))
* `profiles` already existed, so per the task's own instruction, added `total_generations_used integer NOT NULL DEFAULT 0` directly on it (migration 023) rather than a new `trial_usage` table — checked first
* Migration 023 also adds `increment_trial_usage(p_user_id uuid) RETURNS integer`, same atomic UPDATE...RETURNING pattern as `increment_rate_limit()` (migration 010) — not `SECURITY DEFINER`, relies on the existing `profiles` RLS policy (`id = auth.uid()`)
* `lib/rate-limit.ts` (`checkRateLimit()`): new optional 6th parameter `{ enforceTrialLimit: true }`, opt-in per call site rather than baked in unconditionally — this check must NOT apply to every `checkRateLimit()` caller (`research`, `analyze`, `wordpress/publish`, `wordpress/sites/test`, `pinterest/reference-image`, `wordpress/generate-from-url` are all out of scope per the task). When enforced, the trial counter is checked (and incremented) only after the existing hourly window check has already passed — a request already rejected for hourly reasons never consumes trial budget. New `getTrialGenerationLimit()` export (reads `TRIAL_GENERATION_LIMIT`, defaults to 10) — single source of truth shared by the enforcement check and the dashboard banner. New `rateLimitErrorResponse()` export — the 4 call sites' identical `429 rate_limited` JSON block was duplicated verbatim across all of them; extracted once rather than copy-pasted a 5th/6th/7th/8th time, now also handles the new `403 trial_limit_reached` branch
* The existing TASK-029 bypass (`ADMIN_EMAIL` env check, then the `rate_limit_bypass` table via `is_rate_limit_bypassed()`) applies to the trial check exactly as it already did to the hourly one — both checks live in the same function, share the same early-return bypass path, no new bypass mechanism introduced
* Applied to the 4 endpoints from the task that actually exist: `pinterest/generate`, `pinterest/generate-images`, `wordpress/generate`, `wordpress/generate-from-pins`. The task's 5th endpoint, `wordpress/[id]/translate`, does not exist anywhere in the codebase (confirmed by search — no WordPress translation route has been built) — not invented; flagged instead of guessed or silently dropped
* Dashboard (`app/(dashboard)/dashboard/page.tsx`): new banner below the greeting/CTA row — "X / Y free generations used" with a small progress bar, switching to a destructive-styled "Free trial limit reached — contact {ADMIN_EMAIL}" once the cap is hit. Hidden entirely for exempt accounts, determined via the exact same two signals `checkRateLimit()` itself checks (`user.email === ADMIN_EMAIL`, `is_rate_limit_bypassed()` RPC) — not `profiles.role`, which the actual enforcement code never checks, to avoid the UI and the real enforcement disagreeing about who's exempt
* `types/database.ts`: `Profile.total_generations_used` added; `ProfileInsert`'s `Omit` list updated so the new column stays optional there too (defaults at the DB layer), matching the existing `credits_balance`/`plan`/`role` pattern
* `npx tsc --noEmit`, `npx eslint .`, and `npm run build` (production build, RULES.md Rule #32) all clean
* Migration 023 not applied by the agent — no DB DDL access (same constraint noted since TASK-FIX-007/DECISIONS.md), user applies it manually before testing
* `docs/DATABASE.md`, `docs/API.md`, `docs/DECISIONS.md`, `docs/CHANGELOG.md`, `.env.example` updated. No `lib/guide/content.ts` change — a trial/abuse-prevention mechanism, not a product capability to document for end users

---

## [TASK-FIX-014] "Save the Pin" call-to-action banner on every generated pin image — 2026-08-28

* Proposed by the user from a reference image (a pink ribbon "Save the Pin! So you can make it later!" banner). Asked first rather than assuming an approach: no image-compositing step exists anywhere in the pipeline today (pins are 100% AI-generated, including the existing title-hook `overlayText`, which is rendered by the image model itself, not layered on afterward via code). User chose the AI-prompt approach (matching the existing mechanism) over a fixed PNG/SVG layer composited post-generation via `sharp`, applied unconditionally to every pin — not a per-generation toggle
* `lib/ai/prompt-engine/engine.ts` (`buildImagePrompt()`): now appends a "render this exact banner text near the bottom edge" instruction to *every* pin's image prompt, regardless of `visual_format` — previously the only text-rendering instruction was the conditional title-hook one, gated to `visual_format === 'text-overlay'`
* New `lib/ai/prompt-engine/save-pin-message.ts`: the banner text is localized (en/de/es/fr, English fallback) rather than hardcoded, matching how every other piece of pin content (title, description, keywords) is already localized per pin's own `language`
* `PinterestPackage` (`engine.ts`) gained a `language: string` field — already present on the `Pin` row (`types/database.ts`) passed in by the only real call site (`app/api/pinterest/generate-images/route.ts`), so no schema change and no other call site to update
* `lib/ai/prompt-engine/presets.ts`: both `NEGATIVE_CONSTRAINTS` (photo mode) and `NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` (text-overlay mode) previously banned this exact thing — "no text of any kind" / "nothing beyond the one requested hook" — so both had to be loosened to explicitly permit this one additional banner, or the new instruction would directly contradict the constraint sitting right below it in the same prompt. `IMAGE_PROMPT_ID` bumped to `v3` for this behavior change, following the project's existing prompt-versioning convention (`pinterest-pins-v5`, etc.)
* Known tradeoff of the chosen (AI-prompt) approach, not a bug: exact banner styling/position/legibility isn't guaranteed pixel-perfect on every generation, same caveat that already applies to the existing title-hook overlay. See `docs/DECISIONS.md` (2026-08-28 (2)) for the full option comparison
* `lib/guide/content.ts` (Generate/Pinterest section), `docs/CHANGELOG.md`, `docs/DECISIONS.md` updated. No DB/schema change

---

## [TASK-FIX-013] Collapsible Pinterest/WordPress sidebar groups — 2026-08-28

* No pre-existing `Collapsible`/`Accordion` wrapper in `components/ui/` — checked before building anything, per the task's instruction. Added `components/ui/collapsible.tsx`, thin wrapper over `@base-ui/react/collapsible` (`Root`/`Trigger`/`Panel`), same conventions as the existing `dropdown-menu.tsx` wrapper (`data-slot`, `cn`, pass-through props). Used two independent `Collapsible` instances (one per group) rather than Base UI's `Accordion`, since the task explicitly rules out accordion-style exclusivity ("pas un accordéon strict")
* `components/layout/sidebar.tsx` restructured: `Pinterest` group now Generate/Boards/History (Research pulled out); `WordPress` group reordered to Generate/History/Categories (was Generate/Categories/History) per the task's specified order. `Research` renders as a standalone flat link (no section label) between Workspace and the Pinterest group — deliberately not nested under Pinterest; see `docs/DECISIONS.md` (2026-08-28) for why (future "SPY Tools" module). Dashboard/Projects (Workspace), the disabled Platforms items, and Account are untouched, still flat
* Open/closed state persisted to `localStorage` (`omniflow:sidebar-groups`) via `useSyncExternalStore` rather than a `useEffect` + `setState` read — the project's ESLint config (`react-hooks/set-state-in-effect`) rejects the latter as a synchronous setState-in-effect anti-pattern; `useSyncExternalStore` is React's own recommended mechanism for reading an external store like `localStorage` and is what the lint rule is steering toward. The parsed snapshot is cached against the raw stored string so `getSnapshot` returns a stable reference when nothing changed (a hard requirement of the hook — an always-new object would loop-render)
* Auto-expand on the active route (point 4) is computed as *derived* render-time state, not stored: whichever group contains the current pathname is forced open in the rendered output, without writing that override back to `localStorage` — so visiting a WordPress page always shows the WordPress group open without silently overwriting a Pinterest collapse (or vice versa) the user set earlier elsewhere
* Panel expand/collapse animates via Base UI's `--collapsible-panel-height` CSS var (`h-(--collapsible-panel-height)` + `data-starting-style:h-0`/`data-ending-style:h-0`), the primitive's own documented pattern — not a generic fade, which wouldn't read correctly for a block of nav links sliding open
* Playwright MCP is still not connected in this environment. Unlike TASK-FIX-011/TASK-036, a local-Playwright authenticated session wasn't attempted this time: the project's global `proxy.ts` (Next.js's middleware successor, `lib/supabase/middleware.ts`'s `updateSession`) redirects *every* unauthenticated route except `/`, `/login`, `/register`, `/auth/callback` — confirmed by curling a throwaway public test page, which also redirected to `/login`. Reaching an authenticated session requires the Supabase admin API (`auth.admin.listUsers`/`generateLink`), which the auto-mode permission classifier blocked as a real-user-data action in the previous task; not retried here rather than working around that denial with a different tool. Verified instead by: (1) reading `@base-ui/react/collapsible`'s source directly (`Root`/`Trigger`/`Panel` contract, `data-panel-open`/`data-open`/`data-closed`/`data-starting-style`/`data-ending-style` attributes, `--collapsible-panel-height` var) rather than guessing the API; (2) a throwaway public Next.js page rendering the real `SidebarContent` component (deleted before finishing) exercised in a local Playwright/Chromium session — confirmed independent open/close toggling, `localStorage` persistence across a reload, and zero console/page errors; the active-route auto-expand path specifically could not be exercised this way (the throwaway route's pathname never matches a nav `href`) and was instead verified by code inspection (same `pathname.startsWith(href + '/')` pattern already proven correct for per-item active highlighting)
* `docs/DECISIONS.md` (2026-08-28) added for the Research placement call. `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — internal navigation chrome, not a documented user-facing capability

---

## [TASK-FIX-012] User avatar dropdown menu — Settings link, Credits display, Sign Out — 2026-08-28

* The avatar (`components/layout/user-menu.tsx`) already had a working `DropdownMenu` (built in TASK-003, reused as-is per the task's instruction — no new dropdown component introduced) — user's report that it was "just a non-clickable circle" didn't match the code; the actual gaps were narrower: "Settings" was a `disabled` dead item, and Credits balance lived only in the Topbar header row, not inside the menu
* Added a Credits row inside the menu (`DropdownMenuLabel`, between the email and Settings), fed by the same `creditsBalance` prop the Topbar already receives from `profile.credits_balance` (`app/(dashboard)/layout.tsx`) — now passed through to `UserMenu` as well, not just displayed next to it. Left the existing header credits chip untouched (out of scope to remove it)
* Inline comment on the Credits block flags that `credits_balance` has no real deduction/balance logic behind it yet and stays display-only until [[TASK-011]] (Credits System) ships — so this doesn't get mistaken for a working balance later
* "Settings" changed from `disabled` to `router.push('/settings')`, matching the `onClick`-based navigation pattern already used by other `DropdownMenuItem`s in the codebase (e.g. `board-actions.tsx`) rather than introducing a `Link`/`render`-prop pattern not used elsewhere. Points at the existing `/settings` page, which stays an "Coming soon" `EmptyState` — not built out here, per the task
* Sign Out was already real (`supabase.auth.signOut()` then `router.push('/login')` + `router.refresh()`) — untouched
* Playwright MCP is not connected in this environment — flagged to the user upfront (same gap as TASK-FIX-011/TASK-036) rather than silently skipping or faking the requested before/after screenshots. User chose to test the rendered menu manually instead of a local-Playwright substitute this time
* `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — the dropdown's contents (Settings, Sign Out) were already documented behavior; Credits display is explicitly non-functional pending TASK-011, not a shippable capability yet
* Follow-up same day: the `DropdownMenuLabel` added above threw `Base UI: MenuGroupContext is missing` at runtime — `Menu.GroupLabel` requires a `Menu.Group` (`DropdownMenuGroup`) parent, confirmed by reading `@base-ui/react`'s `MenuGroupLabel.js`/`MenuGroupContext.js` source directly. Fixed by wrapping both `DropdownMenuLabel`s (email, Credits) in their own `DropdownMenuGroup` in `user-menu.tsx`. The same unwrapped-`DropdownMenuLabel` bug was found (by inspection, not by a report) in `components/history/wordpress-usage-badge.tsx` and fixed identically. `DropdownMenuItem`/`DropdownMenuSeparator` confirmed to have no such context requirement (generic `Menu.Separator`, and `Menu.Item` already used bare elsewhere) — no other hidden Base UI structure errors in either menu

---

## [TASK-013] Image Analysis — 2026-08-02

* Out of DEFERRED — reused existing infrastructure rather than inventing new mechanisms: the VISION role and `analyzeImage()` (`lib/ai/services/vision.ts`) already existed since the AI Engine refactor, fully implemented but never called from any route; `generations.reference_image_url` / `pins.image_analysis` already existed since migration 001, never populated. A prior state-of-the-art report (same day) confirmed all of this before implementation started
* **Anti-copyright guardrail, structural not just instructional**: `imageStyleAnalysisSchema` (`lib/validations/vision.ts`) allows exactly 4 abstract fields — `colorPalette` (2-4 named colors), `materials` (2-4 materials/textures), `mood` (one short phrase), `lightingStyle` (one short phrase). No free-text `description`/`scene` field exists in the schema at all, so a response describing composition or object layout has nowhere valid to land — it fails `.safeParse()` before it can influence the Pinterest prompt, regardless of whether the model followed the prompt instructions. See `docs/DECISIONS.md` 2026-08-02 (4) for the full reasoning
* `lib/ai/prompts/vision-style-analysis.ts`: `buildVisionStyleAnalysisPrompt()` — instructions reinforcing the same intent in natural language ("Do NOT describe the composition... Do NOT describe this as a scene to recreate")
* `lib/vision/context.ts`: `buildImageAnalysisContext()` — deliberately the same shape as `buildAnalysisContext()` (TASK-024, Content Analyzer): pure `analysis | null → string`, empty string when null, safe to concatenate directly
* `lib/prompts/pinterest-pins.ts`: new optional `referenceStyleGuidance` on `PromptContext`, concatenated immediately after the niche's `styleGuidanceInstruction` (TASK-034) — additive, never a replacement; a generation can have both a niche art-direction convention and a reference image's style attributes at once
* Orchestration lives in `app/api/pinterest/generate/route.ts`, at the exact same spot `analysisContext` (TASK-024) is already built — same file, same pattern, right next to it. Best-effort: if `analyzeImage()` throws or the response fails schema validation, the error is logged and generation proceeds without `referenceStyleGuidance` — a reference image is a style enhancement, never a required input, and a VISION provider hiccup must not block the whole generation
* New upload path (no prior pattern existed in the app — every existing Storage upload was server-side from AI-generated buffers, never a user-submitted file): `components/pinterest/reference-image-upload.tsx` (drag-drop or click, JPG/PNG/WebP, 5MB max, preview + remove) → `POST /api/pinterest/reference-image` (auth required — 401 if no session, no separate ownership check needed since this creates a new object rather than modifying an existing one; 30/hour rate limit, its own since the VISION call itself already inherits `generate`'s existing 60/hour limit by living inside that route) → new `reference-images` Storage bucket (migration 021, same public/broad-authenticated-policy shape as `generated-images`/`wordpress-images`, no per-object RLS — consistent with every existing bucket), path `${user.id}/{uuid}.{ext}`, returns the public URL
* Optional field in `components/pinterest/pin-form.tsx`, under Board — `generatePinsSchema.referenceImageUrl` (URL, optional)
* **Empirical fix during verification**: `google/gemini-2.5-flash` (VISION role default) spends part of its token budget on internal reasoning before emitting visible JSON. The initially chosen `maxTokens: 400` reliably returned an empty response ("OpenRouter returned empty vision response"); reproduced at 600 and 800 too. Fixed at `maxTokens: 1200` after confirming 1000 was the empirical threshold across several real test images
* Verified: `analyzeImage()` exercised end-to-end (temporary debug route, removed after) against two real existing generated-image URLs already in this project's Storage — both produced valid, schema-passing, purely abstract JSON. Upload route tested end-to-end with a real file POST, correctly failed with "Bucket not found" since migration 021 isn't applied yet (expected — confirms the code path itself is correct)
* Migration 021 not applied by the agent — no DDL access (recurring constraint this session), user applies manually
* Known accepted gap: no delete route for an uploaded-then-removed reference image before generation — the component's remove button only clears local state, the Storage object stays orphaned. Documented as accepted minor debt in `docs/DECISIONS.md` rather than building a dedicated DELETE flow for this one case
* `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/CHANGELOG.md` updated

---

## [TASK-037] External Source → Original SEO Article (WordPress Generator Option 3) — 2026-08-12

* Full detail lives under "[TASK-028] WordPress Generator → Option 3 / TASK-037" in the ROADMAP section above — this entry exists so the feature has its own numbered record in Completed Tasks, same convention as TASK-032/TASK-035/TASK-036 (WordPress-related work that isn't folded only into the Option list)
* Reframed before implementation: `docs/TASKS.md` Option 3 changed from "Blog URL → Rewritten/Optimized Article" to "External Source → Original SEO Article" — the source (a scraped URL or pasted text) is research context only, never text to rewrite or paraphrase closely. See `docs/DECISIONS.md` 2026-08-12 (same anti-copyright/near-duplicate-content SEO rationale as the TASK-013 Image Analysis guardrail)
* New `lib/ai/prompts/source-context-summary.ts` extracts a structured `{ theme, topics, angles, keyPoints }` research index — explicitly instructed to never reproduce the source's sentences, structure, or phrasing. `sourceContextSummarySchema` (`lib/validations/wordpress.ts`) is a structural anti-reproduction guardrail (same philosophy as `imageStyleAnalysisSchema`, TASK-013): every field is a short-phrase array capped at 150 chars, no free-text excerpt field a copied sentence could land in intact
* New `lib/wordpress/generate-article-from-url.ts` reuses the exact same outline → full-article prompts/schemas/image pipeline as Option 1 (`generate-article.ts` — `TEXT_ROLE`, `WORDPRESS_IMAGE_CONFIG`, `OUTLINE_MAX_TOKENS`, `ARTICLE_MAX_TOKENS`, `ARTICLE_GENERATION_TIMEOUT_MS`, `applyOutlineTextLimits()` exported for reuse rather than duplicated) — only the `researchNotes` input differs: a generated source summary instead of user-typed notes. Orchestration itself is duplicated, not shared, matching the same "reasonable duplication over premature shared abstraction" convention already used for Option 4
* New `POST /api/wordpress/generate-from-url` (20/hour) — inserts `wordpress_generations` (`source_type: "url"`) with a placeholder `keyword` before any scrape/AI call, replaced with the AI-derived keyword (scraped title, or the summary's theme for pasted text) once generation succeeds
* Migration 022: `wordpress_generations.source_url` (nullable) — set only for link input, null for pasted text. No new `source_type` enum value, `'url'` already covers both sub-cases
* New `components/ui/checkbox.tsx` (wraps `@base-ui/react/checkbox`, same pattern as the other `components/ui/` primitives). `components/wordpress/article-form.tsx` gained a Source select (Keyword / External Source) with a Link/Paste-text sub-select and a required confirmation checkbox ("I confirm I'm using this content as research inspiration for an original article, not to reproduce it") gating submit
* Verified: `tsc --noEmit`, `eslint`, and `next build` all pass. The source-summary prompt was also exercised live (throwaway script, deleted after use) against a hand-written test article — output validated against the schema and manually checked for zero verbatim sentence reuse from the source
* Migration 022 not applied by the agent — no DDL access (recurring constraint this project); applied manually since (`wordpress_generations.source_url` present, verified 2026-10-11)
* `docs/DATABASE.md`, `docs/API.md`, `docs/UI_UX.md`, `docs/CHANGELOG.md`, `docs/DECISIONS.md`, `lib/guide/content.ts` updated

---

## [TASK-036] Project Detail Page + clickable Project cards + expandable Brand Profile — 2026-08-02

* New `app/(dashboard)/projects/[id]/page.tsx`: header (name, niche, default language, Default badge), Brand Profile (via new `ExpandableText`, "Edit Project" button to the existing edit form), WordPress connection status (connected site URL, or a "Connect WordPress" link when none), quick stats scoped to this Project only (Pinterest generations via `generations.project_id`, WordPress articles via a two-step `wordpress_generations.project_id` → `wordpress_articles.generation_id` query — no `project_id` column on `wordpress_articles` itself, following the existing two-step-query convention from `lib/queries/wordpress-usage.ts` rather than an embedded inner-join filter), and Quick Links pre-filtered to this Project (`/history?project=`, `/wordpress/history?project=`, both existing query params; `/wordpress/categories#project-` — a same-page hash anchor rather than real filtering, since the Categories page already renders every project's section on one page)
* New `components/ui/expandable-text.tsx` — generic truncate-at-N-chars (default 200) with "Read more"/"Read less". Used on the detail page's Brand Profile, and reused with a second behavior on the Project edit form: an existing Brand Profile now starts collapsed as read-only `ExpandableText`, switching to the real editable `Textarea` (auto-focused) only once clicked into or "Read more" is clicked — a create-mode or empty Brand Profile skips this and is always directly editable
* `app/(dashboard)/projects/page.tsx` / new `components/projects/project-card.tsx`: the whole card is now a `Link` to `/projects/[id]` (markup extracted unchanged from the inline card that used to live in `page.tsx`). The existing "..." `ProjectActions` dropdown stays reachable without triggering the card's navigation — its wrapper `div` calls `preventDefault()`/`stopPropagation()` on click, same pattern used for nested-interactive-inside-a-link elsewhere in this codebase
* Caught during verification, not in the original request: `project-card.tsx` initially had no `'use client'` directive — since `app/(dashboard)/projects/page.tsx` is a Server Component, the card's `onClick` guard crashed `/projects` at runtime ("Event handlers cannot be passed to Client Component props"), a Next.js RSC boundary error `tsc`/`eslint` don't catch. Fixed by marking the card a Client Component (it needs the click guard, so this is the minimal client boundary, per CLAUDE.md's "Client Components only when needed")
* `components/wordpress/categories-manager.tsx`: each project's section got `id="project-{projectId}"` (plus `scroll-mt-6`) so the detail page's "Manage Categories" link lands on the right project
* Verified with a local Playwright install (Playwright MCP not connected in this environment, same substitute as TASK-FIX-011), authenticated via the established magic-link + `verifyOtp` + cookie-injection technique: card click → detail page navigation confirmed; "..." click → dropdown opens, no navigation (URL stays on `/projects`); detail page's Brand Profile (a real 3,296-character profile) renders collapsed with "Read more" and expands on click; edit form's Brand Profile renders collapsed (`#description` is not a `<textarea>` on load) and becomes a real, focused `<textarea>` after clicking "Read more"
* `docs/UI_UX.md`, `lib/guide/content.ts`, `docs/CHANGELOG.md` updated. No DB/schema change, no new API route — pure UI/query addition on existing tables
* Follow-up (same day): user reported Niche/Default Language "not showing" in the header. Verified first, not assumed — checked the fetch (`select('*')`, both columns present), the JSX (both already read and conditionally rendered), then confirmed live via DB query + Playwright screenshot: they were rendering, just as 12px muted text easy to miss next to the Edit Project button. Not a data bug. Upgraded to `Badge`-based chips (niche as the same primary-tinted pill used on the Project cards, language/Default via the existing `Badge` component) for visibility, keeping the same "render nothing, not a placeholder" behavior when null
* Second follow-up (same day): badges still lacked an at-a-glance meaning. Added `Tag` (Niche), `Globe` (Language), and `Star` (Default — same icon already used for "Set as Default" in `project-actions.tsx`, for consistency) to each. Default pulled out of the Niche/Language pill group — plain text+icon, no pill background, separated by a thin vertical divider (only shown when Niche or Language is also present) — since it's a status flag on the project, not a content attribute like the other two. Verified with a real before/after Playwright screenshot on "Blog_Home_Decor_Germany" (local Playwright, MCP still not connected in this environment): immediately legible, no hover/click needed

---

## [TASK-FIX-011] Fix Project/Language overlap on the WordPress Generate form — 2026-08-02

* Root cause, found by code inspection then confirmed visually: the Project/Language/Category row in `components/wordpress/article-form.tsx` is `grid grid-cols-3 gap-4` (Tailwind's `minmax(0, 1fr)` tracks, so the tracks themselves stay fixed-width), but the `SelectTrigger` primitive (`components/ui/select.tsx`) defaults to `w-fit` — every other place in the codebase that needs a trigger to fill its container explicitly passes `w-full` (e.g. `wp-category-mapping.tsx`, `wp-import-categories-dialog.tsx`); the Project/Language triggers here didn't. A long project name ("Blog_Home_Decor_Germany") made the Project trigger grow to its full intrinsic content width and paint over the Language trigger next to it, since nothing constrained either the trigger or its grid cell (CSS Grid items default to `min-width: auto`, not `0`)
* Fixed with `min-w-0` on each of the three grid cells, `w-full min-w-0` on the Project/Language `SelectTrigger`s, and `min-w-0` on the Project trigger's inner `truncate` span (a flex child needs `min-w-0` for `truncate`/`line-clamp` to actually engage instead of just stretching its parent — the standard fix for this class of bug). Same treatment applied to the shared `CategorySelect` component (`category-select.tsx`) for parity, per the task's "each field" wording, even though Category wasn't the reported symptom
* Playwright MCP is not connected in this environment — flagged to the user upfront rather than silently skipping or faking the requested before/after verification. User chose to have a local Playwright + Chromium installed as a substitute (kept as a devDependency afterward, per their choice, not wired into CI/test scripts)
* Verification: authenticated via a Supabase magic-link session (service-role `generateLink` + `verifyOtp`, session cookie injected into the Playwright browser context — same technique used for read-only DB diagnosis in TASK-FIX-006), navigated to `/wordpress`, selected "Blog_Home_Decor_Germany" as Project, screenshotted at 1440×900 and 1366×768 before and after the fix. Before: Project trigger ~290px wide inside a 170px track, `getBoundingClientRect()` confirmed `project.right > language.left`. After: both triggers exactly 170px, zero overlap at either resolution, confirmed both visually (PNG) and programmatically (bounding-box comparison), not just by eyeballing a screenshot
* `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — visual/layout fix, not a behavior or capability change

---

## [TASK-FIX-010] Scope the WordPress History Category filter to the selected Project — 2026-08-02

* Root cause: `app/(dashboard)/wordpress/history/page.tsx` always queried `wordpress_categories` scoped to every project the user owns (`.in('project_id', projects.map(p => p.id))`), independent of whatever the Project filter's `searchParams.project` was already set to — so the Category dropdown never actually reflected the active Project filter
* Fixed by deriving the categories query's project scope from `params.project` when present (`[params.project]`), falling back to all owned projects only when Project is unset/"All Projects" — the existing generations query already had this same `params.project` conditional, categories now mirrors it
* Chose "disable Category when Project = All Projects" over the alternative (suffixing every category name with its project) — explicitly the simpler option per the task, and it sidesteps the ambiguity case entirely rather than just labeling it. Trigger text reads "Select a Project" while disabled instead of a dead-looking "Category" placeholder
* `components/wordpress/wordpress-history-filters.tsx`: new `handleProjectChange()` (Project select's `onValueChange`) clears the `category` URL param in the same `router.replace()` call as the project change — a category id from the previous Project scope is never left selected against a new (or no) Project
* No DB/schema change — pure query-scoping + URL-state fix
* `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — filter-scoping correctness, not a new capability

---

## [TASK-FIX-009] Remove the 3-internal-image cap on the pins→article flow — 2026-08-02

* Root cause was two independent hard-coded 3s, not one — both had to be fixed together or the second would have silently broken any request past 3 images:
  1. `app/api/wordpress/generate-from-pins/route.ts` — `pinsWithImage` was `.slice(0, MAX_INTERNAL_IMAGES)`, discarding any pin beyond the 3rd regardless of how many the user selected. Removed; `internalImageUrls` (and therefore `imageCount` passed into the outline prompt/schema) now reflects every selected pin with an active image
  2. `lib/ai/prompts/wordpress-from-pins-prompt.ts` — the outline prompt's `imagesInstruction` enumerated placement marker names as a literal ternary chain capping out at `"IMAGE_3"`. Not reachable as a bug while the route capped at 3, but would have left the model with no instruction for `IMAGE_4` onward the moment the route cap was lifted — fixed to build the full marker list dynamically from `imageCount` via `Array.from({ length: imageCount }, ...)`
* Verified point 3 (sections vs. image count) separately: the outline schema for this flow (`buildWordpressPinsOutlineSchema`, `lib/validations/wordpress.ts`) already pins `images` to `.length(imageCount)` dynamically — no fixed cap there, already correct. The article-writing prompt (`wordpress-article-prompt.ts`, shared with Option 1) already places markers generically ("at the point in the body... most relevant"), with no 1-marker-per-section assumption in code. Added one explicit instruction line anyway — more than one marker may share a section when images outnumber the 8-10 planned sections — since a real request could select up to 20 pins (`generateArticleFromPinsSchema`, `pinIds` max 20) while sections cap at 10
* The `keyword` field synthesized for the generation (`pins.slice(0, N).map(p => p.title).join(' + ')`, a short display label, unrelated to image count) was incidentally reusing the same `MAX_INTERNAL_IMAGES` constant — split into its own `MAX_KEYWORD_PIN_TITLES = 3`, behavior unchanged, just no longer coupled by name to the removed image cap
* Option 1 (keyword flow) explicitly out of scope, confirmed untouched: separate schema (`wordpressOutlineSchema`, fixed `.min(2).max(3)` images), separate prompt (`wordpress-outline-prompt.ts`), separate generation path (`generateWordPressArticle`, real `generateImage()` calls via `promisePool`, not pin-image reuse)
* `docs/CHANGELOG.md`, `lib/guide/content.ts` updated. No DB/schema change

---

## [TASK-FIX-008] Remove duplicate H1 on WordPress-published articles — 2026-08-02

* Root cause: the article-writing prompt (`lib/ai/prompts/wordpress-article-prompt.ts`) always instructs the AI to write `"# {title}"` as the literal first line of `content` — so `content` and `wordpress_articles.title` both carry the title, by design (`title` is `outline.title`, the same source `content`'s H1 line renders). Fine as long as only one of the two ever reaches a rendered page — but the publish route sends `title` as the WP post's own `title` field (rendered as H1 by the theme) *and* `content` (H1 line included) as the post body, so a published post showed two stacked H1s
* Pre-check requested before coding: does `/wordpress/[id]` (OmniFlow's own reading view) have the same bug? Verified no — its page `<h1>` renders `generation.keyword` (not `article.title`); `article.title` is only used as the featured image's `alt` attribute, never as a second visible heading. The only title rendered in that view's reading pane comes from `content`'s own H1 via `exportToHtml()`/`ArticleContent` — removing it there would leave the article with no visible title at all in that view (a new bug), not fix an existing one. Left untouched
* New `stripLeadingH1()` in `lib/wordpress/export.ts` (regex-based, handles both `\n` and `\r\n`, no-op if `content` doesn't start with an H1) plus `exportToMarkdownForWordPress()`/`exportToHtmlForWordPress()`, wired into: `POST /api/wordpress/[id]/publish`'s post body (both the initial `upsertPost` call and its 404-retry create), and `CopyExportButtons`' `markdown`/`html`/download props on `/wordpress/[id]` (shown only when the project has no WordPress connection) — flagged explicitly in the task as the same risk since TASKS.md already documents Copy Markdown/HTML as meant for pasting into WordPress
* `content` in the database is untouched — still generated and stored with its H1 intact, deliberately, per the task's explicit instruction (kept for a hypothetical future export target with no separate title field). Stripping is export-time only, never at generation
* Raw `exportToMarkdown()` (unconditional passthrough) deleted — the `CopyExportButtons` call was its only caller, now replaced by the WordPress-specific variant, so it had no remaining use. `exportToHtml()` (raw) is kept — still the correct function for `ArticleContent`'s internal rendering
* `docs/DATABASE.md`, `docs/API.md`, `docs/CHANGELOG.md` updated. No `lib/guide/content.ts` change — this is an internal rendering-correctness fix, not a new user-facing capability to document in the in-app Guide

---

## [TASK-FIX-007] WordPress send status clarity + post-hoc category assignment — 2026-08-02

* Two independent fixes on top of TASK-035. Neither touches the known-separate duplicate-H1-title or pins-image-limit issues — explicitly out of scope for this task.
* **Send status clarity**: `wp_post_id`/`publish_status` already existed (TASK-035) but weren't visible enough to prevent an accidental duplicate send. New shared `components/wordpress/wp-send-status-badge.tsx` renders "Not sent to WordPress" (gray, no `wp_post_id`) vs "Sent as Draft"/"Published"/"Scheduled for [date]" (green, `wp_post_id` present) vs "Failed to send"/"Update failed" (red, `publish_status = 'failed'`) — shown prominently at the top of `/wordpress/[id]` and compact on every `/wordpress/history` row (query extended to select the needed columns)
* "Scheduled for [date]" needed the actual WP-side target datetime, which was never persisted (`published_at` stays null for `scheduled` by design, migration 019). New migration 020 adds `wordpress_articles.scheduled_at` (nullable timestamptz), set by the publish route only on `mode: "schedule"`, cleared otherwise. Agent has no live DB access (service_role lacks table grants in this project, confirmed during TASK-FIX-006's diagnosis; no Supabase CLI access token either) — user applied migration 020 manually before testing
* `publish-control.tsx`: clicking Save as Draft/Publish Now/Schedule when `article.wp_post_id` already exists now opens a confirmation dialog first ("already sent on [date] — this will update the existing post, not create a duplicate"), informational not blocking — `upsertPost()` already handles the update-not-duplicate case correctly, this is purely a UI safeguard
* **Post-hoc category assignment**: verified first — `category_id` was only ever settable at generation time (`generate`/`generate-from-pins` routes), no edit path existed after. New `PATCH /api/wordpress/[id]` (`[id]` = generation id, alongside the existing `DELETE`) reassigns it, ownership-checked per TASK-018's inline pattern, plus an extra scope check that the category belongs to the generation's own `project_id` (cross-project assignment would silently produce a meaningless `wp_category_id` mapping)
* New `components/wordpress/article-category-editor.tsx` reuses the exact `CategorySelect` component from generation time, immediate save on change. Changing the category never re-publishes automatically — if the article already has a `wp_post_id`, a note explains the change only takes effect on the next publish/update, matching how the mapped-category resolution already works in the publish route
* `docs/DATABASE.md`, `docs/API.md`, `docs/CHANGELOG.md`, `lib/guide/content.ts` updated

---

## [TASK-FIX-006] Import WordPress categories instead of requiring a manual one first — 2026-08-02

* Diagnosed (no fix applied in that pass): `/wordpress/categories` showed no real WordPress categories for a connected site even though "Test Connection" succeeded. Root cause traced with a throwaway script — `fetchCategories()` worked fine (HTTP 200, real categories returned); the actual bug was `components/wordpress/categories-manager.tsx` only mounting `WpCategoryMapping` when `projectCategories.length > 0` — a project with zero OmniFlow categories (the case here: none had ever been created) never rendered the mapping UI at all, so `wp_category_id` could never be set and publishing fell back to WordPress's default "Uncategorized"
* Fix: `WpCategoryMapping` now renders whenever a site is connected, independent of category count (`categories-manager.tsx:70`, condition dropped). `wp-category-mapping.tsx` shows an explicit "No categories yet — create one manually or import from WordPress" empty state instead of an empty list under its "Map to WordPress category" header
* New "Import from WordPress" button (next to "New Category", visible whenever a site is connected) opens `components/wordpress/wp-import-categories-dialog.tsx` — lists the site's real WordPress categories with checkboxes (all checked by default), and creates one OmniFlow category per one kept checked, `wp_category_id` already filled in — no second manual mapping pass required
* New `POST /api/wordpress/sites/[id]/categories/import` — re-fetches categories from WordPress server-side rather than trusting client-supplied names (only the ids round-trip from the client), matches against the project's existing categories case-insensitively by name: fills in `wp_category_id` only if it was unset (an existing mapping is never overwritten), otherwise inserts a new category. Ownership check copied from the established inline pattern (TASK-018/TASK-032/TASK-035: `select → 404 → 403`), no shared helper. Not rate-limited — bounded one-shot action, same precedent as the existing `GET .../categories` endpoint, per user instruction
* `lib/validations/wordpress-category.ts`: new `importWordPressCategoriesSchema`
* No DB migration — reuses the existing `wordpress_categories.wp_category_id` column from TASK-035
* `docs/API.md`, `docs/CHANGELOG.md`, `lib/guide/content.ts` updated

---

## [TASK-035] WordPress REST API Publishing — 2026-07-28

* New `wordpress_sites` table (migration 019) — one WordPress connection per Project (`project_id` UNIQUE), `site_url`/`wp_username`/`encrypted_application_password` (AES-256-GCM, new `lib/wordpress/crypto.ts`, no external dependency — no encryption precedent existed in the codebase before this task). RLS via denormalized `user_id = auth.uid()`, same shape as `wordpress_categories` (migration 016), justified in DECISIONS.md
* `wordpress_categories.wp_category_id` (nullable int) — maps to the real WordPress category term id. `wordpress_articles.wp_post_id` / `publish_status` (`draft`/`scheduled`/`published`/`failed`, default `draft`, not a DB enum/CHECK) / `published_at` / `publish_error`
* New `lib/wordpress/rest-client.ts` — native `fetch` (no HTTP library, matching `lib/research/providers/firecrawl.ts`/`lib/ai/providers/openrouter.ts`): `testConnection()` (`GET /wp-json/wp/v2/users/me`, the credential-validation step, always re-run server-side before any write), `fetchCategories()`, `uploadMedia()` (raw binary body + `Content-Disposition`, not multipart — downloads from the article's Supabase Storage URL and re-uploads to the WP media library), `upsertPost()` (`status`/`date` per WP REST conventions — `future` + `YYYY-MM-DDTHH:MM:SS` with no timezone suffix for scheduling, auto-published by WP-Cron with no further OmniFlow action)
* New API routes, flat `/api/wordpress/...` namespace (no `/api/projects/[id]/...` precedent exists in this codebase — justified in DECISIONS.md): `POST /api/wordpress/sites/test`, `POST /api/wordpress/sites`, `PATCH`/`DELETE /api/wordpress/sites/[id]`, `GET /api/wordpress/sites/[id]/categories`, `POST /api/wordpress/[id]/publish`. Every route follows the existing inline ownership-check convention (TASK-018/TASK-032, no shared helper)
* Rate limiting extended to `wordpress/sites/test` (30/hour) and `wordpress/publish` (15/hour) — first non-AI endpoints rate-limited, since both make real external requests to a third-party WordPress host with real side effects
* `components/projects/project-form.tsx` — new "WordPress Connection" section in the existing shared create/edit form (no new tab/page — no Tabs pattern exists anywhere in this app, and the form already handles create/edit via a `mode` prop): Site URL / WP Username / Application Password, "Test Connection" required before the connection can be saved, "Connected to [site]" badge + Change/Disconnect once connected. Project save and WordPress-connection save are two separate API calls — a WordPress-connection failure never rolls back or blocks the already-saved project
* `components/wordpress/wp-category-mapping.tsx` — on `/wordpress/categories`, when a project has an active connection, maps each OmniFlow category to a real WordPress category (auto-suggested by case-insensitive name match, editable via `Select`), persisted through the extended `PATCH /api/wordpress/categories/[id]`
* `components/wordpress/publish-control.tsx` — on `/wordpress/[id]`, replaces `CopyExportButtons` when the project has an active connection (unchanged otherwise): Draft (default) / Publish Now / Schedule, native date/time inputs for Schedule mirroring the Pinterest `ScheduleDialog` JSX pattern (not importing that component — it's tightly coupled to Pinterest's pin-distribution logic). Featured image upload failure aborts the publish (`featured_media` has no URL-fallback); internal image upload failures are non-fatal, the original Supabase URL is kept. Every failure sets `publish_error`, shown to the user — never silent
* Known limitations, both flagged in DECISIONS.md rather than fixed this iteration: `fetchCategories` caps at 100 (WP's `per_page` max, no pagination); no server-side lock against a genuine two-tab double-publish race (client-side `loading` guard only)
* Not tested against a real WordPress site by the agent — explicitly left to the user
* `docs/DATABASE.md`, `docs/API.md`, `docs/DECISIONS.md` (2026-07-28 entry), `docs/CHANGELOG.md`, `lib/guide/content.ts`, `.env.example` updated

---

## [TASK-034] Niche Visual Conventions + Text Overlay Routing — 2026-07-27

* New `lib/ai/niche-visual-conventions.ts` — `getNicheVisualConvention(niche)` maps a project's `niche` (TASK-033, free text) to `{ framingMode: 'space' | 'object', allowTextOverlay: boolean, styleGuidance: string }`. Four entries for this iteration: `Home Organization & Decor` (migrated from the old keyword-based classification), `Personal Finance / Budgeting`, `Food & Recipes`, `Travel`. Unrecognized/empty niche → `null`, caller applies the conservative default. Beauty & Personal Care, Pets, Parenting & Baby, Health & Wellness (medical) deliberately excluded from this iteration
* `lib/prompts/pinterest-pins.ts`: niche convention now takes priority for `framingMode`; the old keyword heuristic (`classifyPinComposition`) is kept only as a fallback for niches with no entry — including Home Decor projects that predate `projects.niche` or left it blank, so no existing project silently loses its full-room framing. `allowTextOverlay` has no keyword fallback (always `false` without a matched niche). `PROMPT_ID`: `pinterest-pins-v4` → `pinterest-pins-v5`
* New `textOverlayMode` (`auto` default / `always` / `never`) on `POST /api/pinterest/generate` (`lib/validations/pinterest.ts`); each pin's `visualFormat`/`overlayText` is decided by the AI in the same single generation call (no separate outline step, unlike WordPress). Server clamps to `never` whenever the resolved niche doesn't allow text overlay, regardless of the submitted value — the form (`components/pinterest/pin-form.tsx`) already hides the selector in that case, but the server doesn't trust the client alone (Rule #6)
* Migration 018: `pins.visual_format` (`text NOT NULL DEFAULT 'photo'`), `pins.overlay_text` (nullable) — validated at the Zod layer, no DB CHECK, same convention as other status-like text columns in this schema
* `lib/ai/services/image.ts`: pins with `visualFormat: 'text-overlay'` route through OpenRouter to a new `AI_IMAGE_MODEL_TEXT` env var (default `google/gemini-3.1-flash-image`), reusing the existing `OPENROUTER_IMAGE_API_KEY` — no new provider key. `photo` pins keep the existing `AI_IMAGE_PROVIDER`/`AI_IMAGE_MODEL` behavior unchanged. Routing decision lives entirely inside `lib/ai/` (Rule #10/#11)
* `lib/ai/prompt-engine/engine.ts` (`buildImagePrompt`): text-overlay pins get an explicit "render this exact text" instruction and swap `NEGATIVE_CONSTRAINTS` for a new `NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` preset (`presets.ts`) that permits the one requested text instead of banning all text
* Zero images regenerated, zero pins backfilled — `visual_format` defaults to `photo` for all existing rows
* `docs/DECISIONS.md`, `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/UI_UX.md`, `.env.example`, `lib/guide/content.ts` updated

---

## [TASK-031] Dashboard Multi-Platform Restructure — 2026-07-20

* Dashboard (`app/(dashboard)/dashboard/page.tsx`) now reflects both Pinterest and WordPress instead of Pinterest only
* "Generate Content" primary CTA replaced by a `DropdownMenu`-based button (new `components/dashboard/generate-content-menu.tsx`, Client Component — justified per Rule #29) with two options: "Pinterest Pins" (→ `/pinterest`) and "WordPress Article" (→ `/wordpress`); remains the only solid/primary button on the screen
* Quick Actions grid: single "View History" card replaced by "Pinterest History" (→ `/history`) and "WordPress History" (→ `/wordpress/history`), alongside unchanged "New Project"; grid reflows from 2 to 3 cards (`sm:grid-cols-3`)
* New "Articles Generated" stat card counts `wordpress_articles` (RLS-scoped to the user, same pattern as the existing `generations`/`pins` counts — no explicit `user_id` filter needed); stats grid now 5 cards (`sm:grid-cols-3 lg:grid-cols-5`), verified not to overflow at 1366×768
* "Projects" stat card is now a `Link` to `/projects` (previously a static div)
* Recent Activity merges Pinterest `generations` and WordPress `wordpress_generations` into one list, sorted by `created_at` descending, top 5 — two grouped queries (one per table), not N+1; each row shows a platform icon (Sparkles for Pinterest, FileText for WordPress, matching existing sidebar/history icon conventions) next to the status dot, and links to `/pinterest/[id]` or `/wordpress/[id]` accordingly
* Visually verified with a Playwright-driven headless browser (real login, not a static check) at 1440×900 and 1366×768 — no overflow, dropdown opens correctly, Projects tile navigates, zero console errors
* `docs/UI_UX.md` Dashboard section rewritten to describe the two-platform structure
* No database schema changes (reused existing `wordpress_articles` table), no API changes, no new dependencies — `lib/guide/content.ts` not touched since Dashboard was never a documented guide section (it's a navigation hub over already-documented features, not a new capability)

---

## [TASK-032] WordPress Categories (manual, project-scoped) — 2026-07-26

* New `wordpress_categories` table (migration 016) scoped by `project_id`, RLS via denormalized `user_id = auth.uid()` — same shape as `boards` (unique `(project_id, name)` index, no `updated_at` trigger since renames are infrequent)
* `wordpress_articles.category_id` added (nullable, `ON DELETE SET NULL`) — deleting a category never deletes the articles that used it, they fall back to "Uncategorized"
* Assignment is **always manual on both generation flows, no AI suggestion anywhere** — explicit requirement, unlike `boards`' `findOrCreateBoardIds` auto-linking
* New `components/wordpress/category-select.tsx` — built from existing `Select`/`Dialog`/`Button`/`Input` primitives only (no Combobox/Popover exists in this codebase): a Select with "Uncategorized" + existing categories + a "+ New Category" item that opens a quick-create Dialog, plus a small gear-icon button opening a Manage dialog (inline rename, two-step confirm delete)
* `components/wordpress/article-form.tsx` (keyword flow): Project/Language 2-column row becomes a 3-column row with Category; category options are client-filtered by the selected project (same pattern as the existing board-filtered-by-project logic in `history-filters.tsx`); switching project resets the selected category
* `components/wordpress/pins-source-article-form.tsx` (pins flow): this form has no Project field at all — project is resolved server-side in `app/(dashboard)/wordpress/page.tsx` from the selected pins' generation, and categories are fetched pre-scoped to that project; Category field placed directly below Research Notes
* `lib/validations/wordpress.ts`: `categoryId` (optional uuid) added to both `generateArticleSchema` and `generateArticleFromPinsSchema`; new `lib/validations/wordpress-category.ts` for the category CRUD schemas
* New `app/api/wordpress/categories/route.ts` (POST) and `.../categories/[id]/route.ts` (PATCH/DELETE) — ownership checks copied verbatim from the `boards` routes' established inline pattern (`select('id, user_id') → 404 → 403`), no shared helper introduced, consistent with TASK-018
* `app/api/wordpress/generate/route.ts` and `.../generate-from-pins/route.ts`: validate that a submitted `categoryId` belongs to the resolved `projectId` before writing it onto the `wordpress_articles` insert (data-integrity guard; RLS already scopes the row to the requesting user) — **`buildWordPressFromPinsPrompt` and the outline schemas are untouched**, category never reaches AI input
* WordPress History: category badge (`outline` variant, "Uncategorized" fallback) added next to the existing status badge on each card; new Category filter alongside Project/Language/Status, using the same two-step "query child table for generation_ids, then `.in('id', ...)`" pattern already used for the Pinterest board filter
* New `/wordpress/categories` page (mirrors `/boards` for parity) + sidebar entry (`components/layout/sidebar.tsx`) under the WordPress group, between Generate and History. One section per project listing its categories with inline rename/delete and a "New Category" button — reuses `CategoryManagerList`/`CreateCategoryDialog`, extracted as named exports from `category-select.tsx` so the same rename/delete logic isn't duplicated between the in-form Manage dialog and this standalone page
* `docs/DATABASE.md`, `docs/DECISIONS.md` (2026-07-26 entry), `docs/CHANGELOG.md`, `docs/UI_UX.md` updated

---

## [TASK-033] Projects: Brand Profile truncation fix, Niche field, Default Language — 2026-07-26

* **Truncation fix**: diagnosed before coding — `projects.description` (DB `text`) has no limit; the real cap was a Zod `.max(500)` (`lib/validations/project.ts`, both create/update schemas) stacked with `maxLength={500}` on the Brand Profile `<Textarea>` (`components/projects/project-form.tsx`). `rows={3}` was ruled out — display-only, doesn't truncate data. Both raised to 10,000 rather than removed, as a real (not functional) abuse ceiling
* Migration 017 adds `projects.niche` and `projects.default_language`, both nullable `text`, no DB constraint — validated at the Zod layer only (`default_language` against the existing `SUPPORTED_LANGUAGES` enum from `types/pinterest.ts`, not redeclared)
* New `components/ui/combobox.tsx` wraps `@base-ui/react/combobox` (already a dependency, `^1.6.0` — same library every other `components/ui/` primitive wraps). **No new npm dependency** — confirmed during planning that `cmdk` isn't present anywhere in this codebase and isn't needed; base-ui's `combobox` subpath already provides live-filtered list + free-text input natively
* Niche field: `components/projects/project-form.tsx` uses the new Combobox with a fixed 20-item suggestion list (Insurance, Mortgages & Home Loans, ... Food & Recipes), but any typed value is stored as-is — no enum, no validation against the list. Storage only: no prompt/AI logic branches on this field yet (see `docs/DECISIONS.md`, 2026-07-26 "(3)" entry — home decor cadrage convention is not universal; the future extension point for a real second niche is enriching the Brand Profile, not this field)
* Default Language field: a `Select` (same `SUPPORTED_LANGUAGES`/`LANGUAGE_LABELS` source as the generation forms) with a "None" option, since it's optional
* `app/api/projects/route.ts` (POST) explicitly destructures/inserts `niche`/`default_language` (this route builds its insert object field-by-field, not a spread); `app/api/projects/[id]/route.ts` (PATCH) needed no change — it already spreads all non-`is_default` parsed fields into `.update()`
* Pre-fill wiring: `components/pinterest/pin-form.tsx` and `components/wordpress/article-form.tsx` seed initial `language` state from the default project's `default_language`, and a `handleProjectChange` (new in `pin-form.tsx`, extended in `article-form.tsx` where it already existed for category-reset) sets `language` on project switch — but only when the newly selected project actually has a `default_language`; otherwise the current language selection is left untouched, never forced. Both `app/(dashboard)/pinterest/page.tsx` and `app/(dashboard)/wordpress/page.tsx` project queries extended to select `default_language`
* `docs/DATABASE.md`, `docs/CHANGELOG.md`, `lib/guide/content.ts` updated

---

## [TASK-FIX-005] Pin Detail Dialog — full content no longer hidden behind line-clamp truncation — 2026-07-18

* New `components/pinterest/pin-detail-dialog.tsx` — shared, read-only dialog (full image, untruncated title/description, keywords as tags, image prompt) opened by clicking a pin card; modeled structurally on `ImageVersionsDialog` (controlled `open`/`onClose`) but view-only, no duplicated card actions
* `components/pinterest/pin-table.tsx` (Results page) and new `components/boards/board-pin-card.tsx` (Board Detail page, extracted from previously inline card markup) both wire the same dialog — checkbox/image/Regenerate/Versions clicks `stopPropagation()` so the card click doesn't fight with their own actions
* Image prompt shown in a monospace block labeled "Internal use, not exported", with a Copy-to-clipboard button — confirmed via full read of `lib/csv/pinterest.ts` (`generatePinterestCsv`, the only CSV export path) that `image_prompt` was never and is still not one of the exported CSV columns
* Fixed a follow-up bug: `DialogContent` had no `max-height`, so a long image prompt could push the dialog taller than the viewport with no way to scroll to the cut-off part (dialog is `position: fixed`, page scroll doesn't help) — added `max-h-[90vh] overflow-y-auto` on the dialog and `overscroll-contain` on the inner prompt block so scrolling it doesn't chain to the dialog behind it
* `docs/UI_UX.md`: replaced the stale "Pins Table"/"Pin Card View"/"Character Counters" sections (described inline-editable fields and per-field copy buttons that were never built) with "Pin Grid" and "Pin Detail Dialog", matching actual behavior; `lib/guide/content.ts` "Editorial Review" section updated with a point about the click-to-expand behavior
* `line-clamp-2`/`line-clamp-3` kept as-is in both grid views — this only adds a way to reach the full content, it doesn't touch list-view density
* Zero changes to selection, image regeneration/versions, scheduling, or CSV export logic

---

## [TASK-029] Rate Limit Bypass Admin Panel — 2026-07-14

* New `rate_limit_bypass` table (migration 011) — `email`, `added_at`, RLS enabled with **no policies** (deny-all for the normal anon/authenticated client, matching the requested "deny all direct access")
* New `is_rate_limit_bypassed()` Postgres function (SECURITY DEFINER) — self-referential, takes no email argument, reads `auth.jwt() ->> 'email'` internally so it can only ever answer for the caller's own session; `GRANT EXECUTE ... TO authenticated` is safe to expose broadly because of this
* New `lib/supabase/admin.ts` `createAdminClient()` — the project's first use of the Supabase `service_role` key (RULES.md Rule #7 allows it "en procesos controlados"); scoped exclusively to `app/api/admin/bypass-emails/route.ts`, every handler of which re-verifies `user.email === process.env.ADMIN_EMAIL` via the normal session client *before* the service-role client is ever touched
* `lib/rate-limit.ts` `checkRateLimit()` signature extended to `(userId, userEmail, endpoint, limit, windowSeconds)`: (a) `userEmail === process.env.ADMIN_EMAIL` short-circuits to `{ allowed: true }` with no DB call, (b) otherwise calls `is_rate_limit_bypassed()` — a match short-circuits the same way, (c) otherwise falls through to the existing `increment_rate_limit()` counter from TASK-018, unchanged
* All 4 existing call sites (`pinterest/generate`, `pinterest/generate-images`, `research`, `analyze`) updated to pass `user.email ?? ''` — sourced exclusively from the same `supabase.auth.getUser()` call that already produced `user.id`, never from client input (see confirmation below)
* New `app/(dashboard)/admin/bypass/page.tsx` — Server Component, checks `user.email === process.env.ADMIN_EMAIL` first and calls `notFound()` (404, no "access denied" message) if it doesn't match; only then reads the bypass list via its own `createAdminClient()` call. No sidebar entry — reachable only by direct URL
* New `app/api/admin/bypass-emails/route.ts` (GET/POST/DELETE) — each handler independently re-runs the same `ADMIN_EMAIL` check via `requireAdmin()` and returns 404 on failure, regardless of what the page-level check already did (defense in depth — the route is directly reachable by URL)
* New `components/admin/bypass-email-form.tsx` / `bypass-email-table.tsx` — Card/Table/Dialog/Button/Input reused as-is per DESIGN_SYSTEM.md, mirroring the existing Boards CRUD pattern (`BoardForm`/`DeleteBoardDialog`)
* Zero changes to TASK-018's ownership validation, `is_default` fix, `request.json()` try/catch, or UUID param validation — untouched, out of scope for this task

---

## [TASK-018] Security Hardening — 2026-07-14

* New `api_rate_limits` table (migration 010) + `increment_rate_limit()` Postgres function — atomic fixed-window counter (single `INSERT ... ON CONFLICT DO UPDATE`, avoids the read-then-write race of separate SELECT/UPDATE calls under concurrent requests)
* New `lib/rate-limit.ts` `checkRateLimit(userId, endpoint, limit, windowSeconds)` — applied to `POST /api/pinterest/generate` (60/hour), `POST /api/pinterest/generate-images` (20/hour), `POST /api/research` (60/hour), `POST /api/analyze` (60/hour); returns `429` (`rate_limited`) when exceeded, fails open (allows the request) if the rate-limit check itself errors, so an infra hiccup on this table never blocks generation
* Explicit `user_id === auth.uid()` ownership checks (`403 forbidden`) added in every API route that loads a resource by ID, as defense-in-depth alongside existing RLS policies — `projects/[id]`, `boards/[id]`, `generations/[id]`, `research/[id]`, `pinterest/pin-images/[id]`, `pinterest/pin-images` (GET by `pinId`), `pinterest/generate` (project + optional analysis), `pinterest/schedule` (generation), `boards` (project), `research` (project), `analyze` (research result)
* New `lib/queries/pin-images.ts` `getPinOwnerUserId()` — `pin_images` has no direct `user_id` column, so ownership is resolved by walking `pin_images → pins → generations.user_id`
* Fixed `is_default` cross-user bug in `app/api/projects/[id]/route.ts`: the bulk "clear previous default" update and the "set new default" update now both carry an explicit `.eq('user_id', user.id)` instead of relying solely on RLS to scope the write
* try/catch added around every `request.json()` call across the 9 POST/PATCH routes — malformed JSON now returns `400` (`invalid_json`) instead of surfacing as an unhandled exception
* New `lib/utils/uuid.ts` `isValidUuid()` — validates the `[id]` URL param format in `projects/[id]`, `boards/[id]`, `generations/[id]`, `research/[id]`, `pinterest/pin-images/[id]` before it reaches a database query; returns `400` (`invalid_id`)
* Pre-implementation audit confirmed RLS (Rule #7) was already correctly enforced on every table via the anon-key Supabase client (no `service_role` usage found in application code) — the vulnerabilities this task targeted were app-layer gaps (RULES.md Rule #6 violations), not live cross-user data exposure
* Zero changes to existing business logic, request/response shapes, or unrelated routes — security layers only

---

## [TASK-FIX-004] Design System Consistency Corrections — 2026-07-14

* `app/globals.css` `--background` : suppression du tint violet (`oklch(0.977 0.014 308)` / `#FAF5FF` → `oklch(0.985 0 0)` / `#FAFAFA`) — le violet est désormais réservé aux éléments interactifs uniquement
* Nouvelle prop `narrow` sur `components/ui/page-container.tsx` `PageContainer()` — limite les pages de formulaire simples (Research, Generate, New/Edit Project, New/Edit Board) à `max-w-2xl` au lieu du `max-w-7xl` des pages liste/grille
* Discipline "One Primary Per Screen" appliquée : les boutons de navigation/liste ("New Board", "Create Project", "New Project", "Go to Generator", "Continue to Generate") passent de `primary` (défaut) à `variant: 'outline'` dans `boards/page.tsx`, `pinterest/page.tsx`, `research/page.tsx`, `projects/page.tsx`, `history/page.tsx`, `research-form.tsx` — un seul CTA violet plein reste visible par écran
* Boutons de soumission de formulaire (`pin-form.tsx`, `research-form.tsx`) passés de pleine largeur (`w-full`) à alignés à droite, taille au label (`h-11 px-6`)
* `components/layout/sidebar.tsx` : item de nav actif restylé — fond plein + texte violet remplacé par une barre indicatrice gauche de 2px + texte foreground sombre
* Zero changes aux routes, APIs ou base de données — changements visuels/CSS et props de composants uniquement

---

## [TASK-FIX-003] Research Reliability & Pinterest URL Removal — 2026-07-09

* `lib/research/providers/firecrawl.ts` `scrapeUrl()`: added `onlyMainContent: true` and `waitFor: 3000` to the Firecrawl `/scrape` call — strips nav/footer noise and gives JS-heavy pages time to render before capture; verified live against a real website research call, still works
* New `classifyResearchError()` in `app/api/research/route.ts` (mirrors `classifyGenerationError()` from the Pinterest generate route): failures are now classified into specific, actionable messages (blocked/timeout/rate-limited/unsupported site/no content) instead of one generic string, and the real message is persisted to `research_results.error_message` — previously it was hard-coded to the same generic text regardless of cause
* Research History now displays the stored `error_message` inline under failed rows, and a Retry action (hover-reveal) that re-populates the form with the same Project/Source/Input
* **Root cause found via live testing**: Pinterest URL research was failing 100% of the time because Firecrawl does not support scraping pinterest.com at all (`403`, `"we do not support this site"`) — not a bot-detection or JS-timing issue, and not fixable with `proxy`/`waitFor`/other scrape params (tested `proxy: 'auto'` live, same result)
* "Pinterest URL" removed from the Research Form's Source selector and from `createResearchSchema` (`lib/validations/research.ts`) — new submissions are rejected at the API, not just hidden in the UI. Retry is also hidden for historical Pinterest-source rows (would just fail again with a validation error)
* `research_results.source_type` CHECK constraint intentionally left unchanged — historical `pinterest` rows remain valid and readable (see DATABASE.md)
* Zero changes to `content_analyses`/`generations` — Analyze and Generate are unaffected, this only touches the Research acquisition step

* `app/(dashboard)/history/page.tsx`: server-side pagination via Supabase `.range()` + `{ count: 'exact' }`, 20 generations per page, all existing filters (keyword/project/board/language/status) applied before the range so pagination is always computed on the filtered set
* New `components/history/history-pagination.tsx`: Server Component, Previous/Next links preserving all current query params, hidden entirely when there's only one page
* `components/history/history-filters.tsx`: changing any filter now resets `page` to 1, so switching projects/keywords never leaves the user stranded on an out-of-range page for the new result set
* Out-of-range `page` values (e.g. stale bookmark, manual URL edit) redirect server-side to the last valid page instead of showing a misleading "No generations yet" empty state when generations actually exist — caught during manual verification
* Removed from BACKLOG (was deferred "until data volume justifies them" — the account used for verification already had enough generations to make single-page scrolling noticeably worse)
* Zero changes to API routes or database — query-level pagination only

---

## [TASK-026] Navigation Refactor — 2026-07-09

* `components/layout/sidebar.tsx` `navGroups` reorganized from function-based grouping (Generators / Library / Account) to platform-based grouping (Workspace / Pinterest / Platforms / Account) — matches the structure already specified in `docs/ARCHITECTURE.md`'s Navigation section
* Pinterest group now contains Research, Generate (renamed from "Pinterest" — the group header already says Pinterest), Boards, History — same 4 routes as before (`/research`, `/pinterest`, `/boards`, `/history`), zero URL changes, zero broken links
* New disabled "Platforms" group: WordPress, Facebook, LinkedIn, Medium — placeholders using the same `disabled` pattern already established for Credits/Settings, preparing the sidebar for TASK-028 (WordPress) and beyond without inventing new UI patterns
* `components/layout/mobile-nav.tsx` needed no changes — it already reuses `SidebarContent`, single source of truth for both desktop and mobile nav
* Zero changes to routes, pages, APIs, or database — sidebar data structure only

---

## [TASK-024] Content Analyzer — 2026-07-09

* New provider-agnostic `lib/analyzer/` layer (mirrors `lib/research/`/`lib/ai/`): `engine.ts` (`analyzeContent()`, calls the AI Engine's SMART role), `types.ts` (`AnalysisOutput`), `context.ts` (`buildAnalysisContext()`, pure function mirroring `lib/brand-profile.ts`)
* New `content_analyses` table (migration 009): theme/keywords/audience/tone/category/summary per research result, unique `research_result_id` FK, write-once (no `updated_at`)
* New `POST /api/analyze`: idempotent — returns the existing analysis for a `researchResultId` instead of re-running the AI; rejects research results that aren't owned by the caller or aren't `status: completed`
* Research page: visible "Analyze" button appears after a successful research call; result panel (Theme, Category, Audience, Tone, Keywords, Summary) shown before "Continue to Generate" — analysis is opt-in and visible by design, not automatic
* `analysisId` flows through query params exactly like the existing `websiteUrl`/`pinterestUrl` passthrough (Research page → `/pinterest?...` → `PinForm` → POST body)
* `POST /api/pinterest/generate` accepts optional `analysisId`, fetches the `content_analyses` row (ownership-checked), and injects `buildAnalysisContext()` into the system prompt alongside Brand Profile — fully backward compatible, direct-keyword generation without Research/Analyze is unchanged
* Pinterest Generator form shows a one-line indicator ("Using content analysis from Research") when `analysisId` is present — unlike the silent URL passthrough, this one changes AI output
* Closes the scope boundary TASK-023 deliberately left open: research content now reaches AI generation through a structured, generator-agnostic analysis step, reusable by any future generator (e.g. WordPress, TASK-028) via the same `buildAnalysisContext()` helper

---

## [TASK-023] Content Research & Input Sources — 2026-07-09

* New provider-agnostic `lib/research/` layer (mirrors `lib/ai/`): `engine.ts` (`runResearch()`), `providers/firecrawl.ts` (`scrapeUrl()`, `searchWeb()`) — raw `fetch`, no SDK dependency, response shapes verified against the live Firecrawl API before implementation
* New `research_results` table (migration 008): stores keyword/website/blog/Pinterest URL research, scoped per project, write-once (no `updated_at`)
* New `/research` page: Project + Source Type + Input form, preview panel after a successful call, research history list per project, delete action
* `POST /api/research`, `DELETE /api/research/[id]` (no PATCH — results are immutable)
* "Continue to Generate" bridges Research → Pinterest Generator: carries a suggested keyword (and, for URL sources, the source URL) via query params — `PinForm` reads `keyword`/`projectId`/`websiteUrl`/`pinterestUrl` from `useSearchParams()` on mount
* `generations.website_url`/`pinterest_url` (existing unused columns from migration 001) now populated when carried over from Research — provenance only, zero AI prompt change
* Sidebar: "Research" added to the Generators group, above Pinterest — kept as a flat `/research` route (not nested under `/pinterest/...`) to avoid a real active-link collision (`pathname.startsWith('/pinterest/')` would double-highlight both items)
* Scope boundary (deliberate): scraped/researched content is acquired, stored, and previewed only — not injected into the Pinterest generation prompt. That normalization is TASK-024 (Content Analyzer)'s job; building throwaway prompt-injection now would just get replaced
* Image Upload input source and PDF/Markdown/RSS/YouTube/Product URL/Shopify/Amazon remain out of scope (TASK-013 deferred separately; explicitly "Future Input Sources")

---

## [TASK-025] Pinterest Boards Management — 2026-07-08

* New `boards` table (migration 007): `id`, `project_id` (FK, boards belong to a project), `user_id`, `name`, timestamps. Unique `(project_id, name)`, RLS scoped to owner
* New nullable `pins.board_id` FK (ON DELETE SET NULL) alongside the existing free-text `pins.board` (kept unchanged for CSV/display) — no backfill, only new pins get linked
* Auto-linking at generation time: `lib/queries/boards.ts` `findOrCreateBoardIds()` matches AI-suggested board names case-insensitively against existing boards for the project and creates missing ones — pins are organized into real board entities with no manual step, wired into `POST /api/pinterest/generate`
* CRUD: `POST /api/boards`, `PATCH /api/boards/[id]`, `DELETE /api/boards/[id]` (mirrors the Projects API pattern)
* New UI: `/boards` (list), `/boards/new`, `/boards/[id]` (detail — pin history for that board + Export CSV scoped to it, reuses `ExportCsvButton`/`generatePinterestCsv` as-is), `/boards/[id]/edit`
* Sidebar: "Boards" added to the Library group
* Zero changes to History, PinTable, or the CSV builder

---

## [TASK-022] Brand Profile & AI Context — 2026-07-08

* `projects.description` (already existing, no schema change) now doubles as the project's Brand Profile — project identification and AI context
* New `lib/brand-profile.ts` (`buildBrandProfileContext()`) — Core Platform-level helper, reusable by any future generator, not Pinterest-specific
* `lib/prompts/pinterest-pins.ts`: `buildPinterestPinsPrompt()` accepts an optional `brandProfile` and injects it into the FAST role's system prompt
* `POST /api/pinterest/generate` fetches `project.description` and passes it through — title, description, keywords, board, and `image_prompt` are all generated under this brand-aware system prompt
* Pinterest image generation inherits the Brand Profile transitively: the LLM-generated `image_prompt` is already brand-aware before the Prompt Engine adds photographic directives — no change needed in `lib/ai/prompt-engine`
* `ProjectForm`: relabeled "Description" → "Brand Profile" with a helper line clarifying it drives AI generation (copy only, no new field)
* Zero DB migration, zero API contract change

---

## [TASK-FIX-001] Pinterest Generation Reliability & Error Visibility — 2026-07-08

* Fixed root cause of "Generation failed" with reasoning-capable FAST models (e.g. `openai/gpt-5-mini`): the model's hidden reasoning tokens consumed the entire `max_tokens` budget before producing any visible content. `lib/ai/services/text.ts` now sends `reasoning: { effort: 'minimal' }` for the FAST role via `lib/ai/providers/openrouter.ts`; SMART keeps default reasoning behavior since it's reserved for complex reasoning tasks
* Fixed a second, intermittent failure mode: OpenRouter occasionally returns HTTP 200 with the failure embedded in the choice itself (`finish_reason: "error"`, e.g. "Stream ended before a terminal response event") after already emitting partial content, which is not valid JSON. `lib/ai/providers/openrouter.ts` now detects this and automatically retries (up to 3 attempts) before surfacing an error — this was the cause of the intermittent "response wasn't valid JSON" failures at higher pin counts (10+)
* New `generations.error_message` column (migration 006) stores a human-readable failure reason instead of discarding it
* `POST /api/pinterest/generate` classifies known failures (empty AI response, interrupted provider stream, OpenRouter HTTP errors by status, invalid JSON) into specific messages via `classifyGenerationError()`, returned in the API response and persisted for later display
* Results page empty state (0 pins generated) now shows the stored error reason and a "Regenerate" action (`RegenerateGenerationButton`) that resubmits the same keyword/language/project/pins-count to `POST /api/pinterest/generate`
* Zero changes to API contracts or response shapes — only error message content and one new nullable DB column

---

## [TASK-AI-001] AI Engine Architecture Refactor — 2026-07-08

* New `lib/ai/` provider-agnostic AI Engine: business code only calls `generateText()`, `analyzeImage()`, `generateImage()`
* Four AI roles (FAST, SMART, VISION, IMAGE), each independently configurable (provider + model) via env vars, resolved in `lib/ai/config.ts`
* Provider adapters `lib/ai/providers/openrouter.ts` and `lib/ai/providers/openai.ts` are the only files allowed to call an external AI SDK directly
* New `lib/ai/prompt-engine/` builds the IMAGE prompt from the Pinterest Package (title, description, keywords, board, image_prompt) — byte-identical output to the previous `lib/prompts/image-generator.ts`, designed to later accept Brand Profile, Camera/Lighting/Composition, Negative Prompt, SEO Intent, Style Presets without changing its interface
* `VISION` role fully implemented but not wired into any route yet — ready for TASK-013
* `lib/openrouter/` and `lib/openai/` removed; `POST /api/pinterest/generate` and `POST /api/pinterest/generate-images` now go through the AI Engine
* Zero changes to API contracts, database schema, prompt content, or product behavior
* Architecture prep for TASK-022 (Brand Profile), TASK-023 (Research), and TASK-028 (WordPress) — new generators/providers plug in without touching business logic

---

## [TASK-021] Image Versioning & Regeneration — 2026-06-26

* New `pin_images` table: stores image versions per pin (id, pin_id, storage_path, url, is_active, version, created_at)
* Partial unique index enforces one active image per pin at database level
* Data migration: existing pins.media_url migrated to pin_images version 1 records
* Storage path changed from `{user_id}/{pin_id}.png` to `{user_id}/{pin_id}/{version}.png`
* pins.media_url preserved as denormalized field — CSV export, history, and display work unchanged
* POST /api/pinterest/generate-images: versioned image creation, selective regeneration when pinIds provided
* GET /api/pinterest/pin-images: list all versions for a pin
* PATCH /api/pinterest/pin-images/[id]: set active image version, updates pins.media_url
* DELETE /api/pinterest/pin-images/[id]: delete version with safety checks (cannot delete only version, auto-promotes on active deletion)
* ImageVersionsDialog: thumbnail grid showing all versions with Set Active / Delete actions
* PinTable: hover overlay with Regenerate button (per pin) and Versions button (when count > 1)
* GenerateImagesButton: shows "Regenerate (N)" when all selected pins already have images
* Integrated with TASK-020 editorial selection — selective regeneration for selected pins
* Variation directive: regenerated images (version > 1) receive explicit instructions to vary camera angle, composition, lighting, styling, props, and perspective
* Lightbox preview: click any thumbnail in ImageVersionsDialog to view full-size with dark overlay
* Visual hierarchy: active version uses primary badge with checkmark, "Use this" is a primary button, delete action de-emphasized as icon-only ghost
* Architecture reusable for WordPress and future generators (pin_images table, versioning flow)

---

## [TASK-020] Editorial Workflow — 2026-06-26

* Editorial selection system: EditorialSelectionProvider context with reusable selection state (toggle, selectAll, selectNone, invertSelection)
* SelectionToolbar: Select All / Select None / Invert buttons with real-time counter ("8 selected of 10 pins")
* SelectionActionBar: contextual action bar shown only when pins are selected, with selection count and Clear button
* EditorialWorkspace: wrapper component composing provider + toolbar + action bar + pin grid
* PinTable: added per-pin selection checkbox with visual feedback (primary border + ring when selected, hover-reveal when not)
* ExportCsvButton: exports only selected pins when selection exists, all pins when no selection
* GenerateImagesButton: generates images only for selected pins when selection exists
* API route POST /api/pinterest/generate-images: added optional pinIds filter for selective image generation
* Accessibility: real input[type=checkbox] with sr-only + aria-label per pin, Clear Selection has aria-label
* ScheduleDialog: accepts optional selectedPinIds — schedules only selected pins when selection exists
* PATCH /api/pinterest/schedule: accepts optional pinIds filter for selective scheduling and clearing
* SelectionActionBar includes Schedule action between Regenerate and Export for consistent editorial flow
* Architecture: editorial components in components/editorial/ — decoupled from Pinterest, reusable for future generators
* Zero changes to database or prompts

---

## [TASK-019] Frontend Production Readiness — 2026-06-26

* Extracted shared utility timeAgo() to lib/utils/format-date.ts — eliminated 4 duplicate implementations
* Extracted shared utility statusToVariant() to lib/utils/status.ts — eliminated 2 duplicate implementations
* Loading states: added loading.tsx with skeletons for dashboard, history, projects, pinterest, and results pages
* Connected existing DashboardSkeleton and TableSkeleton components (previously unused)
* Error boundary: added error.tsx for the dashboard route group with retry support
* Configured next.config.ts remotePatterns for Supabase Storage image optimization
* Removed unoptimized flag from PinTable Image component, added proper sizes attribute
* Accessibility: added aria-label to icon-only DropdownMenuTriggers (history-actions, project-actions, user-menu)
* Accessibility: added aria-label to back navigation link on results page
* Removed dead code: LogoutButton (replaced by UserMenu), openrouter/image-client.ts (replaced by openai/image-client.ts)
* Removed unused components: MetricCard, ActionBar, RelativeDate (timeAgo utility covers the use case)
* Zero changes to APIs, database, prompts, or business logic

---

## [TASK-IMG-001] Base Image Generation Prompt Enhancement — 2026-06-26

* Upgraded image prompt system from pinterest-image-v1 to pinterest-image-v2
* New buildImagePrompt() wrapper enriches LLM-generated scene descriptions with professional photography directives before sending to gpt-image-1
* Niche-aware photography style inference (18 categories: food, interior, travel, fashion, garden, beauty, fitness, DIY, family, business, wedding, pet, art, education, tech, holiday, organization + generic fallback)
* Enhanced LLM instructions to generate hyper-specific scene descriptions (concrete subjects, materials, textures, colors, camera angles) instead of vague keywords
* Image prompts now always generated in English regardless of content language for optimal gpt-image-1 results
* Quality directives added: photorealistic, editorial quality, DSLR, bokeh, natural lighting, rule of thirds, Pinterest vertical format
* Strict negative constraints: no text, typography, watermarks, logos, overlays, frames, borders, or graphic elements
* Zero changes to API, database, frontend, scheduling, CSV, or architecture

---

## [TASK-017] Documentation Consolidation — 2026-06-25

* Synchronized all documentation with actual code state
* Fixed TASKS.md structure: removed completed tasks from NEXT TASKS section
* Fixed TASK-014 description: OpenRouter → OpenAI (gpt-image-1)
* Fixed TASK-001 reference: Next.js 15 → Next.js 16
* Fixed ARCHITECTURE.md: removed inaccurate references (Inngest in generation flow, React Query, OpenRouter for images)
* Fixed DATABASE.md: updated outdated descriptions (FAL/Ideogram → OpenAI, future → implemented)
* Fixed API.md: marked non-implemented endpoints as deferred
* Fixed RULES.md: corrected Rule #11, removed FAL references
* Fixed DECISIONS.md: cleaned formatting, registered consolidation decision
* Updated PROJECT.md: clarified implemented vs planned input methods
* Reorganized roadmap: Security → Visual → Multi-Generator → WordPress → Credits → Stripe
* Registered all inconsistencies found between documentation and code

---

## [TASK-016] UI/UX Design System & Professional Redesign — 2026-06-25

* Design System: brand blue accent color (oklch hue 250), success/warning tokens, shadow scale, 4px spacing grid
* Sidebar redesign: navigation groups (Generators/Library/Account), active state with left accent border, mobile drawer via Sheet
* Topbar redesign: hamburger for mobile, user dropdown menu with avatar initials, credits badge
* Dashboard: real metrics from database (generations count, pins count, credits), recent activity list with status dots
* Projects UI: card grid with description, relative dates, generation count
* Pinterest Generator: hero-style layout, centered icon + heading, taller inputs
* Results screen: pin cards with image thumbnails, numbered index badges, AI Generated placeholder
* History UI: card-based timeline, status dots, hover-reveal actions
* Empty states: icon support, improved typography hierarchy, contextual messages per screen
* Skeleton components: DashboardSkeleton, TableSkeleton for loading states
* New components: StatusDot, MetricCard, PageContainer, ActionBar, RelativeDate, MobileNav, UserMenu
* Badge: added success and warning variants
* Auth pages: branded logo mark, consistent spacing
* Platform-agnostic navigation structure (ready for future content types beyond Pinterest)
* Zero changes to APIs, database, prompts, or business logic

---

## [TASK-015] Schedule Management — 2026-06-24

* Auto Scheduler: Start Date + Time + Frequency → publish_date for all pins
* Two modes: Spread by Days / Spread by Hours
* Frequencies: Daily, Every 2 Days, Every 3 Days, Weekly, Every Weekday (Mon-Fri)
* Intervals: 30 minutes, 1 hour, 2 hours, 4 hours
* Schedule preview showing first 5 pins + "N more" in modal
* Clear Schedule to remove all dates
* PATCH /api/pinterest/schedule — apply or clear schedule
* CSV exports publish_date in ISO 8601 format (YYYY-MM-DDTHH:mm:ss)
* ScheduleDialog component with real-time preview
* Zod validation with past-date rejection

---

## [TASK-014] AI Image Generation — 2026-06-24

* OpenAI image generation via gpt-image-1 (lib/openai/image-client.ts)
* Image generation API route: POST /api/pinterest/generate-images
* Supabase Storage bucket: generated-images (public read, authenticated write)
* Concurrency-limited processing: max 3 simultaneous, max 10 per batch
* GenerateImagesButton with state awareness (none/processing/completed/partial/failed)
* PinTable shows thumbnails when images exist
* Migration 004: image_status column on generations + storage bucket + policies
* Promise pool utility for controlled concurrency
* Image prompt config (lib/prompts/image-generator.ts)
* Note: Uses OpenAI directly — OpenRouter does not support /v1/images/generations. See DECISIONS.md.

---

## [TASK-010] History Module — 2026-06-24

* History list page with generations table (keyword, project, language, pins, status, date)
* Filters: keyword search (debounced ilike), project, language, status via URL searchParams
* Actions per row: View Results, Export CSV, Delete Generation
* Delete with confirmation dialog (CASCADE deletes pins)
* Export CSV from history (fetches pins via GET /api/generations/[id], reuses shared CSV lib)
* Shared query utility: lib/queries/generations.ts (used by /pinterest/[id] and API)
* Shared CSV utility: lib/csv/pinterest.ts (used by ExportCsvButton and HistoryActions)
* GET /api/generations/[id] — returns generation + pins
* DELETE /api/generations/[id] — deletes generation + CASCADE pins

---

## [TASK-008] Results Screen — 2026-06-24 (absorbed into TASK-007)

* Generation summary with metadata badges (keyword, language, pins, model, status)
* Pins table with all generated fields
* Copy buttons for title, description, prompt
* Character counters (title 0/100, description 0/500)

---

## [TASK-009] CSV Export — 2026-06-24 (absorbed into TASK-007)

* Pinterest Bulk Upload format with UTF-8 BOM
* Columns: Title, Media URL, Pinterest board, Description, Link, Publish date, Keywords
* Client-side CSV generation via ExportCsvButton
* Shared CSV utility: lib/csv/pinterest.ts

---

## [TASK-007] Pinterest Generation Job — 2026-06-24

* Synchronous generation flow: API Route → OpenRouter → DB → Results
* Generation record created with status tracking (processing/completed/failed)
* Pins batch inserted after successful OpenRouter response
* CSV Export on results page (Pinterest Bulk Upload format, UTF-8 BOM)
* Generation metadata displayed: keyword, language, pins, model, status, date
* Partial completion support: fewer pins than requested marked as completed with warning

---

## [TASK-006] OpenRouter Integration — 2026-06-24

* OpenRouter client (lib/openrouter/client.ts) with fetch, 60s timeout, JSON mode
* Structured prompt for Pinterest SEO content (system + user messages)
* Zod validation of OpenRouter JSON response
* Cost-optimized max_tokens: 350 tokens/pin + 100 overhead

---

## [TASK-005] Pinterest Generator UI — 2026-06-24

* PinForm component: project selector, keyword, language, pins count
* PinTable component: results display with title, description, board, keywords
* Pinterest page loads projects via Supabase Server Client
* Results page at /pinterest/[id] with generation metadata + CSV export
* EmptyState when no projects exist

---

## [TASK-004] Projects Module — 2026-06-24

* Projects CRUD: create, list, edit, delete
* Set default project (only one default per user)
* First project auto-set as default
* API routes: POST /api/projects, PATCH/DELETE /api/projects/[id]
* Server-side data fetching with Supabase Server Client (no GET API route)
* Zod validation client + server side
* EmptyState, ProjectForm, ProjectActions, DeleteProjectDialog components
* Toast notifications for all actions

---

## [TASK-003] Dashboard Layout — 2026-06-24

* AppShell: Sidebar + Topbar + content area
* Sidebar with grouped navigation
* Topbar with user menu and credits display
* PageHeader reusable component
* Dashboard page with real metrics and recent activity
* Placeholder pages for /credits, /settings

---

## [TASK-002] Database Schema & RLS — 2026-06-24

* Core tables: profiles, projects, generations, pins
* Foreign Keys with ON DELETE CASCADE
* RLS policies on all tables
* Triggers: auto-create profile on signup, auto-update updated_at
* Indexes on all query-critical columns
* TypeScript types for all tables
* credit_transactions and subscriptions deferred

---

## [TASK-001] Project Foundation Setup — 2026-06-23

* Next.js 16 + TypeScript + Tailwind CSS v4 + Shadcn UI
* Supabase Auth (login, register, logout)
* Protected routes with middleware
* Dashboard placeholder
* ESLint + Prettier configured

---

# BACKLOG

Improvements deferred until data volume justifies them.

* Bulk Delete Generations — select multiple generations and delete at once
* Date Range Filter — add date picker filter to History
* Keyword Search Optimization — add GIN index on generations(keyword) for faster ilike queries
* Supabase Type Generation — auto-generate TypeScript types from database schema
* WordPress "Let AI complete missing fields" (from TASK-FIX-056) — opt-in toggle on `/wordpress/blog-post`, off by default, clearly labelled as an extra AI call. Fills only fields that are really empty, never overwrites a typed value, never starts the article generation; proposals are shown for the user to accept/edit before generating; a field the AI cannot fill reliably stays required. Needs a new endpoint + prompt (FAST role) + rate limit + credit rule — to be specified and approved first. Note: today the only required field that can be empty is the Primary keyword (Project and Language are preselected), so the value is mostly in suggesting optional settings.

---

# OUT OF MVP

No implementar todavia:

```txt
Pinterest OAuth
Pinterest API
Teams
Analytics Dashboard
Mobile App
Multi-tenant Organizations
```

---

# TECHNICAL DEBT

See:

```txt
docs/TECHNICAL_DEBT.md
```

Infrastructure improvements and internal refactoring that do not belong in the product roadmap.
