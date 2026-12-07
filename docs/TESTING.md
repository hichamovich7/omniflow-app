# TESTING.md

# Testing Strategy

Objetivo:

Garantizar que cada funcionalidad funciona correctamente antes de considerarse completada.

Ninguna tarea puede marcarse como completada sin ejecutar las pruebas correspondientes.

---

# Testing Philosophy

Prioridades:

1. Funcionalidad
2. Seguridad
3. Integridad de datos
4. UX
5. Rendimiento

---

# Definition Of Done

Una tarea se considera terminada únicamente cuando:

* Código implementado
* Sin errores TypeScript
* Sin errores ESLint
* Pruebas ejecutadas
* Resultado validado manualmente
* TASKS.md actualizado

---

# Global Smoke Tests

Ejecutar antes de cada deploy.

---

## Authentication

### Login

Verificar:

```txt id="8mvnx6"
Usuario puede iniciar sesión
```

---

### Logout

Verificar:

```txt id="5lqdf6"
Usuario puede cerrar sesión
```

---

### Protected Routes

Verificar:

```txt id="hyq9v9"
Usuario no autenticado es redirigido
```

---

# Database Tests

---

## RLS Validation

Verificar:

```txt id="kkwyax"
Usuario A no puede acceder a datos de Usuario B
```

---

## Ownership Validation

Verificar:

```txt id="rl6ub9"
No se pueden consultar recursos ajenos
```

---

## Foreign Keys

Verificar:

```txt id="yc0gzs"
No existen registros huérfanos
```

---

# Projects Module

---

## Create Project

Verificar:

```txt id="b8n1ot"
Proyecto creado correctamente
```

---

## Update Project

Verificar:

```txt id="jshb0r"
Proyecto actualizado correctamente
```

---

## Delete Project

Verificar:

```txt id="ujdfje"
Proyecto eliminado correctamente
```

---

## Project Ownership

Verificar:

```txt id="qrlgbi"
No se pueden modificar proyectos ajenos
```

---

# Content Analyzer

---

## Analyze Button

Verificar:

```txt id="ca01an"
Botón "Analyze" visible tras un Research exitoso
Botón deshabilitado/spinner mientras se analiza
Panel estructurado (Theme, Category, Audience, Tone, Keywords, Summary) se muestra al finalizar
```

---

## Idempotency

Verificar:

```txt id="ca02id"
Re-analizar el mismo research result devuelve el análisis existente sin re-llamar a la IA
```

---

## Ownership & Status Guard

Verificar:

```txt id="ca03ow"
researchResultId de otro usuario es rechazado (400), no filtrado
research_results con status "failed" no puede analizarse
```

---

## Generation Wiring

Verificar:

```txt id="ca04ge"
"Continue to Generate" tras Analyze añade analysisId a la URL de /pinterest
Indicador "Using content analysis from Research" visible en el formulario de Pinterest cuando aplica
Pins generados reflejan el theme/audience/tone del análisis
```

---

## Backward Compatibility

Verificar:

```txt id="ca05bc"
Generación directa por keyword (sin Research/Analyze) sigue funcionando sin cambios
analysisId ausente no rompe la generación
```

---

# Pinterest Generator

---

## Required Fields

Verificar:

```txt id="7ubf8w"
Keyword obligatoria
Language obligatorio
Pins Requested obligatorio
```

---

## Generation Request

Verificar:

```txt id="cxqjvt"
Generación iniciada correctamente
```

---

## OpenRouter Response

Verificar:

```txt id="bvw7z4"
Respuesta JSON válida
```

---

## Pins Quantity

Verificar:

```txt id="x7gq8i"
1 Pin
5 Pins
10 Pins
20 Pins
30 Pins
```

Generados correctamente.

---

## Language Validation

Verificar:

```txt id="l7j3m2"
English
Deutsch
Español
Français
```

Contenido generado en idioma correcto.

---

## Character Limits

Verificar:

```txt id="rfjv7g"
Title <= 100
Description <= 500
```

---

## Keywords

Verificar:

```txt id="1ydk5m"
10-15 keywords relevantes
```

---

## Board Suggestion

Verificar:

```txt id="hfqudx"
Board generado correctamente
```

---

# Pinterest Renderer Reliability (TASK-FIX-025)

Automated, offline renderer suite:

```bash
npx playwright test --project=renderer
```

Coverage:

* Headline: short, medium, long, two lines, three lines, and explicit overlong failure.
* CTA: short and long; compact-template fallback.
* Templates: clean-band, ribbon, pill, torn-paper, corner-tag.
* Text: EN, DE, ES, FR and XML-special characters.
* Output: 1024x1536 and 1000x1500 PNG dimensions.
* Geometry: text bounds, inner template bounds, canvas bounds, line count, minimum font size.
* Static fixtures: light, dark, busy, minimal; no AI, network, database, or Supabase call.

Authenticated preview suite requires `PLAYWRIGHT_STORAGE_STATE` and `PLAYWRIGHT_PIN_GENERATION_URL`, and runs in both desktop and mobile Playwright projects. It verifies complete 2:3 images with `object-contain` in the Pin grid, detail dialog, and versions dialog. When credentials or a suitable generation are absent, these read-only browser tests are intentionally skipped.

Latest Phase 1 validation (2026-09-12): TypeScript OK, ESLint OK, renderer 10/10, global Playwright 10 passed / 18 skipped, production build OK, `git diff --check` OK, and a real manual rendering check OK.

---

# Pinterest Local Contrast + Safe Areas (TASK-FIX-026 / Phase 2)

The same offline command now runs 22 renderer tests:

```bash
npx playwright test --project=renderer --reporter=list
```

Phase 2 coverage:

* Very light and very dark images select `#141414` and `#FFFFFF` respectively.
* Top-light/bottom-dark and top-dark/bottom-light regions are measured independently.
* Busy-top/calm-bottom and calm-top/busy-bottom fixtures select the calmer readable zone.
* A high-variance full-frame fixture requires a bounded local overlay; uniform fixtures require none.
* Headline text remains inside 5% horizontal / 4% vertical safe areas at 1024×1536 and 1000×1500.
* The lower headline candidate remains above the fixed CTA in the real two-composition sequence.
* Final PNG dimensions remain unchanged.
* Phase 1 versus Phase 2 artifacts are written to the ignored `test-results/pinterest-phase2/` directory.
* The performance case writes `performance.json`; isolated reference result: 39.9 ms Phase 1 versus 98.4 ms Phase 2 (+58.5 ms, 2.47×). Guards: under 250 ms added and under 4×.

All fixtures are local SVGs and all analysis is Sharp-only. No AI, network, database, Supabase, upload, or authenticated browser session is involved.

Final automated validation (2026-09-12): TypeScript OK, ESLint OK, renderer 22/22, global Playwright 22 passed / 18 intentionally skipped, production build OK, and `git diff --check` OK. Manual validation on newly generated real Pins was completed 2026-09-12 before the Phase 2 commit.

---

# Pinterest Templates v2 (TASK-FIX-027 / Phase 3)

The offline renderer command now runs 27 tests:

```bash
npx playwright test --project=renderer --reporter=list
```

Phase 3 coverage:

* `editorial`, `minimal`, `split`, and `magazine` each register distinct Headline and CTA SVG/spec variants.
* Headline variants are intentionally taller than their matching CTA variants.
* Long English Headline text and a Spanish CTA fit without fallback at 1024×1536 and 1000×1500.
* Both text roles stay inside their measured text areas and the proportional safe area.
* The auto-positioned Headline remains above the fixed CTA for every v2 family.
* Final PNG dimensions remain unchanged.
* A deterministic 2×2 review sheet is written to the ignored `test-results/pinterest-templates-v2/templates-v2-contact-sheet.png` path.

Final Phase 3 validation (2026-09-12): TypeScript OK, ESLint OK, renderer 27/27, global Playwright 27 passed / 18 intentionally skipped, production build OK, `git diff --check` OK, generated contact sheet reviewed, and real generated-photo output manually approved before commit.

---

# Pinterest Strategy Engine (TASK-FIX-028 / Phase 4)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-strategy.spec.ts --project=renderer --reporter=list
```

Coverage:

* `angle` is required and restricted to the five canonical values.
* Complete 5-pin batches require one occurrence of every angle; complete 10-pin batches require two.
* Valid 10-pin batches accept two distinct variants per angle.
* Missing angle coverage and titles that differ only by a minor modifier are rejected.
* Repeated promises/scenes within the same angle are rejected without penalizing normal shared niche vocabulary.
* Numbers plus multilingual free and beginner/easy claims are rejected unless source evidence confirms them.
* Each angle maps to the expected Templates v2 family, including niche-compatible fallback behavior.
* Prompt snapshots assert exact 5/10 distribution, grounded-claim rules, keyword distribution, and the structured JSON field.

The ten Strategy Engine cases are pure and offline: no Supabase, provider, image generation, renderer, storage, or authenticated browser session.

Current local validation (2026-09-12): TypeScript OK, ESLint OK, focused Strategy Engine 10/10, full renderer 44/44, production build OK, and `git diff --check` OK.

---

# Pinterest Auto Template Selection + Variation Engine (Phase 5)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-auto-template-selection.spec.ts --project=renderer --reporter=list
```

Coverage:

* Every structured angle selects only from its mapped v2 family when that family is niche-compatible.
* Measured text-fit failure falls back to a readable neutral template; missing niche compatibility also has an explicit fallback reason.
* Five-pin batches use at least three template families and four template/position combinations on controlled fixtures.
* Ten-pin batches avoid duplicate angle/template/position combinations for both variants of every angle.
* Ordered input produces deterministic selections across repeated runs.
* Angle metadata preserves existing reference-style fields and safely ignores malformed or legacy values.
* The renderer honors the selected readable position and still reaches the Phase 2 contrast target.

The nine focused cases are local and offline. They use controlled Sharp fixtures and do not call Supabase, an AI provider, Storage, or a Vision API.

Current local validation (2026-09-12): TypeScript OK, ESLint OK, focused Auto Template Selection 9/9, full renderer 53/53, production build OK, and `git diff --check` OK.

---

# Pinterest Quality Gate Before Export (Phase 6)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-quality-gate.spec.ts --project=renderer --reporter=list
```

Coverage:

* Explicit `PASS`, `WARN`, `RECOMPOSE`, and `FAIL` outcomes.
* Contrast below 4.5, text overflow, and safe-area violations.
* Angle/template incompatibility, excessive batch similarity, local complexity, and image/text balance signals.
* Successful local recomposition using the same input bitmap, without an AI generation dependency or network call.

The focused cases are pure and offline. The Quality Gate module does not import an AI engine, Supabase client, Storage client, or provider SDK.

Current local validation (2026-09-13): TypeScript OK, ESLint OK, focused Quality Gate 11/11, full renderer 64/64, production build OK, and `git diff --check` OK.

---

# Pinterest Manual Recomposition (Phase 7)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-manual-recomposition.spec.ts --project=renderer --reporter=list
```

Coverage:

* The local recomposition module and route have no image-provider dependency.
* Explicit and automatic template/position choices pass through the existing selector and Quality Gate.
* The final safe fallback is returned when a requested layout is rejected.
* A new active image version is added while every prior version remains in history.
* Raw companion paths are derived deterministically without a database column.

The focused logic is offline. Supabase Storage/row activation remains covered by manual integration validation because it requires an authenticated project and a Phase 7 source companion.

Current local validation (2026-09-13): TypeScript OK, ESLint OK, focused Manual Recomposition 6/6, full renderer 70/70, production build OK, and `git diff --check` OK.

---

# Pinterest Live Recomposition Preview (Phase 8)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-manual-recomposition.spec.ts --project=renderer --reporter=list
```

Coverage adds template/position preview-key invalidation, all four visible Quality Gate labels, `Apply` gating, and a guard proving the preview route contains no DB/Storage mutation or AI engine import. Existing Phase 7 cases continue to verify valid version creation and prior-version preservation.

Current local validation (2026-09-13): TypeScript OK, ESLint OK, focused Manual Recomposition + Live Preview 10/10, full renderer 74/74, production build OK, and `git diff --check` OK.

---

# Pinterest Creative Diagnostics & Batch Review (Phase 9)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-creative-diagnostics.spec.ts --project=renderer --reporter=list
```

Coverage includes metadata parsing and legacy fallback, compact diagnostic fields, status/angle/template filters, five-angle coverage, ten-Pin layout diversity, repetition warnings, the Batch Review → Change layout hand-off, and persistence through the existing generation/recomposition routes.

The aggregation and filtering cases are pure and offline. Visual responsive behavior and authenticated Supabase persistence remain manual integration checks.

Current local validation (2026-09-13): TypeScript OK, ESLint OK, focused Creative Diagnostics 7/7, full renderer 81/81, production build OK, and `git diff --check` OK.

---

# Pinterest AI Integrated Generation Modes (TASK-041 Phase 2)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-ai-integrated.spec.ts tests/renderer/ai-image-model.spec.ts --project=renderer --reporter=list
```

Coverage: request contract per mode (legacy default, Photo Only, AI Integrated, no client model/provider, `None` only for Subtitle/CTA, manual-angle and line-budget rules), exact/generated/none text resolution, inherited language, private metadata round trip, creative-format directions (Pattern Guide never invents steps, Editorial Story 75-80 % photo), the FAST prompt for integrated text, the integrated prompt's ban on any extra text and on renderer vocabulary, the Photo Only no-text constraint, static proof that the new-mode branch of the image route calls no SVG/Sharp composition while the legacy branch still does, recomposition gating, and the exact provider payloads (`aspect_ratio 2:3` + `quality high` for AI Integrated; unchanged bodies for Legacy/Photo Only).

All cases are offline: `fetch` is stubbed, no paid image request is possible. Text fidelity of a real generated image is a manual visual check — Sharp never reads typography.

Reference images (2026-09-21): AI Integrated accepts no `referenceImageUrl` (any URL, malformed URL, empty string or `null` is rejected with the exact message and path, before Vision or a provider), Photo Only stays reference-free, Legacy Composite (and payloads without `generationMode`) keep the existing reference behavior, static checks prove the Vision step is only reachable after validation and only for Legacy Composite, and the form offers/sends a reference only in Legacy Composite while showing the "coming soon" note in AI Integrated. All offline; no Vision or provider call.

Latest validation (2026-09-21): TypeScript OK, ESLint OK, renderer 178/178, production build OK. The continuation added offline checks for full metadata serialization, historical Pins without the private key, and clear generation-mode labels in the card/detail/review readers.

---

# Pinterest Generation Plan Parsing

Focused command:

```bash
npx playwright test tests/renderer/pinterest-generation-plan.spec.ts --project=renderer --reporter=list
```

Coverage: `parsePinterestGenerationPlan()` accepts a raw JSON plan, a Markdown `json` block and plain text around a complete object; rejects — without repairing — truncated JSON (the production `Unterminated string in JSON at position 11038` case), empty or non-JSON text, ambiguous text and syntactically valid JSON that fails the Zod contract; errors are generic with bounded, redacted diagnostics. Also covers the planning prompt's strict-JSON instructions, the larger token budget for AI Integrated only (`estimateMaxTokens`), and the real `POST /api/pinterest/generate` route executed with Supabase, the AI engine, the rate limiter and the board query replaced: an invalid plan returns 422 `invalid_pin_plan` in both AI Integrated and Legacy Composite, writes no pin, creates no board and calls neither an image provider nor `fetch`; valid plans still persist for both modes.

All cases are offline. `npm run test:renderer` is not defined in `package.json`; the equivalent is `npx playwright test --project=renderer`.

---

# Pinterest Image Metadata Stripping

Focused command:

```bash
npx playwright test tests/renderer/pinterest-image-metadata.spec.ts --project=renderer --reporter=list
```

Coverage: a PNG carrying a synthetic C2PA `caBX` chunk and an XMP `iTXt` chunk is re-encoded without either and with byte-identical pixels; a JPEG loses its EXIF block and a file flagged "rotate 90°" is rotated for real; the sanitizer still rejects non-2:3, empty, unreadable and unsupported (TIFF) images; and the real `POST /api/pinterest/generate-images` route, executed with Supabase, the rate limiter and the provider replaced, uploads a metadata-free image for AI Integrated and Photo Only (one file, no raw companion) while Legacy Composite stays metadata-free. With the fix reverted, the two new-mode route tests fail.

All cases are offline; no provider or network call is possible.

---

# Image Analysis

---

## Upload

Verificar:

```txt id="4u3m1z"
PNG
JPG
WEBP
```

Aceptados correctamente.

---

## Analysis

Verificar:

```txt id="xhj4l8"
Image Analysis generado
Image Prompt generado
```

---

## Invalid File

Verificar:

```txt id="y6rj7v"
Archivo inválido rechazado
```

---

# CSV Export

---

## Download

Verificar:

```txt id="4y7ec7"
CSV descargado correctamente
```

---

## Column Order

Verificar:

```txt id="yj2b5t"
Title
Media URL
Pinterest board
Description
Link
Publish date
Keywords or tags
```

---

## Encoding

Verificar:

```txt id="o7rlg5"
UTF-8 BOM
```

---

## Pinterest Compatibility

Verificar:

```txt id="z0qf3q"
CSV importable en Pinterest
```

---

# Credits System

---

## Sufficient Credits

Verificar:

```txt id="1n2h7u"
Generación permitida
```

---

## Insufficient Credits

Verificar:

```txt id="p5d8zj"
Generación bloqueada
```

---

## Credit Consumption

Verificar:

```txt id="t1j6n4"
Balance actualizado correctamente
```

---

## Transaction Log

Verificar:

```txt id="r7h4xa"
Movimiento registrado
```

---

# Stripe

---

## Checkout

Verificar:

```txt id="r9j2vx"
Checkout creado correctamente
```

---

## Successful Payment

Verificar:

```txt id="1w5qbg"
Créditos añadidos
```

---

## Failed Payment

Verificar:

```txt id="w0h7yb"
No se añaden créditos
```

---

# Storage

---

## Reference Images

Verificar:

```txt id="d3k8tx"
Imagen almacenada correctamente
```

---

## CSV Exports

Verificar:

```txt id="o6x1zp"
Archivo exportado correctamente
```

---

# Performance Tests

---

## Pinterest Generation

Objetivo:

```txt id="x8y7uq"
< 30 segundos
```

para 10 pines.

---

## Dashboard

Objetivo:

```txt id="l9g4mr"
< 2 segundos
```

para carga inicial.

---

# Pre-Release Checklist

Antes de producción:

```txt id="s4f6dx"
Auth Working
RLS Verified
Projects Working
Generation Working
CSV Export Working
History Working
Credits Working
Stripe Working
Storage Working
No TypeScript Errors
No ESLint Errors
```

---

# Rules For AI Agents

Antes de marcar una tarea como completada:

1. Implementar funcionalidad.
2. Ejecutar pruebas relevantes.
3. Verificar criterios de éxito.
4. Actualizar TASKS.md.

Si alguna prueba falla:

```txt id="6j8zvt"
La tarea NO está completada.
```

---

# TASK-FIX-043 — Planned streams + manual publishing activity

Focused command:

```bash
npx playwright test tests/renderer/stream-planned-and-activity.spec.ts --project=renderer --reporter=list
```

Offline (29 cases): `planned` validation, create and Planned → Warming / Active through `createContentStream` / `updateContentStream` (in-memory Supabase stub), no urgency / focus / active-project / weekly-target / coverage row for Planned streams, the Planned badge, the activity Zod schema, add / update (upsert, no duplicate) / note, ownership (403 / 404, nothing written), future dates refused, "Mark target met" = `target_pins_per_day`, external activity reaching Target met, Created / Planned counters unchanged, future planned Pins computed normally, and static checks of migrations 035 (unique key, `published_count >= 0`, source CHECK, RLS `WITH CHECK` on stream ownership) and 036.

Live RLS enforcement (a user B session cannot read or write user A's rows) needs a real Postgres and stays a manual check after applying 035/036. Gated browser cases (skip without `PLAYWRIGHT_STORAGE_STATE`): create a Planned stream and move it to Active (`tests/playwright/content-streams.spec.ts`), open / cancel the Publishing activity modal (`tests/playwright/dashboard.spec.ts`).

---

# TASK-FIX-054 — Manual external activity on any date, Europe/Madrid

Focused command (run it also with `TZ=UTC`):

```bash
npx playwright test tests/renderer/publishing-activity-madrid.spec.ts tests/renderer/publishing-coverage-expected.spec.ts tests/renderer/stream-planned-and-activity.spec.ts --project=renderer --reporter=list
```

Offline (`publishing-activity-madrid.spec.ts`, 17 cases): creation for yesterday / today (published) / tomorrow (expected, `published` refused), Madrid day keys vs UTC (summer and winter), 23:59:59 / 00:00 Madrid boundary for the API rule, grid first cell = Madrid today and recordable, week plan aligned, edit + delete for each of the three dates, confirm of today's expected entry, API validation (format, real date, count, status), ownership 403 / 404 on every date, `user_id` from the session, missing migration 038 → `503 schema_outdated` (PGRST204 and 42703), separate Published / Expected counters with unchanged OmniFlow planned counts, future published and stale expected entries ignored.

Manual: after applying 038, click today's, a future and (via API) a past cell; check the saved `activity_date` / `status` in `content_stream_publishing_activity`.

---

# TASK-FIX-053 — Expected (future) external publishing activity

Focused command:

```bash
npx playwright test tests/renderer/publishing-coverage-expected.spec.ts tests/renderer/stream-planned-and-activity.spec.ts tests/renderer/dashboard-coverage.spec.ts --project=renderer --reporter=list
```

Offline (`publishing-coverage-expected.spec.ts`, 26 cases): status per date (past / today = published, future = expected, `published` on a future day refused), creation for a past day, today and a future day, edit of a future entry on the same row, confirmation of today's expected entry as published, delete (one stream + day only, 404 when nothing, bad date refused), permissions (another user's stream refused for create and delete, nothing written or removed), confirmed / expected counters kept apart, a past expected and a future published entry ignored, no double counting with OmniFlow planned dates (planned count unchanged, credit capped at the day's gap), forecast improvement (coverage run, This week), static checks of migration 038 (status column + CHECK, no RLS / grant / unique / pins change, 035 untouched) and the DELETE route, and the grid cell props (all 14 cells clickable, future cells labelled "Plan external publishing", confirm flow on today's expected entry).

Live RLS enforcement still needs a real Postgres after applying 038. Gated browser case (skips without `PLAYWRIGHT_STORAGE_STATE`): a future coverage cell opens the Expected publishing modal and Cancel saves nothing (`tests/playwright/dashboard.spec.ts`).

---

# WordPress outline model (`AI_OUTLINE_MODEL`, 2026-09-26)

Focused command:

```bash
npx playwright test tests/renderer/wordpress-outline-model.spec.ts --project=renderer --reporter=list
```

Offline (10 cases, `fetch` stubbed — no network, no paid call, Supabase Storage stubbed): `getOutlineConfig()` with `AI_OUTLINE_MODEL` / `AI_OUTLINE_PROVIDER`, provider fallback to FAST, full fallback to the FAST config when `AI_OUTLINE_MODEL` is unset / empty / whitespace, FAST unaffected; a keyword generation (`generateWordPressArticle`) and a pins generation (`generateArticleFromPins`) send the outline to `AI_OUTLINE_MODEL` and the article + external link to `AI_FAST_MODEL`, log both models without the API key, keep the same output contract (outline fields, resolved image markers); an invalid outline from the outline model is still rejected by the unchanged Zod schema before any article call. Without `AI_OUTLINE_MODEL`, both steps use `AI_FAST_MODEL` (no regression).

---

# WordPress pipeline P0 quality (TASK-FIX-044, 2026-09-26)

Focused command:

```bash
npx playwright test tests/renderer/wordpress-pipeline-quality.spec.ts tests/renderer/wordpress-outline-model.spec.ts --project=renderer --reporter=list
```

Offline (25 cases, `fetch` stubbed — no network, no paid call, Supabase Storage stubbed): real keyword and Brand Profile / research notes / type / tone / POV / country / SEO keywords in the article prompt (keyword method), URL method wiring, `generations.keyword` first for Pins with `deriveThemeKeyword()` fallback and the route reading it; no web-search instruction and no invented URL allowed; meta/slug rules only in the outline; anti-fabrication and editorial rules in the three prompts; small / medium / large section and word ranges (and the default); H3 and disabled-block toggles; FAQ rendered once at the marker when enabled, absent when disabled, without H3 when `includeH3 = false`; `insertFaqSection()` edge cases; Pinterest images reused unchanged (one featured image generated/uploaded); keyword-method image regression; `insertLinkAtAnchor()` / `addExternalLink()` never rewriting the article.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, WordPress renderer specs 44/44, full renderer 341/342 (one pre-existing Pinterest failure in `pinterest-text-importance-none.spec.ts`, reproduced without this change), production build OK, `git diff --check` OK.

---

# WordPress Article Quality Gate V1 (TASK-FIX-045, 2026-09-26)

Focused command:

```bash
npx playwright test tests/renderer/wordpress-quality-check.spec.ts --project=renderer --reporter=list
```

Offline (21 cases): a clean fixture passes all 17 checks in a fixed order; aggregate status (failed > warning > passed) and `qualityIssues` / `warnings`; one or more failing/warning variants per check (word count for small/medium/large/default with tolerance, H1, H2, H3 toggles, FAQ toggle and duplicates, `{{FAQ}}`/`{{IMAGE_N}}` leftovers, first sentence, unauthorized links and bare URLs, meta title/description lengths, slug, `finish_reason` length/missing, generic phrasing, repetition, image markers, disabled Key Takeaways/Conclusion/table/blockquote, language); an end-to-end keyword generation (`fetch` + Storage stubbed) where a `finish_reason: "length"` article call yields `truncation = failed` while the article is still returned; static check that the three routes return `quality`.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 21/21, full renderer 362/363 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK.

---

# WordPress Quality Report V1 display (TASK-FIX-046, 2026-09-26)

Focused command:

```bash
npx playwright test tests/renderer/wordpress-quality-report.spec.ts --project=renderer --reporter=list
```

Offline (12 cases): migration 037 is the latest and only adds `quality_report jsonb` (nullable) to `wordpress_generations`; no tracked migration modified (`git diff`); `parseQualityReport()` round trip and rejection of null / malformed values; `saveQualityReport()` payload and never-throw behavior (missing column, network error); the three routes save after `status = completed` and never inside that update; `getWordPressArticleByGenerationId()` returns the validated report or `null` (in-memory Supabase stub); the card's display model (status label/tone, summary and plurals, labels, unknown keys); static checks that the card uses the model, has no button/form/link, is not a client component, and that the review page renders it while the publish route ignores it.

Playwright's runner rewrites JSX in imported `.tsx` files, so the card is not server-rendered in this suite; its labels and counts live in `lib/wordpress/quality-report-view.ts`. Manual check after applying 037: generate an article, open `/wordpress/[id]`, expand "All checks".

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 12/12, full renderer 374/375 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK.

---

# WordPress method A — Pins → article coherence (TASK-FIX-047, 2026-09-26)

Focused command:

```bash
npx playwright test tests/renderer/wordpress-pins-coherence.spec.ts --project=renderer --reporter=list
```

Offline (18 cases, fetch stub, no network, no database): `generations.keyword` first and `deriveThemeKeyword()` fallback; title, description, keywords, `overlay_text`, `image_analysis` summary, board, board section, Content Stream, `link_url`, research notes and Brand Profile in the outline and the article prompts; board/section/stream framed as theme only; `link_url` as the only Pin URL (accepted by the Quality Gate, never inserted by code); no URL in the prompts without `link_url` and an invented one flagged; invalid `link_url` dropped; `promise` requested and required by the pins outline schema, passed to the article with the coherence rules; injected instructions kept inside one `<pins_context>` block; Pinterest images reused unchanged (one image call, only `FEATURED.png` uploaded); no style notes when `image_analysis` is absent; one Pin and several Pins in order; method B prompts and sources without Pins context; route source checks. The existing pins fixtures of `wordpress-pipeline-quality.spec.ts` and `wordpress-outline-model.spec.ts` now carry a `promise`.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 18/18, WordPress specs 95/95, full renderer 392/393 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK. A real Pins generation is still needed to judge output quality.

---

# Collapsible Quality report + method A External URL (TASK-FIX-048, 2026-09-26)

Focused command:

```bash
npx playwright test tests/renderer/wordpress-quality-report.spec.ts tests/renderer/wordpress-pins-coherence.spec.ts --project=renderer --reporter=list
```

Quality report (4 new cases, plus the updated card/page checks): default open state (Passed collapsed, Warning / Failed / no report open); storage key per `generationId` and value round trip; toggle button with `aria-expanded` / `aria-controls` and a `hidden` panel, `useSyncExternalStore` with a `null` server snapshot, guarded storage and in-memory fallback; export / copy / publish / category rendered outside the card. The old `not.toMatch(/<(button|…)\b/)` assertion carried a literal backspace instead of `\b` and could never fail — fixed. The card is not rendered in this runner (JSX), so the open/close click itself is covered by source checks; a manual check on `/wordpress/[id]` is still recommended.

External URL (8 new cases): schema (optional, blank → none, http/https only, clear error); form → route → generator wiring and storage in `manual_external_urls`; prompt wording (relevant only, at most once, exact copy) and Quality Gate acceptance; never linked twice even when the model or the verified-source pass repeat it; a URL equal to a Pin `link_url` listed once; no External URL keeps the automatic verified source; `keepFirstLinkOnly()`; method B keeps its Manual URLs field and schema.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, both specs 42/42, full Playwright 404 passed / 88 browser cases skipped (no `PLAYWRIGHT_STORAGE_STATE`) / 1 failed (same pre-existing `pinterest-text-importance-none.spec.ts`), production build OK, `git diff --check` OK.

---

# Pinterest History — source WordPress article badge (TASK-044 follow-up, 2026-09-27)

```bash
npx playwright test tests/renderer/pinterest-history-wordpress-source.spec.ts --project=renderer --reporter=list
```

Offline (15 cases, in-memory Supabase fake recording each query): generation from an article → title + `/wordpress/[id]`; keyword and legacy rows → no entry; missing article row → unavailable; user isolation (another user's article never exposed, `user_id` filters on both owned tables); no N+1 (exactly 3 queries for 26 rows, 1 when nothing is linked, 0 for an empty page); column error (040 not applied) → empty map; badge display (label, link, unavailable without link, keyboard / screen-reader markup, long-title truncation); wiring in the history page / table; reverse-flow helper and badge untouched.

Validation (2026-09-27): TypeScript OK, ESLint (touched files) OK, spec 15/15, full renderer 688/689 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK. Not checked in an authenticated browser (no session in this environment).

# Social Content Studio — Pinterest from a WordPress article (TASK-044 phases 1-2, 2026-09-27)

```bash
npx playwright test tests/renderer/social-content-studio.spec.ts --project=renderer --reporter=list
```

Offline (45 cases; the AI text service is an injected stub, Supabase an in-memory fake recording every operation and write payload — no network, no database, no AI call): platform config and the Studio card (Pinterest is a link to `/pinterest/create?source=wordpress&articleId=…`, no fetch; unavailable platforms disabled with no handler); phase 1 endpoint removed; `/pinterest/create` guards (source, UUID, ownership + completion, error state, no AI on load, real boards / Content Streams, result only for an owned generation of the same project); form pre-fill (keyword, language, 5 Pins, article id, no website / Pinterest URL / analysis, no destination field, no free-text board); request schema (article id, every existing Pin count up to 30, URLs / analysis refused with the article, keyword flow unchanged, real board); generation route reuse (article loaded before the AI call, same prompt builder / parser / safeguards, distinct angles, `withoutUrls`, no `link_url`, no board creation, best-effort source id, no write on WordPress tables); article context (all fields, user keyword, no permalink / image URL / bare URL / domain in the full prompt, excerpt stripped, model URLs removed); distinct angles below 5; board pre-selection vs suggestion and `create: false` writing nothing; ownership (another user's article / project, 404, 409, Pins-method keyword); Pin edit (only title / description / keywords written, other user forbidden with no write, schema limits); single-Pin regeneration (same prompt with 1 Pin, same angle, siblings passed, AI Integrated via Manual strategy with stored settings, wrong angle / invented number / near-duplicate refused, provider and plan errors, checks before any write, one `pins` update without link / board / image / schedule keys, article untouched); result cards (fields, labels, no "not saved", every action, confirmed batch images); Copy full Pin without link; CSV exporter unchanged (empty Link column when no link, stored link otherwise).

The gated browser spec `tests/playwright/wordpress-social-content.spec.ts` (needs `PLAYWRIGHT_STORAGE_STATE` + `PLAYWRIGHT_WP_ARTICLE_ID`; `/api/pinterest/generate` always mocked) covers the six platform cards, no request from unavailable platforms, the redirect with pre-filled keyword / 5 Pins / no destination field and no API call, the Generate Pins payload (article id, no URL) and the error state for an unknown article.

Validation (2026-09-27): TypeScript OK, ESLint (touched files) OK, spec 45/45, full renderer 673/674 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), browser projects 106 skipped (no session / article id in this environment), production build OK, `git diff --check` OK. No real AI generation run; migration 040 not applied by the agent.

# WordPress blog-post form — array payload fix + required fields (TASK-FIX-056, 2026-09-27)

```bash
npx playwright test tests/renderer/wordpress-article-form-validation.spec.ts --project=renderer --reporter=list
```

Offline (29 cases, pure Zod + helpers + source assertions — no Supabase, no AI call, no browser): reproduction of "Invalid input: expected string, received array" with the previous string-only `manualExternalUrls` schema (client parse → JSON → server re-parse); the fixed schema survives that round trip with and without URLs; string payload, array payload, empty values, invalid / too many URLs in both shapes, wrong types with a readable message; `seoKeywords` stays an array and `researchNotes` / `hookBrief` stay strings; every required field (Project, Language, Primary keyword; Source URL / Pasted text for the URL method) with its message; first invalid field in page order; optional fields stay optional; a fully valid form; URL and Pins methods round trip (non-regression); raw Zod messages replaced; routes use `formatArticleValidationError()`; `*` markers, `aria-required` and inline error slots wired in the form.

The gated browser spec `tests/playwright/wordpress-blog-post.spec.ts` gets three new cases (inline error + focus + no request on an empty keyword, Advanced Options opened on an invalid manual URL, `*` legend and `aria-required`) and the renamed "Primary keyword is required" message; it needs `PLAYWRIGHT_STORAGE_STATE`.

Validation (2026-09-27): TypeScript OK, ESLint (touched files) OK, spec 29/29, full renderer 629/630 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK. The real controlled generation was **not** run by the agent (no authenticated session available; creating one with the service-role key was refused) — to be done by the founder from `/wordpress/blog-post`.

# WordPress — structured FAQ and FAQPage schema (TASK-FIX-055, 2026-09-26)

```bash
npx playwright test tests/renderer/wordpress-faq-schema.spec.ts --project=renderer --reporter=list
```

Offline (23 cases, Supabase stubbed in memory, WordPress a stubbed global `fetch` — no database, no network, no AI call): migration 039 (single nullable `faq jsonb` column, nothing else); Zod structure (missing / blank / wrong-type fields, non-array, max 20); `parseStoredFaq()` (null = legacy, invalid → [], trimmed); `applyFaqSection()` renders one section and returns exactly the rendered items, [] when disabled or when the model wrote its own FAQ; `saveArticleFaq()` write, missing column / network error / invalid data never thrown and logged without content; jsonb round trip through `getWordPressArticleByGenerationId()`; the three generate routes save after the insert; legacy fallback (H3 section only, no plain-paragraph or unanswered question); `resolveArticleFaq()` precedence; JSON-LD content (plain text, links as anchors, no URL but `@context`), `</script>` / `&` / U+2028 escaping that still parses back; existing Rank Math / Yoast FAQ block or FAQPage detection; absent / empty / invalid / disabled / existing / not-visible → no schema; one FAQPage for stored and legacy articles, and after an external link lands in an answer; HTML and Markdown exports unchanged with no JSON-LD; publish with one script after the body and Rank Math saved, republish never stacks a second schema, kses-filtered or unverifiable script → post re-sent without it + warning, no schema when none decided, Rank Math failure never blocks; route wiring.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 23/23, WordPress suites (pipeline quality, quality check, quality report, pins coherence, internal links, export internal links, publish SEO) 195/195, full renderer 577/578 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK. Not checked on the real WordPress site (script kept after save, Google Rich Results test) — manual check after applying 039.

# WordPress export — internal links in Copy Markdown / Copy HTML (TASK-FIX-052, 2026-09-26)

```bash
npx playwright test tests/renderer/wordpress-export-internal-links.spec.ts --project=renderer --reporter=list
```

Offline (28 cases, WordPress is a stubbed global `fetch` — no network, no database, no AI call): HTML export with `<a href>` links; Markdown export with `[anchor](url)` links and no HTML, differing from the original only by the inserted links; external links, images, figures, tables, quotes, code (fenced, indented, inline), ATX / setext headings, HTML blocks and FAQ (with and without H3) unchanged, a later H2 eligible again; one link per paragraph, no duplicate URL or post; max 3 (small) / 5 (medium, large); paragraphs with a link, autolink or bare URL skipped; parentheses encoded in Markdown URLs; option off → original export and no WordPress call (both formats); no site → skipped; new blog without posts and no relevant post → original export with the right informative message; WordPress API error → original export + non-blocking warning; success message with the link count; no content or credentials in logs; current article excluded; external post URL ignored; tags looked up, never created, nothing written to WordPress; stored article never modified; Keyword / Pins (source Pinterest keyword) / URL methods; wiring — the review page never computes links on render and always shows the copy buttons, the option is on by default and skips the request when off, the export route validates auth / Zod / ownership and writes nothing.

The existing `wordpress-internal-links.spec.ts` (43) and `wordpress-publish-seo.spec.ts` (36) still pass after the placement engine was shared between HTML and Markdown.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 28/28, WordPress internal-links + publish SEO specs 79/79, full renderer 511/512 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK. The authenticated browser tests stay skipped without `PLAYWRIGHT_STORAGE_STATE`; clipboard behavior in a real browser is a manual check.

# WordPress media reuse (TASK-FIX-060, 2026-10-11)

```bash
npx playwright test tests/renderer/wordpress-media-reuse.spec.ts --project=renderer --reporter=list
```

Offline (24 cases; WordPress — two sites — and image storage are a stubbed global `fetch`, Supabase an in-memory `wordpress_media_assets` enforcing the `(wordpress_site_id, source_asset_key)` unique key and the conditional claim updates — no network, no database, no AI call): source keys (Supabase public / sign / render / encoded URLs, other Supabase host, same file name in another folder, CDN origin = same key, foreign URL fallback without query, invalid / `data:` URLs, no `..`); first publish → one upload per image, mapping complete (id, URL, hash, claim cleared) when the post is written; second publish → no `POST /wp/v2/media`, same `featured_media`, same internal URLs, one `GET /wp/v2/media/<id>` per image; featured alone and internal alone reused; same image in two articles of one site; same image on two sites (one upload and one row per site, site B never checks site A's ids); same file name, different key → two uploads; rewritten version (copied path, same bytes) reused via `source_hash`; Keyword / Pins / URL; attachment deleted (404) or no longer an image → one new upload, mapping updated, no DELETE, no warning; re-upload failing → featured warning, claim freed, row kept; first upload failing → own claim row removed, Storage URL kept, next publish uploads; media check timeout / 5xx → reused unverified, no upload, no warning; connection edited to another site URL → not reused; two simultaneous publishes → one upload per image, same attachment; unique collision → re-read and reused; stale claim taken over, fresh claim waited for then given up without uploading; migration 043 absent → all images uploaded, publish OK, one `unavailable_migration_043_not_applied` log; no store / broken store → post still published; Supabase → CDN switch keeps the mapping, undeclared CDN URL reused by hash; logs without password, auth header, URLs or content; migration 043 static checks (only 043, unique key, columns, RLS `WITH CHECK` on site ownership, no change to other tables); route wiring. Uploads avoided in the spec: 26.

`wordpress-seo-alt-outbound.spec.ts`: one source assertion adapted to the new upload call in `publish-media.ts`.

Manual, after applying migration 043 in the Supabase SQL Editor: publish an article as Draft, note the Media Library count, then Publish Now — the post is updated and the Media Library gets no new item; logs show `media_featured … result=reused`. Delete the featured image in WordPress and publish again — one new item, `wordpress_media_assets.wp_media_id` updated. Before 043: same behavior as before (every publish uploads) plus the `unavailable_migration_043_not_applied` log line.

# WordPress publish — time budget (TASK-FIX-059, 2026-10-09)

```bash
npx playwright test tests/renderer/wordpress-publish-budget.spec.ts --project=renderer --reporter=list
```

Offline (20 cases, WordPress = a stubbed global `fetch` whose routes answer after real delays that honour the request's `AbortSignal`; the budget is scaled to 3 s so the suite runs in ~13 s — no network, no database, no AI call): budget deadlines derived from `maxDuration` (25 / 45 / 51 s for 60 s) and the limiter's minimums; concurrency helper (cap 3, order kept) and `withDeadline`; `budget` error kind never uncertain; media placeholder tokens (12 images, no prefix clash, every token resolved, images not in the content skipped); featured image slow but in time → uploaded; featured image timeout → post created without `featured_media` + warning, bounded by the preparation deadline; ≤ 3 uploads in flight, a slow internal image keeps its Storage URL; slow tags → post in time, `TAGS_TIME_LIMIT_WARNING`; slow internal links → skipped + warning; links run in parallel with media; everything optional slow → post created before expiry with all warnings; budget exhausted before creation → nothing sent, real failure; slow Rank Math → id saved first, warning; FAQ filtered with no time to re-send → warning, the retry fixes it on the same post; retry after a publish without featured image → same post updated, existing featured image untouched, no duplicate; existing post adopted under budget; Keyword / Pins / URL non-regression; client headlines (success / with warnings / uncertain / failure, 504 non-JSON, network error); route wiring (budget from `maxDuration`, no inline upload, no featured failure path, lock released in `finally`, `maxDuration` still 60).

Validation (2026-10-09): TypeScript OK, ESLint (touched files) OK, new spec 20/20 (3 consecutive runs), full renderer 907/908 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK.

Manual, minimal real test (no AI call): on one article, Save as Draft and read the Vercel logs `[wordpress publish] attempt=…` (`media_featured`, `media`, `tags`, `internal_links`, `post_create`, `rank_math`, `publish_end` with `ms=`) — `publish_end` must stay under ~55 000 ms; then Publish Now on the same article — the same WordPress post id is updated, no new post, no `-2` slug.

# WordPress publish — idempotency, lock, uncertain outcomes (TASK-FIX-058, 2026-10-06)

```bash
npx playwright test tests/renderer/wordpress-publish-idempotency.spec.ts --project=renderer --reporter=list
```

Offline (34 cases, WordPress = a stateful stubbed global `fetch` that can commit a post and still lose the answer; Supabase = an in-memory stub evaluating the lock's conditional UPDATE — no network, no database, no AI call): id saved before Rank Math; creation then FAQ re-send failure (id kept, retry updates the same post) and re-send timeout (uncertain with the id); creation then Rank Math timeout / 403 (id kept, warning); answer lost after commit by timeout, network error, invalid 2xx JSON and 5xx → reconciled, adopted, one creation, retry updates; invalid 2xx with failed lookup → uncertain, never a raw `SyntaxError`; timeout with the post landing late → uncertain, then the retry adopts it (no duplicate); 5xx with the post absent → real failure; existing exact match adopted before creating; same slug / other title never adopted; id held by another article or unverifiable claim never adopted; existing duplicates: oldest adopted, nothing deleted; lookup failure → normal creation; known id: plain update, update timeout uncertain with the id, 404 → one fresh creation; slug decoding / title trimming; Keyword, Pins and URL methods (focus keyword, Rank Math unchanged); concurrent publishes → one lock, the other busy (409), one creation; stale lock taken over, fresh lock busy; migration 042 absent → `unavailable`, nothing written, publish still reconciles; stale `publishing` shown as uncertain; claimed-id query scoped to the project; client: non-JSON 504 and network error → uncertain, 409 / uncertain / failed / success told apart, `finally` releases the button, double-click guard; route wiring (lock, 409, 504, every terminal write releases the lock and keeps the id); logs carry attempt / step / ms / http / wp_post_id and never the password, the auth header or the content; migration 042 is the only 042 and only adds the column.

Manual, after applying migration 042 in the Supabase SQL Editor: (1) publish a draft, then simulate a lost answer (e.g. a very slow site or a network cut during "Publishing...") and publish again — the same WordPress post must be updated, no `-2` slug created; (2) open the article in two tabs and click Publish in both — one gets "Another publish of this article is already in progress". Before 042, (2) is not protected; (1) still is.

# WordPress publish — automatic internal links (TASK-FIX-051, 2026-09-26)

```bash
npx playwright test tests/renderer/wordpress-internal-links.spec.ts --project=renderer --reporter=list
```

Offline (43 cases, the WordPress site is a stubbed global `fetch` — no network, no database, no AI call): published posts request (`status=publish`, `_fields` without content), published-only filter, rendered-title decoding, pagination (short page stops, full pages followed, later page failure keeps loaded posts), exclusion of the post being updated (id and slug), external / invalid / `javascript:` / relative URLs ignored with a warning, URL policy (www, port, base path, credentials); selection by primary keyword, SEO keywords, H2/H3 words, categories and tags (taxonomy never enough alone); no match → HTML byte-for-byte unchanged; generic anchors refused; max 3 (short) / 5 (medium, long) links; one link per paragraph; no duplicate URL or post, URL already linked skipped; no link in H1/H2/H3, FAQ (with and without H3), images/figures, existing external or internal links; entities, inline markup and attributes preserved; accent/case-insensitive matching keeping the original text; escaped href; API error / unreachable site / no posts non-blocking; no content or credentials in logs; publish flow opt-in, Keyword / Pins (source Pinterest keyword, never the pin-title label) / URL methods, draft / publish / future with date, API failure still publishes, no self-link on update.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 43/43, WordPress publish SEO spec unchanged, full renderer 483/484 (same pre-existing `pinterest-text-importance-none.spec.ts` failure). Not yet checked against a real WordPress site.

# WordPress publish — slug, excerpt, tags, Rank Math (TASK-FIX-049 / TASK-FIX-050, 2026-09-26)

```bash
npx playwright test tests/renderer/wordpress-publish-seo.spec.ts --project=renderer --reporter=list
```

Offline (36 cases, the WordPress site is a stubbed global `fetch`, Supabase stubbed — no network, no paid call): post payload (H1 `title`, `excerpt` = meta description, explicit `slug`, categories, featured image, draft / publish / future + date), update of the existing post and 404 fallback; tags from `seo_keywords` → Pin keywords → focus keyword, existing tag reused, missing tag created, refused creation skipped, no minimum, max 8, duplicates / empty / over-long / placeholder / pin-title label dropped, post sent without tags + warning; focus keyword per method (Keyword user keyword, URL resolved keyword only when completed, Pins source Pinterest keyword, never the pin-title concatenation, empty + warning when unreliable); `getPinsSeoSource()` order and shared keyword; Rank Math `updateMeta` payload, absent / route missing / HTTP error never blocking; retry with no duplicate post or tag; no credentials or content in logs; route wiring.

Validation (2026-09-26): TypeScript OK, ESLint (touched files) OK, spec 36/36, full renderer 440/441 (same pre-existing `pinterest-text-importance-none.spec.ts` failure), production build OK, `git diff --check` OK. La validation d'écriture réelle sur Rank Math et la vérification finale des tags sur le site WordPress n'ont pas été exécutées, afin d'éviter une consommation supplémentaire d'API payante. Les tests offline et les mocks couvrent le comportement attendu. À vérifier ultérieurement si un problème Rank Math ou tags est signalé.

---

# Niche Profiles — Phase 1 and Phase 2 per-project niche settings (TASK-045, 2026-09-28)

Focused command:

```bash
npx playwright test tests/renderer/niche-profiles.spec.ts tests/renderer/niche-settings.spec.ts tests/renderer/project-niche-clay-crafts.spec.ts --project=renderer --reporter=list
```

Offline (no AI call, no network, no database — prompt builders are pure, `generateText` is a stub, Supabase is a recording fake query chain):

* `niche-profiles.spec.ts` (38, Phase 1): the four priority niches and their aliases, generic fallback, Content Stream sub-niche and priority, visual conventions, WordPress outline / article / Pins / URL and Pinterest normal / from article / regeneration prompts, WordPress vs Pinterest rule separation, no destination URL, contradiction fixes, legacy prompts unchanged, stream lookups.
* `niche-settings.spec.ts` (27, Phase 2): `niche_settings` NULL / valid / invalid / future version, Zod (extra keys, empty, too long, too many, links), add / disable / enable / replace / remove / reset, only customizations stored, the four priority niches with settings, unknown and empty niches, priority settings > stream > niche, disabled sub-niche, final values in every WordPress and Pinterest prompt and in the image rules, no destination URL, legacy prompts unchanged, migration not applied (reads → defaults, save → `migration_required`), reads never write, saves write only `projects.niche_settings` of the owner.

Browser (`tests/playwright/niche-settings.spec.ts`, 4): the seven fields, Add custom value / unsaved state, inline link rejection, Create new Content Stream dialog — skipped without `PLAYWRIGHT_STORAGE_STATE`, and never clicks Save (no write to a real project).

Manual check after applying migration 041: open a Clay project, disable a recommended tone, add a custom keyword, save, reload (values kept), generate one WordPress article and one Pinterest batch, then "Reset to defaults".

Validation (2026-09-28): TypeScript OK, ESLint (touched files) OK, niche specs 73/73, full renderer 785 passed / 1 failed (same pre-existing `pinterest-text-importance-none.spec.ts`), browser spec 4 skipped (no session), production build OK, `git diff --check` OK.

---

# Custom number of Pins + Rewrite article (TASK-046, 2026-10-04)

Focused command:

```bash
npx playwright test tests/renderer/pinterest-custom-pin-count.spec.ts tests/renderer/wordpress-rewrite-article.spec.ts --project=renderer --reporter=list
```

Offline (no AI call, no network, no WordPress call — prompt builders are pure; the rewrite route runs with a fake Supabase / Storage and a stub `generateText` injected through `require.cache`):

* `pinterest-custom-pin-count.spec.ts` (16): defaults 10 / 5 and presets unchanged; custom 6 (number and string), 7, 12; bounds 1 and 30 in both flows; 0, negatives, decimals, > 30, empty, non-numeric, boolean, NaN refused with the right message; form "Custom…" field checked before the request; Regenerate re-sends the stored count; angle plan (all five before any repeat, counts within one); prompt order for 3 / 6 / 30 and unchanged 5 / 10 wording; balanced 6 / 7 / 12 accepted; early repeats refused (3, 6) unless the strategy is free; near-copy variants refused above 5; partial batch not judged; no `link_url`, `website_url` only from the request, article flow refuses URLs for any count; Guide.
* `wordpress-rewrite-article.spec.ts` (28): source preparation (images → markers, single `{{FAQ}}`, headings, links; stored and legacy FAQ; preserved and absent FAQ; article without images); finalization (stored H1, every image kept with its URL / alt, dropped marker restored before the FAQ, duplicate removed, regenerated or preserved FAQ, copied URLs applied); prompt carries brief, options, niche block, keywords, outline, images, links, FAQ questions; article prompt unchanged by the shared helpers; new rows (options copied, slug / meta / category / featured image kept, no `wp_post_id` / publish status, image rows with new URLs, Pin images untouched); confirmation required; completed-only; link back; UI (button, confirmation before request, state, errors, locked dialog, notice); route — new version with the original context, images copied, new Quality Gate and FAQ saved on the new rows; previous version never updated / deleted, no publish import; no confirmation → nothing; invalid id / other user / not completed → no AI call; provider error, invalid JSON, wrong FAQ count → only the new generation `failed`; failed copy → old URL + warning; legacy article; Guide.

Browser (`tests/playwright/pins-count-and-article-rewrite.spec.ts`, 3 × desktop + mobile): Custom 0 / 31 refused without request and 6 sent; Rewrite dialog Cancel sends nothing; Confirm shows progress then the error and stays on the page. All routes mocked. **Skipped without `PLAYWRIGHT_STORAGE_STATE`** (and `PLAYWRIGHT_WP_ARTICLE_ID` for the rewrite cases).

Validation (2026-10-04): TypeScript OK, ESLint (touched files) OK, new specs 16/16 and 28/28, Pinterest specs (strategy, generation plan, AI Integrated, board section, Social Content Studio, niche) and WordPress specs pass, full renderer 829 passed / 1 failed (same pre-existing `pinterest-text-importance-none.spec.ts`, also failing without this change), browser spec 6 skipped (no session), production build OK, `git diff --check` OK. No real AI generation was run.

---

# Pinterest scheduling timezone (TASK-048, 2026-10-04)

```bash
npx playwright test tests/renderer/pinterest-schedule-timezone.spec.ts --project=renderer --reporter=list
```

Offline (24 cases, no AI, no network; the schedule route runs against a recording Supabase fake; the process zone is switched with `process.env.TZ` to prove nothing depends on the server machine's zone): 13:00 Europe/Madrid summer → 11:00 UTC, winter → 12:00 UTC, on UTC / Tokyo / Los Angeles / Madrid runtimes; day change after conversion (00:30 Madrid, New York evening, New Year in Los Angeles); spring forward (02:30 refused, 01:30 / 03:30 correct) and fall back (first occurrence); daily 13:00 across the change stays 13:00; other zones (Kolkata, New York, UTC, Sydney); invalid / missing zones refused (offsets, abbreviations, unknown names) by the helper and the schema; minutes and seconds kept; every-weekday in the chosen calendar; display after reading the stored instant (13:00); dialog sends / previews the browser zone; pin table displays in the browser zone; CSV in UTC, identical whatever the browser zone, end to end converted once, seconds and day change kept; dashboard buckets by Madrid day, coverage and week plan correct on any runtime; query margin; route stores 11:00Z on a UTC server, refuses a missing / invalid zone and a skipped time without writing, judges "future" in the zone, writes only the requested Pins; legacy dates read as stored, never rewritten.

Validation (2026-10-04): see TASKS.md TASK-048 — TypeScript, ESLint (touched files), spec 24/24, dashboard / CSV / publishing-activity specs (also under `TZ=UTC`), full renderer, production build, `git diff --check`.

### Manual Pinterest check (pending — founder)

1. Schedule one Pin at 13:00 (browser in Europe/Madrid), confirm; OmniFlow must show 13:00 and the preview "Times in Europe/Madrid".
2. Export the CSV: the "Publish date" cell must be `YYYY-MM-DDT11:00:00` (summer) / `T12:00:00` (winter).
3. Controlled import with two rows of a future day, same Pin data otherwise: row A `…T11:00:00` (UTC, new format), row B `…T13:00:00` (local, as the former export would write the typed time). Expected if Pinterest reads UTC: A shows 13:00, B shows 15:00.
4. Record which row shows 13:00 in TASKS.md TASK-048 ("CSV format"). If row B shows 13:00 instead, Pinterest reads local time and the CSV must be switched back to local wall time in the planning zone.

---

# Cloudflare R2 media storage (TASK-049, 2026-10-11)

```bash
npx playwright test tests/renderer/media-storage-r2.spec.ts --project=renderer --reporter=list
```

Offline (27 cases; the S3 client, `fetch` and Supabase are fakes — no network, no bucket, no AI call; fake credentials checked never to be printed): provider selection (unset / empty / `supabase` → Supabase, `r2`, invalid value refused), R2 config (missing / non-https variables named, values never echoed, region default `auto`), `r2` without config throws — no fallback, no Supabase call; no `NEXT_PUBLIC_` R2 variable and no `components/` import of `lib/storage`; key layout and separation (`images/pinterest/`, `images/wordpress/`, `images/facebook/`, `videos/reels/`, `videos/facebook/`, `videos/tiktok/`), unsafe / `..` segments refused, Supabase paths unchanged; R2 provider upload (key, content type, public URL on `https://media.n8nflow.org`), read, list, delete, failure → `MediaStorageError` without URL; SigV4 against the AWS S3 reference vectors; path-style signed PUT (content type signed, payload hash), 403 / network errors without secrets; ListObjectsV2 continuation; Supabase provider = exact historical calls (bucket, path, options, `upsert` only when given); Pinterest keys (Supabase unchanged, R2 grouped by generation), `.source` always on Supabase, storage resolved before any paid image call and before the DB rows; WordPress image keys for both providers, generators create the storage before any AI call; media reuse keys (`storage:omniflow-media/<key>`, Supabase keys unchanged); rewrite copies R2 → R2 and Supabase → Supabase, never reused Pin images; delete routes (R2 folder cleanup after the unchanged Supabase cleanup, no-op without config); `next/image` pattern.

Non-regression: the full renderer suite (`npx playwright test --project=renderer`) — Pinterest generation, WordPress generation / publish / media reuse / rewrite specs unchanged and passing.

Controlled real smoke test (optional, only when the R2 variables are set locally; no AI): upload a small temporary text file under `healthcheck/`, check it is listed, read it through S3 and through `https://media.n8nflow.org/…` (200, same bytes, content type kept), delete only that file, check it is gone (404). Never print the keys. Run 2026-10-11: all steps OK.

Manual (costs AI credits — founder): set `MEDIA_STORAGE_PROVIDER=r2`, generate Pinterest images and a WordPress article, check the URLs start with `https://media.n8nflow.org/images/`, thumbnails display, recomposition works (source on Supabase), publish the article to WordPress, then delete the generations and check the R2 folders are emptied. Switch back to `supabase` → old and new images still display.

---

# Image optimization + media profiles (TASK-050, 2026-10-11)

```bash
npx playwright test tests/renderer/media-optimization.spec.ts --project=renderer --reporter=list
```

Offline (20 cases; fixtures generated with sharp — photo-like gradients with grain and a headline band —, storage faked, no network, no AI call): active profiles (Pinterest 1000×1500 JPEG q88, WordPress ≤ 1600 WebP q85 + JPEG fallback with the same resize), the nine planned profiles (dimensions, platform, R2 prefix incl. `images/instagram/`), planned profiles refused by the optimizer and only `pinterest-pin` (×2) / `wordpress-article` (×1) used in the code; Pinterest 1024×1536 PNG → exactly 1000×1500 JPEG, < ½ the PNG, no EXIF / XMP / orientation, input buffer untouched; WordPress 2400×1600 → 1600×1067 WebP, 1024×1024 kept; no enlargement (600×900 Pin, 500×300 article); EXIF orientation 6 corrected before resizing; a square image refused for a Pin (no aggressive crop); transparency flattened on white for JPEG, kept in WebP; empty / corrupt input → `ImageOptimizationError`; route wiring (optimization before key / source / upload, real extension + content type, raw `.source` upload); `.source.png` naming (old paths unchanged); Pinterest vs WordPress keys; Supabase default provider with `.webp` path + `image/webp`; R2 `media.n8nflow.org` URL, `.webp` key, smaller than the PNG; a corrupt image is never uploaded; WordPress filenames follow the real format, old PNG URLs keep `.png`; media reuse keys (old PNG key unchanged, new `.webp` key, query ignored); optimized download keeps `image/webp` and a stable hash; logs carry sizes / formats only.

Fixture sizes (synthetic, smoother than real generated photos): Pin 1024×1536 PNG 3562 KB → 1000×1500 JPEG q88 140 KB; article 2400×1600 PNG 9613 KB → 1600×1067 WebP 32 KB; article 1024×1024 PNG 2630 KB → WebP 20 KB.

Adapted older specs: `pinterest-image-metadata.spec.ts` (stored Pin is now `.jpg` / `image/jpeg`, no metadata, not enlarged — pixels no longer byte-identical by design), `media-storage-r2.spec.ts` (`.source.png`, `.webp` article images, valid PNG input), `wordpress-outline-model`, `wordpress-pins-coherence`, `wordpress-pipeline-quality` (fake provider returns a valid 1×1 PNG, expected paths `.webp`), `wordpress-seo-alt-outbound` (publish filename via `mediaFilename()`).

R2 smoke test (no AI, 2026-10-11): 1024×1536 PNG fixture optimized with `pinterest-pin` (42 KB → 19 KB), uploaded to `healthcheck/task-050-smoke-<ts>.jpg`, read from `https://media.n8nflow.org/…` (200, `image/jpeg`, 1000×1500, same bytes), deleted (404).

Manual (costs AI credits — founder): generate Pins and check text legibility on the 1000×1500 JPEG; generate a WordPress article, publish it, check the `.webp` featured image in the Media Library; republish → no new media item.

# Pinterest from WordPress articles (TASK-051, 2026-10-11)

```bash
npx playwright test tests/renderer/pinterest-article-grounding.spec.ts tests/renderer/pinterest-wordpress-post-source.spec.ts --project=renderer --reporter=list
```

Offline (58 cases, no network, no AI call, WordPress and Supabase faked):

* `pinterest-article-grounding.spec.ts` (29) — synthetic list article shaped like the real one (numbered H2 per pattern with captioned photo, support / FAQ sections, a related-posts block mentioning a cowl, nav, ads, share bar, script, hidden injection): H1/H2/H3 sections keep their own text and images; chrome, ads, hidden text and related posts dropped (no cowl / chunky left); instruction-like text neutralized, no angle bracket, no URL, permalink kept for traceability only; materials / colors / techniques / patterns / visual details found only when present ("Red Heart" is not a color); Markdown (OmniFlow) gives the same model; bounded prompt text keeps every heading; 5 Pins of 10 patterns → five spread sections, deterministic, 1 / 7 / 12 Pins; brief with the 11 fields, only article facts, cowl / chunky / hat / knit forbidden; photo descriptions enrich the brief; validator accepts grounded Pins and refuses a missing / unknown / repeated section, invented cowl / chunky / knit / wool / fringe / emerald green, an image without the section's project, ignores negations and neutral backdrops, skips the English vocabulary on non-English articles; context reaches the text prompt (`<pin_plan>`, briefs, `sourceSectionId`, niche + Content Stream + angle rules kept, keyword flow unchanged) and the image prompt (brief appended, unchanged for other Pins); regeneration keeps the section and refuses an invented cowl; Vision: descriptive alt used without a call, non-descriptive alt → VISION on allowed hosts only, failures fall back to text, only counts logged; no `input_references`, 1024×1536 → 1000×1500, no `link_url`, no WordPress write helper, Vision before any row is written.
* `pinterest-wordpress-post-source.spec.ts` (29) — search = one authenticated GET with search / status / embeds and display fields (title, date, status, category, featured image); drafts listed when allowed, refused listing → `forbidden`; query and source schemas; one GET per post (content, featured image, categories, tags); draft accepted; 401 / 403 / 404 / 500 / empty / password-protected / not JSON / too large / other post id / timeout / network → readable codes, no credential in messages; connection and project ownership (no WordPress call when refused); an existing post becomes the same `WordPressArticleContext` with zero database writes and only GET requests, Content Stream from the mapped category, no permalink in the prompt; generate / regenerate schemas (post accepted, never with a destination URL or a second source); source columns; migration 044 additive; regeneration refused before contacting WordPress when the Pin is not found; routes / page / picker source checks (GET only, public site columns only, no AI on load).

Adapted: `social-content-studio.spec.ts` (test source carries its `WordPressArticleContext`, route calls), `pinterest-generation-plan.spec.ts` (`pinterest-pins-v13`), `pinterest-history-wordpress-source.spec.ts` (one more grouped query for existing posts + a new case).

Latest run (2026-10-11): TypeScript OK, ESLint OK on the touched files (the only errors are in the untracked `.claude/hooks/`), new specs 58/58, full renderer 1036/1037 (same pre-existing `pinterest-text-importance-none.spec.ts` failure).

Dry run on the real article (no AI, public GET 2026-10-11): post 1527 "10 Free Colorful Crochet Scarf Patterns: Stripes, Ombre and Waves", published, category "Crochet Scarf Patterns", featured image + 9 distinct internal images; 10 subject sections (the 10 scarves; no cowl, no chunky scarf — "cowl" only appears in the dropped related-posts block); plan for 5 Pins: patterns 1, 3, 5, 7, 9.

## Real controlled test (authorized — consumes AI credits)

Scope: only `https://crochet.ciencia-y-tecnologia.com/colorful-crochet-scarf-patterns/`, the Crochet project, an existing Crochet board, 5 Pins, existing angles, no Destination URL. Through `/pinterest/from-wordpress` (or `POST /api/pinterest/generate` with `wordpressPost`) then `POST /api/pinterest/generate-images`. Check: 5 Pins on 5 different scarves of the article (source section badge), no cowl / chunky scarf, images 1000×1500 JPEG, Pins in the history, `pins.link_url` and `generations.website_url` empty, the post's `modified` date unchanged, nothing published to Pinterest, no secret or article content in the server logs.

Status: **done 2026-10-11** (founder session saved with a Playwright helper — the service-role keys of `.env.local` are refused by the database). Driven through the real UI (`/pinterest/from-wordpress?siteId=…&postId=1527`, headless, default form settings) on the local dev server.

* Source: post 1527 read with GET; summary showed 10 subjects (the 10 scarves), no cowl. Project "Crochet Blog EN", existing board "crochet scarf pattern" (pre-selected after the board-matching fix below), Content Streams kept. Payload: 5 Pins, `generationMode: ai-integrated` (form default, `ai-recommends`), `wordpressPost: { siteId, postId: 1527 }`, no `websiteUrl` / `pinterestUrl`.
* `POST /api/pinterest/generate` 201 in 23.5 s; log `Article image descriptions: {"fromAltText":0,"visionCalls":5,"visionFailures":0,"skippedHosts":0}`. `POST /api/pinterest/generate-images` 200 in 35.6 s: 5/5 images, 1024×1536 → 1000×1500 JPEG q88 (287-420 KB), stored on R2.
* Models: text `openai/gpt-6-luna` (FAST), vision `openai/gpt-5` (VISION), image `openai/gpt-image-2.5-flare` (AI Integrated).
* Cost: OpenRouter usage 40.1959 → 40.4294 USD = **≈ 0.23 USD** for the whole lot (1 text call + 5 vision calls + 5 images; both keys share one account; the credits endpoint can lag slightly).
* Pins (angle — source section — title): curiosity — 3. Shaded Triangles Magic Scarf — "What Makes These Crochet Scarf Color Sections Shift Direction?"; discovery — 1. On the Bias Crochet Scarf — "A Graphic Crochet Scarf Built Around Colorful Diagonal Bands"; article-promise — 9. Gradient Sparkle Scarf — "Find a Crochet Scarf Pattern That Lets Gradient Color Take the Lead"; problem-solution — 5. Diagonal Scarf — "When Shaded Yarn Needs a More Directional Crochet Scarf Design"; listicle — 7. Caron On the Bias Crochet Scarf — "Colorful Crochet Scarf Patterns for a Fresh Diagonal Look".
* Database: generation `completed` / images `completed`, `source_type = external_wordpress_post`, site + post 1527 recorded, `source_wordpress_generation_id` null, `website_url` / `pinterest_url` null; every Pin `link_url` null, `scheduled_at` null, real board id, `_articleSource` section + brief stored. Nothing published to Pinterest.
* WordPress: post `modified` 2026-10-11T13:59:33 before and after — no write.
* Logs: no secret, no article text, no image URL, no Authorization header.
* Visual check (each Pin next to its section's original photo): five different scarves, each matching its section's construction and palette (shaded triangles, diagonal bands, gradient with sparkle, diagonal shaded yarn, Caron bias bands); no cowl, no chunky scarf, no generic image. Observed: Pin 1 shows fringe the Shaded Triangles original does not have (invented by the image model, not in the prompt); the Gradient Sparkle Pin shows a horizontal gradient while the original is worked on the bias; AI Integrated headlines can carry the pattern's brand name ("Caron On the Bias Scarf").

Board pre-selection fix found by this test: `suggestBoardForArticle()` picked "Free Crochet Cat Patterns" (shared "free" / "patterns") over "crochet scarf pattern"; generic words (free, easy, ideas…) are now ignored and simple plurals folded. New case in `pinterest-wordpress-post-source.spec.ts` (29 cases). The script stopped before any AI call on that first attempt.

# Pinterest source chooser (TASK-051 UX, 2026-10-11)

```bash
npx playwright test tests/renderer/pinterest-source-chooser.spec.ts --project=renderer --reporter=list
set PLAYWRIGHT_STORAGE_STATE=path\\to\\authenticated-state.json
npx playwright test tests/playwright/pinterest-source-chooser.spec.ts --project=chromium --project=mobile-chrome
```

Offline (9): three sources and their targets, exactly one current, disabled existing-post option without a site (no link, explicit message, connect link), navigation-only component (no fetch / client state / AI), `hasWordPressSite()` head count on `wordpress_sites` filtered by user (error → false), wiring in `/pinterest`, `/pinterest/create`, `/pinterest/from-wordpress` and the dashboard, no AI on load, keyword and OmniFlow-article entry points unchanged.

Browser (4 cases × chromium + mobile-chrome, real session, 2026-10-11: 8/8): `/pinterest` shows the chooser and "From existing WordPress article" opens the post picker; search + select a real post shows the summary and "Generate Pins" only; a connection that is not the user's → "This post can't be used"; dashboard quick action → picker. Each case fails if `/api/pinterest/generate*`, a regenerate route, a non-GET `/api/wordpress` route or OpenRouter / OpenAI is called. The disabled no-site state is covered offline (the test account has connected sites).

Same run: `dashboard.spec.ts` "every section renders" ("Publishing coverage" is a `CardTitle`, not a heading) and "all seven KPIs…" (the `credits` text matches two elements) fail on assertions unrelated to this change; "quick actions are kept" passes. Full renderer 1047/1047.

---

# Medium summary from WordPress articles (TASK-062, 2026-10-11)

```bash
npx playwright test tests/renderer/medium-summary.spec.ts --project=renderer --reporter=list
npx playwright test tests/renderer/medium-summary.spec.ts tests/renderer/social-content-studio.spec.ts tests/renderer/pinterest-wordpress-post-source.spec.ts tests/renderer/pinterest-article-grounding.spec.ts --project=renderer --reporter=list
set PLAYWRIGHT_STORAGE_STATE=path\\to\\authenticated-state.json
set PLAYWRIGHT_WP_ARTICLE_ID=<completed wordpress_generations.id>
npx playwright test tests/playwright/wordpress-social-content.spec.ts --project=chromium
```

Offline, `tests/renderer/medium-summary.spec.ts` (41, fake Supabase + fake `fetch` + stubbed model — no network, no AI):

* **OmniFlow article**: ownership (generation, project, connection used for the permalink), not found, not completed; published article → exactly one `GET /wp-json/wp/v2/posts/<wp_post_id>`, CTA with the exact permalink; unpublished (no `wp_post_id`) → no WordPress call, no link, warning; WordPress draft (`?p=` link) or 404 → no link.
* **Existing post**: one GET only, exact permalink; ownership of connection and project, missing connection; 404 / 401 / empty / password-protected → explicit read errors; draft, off-site link or empty link → no CTA link; French post → `language: fr`, prompt "Write in French".
* **Content rules**: prompt carries the article as data and no URL (never the permalink); URLs written by the model (Pinterest Pin, shop link, bare `www.` destination) removed — the permalink is the only URL / `href`; 300-600 words (too short / too long → one retry naming the issue, then `invalid_summary`); invented number (75 %, 3 hours) or detail (cowl, merino) refused and retried; numbers of the article and list markers accepted; summary in the wrong language refused; FR CTA; verbatim copy refused; article < 350 words refused before any AI call; unreadable JSON retried then refused.
* **Export**: Markdown (title, italic subtitle, subheadings, CTA last, no model HTML), HTML (escaped title, rendered body, exact `href`), permalink with parentheses, download file name, permalink validation (published + connected site only, `javascript:` refused).
* **Image** (12): featured image first (exact URL, alt, after the subtitle, no extra request); without it the most relevant internal image (descriptive alt in a subject section beats a generic intro image); alt built from the section heading when missing; off-site / Jetpack CDN images refused even with a better alt; exact URL with query string in Markdown and in the decoded HTML attribute; every URL of the result is the permalink or a real article image; all images invalid → no image + warning; URL checks (http, other host, look-alike host, IP, localhost, `.internal`, credentials, signed URLs, `data:`, relative, OmniFlow storage refused for an existing post; public Supabase / R2 accepted for an OmniFlow article, signed / authenticated Supabase objects refused); OmniFlow article: WordPress featured image first when published, else `featured_image_url`, else an internal Markdown image; no image generation / upload / storage call.
* **API / UI / safety**: strict request schema (exactly one source); route has auth, Zod, rate limit + trial cap, `lib/ai/engine`, no DB write; no Medium API / token, no WordPress write in the feature files; the panel's single `fetch` is the summary endpoint; Copy Markdown / Copy HTML (`clipboard.writeText`) / Download Markdown (`text/markdown` Blob) / Regenerate / word count / CTA URL / warnings; entry points on the Studio and `/pinterest/from-wordpress`, Pinterest flows unchanged.

Adapted: `social-content-studio.spec.ts` (Medium `available`; the studio stays a Server Component, Medium panel wired); browser `wordpress-social-content.spec.ts` (4 disabled platforms, Medium button enabled, new case with `/api/social/medium-summary` **mocked by `page.route`** — one request with `{ wordpressArticleId }`, preview, "420 words", CTA URL, the four buttons; no real AI call).

Results 2026-10-11: new spec 29/29; full renderer **1076/1076**; with the image (2026-10-12): 41/41, full renderer **1088/1088**; TypeScript, ESLint (touched files), `next build` and `git diff --check` pass. Browser spec not run (needs an authenticated storage state).

**Real test (founder, one AI text call each, optional):** (1) open a completed **published** OmniFlow article → Social Content Studio → Medium → "Generate Medium summary": 300-600 words, article language, nothing absent from the article, CTA = the post's exact URL, image = the post's featured image (exact URL shown, visible in the preview and after pasting into Medium), Copy Markdown / Copy HTML / Download Markdown work; (2) same on an **unpublished** article → no link + warning; (3) `/pinterest/from-wordpress`, select an existing post → "Medium summary" card → same checks; (4) WordPress post unchanged (modified date), nothing in Medium.

---

# Medium from Pins + New Medium summary on /medium (TASK-064, 2026-10-12)

```bash
npx playwright test tests/renderer/medium-sources.spec.ts tests/renderer/social-content-history.spec.ts tests/renderer/medium-summary.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/medium-sources.spec.ts` (9): `pinterestGenerationHasArticle` (OmniFlow article, existing post with site + post id, keyword → false); the Pins button (request `{ pinterestGenerationId }`, disabled with the keyword explanation, saved → `/medium/<id>`, unsaved → dialog, no own fetch, selection ignored); button in both Pin bars and wired by `/pinterest/[id]`; source lists (completed OmniFlow articles of the user with the published flag, limit 50; Pinterest generations of the user made from an article — `or(...)` filter — and none on a query error; sites with public columns only); chooser (three sources, the three request bodies, post picker in place, panel keyed by source, history refreshed, existing-post disabled without a site, no own request); post picker keeps the Pinterest link by default; `/medium` loads the lists read-only, no AI on load.

Results 2026-10-12: 9/9; full renderer **1119/1119**; TypeScript, ESLint (touched files), `next build` and `git diff --check` pass.

**Real test (founder, migration 045 applied, one AI text call each):** (1) open a Pinterest generation made from an article → "Generate Medium summary" (default bar, and with Pins selected) → opens the saved summary; (2) a keyword generation → the button is disabled with its explanation; (3) `/medium` → New Medium summary → each of the three sources → Select → Generate → the summary appears in the history below.

---

# Medium history — social_content_generations (TASK-063, 2026-10-12)

```bash
npx playwright test tests/renderer/social-content-history.spec.ts tests/renderer/medium-summary.spec.ts tests/renderer/social-content-studio.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/social-content-history.spec.ts` (22, fake Supabase recording every call + fake `fetch` — no network, no AI, no database):

* **Save**: one insert with user, project, `platform = medium`, `status = completed`, title, subtitle, Markdown, HTML, word count, image URL / alt, exact CTA, language → `id` returned.
* **Relations**: OmniFlow article (generation id, + site and WordPress post id when published; unpublished → no site / post / CTA); existing post (project of the connected site, site id, post id); Pinterest generation from an OmniFlow article (Pinterest id + article ids) and from an existing post (Pinterest id + site + post id); keyword generation → `no_article_source`; another user's generation → `forbidden`; other project → `project_mismatch`; missing → `not_found`; the Pinterest source never reads Pin URLs and the CTA stays the validated permalink; a post id is never saved without its site.
* **Save failure**: insert error → summary returned unchanged, `id: null`, "could not be saved" warning; missing table (`PGRST205`) → "migration 045 not applied" warning.
* **History**: list scoped to the user and to `medium` (rows of other users and Facebook rows excluded), filters project / source / date (30 days) / status, invalid filter values ignored, period bounds; detail only for the owner; delete only the owner's row and nothing else; Regenerate builds a valid request for each source type, null when the source is gone; source links stay inside OmniFlow; preview without URL / Markdown.
* **Static**: migration 045 (table, platform CHECK incl. future platforms, nullable sources with `ON DELETE SET NULL`, RLS `USING user_id` + `WITH CHECK` on project and every source, no token / secret / password column); DELETE route (auth, UUID, user-scoped); actions (Open, Copy Markdown, Copy HTML, Download Markdown, Regenerate, Delete only from the confirm button of the dialog, unsaved regeneration kept on screen); `/medium` list + filters + meta + detail; sidebar (Medium enabled, Facebook / LinkedIn disabled); no Medium API, no `wp-json`, no credentials / service key in the new files; client components import no server module.

Adapted: `medium-summary.spec.ts` (41 — the copy / download / request code moved to `medium-summary-result.tsx` and `medium-export.ts`; the route saves through `saveMediumSummary`).

Results 2026-10-12: new spec 22/22; Medium spec 41/41; full renderer **1110/1110**; TypeScript, ESLint (touched files), `next build` and `git diff --check` pass. **Migration 045 not applied** (no DDL access) — the real checks below need it.

**Real test (founder, after applying 045 in the Supabase SQL Editor):** (1) generate a Medium summary from an OmniFlow article → "Saved to your Medium history" link; (2) sidebar **Medium** → the summary is listed with project, source, date, status, image and CTA; (3) filters (project, source, date, status); (4) open it, Copy Markdown / Copy HTML / Download Markdown; (5) Regenerate → a new entry, the old one kept; (6) Delete → dialog, Cancel keeps it, Delete removes only it (the article is unchanged); (7) another account cannot open `/medium/<id>` (404). Nothing is published to Medium, WordPress posts unchanged.

---

# Pinterest strategy-safeguard errors (TASK-066, 2026-10-14)

```bash
npx playwright test tests/renderer/pinterest-strategy-errors.spec.ts tests/renderer/pinterest-generation-plan.spec.ts tests/renderer/social-content-studio.spec.ts tests/renderer/pinterest-article-grounding.spec.ts tests/renderer/pinterest-strategy.spec.ts tests/renderer/pinterest-custom-pin-count.spec.ts --project=renderer --reporter=list
npx playwright test tests/playwright/pinterest-safeguard-error.spec.ts --project=chromium   # needs PLAYWRIGHT_STORAGE_STATE + PLAYWRIGHT_WP_ARTICLE_ID
```

Offline, `tests/renderer/pinterest-strategy-errors.spec.ts` (19), through the real validators where they exist: a clean batch still passes; `UNBALANCED_ANGLES` (batch-wide, no Pin number, counts), `DUPLICATE_ANGLE` (article flow below 5), `DUPLICATE_TITLE` (later Pin + related Pin), `DUPLICATE_PIN` (repeated-angle copy, field), `UNSUPPORTED_NUMBER` / `UNSUPPORTED_CLAIM` (Pin + field), the four article-grounding codes, family fallback; several problems in one batch (count, codes, retryable), cap at 20 with the total kept, single-Pin wording (no Pin number); retryable vs not (`isStrategySafeguardError`, `strategySafeguardView().showRetry`); readable view (message, count, "Pin 2 · Title", batch-wide "Angle", action); no secret / prompt / raw model text in the response, the stored message, the view or the log line; log line keys limited to step / model / role / issueCount and reason / code / pinIndex / field; one code path for Keyword, OmniFlow article, existing post (and articles from Pins), regeneration through `toApiError()`, UI wiring, unchanged thresholds. Updated: `pinterest-generation-plan.spec.ts` (exact structured 422 body, nothing written, log without Pin text), `social-content-studio.spec.ts` (regeneration: `ANGLE_MISMATCH`, `UNSUPPORTED_NUMBER`, `DUPLICATE_TITLE`), `pinterest-article-grounding.spec.ts` (`UNGROUNDED_IMAGE_ELEMENTS`). Browser spec `tests/playwright/pinterest-safeguard-error.spec.ts` (2, route mocked): issues displayed, "Try again" resends once and disappears on a non-retryable answer; another error keeps the plain message.

Results 2026-10-14: 19/19; affected Pinterest / WordPress-to-Pinterest specs 118/118; full renderer **1137/1138** — the only failure is the timing benchmark `pinterest-local-contrast.spec.ts` "records the local-analysis rendering overhead" under full-suite load, which passes when run alone (12/12); TypeScript, ESLint (excluding the untracked `.claude/hooks/`), `next build` and `git diff --check` pass. The browser spec was **skipped** (no authenticated session locally). No AI call.

**Manual check (founder, optional, no AI cost):** in DevTools, override the `/api/pinterest/generate` response with the JSON example of API.md → the form lists the problems; "Try again" resends the form.

---

# Home Decor image subject check (TASK-067, 2026-10-14)

```bash
npx playwright test tests/renderer/pinterest-home-decor-grounding.spec.ts --project=renderer --reporter=list
npx playwright test tests/renderer/pinterest-*.spec.ts tests/renderer/wordpress-pins-coherence.spec.ts tests/renderer/niche-*.spec.ts tests/renderer/project-niche-clay-crafts.spec.ts tests/renderer/social-content-studio.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/pinterest-home-decor-grounding.spec.ts` (17) — `fetch` is trapped in every test (0 calls) and the article context is deep-frozen: German normalization (case, umlauts → ae/oe/ue, ß, inflections, compounds such as Küchenschränke / Eichenholz / salbeigrün; look-alikes Kuchen / Frost / Grundriss / -istisch create no anchor); niche selection (Home Decor aliases → `home-decor`, Crochet / Clay / unknown → `project`); (1) German Home Decor valid — the same Pins fail with the Crochet check, which reproduces the reported bug; (2) English Home Decor valid without the word "project"; (3) kitchen vs living room in both languages; (4) article colors accepted, palette in the expected anchors; (5) marble / fireplace / red / leather absent from the German article → `UNGROUNDED_IMAGE_ELEMENTS`, negations and neutral backdrops ignored; (6) generic interior rejected ("Detected: generic interior"); (7) off-topic images rejected; a section without a room still needs two of its own anchors; (8) Crochet and Clay keep the project check, its message and the vocabulary check, German Crochet unchanged; (9) the user message "Pin 1 does not clearly represent the article section. Expected: … Detected: generic interior. Missing: …" + action, retryable, no article / model text; (10) the Pin plan lists English anchors and no URL; (11-12) single-Pin regeneration from a stored German brief: faithful prompt passes, living room refused, stub model only, article unchanged.

Results 2026-10-14: 17/17; Pinterest + WordPress-to-Pinterest + niche specs 472/472; full renderer **1155/1155**; TypeScript, ESLint (touched files), `next build` and `git diff --check` pass.

Follow-up 2026-10-25 (post 1489, Pin 6 invented "shelves"): case 13 rebuilds sections 7 (bar cart, "Glasablagen") and 9 (velvet curtains) of the real post — the evidence has no `shelves`, a faithful curtain prompt passes, the same prompt with "open wooden shelves" is rejected with `UNGROUNDED_IMAGE_ELEMENTS` `["shelves"]`, and the curtain brief says "only sofa, curtains", "Do not add any other furniture…" and "Never show … shelves" (Crochet plan unchanged). Results: 18/18; Pinterest grounding + WordPress post source + strategy specs 126/126. One live attempt (local `.env.local` models, Vision + one text call, no image, no DB): 5 Vision calls, 0 failures, 30.6 s, 7 Pins, 0 safeguard issues.

Follow-up 2 (2026-10-25, per-section furniture + repair): `pinterest-home-decor-grounding.spec.ts` 19/19 (case 14: the bar cart's Vision "two glass shelves" do not allow shelves / bookcase / shelving in the curtain Pin; case 5 now refuses a sofa in the kitchen section); `pinterest-generate-errors.spec.ts` adds 4 route cases (faithful Pin → 201 with one AI call; shelves + repair still invalid / not JSON / provider error → 422 `UNGROUNDED_IMAGE_ELEMENTS`, no Pin insert, generation failed; repair OK → 201, only Pin 3's image_prompt changed; Crochet failure → no second call). Requested specs 160/160; full renderer 1288/1289 (remaining failure `social-content-studio.spec.ts:829` is a CRLF source-text match on an untouched component, failing before this change); TypeScript, ESLint, `next build`, `git diff --check` pass. One live run on post 1489 (Vision + text, repair armed, no image, no DB, WordPress GET only): 5 Vision calls, 0 failures, 25.7 s, 0 issues, no repair; Pin 6 shows only sofa and curtains.

**Manual check (founder, costs one text generation):** in a Home Organization & Decor project, generate 2-3 Pins from a German Home Decor article (the one that failed) → no "image description" rejection; open the image prompts — each shows the section's room and palette. Record the result in TASKS.md (TASK-067).

---

# Auto variety in the production bundle (TASK-FIX-081, 2026-10-29)

```txt
npx next build
npx playwright test tests/renderer/pinterest-auto-variety-bundle.spec.ts --project=renderer --reporter=list
```

`pinterest-auto-variety-bundle.spec.ts` (5, offline): the source planner on post 2119 (external WordPress, Crochet EN), an OmniFlow article (Crochet EN, materials + steps), Crochet DE and Home Decor DE — one archetype per Pin, materials taken from that article's own list, no materials layout for Home Decor; and the **compiled** `planVisualArchetypes()` loaded from `.next/server/chunks` (minimal Turbopack runtime, real `lib/niche/resolve` imports) — no shorthand `context,section,brief` object left by the minifier, no throw over several Pins, output equal to the source. The bundle case needs a fresh `next build` (skipped without `.next`); on the pre-fix build it fails (and running the old chunk throws the production `ReferenceError: context is not defined`). Unminified tests could not catch this bug.

Validation (2026-10-29): new spec 5/5 (bundle case red on the old build, green after the fix); full renderer 1400/1401 (the known `social-content-studio.spec.ts:829` CRLF failure, also failing without this change); TypeScript, ESLint, `next build`, `git diff --check` pass. No real AI call.

---

# Step-by-step withdrawn (TASK-079, 2026-10-29)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-composer.spec.ts tests/renderer/pinterest-composer-ui.spec.ts tests/renderer/pinterest-generate-errors.spec.ts tests/renderer/pinterest-visual-archetypes.spec.ts
```

The Step-by-step format is no longer offered (replaced by the planned TASK-080). Offline checks: `step-by-step` is not a `PinterestVisualStyle`, the request schema refuses it on `visualStyle`, eligibility only lists Hero / Materials & tools, no visual style (Auto variety included) ever plans a step template; the route returns 400 `invalid_request` for `visualStyle: "step-by-step"` (1 or 3 Pins) before Vision, the text call or any write. Historical compatibility: stored v1 and v2 `step_by_step` contracts are still read, verified, displayed (label, layout, panels, image generations, warning — desktop and 375 px), rendered (3 v2 layouts × palettes) and regenerated (v1: 1 image call; v2: 4 calls, one upload, a failed call stores nothing, Destination URL / UTM / schedule untouched). Hero, Materials & tools, Classic and Auto variety unchanged. No real AI test for this change.

---

# Pinterest Template Composer — Hero, Materials & tools, Step-by-step (TASK-079, 2026-10-28)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-composer.spec.ts tests/renderer/pinterest-composer-ui.spec.ts tests/renderer/pinterest-generate-errors.spec.ts tests/renderer/pinterest-visual-archetypes.spec.ts
```

Offline (no AI, Vision, network, WordPress or real storage call; `fetch` throws). `pinterest-composer.spec.ts` (38): content — Hero (article title, section subject as subtitle, CTA only with a Destination URL, fixed localized phrase), Materials & tools (verbatim `<li>` items, parentheses dropped, heading as label), Step-by-step (article labels and headings, step sections as sources), > 5 steps → first 5 + `STEPS_TRUNCATED:5/7`; eligibility per niche and language — Crochet EN / DE, Clay FR (inline "a, b, c et d" list, "Étape 1 :" headings), Recipes ES (Ingredientes list, inline "Paso 1:" markers), Home Decor DE and an ideas article (Hero only), numbered headings are steps only in a how-to title, long titles ("Title: subtitle" → first part; too long → no Hero; long step → "…" and still verified); rejection of an invented material, step, step number, number inside an item ("4 mm" for "3.5 mm"), CTA outside the fixed phrases, unknown source section; selection — Classic / keyword plan nothing, an explicit ineligible format plans nothing, Auto variety on 5 articles (templates only when proven, never twice in a row, Materials / Step-by-step ≤ 1 per batch, composed slots drop their archetype, deterministic), no Materials / Step-by-step / variations without lists or colors, a repeat → the second Pin keeps its archetype; guardrails and persistence — the composed photo prompt keeps the brief and subject contract and forbids text, collage and panels; contract stored next to the other metadata and read back; older / malformed → Classic; Hero CTA dropped without a Destination URL; rendering — palette contrast ≥ 4.5:1, the 3 templates × EN / DE / FR / ES → 1000×1500 JPEG, long German title with accents / ß and an unbreakable compound, unreadable photo → `ComposerRenderError`; image route (fake Supabase client, fake media storage) — Supabase and R2 keys, one `photo-only` image call whose prompt never contains the drawn article text, row inserted inactive then activated, only `media_url` + `image_analysis` written (text, `link_url` / UTM, `publish_date`, board untouched; only `generations` / `pin_images` / `pins` written), Regenerate image keeps template / sources / text and replaces the active image only at the end, composition failure → nothing uploaded or written, refused row → uploaded file removed and the current image kept, a Classic Pin keeps its former path. `pinterest-composer-ui.spec.ts` (2, Chromium): grid badge with sources tooltip on a composed Pin and none on a Classic Pin; details line (format, status, sources, warning; "Classic" for Classic and older Pins) at 1280 px and 375 px without horizontal overflow. `pinterest-generate-errors.spec.ts` +5 route cases: Step-by-step / Materials & tools on an article without them → 422 `visual_format_unavailable` with no Vision call, no text call and no write; a composed format on a keyword request or with Legacy Composite → 400; Hero → 201, every Pin `photo-only` with the article title, CTA only with a Destination URL, title / image_prompt / `link_url` unchanged, no archetype; Classic → no contract. Updated for TASK-079: the TASK-078 Auto variety route case (each Pin has a template or an archetype, 3 distinct layouts), the archetype spec helper (tests the TASK-078 planner directly), three source-text checks of `pin-form.tsx` (`effectiveMode`) and the `optimizeImage` call inventory (one more `pinterest-pin` call).

Validation (2026-10-28): full renderer **1390/1391** (the one failure is the pre-existing CRLF source-text case `social-content-studio.spec.ts:829`); TypeScript OK, ESLint OK on touched files, `next build` OK, `git diff --check` OK. No migration, no `.env` change, no AI call, no commit.

Controlled real AI test (approved by the founder after the offline tests; needs the founder's logged-in session): one article that proves materials and steps, 3-4 Pins, **Auto variety**; no publication, WordPress read only, no CSV export. Cost: one text call + one image call per Pin (photo model `AI_IMAGE_MODEL`), no call per step. Check each final image: template used, 1000×1500, title / list / steps readable on a phone, every word present in the article, main subject of the section visible and not covered by text.

---

# Pinterest visual archetypes — Auto variety (TASK-078 Phase A, 2026-10-28)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-visual-archetypes.spec.ts tests/renderer/pinterest-visual-archetypes-ui.spec.ts tests/renderer/pinterest-generate-errors.spec.ts
```

Offline, fake AI by default (no AI, Vision, image, storage or WordPress call; `fetch` throws in the route harness). `pinterest-visual-archetypes.spec.ts` (23): Classic default (no plan, no archetype in prompt / briefs, schema default `classic`, `auto-variety` without an article refused); selection follows the article — Crochet EN (tutorial + materials, 4 distinct), materials only from the article (no invented yarn), no materials / no steps → neither layout (a single word such as "chunky" is not a list), post 2119 fixture (only eligible archetypes, subject contract unchanged), Clay EN, Home Decor DE (no tutorial / materials / hands / finished-object), Recipes EN (no product showcase, ingredients section used), Crochet DE / FR / ES (materials heading + step markers recognized); controlled diversity (deterministic, 7 Pins on 4 niches: never twice in a row, no repeat before exhaustion), slot assignment when sections are reordered; source of truth (subject contract before archetype, forbidden list kept, no written text, no URL; an object absent from the article → `UNGROUNDED_IMAGE_ELEMENTS`, no subject → `IMAGE_SUBJECT_MISMATCH`; props allowance replaced only by layouts that need it); persistence (stored, read back, appended by "Regenerate image", label shown; classic / keyword / older Pins unchanged; malformed archetype dropped; `pinterest-pin` profile still 1000×1500 JPEG). `pinterest-visual-archetypes-ui.spec.ts` (1, Chromium): grid badge for an Auto variety Pin, none for Classic. `pinterest-generate-errors.spec.ts` +3 route cases: Auto variety → 201, one text call, archetype per Pin in `<pin_plan>` and on each saved Pin (3 distinct), subject anchor still required, title / image_prompt / `link_url` as before; Classic → no archetype anywhere; Auto variety on a keyword request → 400, no AI call, nothing written.

Validation (2026-10-28): targeted specs 44/44; full renderer **1345/1346** (the one failure is the pre-existing CRLF source-text case `social-content-studio.spec.ts:829`, see TASK-076 below); TypeScript OK, ESLint (touched files) OK, production build OK, `git diff --check` OK.

Controlled real AI test (pending founder approval — not run): one article (e.g. post 1957 or 2119), 3-4 Pins, Auto variety, Photo Only or AI Integrated; no publication, WordPress read only; check each image shows the section's main subject, follows its archetype, adds nothing absent from the article and contains no invented written text; report the estimated cost.

# Pinterest visual subject contract (TASK-077, 2026-10-28)

```txt
npx playwright test tests/renderer/pinterest-article-grounding.spec.ts tests/renderer/pinterest-subject-contract.spec.ts tests/renderer/pinterest-home-decor-grounding.spec.ts tests/renderer/pinterest-generate-errors.spec.ts tests/renderer/project-niche-clay-crafts.spec.ts tests/renderer/pinterest-strategy-errors.spec.ts tests/renderer/pinterest-strategy.spec.ts tests/renderer/niche-profiles.spec.ts --project=renderer --reporter=list
```

Offline, no AI call. `pinterest-subject-contract.spec.ts` (27, fixture `tests/fixtures/pinterest/crochet-cat-amigurumi-post.json` = post 2119): the H1 subject is `amigurumi`, not the first object named (`ornament`); each pattern section gets one primary subject, accessories never replace it; supporting elements come from the section only (a hat named in another section is refused); the brief asks for "amigurumi crochet toy" and lists supporting elements; a hat / ornament alone → `IMAGE_SUBJECT_MISMATCH` with `required: 'amigurumi'`; an amigurumi with its section's hat passes; negated and generic words never count; step sections inherit the H1 (also from a German H1); concepts in English, German, French and Spanish, image prompts read with English spellings only; every curated concept has an anchor and English aliases, no generic alias; Clay (vase section requires the vase), Home Decor (a bar cart section must show the bar cart; room sections keep the room check), Recipes (dishes with supporting ingredients, steps inherit the dish); repair: one target per Pin naming the anchor, unsupported accessories listed for removal, success changes only the image_prompt, a still-invalid repair keeps the required subject in the 422, other failures not repaired. `pinterest-generate-errors.spec.ts` (17) adds route cases: faithful batch saved on the first answer (one text call, no image call, no destination URL added); kitten ornament + hat only → one repair naming amigurumi, only that image_prompt changes, then 201; failed repair → 422 with the required subject, no Pin insert, generation `failed`. Grounding expectations now include `required`.

Validation (2026-10-28): targeted specs 188/188 (grounding 50, subject contract 27, Home Decor 19, generate errors 17, Clay niche 8, strategy errors 19, strategy 10, niche profiles 38); full renderer **1318/1319** (the one failure is the pre-existing CRLF source-text case `social-content-studio.spec.ts`, see TASK-076 below); TypeScript OK, ESLint (touched files) OK, production build OK, `git diff --check` OK. Real AI test (founder, post 2119): 5 Pins accepted on the first answer, no repair.

Not covered: Pinterest performance — inspiration stays "Style reference only — performance not verified"; no Pinterest metrics exist (no table, no migration).

# Several Facebook Pages per project (TASK-102, 2026-11-19)

```bash
npx playwright test tests/renderer/facebook-multi-pages.spec.ts --project=renderer --reporter=list
npx playwright test tests/renderer/facebook-content.spec.ts tests/renderer/facebook-scheduling.spec.ts tests/renderer/facebook-image-variants.spec.ts tests/renderer/facebook-derived-posts.spec.ts --project=renderer
```

Offline, `tests/renderer/facebook-multi-pages.spec.ts` (17) — Supabase is an in-memory query builder with the unique keys of 046 / 053 (an upsert on a key that does not exist fails like Postgres `42P10`), publications an in-memory store with the same conditional rules, Meta a fake fetch behind the real `MetaGraphClient` (post id built from the Page in the URL, so every call shows its Page). No Meta call, no database, no AI:

* Connections: a second Page is added, the first kept; reconnecting a Page (after `expired`) keeps its id, refreshes the token and status, no duplicate; a pre-053 single-Page row is listed, pre-selected (`only_page`) and keeps its id when reconnected; migration 053 source (new key, mapping table, RLS columns qualified with the table name, no token grant, no data change) and `git status`: only 053 is new in `supabase/migrations`, 049 absent, 046 untouched.
* Ownership: another user's / project's connection never returned (`getSocialConnection`, `findProjectPageConnection`, `listProjectFacebookConnections`); `resolvePublicationConnection` refuses another Page, another project or user, and falls back only to the same Page in the same project; mapping writes refused for another user's project (`not_found`), a category of another project (`category_not_found`), a Page connected to another project (`page_not_connected`); one suggestion per category (replace, clear); strict Zod body; route source checks (publish / schedule check the chosen connection's project and call `otherPageConflictResponse`; retry / reschedule use `publicationConnection`; cron unchanged; no token helper in the new files; client components import no server module).
* Publish now on Page B (two Pages connected): one `POST /{B}/photos`, one `POST /{B}_…/comments`, no call on Page A; row frozen on B. Schedule on B then cron: post + comment on B only.
* One draft → one Page: scheduled / publishing / unknown / published / partial on A block B; cancelled / failed without post do not; same Page never blocks; `currentPublication` shows the row holding a Page.
* Suggestion: no Page, only Page, mapped category, no mapping, ambiguous (two categories → two Pages), two categories → same Page, mapping to a disconnected Page ignored; draft categories from the OmniFlow article and the Content Stream (other user's stream ignored).
* Changing the mapping after scheduling: the suggestion changes, the scheduled row keeps Page B, the cron posts on B.
* Disconnect / reconnect: scheduled Page disconnected → cron `blocked page_disconnected`, **0** Graph call (Page A never used), row kept with Page B; reconnected before the time → the cron still finds no connection until **Reschedule** links the row again, then posts on B; partial publication + disconnect → no connection resolved (A never offered), reconnect → **Retry comment** adds the comment on the existing B post, **0** new post.

**Results 2026-11-19:** `facebook-multi-pages.spec.ts` 17/17 (18/18 after the 2026-11-19 follow-up: migration 054 source check + refusal UI checks); Facebook + Social Content + media suites 207/207 (208/208 after the follow-up — TypeScript, ESLint on the touched files and `git diff --check` pass again; PGlite check 35/35) (content, scheduling, image variants, derived posts, Studio, history, WordPress social content, media optimisation — unchanged and passing); full renderer **1886/1886**; TypeScript (`npx tsc --noEmit`), ESLint on the touched files, `next build`, `git diff --check` pass. No Meta call, no AI call, no real publication or schedule; migration 053 not applied (offline only).

**Live SQL check of 053 + 054 (offline, real Postgres via PGlite — no Supabase, no network call):** `tests/sql/053-054-facebook-pages-grants.verify.mjs` (run as described in its header). Builds 045 / 046 / 048 on stubs, then checks: before 053 the old `ON CONFLICT (project_id, platform)` works and the new key fails; 053 applies; legacy connection kept (same id, token) with its publication; after 053 the old key fails (`no unique or exclusion constraint matching the ON CONFLICT specification`), a second Page is added, the same Page again is refreshed in place (same id), the same Page twice in a project is refused, the same Page in another project is allowed; mapping RLS: own project + category + connected Page OK, one Page per category, category of another project / Page not connected to the project / another user → refused, invisible to another user; token column still unreadable; 054: before it no service_role right (fresh environment), applied twice (idempotent), then service_role SELECT and UPDATE = true, INSERT / DELETE / TRUNCATE / REFERENCES / TRIGGER = false, grant list exactly `SELECT,UPDATE`, `authenticated` grants unchanged, anon nothing. **Result 2026-11-19: 35/35 PASS.**

**Real test checklist (founder approval required — real posts on test Pages; prerequisites: migrations 054 and 053 applied (done by the founder 2026-11-19), TASK-102 deployed, two test Facebook Pages you manage). Status 2026-11-19: not started — no step recorded yet.**

| # | Step | Expected | Result |
|---|---|---|---|
| 0 | **Deployment rights check** — SQL Editor, the read-only queries of DEPLOYMENT.md "Several Facebook Pages per project (TASK-102)" | `service_select` = true, `service_update` = true; grants of `service_role` on `social_publications` include SELECT and UPDATE; UNIQUE key = `social_connections_project_platform_account_key`; `facebook_page_category_mappings` exists | ☐ |
| 1 | Before anything: `/facebook` | The existing connection ("Crochet Blog EN" → "Crochet Sweater Pattern") is still listed and Connected; history unchanged | ☐ |
| 2 | **Add another Page** on the test project → select the second test Page | "Facebook Page added…"; both Pages listed, each with Verify / Reconnect / Disconnect | ☐ |
| 3 | **Reconnect** the first Page (select it again in the picker) | "…reconnected…"; still exactly two Pages, no duplicate | ☐ |
| 4 | Project page → **Facebook Pages** → map one category to Page 2 | "Suggested Page saved." | ☐ |
| 5 | Open a draft of an article in that category | Page 2 pre-selected + "Suggested from the article category"; preview shows Page 2; choose Page 1 by hand → preview follows | ☐ |
| 6 | Draft without mapping (project with 2 Pages) | Nothing pre-selected, "Choose the Page for this post."; Publish / Schedule disabled until a Page is chosen | ☐ |
| 7 | **Publish now** on Page 2 | Dialog names Page 2 + ID; post and first comment on Page 2 only; history card shows Page "…2" | ☐ |
| 7b | Same post: try to publish it on Page 1 (second tab still showing the selector, or after the publication) | Nothing published; amber alert "Nothing was published: this post already has its Page." + explanation + **Create new post with this image** (scrolls to "Post image"); on a post that holds its Page, the note "This post stays on its Page… use Create new post with this image" | ☐ |
| 8 | **Schedule** another draft on Page 1 (+10 min), then change the category mapping to Page 2 | Scheduled card still names Page 1; at the time the post + comment appear on Page 1 only | ☐ |
| 9 | Schedule a draft on Page 2, **Disconnect** Page 2 before the time | Detail page: danger alert; at the time nothing is posted anywhere; status failed "…no longer connected…" | ☐ |
| 10 | Reconnect Page 2; on a scheduled (still future) post of Page 2 that lost its connection: **Reschedule** | Amber alert before; after Reschedule the post goes out on Page 2 at the new time | ☐ |
| 11 | A partial post (comment failed) → **Retry comment** | Comment added on the same post, same Page; no second post | ☐ |
| 12 | Network tab / URLs | No token anywhere | ☐ |

Record the date, Page ids and results here and in TASKS.md (TASK-102). Delete the test posts afterwards if wanted.

---

# Facebook posts from an image (TASK-101 extension / TASK-103, 2026-11-18)

```bash
npx playwright test tests/renderer/facebook-derived-posts.spec.ts tests/renderer/facebook-image-variants.spec.ts tests/renderer/facebook-scheduling.spec.ts tests/renderer/facebook-content.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/facebook-derived-posts.spec.ts` (21) — the article is read through a fake Supabase + fake WordPress fetch (same loaders as "Generate Facebook post"), the AI is a fake that writes for the angle it is asked, drafts / variants / publications are in memory, Meta is a fake Graph client; the deps contain no image model:

* Two existing images (Hero shot, Lifestyle scene) of a **published** post → two independent drafts: distinct texts, CTAs and first comments, angles `hero` / `lifestyle`, `image_url` = the variant, same project / article, `derived_from_generation_id` = the original; the article re-read twice; prompts carry the angle and `<previous_posts>` (the original, then the first new post); **0 image call**; the original draft, its publication and its variants byte-identical.
* The WordPress image can start a post (`visual_angle` wordpress); a text-only draft → `no_image`. A new post can go back to the WordPress image, re-select the variant it came from (which stays on the original draft) and start yet another post from it.
* History: the 3 posts grouped under one article key, the other article apart. The hero draft is published on the **same Page** as the original (its variant is the `POST /photos` url); publishing it again → conflict, 1 photo post; the lifestyle draft is scheduled on its own (TASK-100 unchanged); the original publication unchanged.
* Repeated requests: same request id twice → same draft, 1 quota check, 1 AI write, 1 insert. **Two identical requests at the same time**: the first reserves the id and is held while writing; the second gets `409 request_in_progress` (explicit message) **before** the quota and the AI (quota 1, write 1); once the first finishes, the same id returns its draft — one draft, one billed text generation. Five identical requests at once → exactly one passes the reservation. Quota refused → the id is released (`failed`, nothing consumed) and the same request can be retried. **After 120 s a still-running request is never taken over**: the late identical request gets `409 request_expired`, no second quota unit and no second AI call, and the slow first call still saves its draft. An AI error consumes the id (`in_progress`, then `expired` — never a new AI call). **Save error after a successful AI call**: retried in place (2 transient errors → saved, 1 AI call, 3 inserts); if it keeps failing → `save_failed`, the id stays consumed and the same request never calls the AI again. An id used for another draft → `409 request_reused`; a new id → a new post on purpose.
* Ownership: another user (draft not loaded, or user mismatch) → not found; a variant of another user, of another draft or unknown → `variant_not_found` — all before quota and AI. Quota refused → no article read, no AI, no insert; deleted source → refused before the quota.
* Generator: without options the TASK-068 prompt is unchanged; with options it adds the angle and the earlier posts (URLs stripped); a near-copy is sent back once and the distinct answer accepted.
* Source checks: route (auth, uuid, Zod, own draft, `social/facebook-post` limits with the trial cap; no image, Meta or `social_publications`), the core checks the request id before the quota and the quota before the article read; migration 051 (columns, partial UNIQUE index, trigger, no 049 file, **050 byte-identical to the committed version**); migration 052 (reservation table, PRIMARY KEY (user_id, request_id), status CHECK, RLS; **051 and 052 pinned by their SHA-256** — both applied, they must not change); only a `failed` reservation is taken over, a stale `pending` one answers `expired`, `failRequest` only before the article read / AI call; the reservation is called before the quota and the AI; the Supabase store's INSERT-then-conditional-UPDATE and fail-closed path; UI labels, cost text, request id per confirmation, generation allowed when locked, history toggle, "Posts from this article".

`facebook-image-variants.spec.ts`: the lock rule now refuses selection only (generation allowed on scheduled / publishing / published / partial, post unchanged); the "draft flow has no image path" check accepts the type import of the visual angles.

**Results 2026-11-18 (offline, final — billed-once rule):** `facebook-derived-posts.spec.ts` 21/21; full renderer **1869/1869**; TypeScript, `next build`, ESLint, `git diff --check` pass. Previous run (atomic reservation): 18/18; full renderer **1866/1866** on the rerun (pinterest-composer included; the earlier run had 1 render failure in `pinterest-composer.spec.ts` that passed alone). Earlier run: Facebook + media + Studio suites 147/147 before the new file; full renderer 1862/1863 — the one failure (`pinterest-composer.spec.ts` "older Step-by-step v2 Pins … render") passes alone (42/42) and touches no changed file (rendering under full-suite load); TypeScript, ESLint (touched files), `next build`, `git diff --check` pass. No real AI call, publication or schedule made by the agent; the manual test is done by the founder after the deployment.

**Real validation (founder, after the deployment — migrations 051 and 052 applied 2026-11-18; 2 text generations; no image generation, no publication, no schedule):**

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Open the published post of the real case (two variants: Hero shot, Lifestyle scene) | Status Published; "Post image": WordPress image used, the two variants; "Use this image" disabled; "Create new post with this image" on the three cards | ☐ |
| 2 | **Create new post with this image** on "Hero shot" → read the dialog → **Write the new post** | Cost line shown before confirmation; success "New draft created … Open the new post"; trial counter +1; no image generated | ☐ |
| 3 | Same on "Lifestyle scene" | Second draft; trial counter +1 | ☐ |
| 4 | Open both new drafts, reload | Persisted; images = Hero / Lifestyle; texts, CTA and first comment clearly different from each other and from the original; not published | ☐ |
| 5 | Back on the original post | Content, image, publication and Facebook link unchanged; "Posts from this article (3)" lists the 3 posts | ☐ |
| 6 | `/facebook` → **Group by article** | The 3 posts under one article heading with Page / date / status / link | ☐ |

Record the date and results here and in TASKS.md (TASK-101 extension). Steps that publish or schedule the new drafts are out of this validation.

**Founder report 2026-11-19:** a new draft was created successfully from an existing image (step 2 or 3 — the per-step results were not reported). Publishing or scheduling that new draft is **not validated**. Reported UI problems (button overflow, inconsistent card sizes, unclear hierarchy) → redesign below. After the redesign, step 1 reads: "Use this image" **hidden** on a locked post, **Create new post** on the three cards, "Selected image" badge on the WordPress image.

## "Post image" redesign (UI only, 2026-11-19)

Automated: the four Facebook suites above (103/103 — the source checks keep the labels "Create new post with this image" (accessible name), "Generate image variants" (dialog title), "Use this image", `disabled={locked || busy !== null}`, `disabled={busy !== null} onClick={() => setConfirmOpen(true)}`, `requestId: newRequestId()`); `npx tsc --noEmit`; ESLint on the touched files; `git diff --check`.

Visual (agent, 2026-11-19): static harness (same classes and theme tokens, scratch file, not committed) at 375 / 768 / 1440 px, panel width as in `/facebook/[id]`, states draft / scheduled / publishing / published, one long title: no element wider than its card, no horizontal page scroll (before: 9–10 overflowing elements at 375 and 1440 px — "Create new post with this image" wider than the card).

Manual (founder, after deploy — no generation, no publication needed):

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Draft post, 1440 px | 2-column card grid in the Preview card; equal cards; buttons inside the cards; "Selected image" badge + border on the image in use; **Use this image** (outline) above blue **Create new post** | ☐ |
| 2 | Same at 768 and 375 px (DevTools) | 1–3 columns depending on the width; no horizontal scroll; buttons ≥ 44 px on a phone | ☐ |
| 3 | Tab through the block | Visible focus ring on Generate images, Use this image, Create new post, Open the new post | ☐ |
| 4 | Scheduled post | Lock line mentions cancelling the schedule; no Use this image; Create new post present | ☐ |
| 5 | Published post | Lock line "already on Facebook" — no cancel suggestion; no Use this image | ☐ |
| 6 | Click **Create new post** → **Cancel** | Same cost dialog as before; nothing created | ☐ |

---

# Facebook image variants (TASK-101, 2026-11-15)

```bash
npx playwright test tests/renderer/facebook-image-variants.spec.ts tests/renderer/media-optimization.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/facebook-image-variants.spec.ts` (18) — the image model, the storage and the Meta Graph API are fakes, drafts and variants an in-memory store with the same ownership filters; `fetch` is replaced by a guard that fails on any network call:

* Default: a new draft keeps the WordPress image; the draft flow has no image-generation path; "WordPress image" on an unchanged draft writes nothing.
* Generation: 1-3 distinct angles (hero, lifestyle, detail), prompt with title + text, no URL, "No text"; size 1024x1536; quota reserved **once, for all calls, before the first one**; the draft's image unchanged; 0 network call. Count 0 / 4 / 1.5 refused before the quota; strict body with `confirm: true`.
* Partial failure: image 2 fails → variants 1 and 3 kept, failure reported, 3 units used.
* Quota: not enough units → `403 trial_limit`, unreadable → `503 quota_unavailable`, **0** image call; two concurrent requests of 2 with 2 units left → one runs, one refused, 2 calls total (same rule as `reserve_trial_usage`).
* Selection: variant → `image_url` = variant, WordPress image kept in `source_image_url`; another variant; back to WordPress restores the exact URL + alt (old draft, draft created after 050, text-only draft).
* Access: a variant of another draft or another user, or an unknown id → `variant_not_found`; another user's draft → not found (no quota, no call); the other user's store cannot insert on / update the draft; Medium row → not found.
* Lock: `scheduled` / `publishing` / `published` / `partial` → generation and selection refused, 0 reservation, 0 call, 0 write; `failed` / `cancelled` / `unknown` not locked.
* Sent image: Publish now → `POST /photos` `url` = selected variant; Schedule stores it and the scheduled run sends it; back to WordPress → WordPress image sent.
* Storage: a 1024x1536 PNG → 1024x1280 JPEG; key `images/facebook/<user>/<draft>/<batch>-<n>.jpg` (R2) / `<user>/facebook/<draft>/<batch>-<n>.jpg` (Supabase).
* Source checks: routes (auth, uuid, Zod, user-filtered draft and store, rate limit before generation, no Meta / WordPress / `social_publications`), migration 050 (table, RLS, grant, backfill without rewriting `image_url`, reservation function, no 049 file), UI strings.

`media-optimization.spec.ts`: `facebook-feed-portrait` is now active (explicit variants only); `facebook-feed-square` checked as still planned.

**Results 2026-11-15:** image variants 18/18, media 20/20, Facebook scheduling 33/33, Facebook content 31/31 (102/102); full renderer 1848/1848; TypeScript, ESLint (touched files), `git diff --check` pass. No real AI, storage or Meta call.

**Manual test (founder approval required — real image calls count toward the trial quota; prerequisites: migration 050 applied, TASK-101 deployed, a saved Facebook draft not scheduled / published):**

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | **No cost, no publication** — open `/facebook/[id]` of an existing draft with a WordPress image | "Post image": WordPress image (default) marked "Used for the post"; preview = the same image; no variant; trial counter unchanged (opening the page makes no AI call) | ☐ |
| 2 | **Generate image variants** → keep **1** | Dialog shows "This makes 1 image generation call (1 unit …)"; Cancel closes without any call | ☐ |
| 3 | Confirm 1 (only after step 1 passed) | One 4:5 image appears (Hero shot); result line "1 of 1 image generated … The post image did not change."; preview still shows the WordPress image; trial counter +1 | ☐ |
| 4 | **Use this image** on a variant | Preview shows the variant; reload keeps it; the variant is marked "Used for the post" | ☐ |
| 5 | **Use this image** on "WordPress image (default)" | Preview shows the WordPress image again (same URL) | ☐ |
| 6 | Choose a variant, then **Publish to Facebook** on a test Page | Dialog "with the selected image"; the post on the Page has the variant image | ☐ |
| 7 | Another draft: choose a variant, **Schedule** | Scheduled post uses the variant at its time; while scheduled, Generate / Use this image are disabled with the locked message | ☐ |
| 8 | Trial account with 1 unit left → Generate 2 | Refused "Trial limit reached…" before any image is generated; counter unchanged | ☐ |
| 9 | Vercel logs of the image-variants route | No prompt, URL or token in logs — only `[facebook images] variant N facebook-feed-portrait …` sizes and error class names | ☐ |

Record the date and results here and in TASKS.md (TASK-101).

---

# Facebook scheduling (TASK-100, 2026-11-13)

```bash
npx playwright test tests/renderer/facebook-scheduling.spec.ts tests/renderer/facebook-content.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/facebook-scheduling.spec.ts` (33) — the Meta Graph API is a fake fetch, `social_publications` an in-memory store with the same conditional updates as Supabase; no Meta call, no database:

* Date / time zone: Europe/Paris winter (+1) and summer (+2), New York, UTC → one UTC instant; a time skipped by a clock change (2027-03-28 02:30 Paris), an impossible date or an unknown zone refused; past, < 5 min and > 90 days refused; request bodies need an explicit zone and `confirm: true`.
* Schedule stores `scheduled`, the UTC instant + zone and exactly the "Publish now" text / image / comment, with no Graph call; scheduling twice refused; reschedule moves the time (the cron waits for it); cancel → the cron never sends it, even from a stale listing, and "Retry" refuses it; schedule again reuses the row; reschedule / cancel refused once claimed; another user can neither cancel nor claim.
* Cron: due post → photo post, id saved, then the comment (same calls as Publish now); not due → nothing; three concurrent runs + a later run → exactly one post and one comment; Page disconnected / replaced by another Page / connection expired / content deleted / Meta not configured → `failed` with a clear message and **no** Graph call; comment failure → `partial`, never posted again, "Retry comment" sends the comment only; post timeout → `unknown`, the next run leaves it, "Retry" finds it on the Page and adopts it; no token in any log line.
* Production incident (fix 2026-11-15): cron run **without** `now` and with `now: undefined` → id saved, exactly one `POST /photos` and one `POST /comments`; `publishFacebookContent`, `retryFacebookPost`, `runClaimedScheduledPost`, `retryFacebookComment` accept `now: undefined`, an injected clock is kept; failure after the Facebook post and before the id is saved → row stays `publishing`, the next cron runs send nothing, "Retry" (after 90 s) only looks the post up — found → adopted + one comment; not found or lookup failed → `unknown`, **0** `POST /photos`, and a second Retry / Publish now still sends nothing; "Retry comment" on a recovered row (id linked, comment `unknown`) → **0** post, an existing comment is adopted, else exactly one comment. With the old code 3 of these tests fail.
* Publish now non-regression: first publication unchanged; a scheduled post cannot be published now (cancel first); after a cancel, "Publish now" sends the current text once; actions of `failed` / `unknown` / `partial` unchanged. `facebook-content.spec.ts` (31, TASK-068) passes; its test 21 now expects "Retry" of a timed-out post not found on the Page to stay `unknown` without posting again (was: post again).
* Source checks: the schedule store filters on `user_id` + current status + no post; cron secret compared in constant time, `/api/cron/` exempted from the session proxy, `vercel.json` never declares the route (external trigger), `CRON_SECRET` in `.env.example`; routes (auth, ownership, confirmation, rate limit, Page of the project, no token read when scheduling); migration 048; UI fields.

**Manual test (founder approval required — real posts on a test Page; prerequisites: migration 048 applied, `CRON_SECRET` set in Vercel Production, TASK-100 deployed (with the incident fix `def5492`), `service_role` needs `SELECT` and `UPDATE` on `public.social_publications` (the cron lists due rows and claims / updates them with the service-role client); granted by hand in production on 2026-11-15 — versioned since 2026-11-19 by migration **054** (check: DEPLOYMENT.md), the VPS crontab (every 5 minutes) enabled for the test; a test project with a connected test Page and two published test articles):**

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | `/facebook/[id]` of a saved post (Link: First comment) → **Schedule** | Dialog shows the Page name + ID, image / text only, "first comment … once the post is live"; date, time and time zone (default = browser zone) | ☐ |
| 2 | Pick a time in the past, then 2 minutes from now | "in the past" / "at least 5 minutes" — Schedule post disabled | ☐ |
| 3 | Pick now + 10 min in another zone (e.g. America/New_York) | Preview "Publishes on … (America/New_York) (… UTC)" matches the conversion; **Schedule post** → badge "Scheduled", time shown; text read-only; no post on the Page yet | ☐ |
| 4 | `/facebook` history | Badge "Scheduled" + the time and zone | ☐ |
| 5 | **Reschedule** → now + 15 min | New time shown; nothing posted at the old time | ☐ |
| 6 | Wait for the time (+ ≤ 5 min) and reload | Status "Published + comment"; photo post on the Page without link; first comment by the Page = lead-in + exact permalink; "View on Facebook" opens it; exactly one post | ☐ |
| 7 | Second article: Schedule (now + 10 min) → **Cancel schedule** | "Schedule cancelled"; nothing on the Page after the time; text editable again; Publish to Facebook / Schedule available | ☐ |
| 8 | Third: Schedule (now + 10 min), then on `/facebook` **Disconnect Page** | After the time: "Publication failed" — "no longer connected … Nothing was published"; nothing on any Page | ☐ |
| 9 | Vercel logs of `/api/cron/facebook-scheduled` (calls from the VPS) | Counts only (`due`, `ran`, …) — no token, no text, no Page id; a call without the secret → 401 | ☐ |
| 10 | Publish now (non-regression) on a new post | Same behavior as the 2026-11-13 production test (TASK-068) | ☐ |
| 11 | Recovery of the incident row (after the fix is deployed; id linked by hand, see TASKS.md TASK-100) → **Retry comment** | Comment checked first: already there → adopted, not sent again; absent → exactly one first comment; no second post on the Page | ☐ |

**Observed in production (reported 2026-11-15, before the fix):** the scheduled post was created by the cron and is visible on the Page (step 6, post part); the run then failed before saving the post id (no first comment, row stuck "Publishing…").

**Production test 2026-11-15 (after `def5492`):** real scheduled publication **succeeded** — the post was published on the Page by the cron at its time (step 6, post part ✅). Step 6 first comment with the exact link and "exactly one post": **not recorded as explicitly checked** — tick them only after an explicit check. Step 11 (recovery of the incident post via "Retry comment"): **not tested**. Steps 1-5 and 7-10: not recorded. Prerequisite found during the test: `service_role` `SELECT` + `UPDATE` on `public.social_publications`, granted by hand in production (no migration versions it).

Record the date and results here and in TASKS.md (TASK-100). Scheduling is **not** validated in production until this table is filled.

---

# Regenerate text + image prompts / complete Pins (TASK-099, 2026-11-08)

```bash
npx playwright test --project=renderer tests/renderer/pinterest-regenerate-package.spec.ts tests/renderer/pinterest-regenerate-text.spec.ts tests/renderer/pinterest-regenerate-text-ui.spec.ts
```

Offline, no AI / Vision / WordPress / network call: the text model is an injected stub, the image model a fake `@/lib/ai/engine` module (require cache), Supabase and media storage in-memory fakes recording every write. `pinterest-regenerate-package.spec.ts` (24):

* **Text + image prompts:** one text call; one Pin update with exactly `title, description, keywords, image_prompt`; no `pin_images` write, `media_url` / link (UTM) / board / section / date kept; the other Pin untouched. The prompt asks for a brand-new image_prompt and never contains the stored one. Refused, nothing written: the old prompt reused (also with a trailing dot), the old title quoted in the prompt, a missing / empty / URL-only prompt, a provider error. The text step's sources reference no image model.
* **Complete:** one text call, exactly one image render from the new prompt (`pinUpdate` = the four text fields); a failed image → `image_failed` naming the Pin, old text / prompt / image kept; an invalid text answer → no image call; a Step-by-step Pin → `multi_image_pin` before any AI call.
* **Real pipeline (`generatePinImage`):** a photo Pin makes one `generateImage` call whose prompt contains the new prompt and not the old one, one upload, one Pin-row update with `title, description, keywords, image_prompt, media_url`; image model failure → no upload, no row, no Pin write; a refused Pin-row update → the previous image active again, the new file removed, `PinImageError`.
* **Confirmation:** `planCompleteRegeneration` — classic 1, AI-generated design 1, numbered overlay 0, Step-by-step excluded → "exactly 2 paid images for 3 Pins"; the two mode labels; the confirm button states the count; a paid retry goes back to the confirmation; request schema (default mode, unknown mode / extra key refused); route order (complete checks before the rate limit, image budget before the image call, the text mode never renders).
* **Article kinds:** project_listicle (section project accepted, another project refused), tips_guide (tip action accepted, a finished object refused `IMAGE_SUBJECT_MISMATCH`, tips instruction in the prompt), generic_article (grounded prompt accepted); a non-numbered Pin gets the "not a numbered Pin" instruction and a prompt with a badge or the article's count is refused; a numbered Pin keeps its numbered title and gets no such instruction.
* **Logs:** for five failing runs, no log line contains the model's title, prompt or reply, the stored prompt or the system prompt.

The image-route specs now read `app/api/pinterest/generate-images/route.ts` + `lib/pinterest/pin-image-generation.ts` (source checks) and reload the moved module with their fakes (behaviour checks); their assertions are unchanged.

Validation (2026-11-08): full renderer **1797 passed** (was 1773), TypeScript OK, ESLint (touched files) OK, production build OK, `git diff --check` OK. Real check pending (founder): one "Regenerate text + image prompts" (no image call, image kept, prompt changed) and one "Regenerate complete Pins" on a classic Pin (1 paid image).

# Numbered Pins share in project galleries (TASK-FIX-098, 2026-11-06)

```bash
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts tests/renderer/pinterest-article-kind.spec.ts tests/renderer/pinterest-section-assignment.spec.ts tests/renderer/pinterest-generate-errors.spec.ts
```

Offline, no AI / Vision / image / WordPress / network call. Rule: about 30 % of the Pins are numbered for project galleries — `numberedPinCount(n, { articleKind: 'project_listicle' })` = `max(1, ceil(n × 0.30))`; any other kind keeps `ceil(n/2)`.

* `pinterest-listicle.spec.ts`: plan for 1, 2, 3, 4, 5, 7, 10, 12, 15, 18, 20 Pins → 1, 1, 1, 2, 2, 3, 3, 4, 5, 6, 6 numbered (rest Curiosity / Discovery / Problem → Solution, Pin 1 always numbered, same plan on every call, no repeated angle below 5 Pins); 12 Pins → numbered slots 1, 4, 7, 10 (Listicle, Article Promise alternating); `tips_guide` / `generic_article` / no kind = the former half plan for 1–20 Pins; `ai-recommends` minimum = the plan's count (4 of 12 pass, 3 of 12 → `LISTICLE_ANGLE_PLAN`). Route (blanket gallery): 3 → 1, 5 → 2, 7 → 3, 10 → 3, **12 → 4 numbered + 8 not**, 15 → 5 — exactly that many titles with the count and `listicle_article_image` contracts, each on its own section; link, board, section unchanged. AI recommends 2 of 7 numbered → 422. Title-repair, TASK-087 and v3.3.0 route cases now run on the gallery plan (4 of 12 visual titles / AI designs).
* `pinterest-article-kind.spec.ts`: tips guide, 5 Pins → 3 numbered titles (half plan), no `listicle_article_image`; project gallery 3 Pins → 1, 5 Pins → 2 `listicle_article_image` (ai-design).
* `pinterest-section-assignment.spec.ts` / `pinterest-generate-errors.spec.ts`: fixtures follow the gallery plan; 12 / 10 distinct projects in plan order, section errors and title repair unchanged.

Validation (2026-11-06): full renderer **1773 passed** (was 1756), TypeScript OK, ESLint (touched files) OK, production build OK (compiled-bundle checks pass), `git diff --check` OK. Real check pending: one 12-Pin project gallery → 4 numbered Pins.

# OpenAI Image 2.6 model routing (TASK-FIX-097, 2026-11-05)

```bash
npx playwright test --project=renderer tests/renderer/ai-image-model-routing.spec.ts tests/renderer/ai-image-reference.spec.ts tests/renderer/ai-image-model.spec.ts
```

Offline (fake `fetch`, placeholder key, no network). `ai-image-model-routing.spec.ts` (13), env `AI_IMAGE_MODEL_TEXT=openai/gpt-image-2.6-sunburst`, `AI_IMAGE_PROVIDER=openrouter`, `AI_IMAGE_MODEL=openai/gpt-image-2.6-flare`: `ai-integrated` / `text-overlay` resolve to sunburst, `photo` / `photo-only` to flare; AI-generated design body = `{ model: sunburst, prompt, aspect_ratio: "2:3", quality: "high", input_references: [1 data URL] }`; Photo only / photo bodies unchanged (`{ model: flare, prompt, size: "1024x1536" }`), legacy text-overlay unchanged (`size`), WordPress `1024x1024` to flare; the provider PNG → existing sanitize + `pinterest-pin` profile = 1000×1500 JPEG; a square image is refused (no crop); unavailable model (HTTP 404, both models) → one POST only, error `OpenRouter image generation failed (model <id>, HTTP 404)`, no other model requested; model absent from the catalog → no paid call; unset `AI_IMAGE_MODEL_TEXT` throws (never AI_IMAGE_MODEL); logs + error never contain the key, the prompt, base64 or `data:image`. Non-regression (Classic, Auto variety, Hero, Photo only, Legacy Composite, `listicle_article_image`, `tips_guide`, Pins v1/v2): full renderer suite.

Validation (2026-11-05): full renderer **1756 passed** (was 1743), TypeScript OK, ESLint OK, production build OK, `git diff --check` OK.

Model check (2026-11-05, free catalog GET): both `openai/gpt-image-2.6-sunburst` and `-flare` are listed with one endpoint (provider OpenAI), `aspect_ratio` incl. 2:3, `quality` auto…max, `input_references` 0–16, passthrough `moderation` / `complexity`; pricing input image $0.000008 / token, input text $0.000005 / token, output image $0.00003 / token (same for both).

Real AI test (2026-11-05, 2 paid image calls, `.env.local` models, run locally through a temporary Playwright spec calling the server functions — `prepareAiDesignReference`, `buildListicleAiDesignPrompt`, `generateImage`, `sanitizeFinalPinterestImage`, `optimizeImage` — deleted afterwards; no app route, no database, no storage, no publication / CSV / schedule / WordPress write; `--retries=0`):

1. **`listicle_article_image` AI-generated design** — reference = public photo of post 2360 (`beginner-crochet-cardigan-dusty-rose.webp`, GET only), title "Easy Crochet Cardigan for Beginners", number "12", CTA "Get the free pattern". Model sunburst, body keys `model, prompt, aspect_ratio (2:3), quality (high), input_references (1)`, HTTP 200 in **39.5 s**, raw 1024×1536 PNG → final **1000×1500** JPEG 409 KB. Review: text exact (badge "12", title on two lines, CTA pill), the same dusty-rose cardigan on the same mannequin and shelves as the reference, nothing added on the subject. Usage 1421 prompt / 1372 image tokens, **cost $0.0513**.
2. **Image without text (Photo only path)** — model flare, body keys `model, prompt, size (1024x1536)`, HTTP 200 in **8.0 s**, raw 1024×1536 PNG (flare honours `size`) → final **1000×1500** JPEG 350 KB, no text in the image. Usage 64 prompt / 664 image tokens, **cost $0.0202**.

Total ≈ **$0.072**. OpenRouter's image response carries no `model` / `provider` field, so the absence of fallback rests on the request (one fixed model id, one call) and on the single OpenAI endpoint in the catalog. Not tested: the full app route from the browser, and Vercel (its environment must hold the same three variables; one AI design takes ≈ 40 s, and `generate-images` declares no `maxDuration`, so a batch of several AI designs in one request — up to 10 Pins, 3 at a time — depends on the Vercel plan's default function duration).

# Project-gallery section assignment (TASK-FIX-096, 2026-11-03)

Offline, no AI / Vision / image / WordPress / network call. Fixture `tests/fixtures/pinterest/crochet-cardigan-patterns-post.json` = real post 2360 "12 Easy Crochet Cardigan Patterns for Beginners" (read once via the public REST API; production failure `DUPLICATE_SOURCE_SECTION` Pins 1–2 + `DUPLICATE_TITLE` Pin 9). `pinterest-section-assignment.spec.ts` (27):

* Extraction: `project_listicle`, exactly the 12 numbered projects `s3`…`s14` with their titles; intro, "Choose your first cardigan…", the list H2, "How to get a better fit…", FAQ and its questions, closing section never eligible; numbered sub-steps under a project ignored.
* Assignment: 12 Pins → 12 distinct sections, Pin N on project N; 10 Pins → 10 distinct, spread (1–5, 7–11), identical on two calls; 13 Pins → `ok: false` (12 available).
* Grounding / prompt: `sectionAssignments` present, `<pin_plan>` lines with id + index + title, no non-project id.
* Echo check: faithful batch → no section issue; Pin 2 mutated to `s3` → `SOURCE_SECTION_MISMATCH` + `DUPLICATE_SOURCE_SECTION`; two Pins swapped (still distinct) → 2 × `SOURCE_SECTION_MISMATCH`; wrong index alone → mismatch; reworded / translated title echo → accepted; a FAQ id → `MISSING_SOURCE_SECTION`. User message "Pin 2 is not built from the article project OmniFlow assigned to it (project #2).", retryable, no article text. Log line ids and counts only. Schema accepts index as number or digits.
* Title repair: a lone `DUPLICATE_TITLE` on distinct sections → repair target; with `DUPLICATE_SOURCE_SECTION` or `SOURCE_SECTION_MISMATCH` → no repair.
* Non-regression: tips_guide (same plan, sections still reused past the count, no duplicate rejection, no assignment), generic_article (same plan, no assignment), Keyword / Research / plain article prompts without `sourceSectionIndex`; tips prompt never gets it.
* Route `POST /api/pinterest/generate` on the real post: 12 Pins → 201, one text call, 12 Pins saved on `s3`…`s14`, `planned` + `verified` log lines (12 distinct), 0 image calls; 13 Pins → 422 `insufficient_article_sections`, 0 text / Vision / image calls, no DB write at all; the production case (Pin 2 on `s3` + near-duplicate Pin 9) → 422 with both section codes, one text call (no title repair), no `pins` insert, generation `failed`; distinct sections + near-duplicate Pin 9 only → title repair (2nd call), 201, only Pin 9's title changed, sections / descriptions / keywords kept; swapped sections → 422, nothing saved; 10 Pins → 10 distinct sections saved in plan order.

Validation (2026-11-03): spec 27/27; full renderer **1741 passed**; TypeScript OK; ESLint OK except the untracked, unrelated `.claude/hooks/graphify-reminder.js`; production build OK; `git diff --check` OK. AI calls by the agent: 0.

Founder real test 1 (2026-11-03, local `next dev`, post 2360, 12 Pins, no images): log `Section assignment: {"stage":"planned","pins":12,"eligibleSections":12,"sections":["s3",…,"s14"],"distinct":true}`; the text call passed every section check; one `DUPLICATE_TITLE` (Pin 9 vs Pin 1) remained because `Title repair: {"pins":1,"parsed":false,"rejected":"provider_error"}` — the reasoning model `openai/gpt-6-luna` answered empty within the 440-token repair budget. Fixed (`titleRepairMaxTokens()`, 2360 tokens for one Pin; `providerError` category in the log line); 2 more offline tests (budget passed to the call; empty / HTTP / timeout / stream errors categorized). Full renderer **1743 passed**.

Founder real test 2 (2026-11-03, after the repair-budget fix): passed (reported by the founder).

Real check scenario (for later reruns): local `next dev`, founder session, `/pinterest/from-wordpress`, post 2360, 12 Pins, **do not generate images**, no publication / CSV / schedule. Expect `Article kind: project_listicle`, `Section assignment: {"stage":"planned","pins":12,"eligibleSections":12,…,"distinct":true}`, then either 201 with `{"stage":"verified",…,"distinct":true}` or a retryable 422 naming the section checks (never a saved batch with a shared section). 13 Pins must return the `insufficient_article_sections` message without any AI call.

# Visual readability pass (TASK-095, 2026-11-02)

```txt
npx playwright test tests/renderer/pinterest-accounts-ui.spec.ts tests/renderer/project-workspace.spec.ts --project=renderer --reporter=list
```

Offline: account counts rendered as tiles (value + label, "add one" only for an active account without stream), section chips with their own delete, "Sections · N", legacy boards with "Attach to an account" and the warning message. Every existing aria-label is unchanged (tests and screen readers).

**Manual check (light and dark):** Pinterest Accounts → sections are blue chips, the × of each one is inside its chip; Edit / Archive / Delete readable on the account; board icon actions have a visible border and a tooltip; the canvas is grey and cards stand out; project page → Pinterest block streams and destinations readable; any other page (Dashboard, histories, forms) → buttons and inputs now have a visible border, nothing unreadable. Phone width: card actions become icons, no horizontal scroll.

# Delete accounts, boards, sections and archived Content Streams (TASK-094, 2026-11-02)

```txt
npx playwright test tests/renderer/pinterest-accounts.spec.ts tests/renderer/pinterest-accounts-ui.spec.ts tests/renderer/project-workspace.spec.ts --project=renderer --reporter=list
```

Offline: `DELETE /api/pinterest-accounts/[id]` detaches the account's streams then boards (legacy), deletes only the account, other account untouched, destinations and sections kept, writes in order streams → boards → account; another user's account → 403, bad id → 400, nothing written; `DELETE /api/board-sections/[id]` deletes the section only; `DELETE /api/content-streams/[id]` → 409 `stream_not_archived` for an active stream, 200 for an archived one, boards untouched. Rendering: Delete icons on accounts (archived too), boards and sections (Pinterest Accounts page); Delete only on archived streams (project workspace). Cascades (destinations, publishing activity) are the database's existing foreign keys.

**Manual check:** Pinterest Accounts → × on a test section → dialog lists the consequences → type SUPPRIMER → deleted; trash on a test board → "Delete Board"; trash on a test account with boards → its boards appear under "Boards without an account (legacy)"; project page → archive a test stream → "Archived streams" → trash → deleted; an active stream shows no trash.

# Attach an existing board from "Add board" (TASK-093, 2026-11-02)

```txt
npx playwright test tests/renderer/board-attach.spec.ts --project=renderer --reporter=list
```

Offline (9): name conflicts (legacy board offered, case-insensitive with `exact` only for the stored spelling; same account; another account; new or empty name = none); "Existing board" lists only legacy boards, by name; conflict notice ("Attach to <account>" button, "Choose an account below" without one, the other account named, no button); `POST /api/boards` — Postgres 23505 → 409 `duplicate_name` pointing to the existing board, any other error still 500 `server_error`.

**Manual check:** Pinterest Accounts → an account → "Board": type the name of a legacy board → amber notice → "Attach to <account>" → the board moves under the account (sections kept); "Existing board" → choose a legacy board → "Attach board"; type a board of another account → that account is named, "Create board" disabled. Same from the project workspace's "+ Board".

# One-page project workspace (TASK-092, 2026-11-02)

```txt
npx playwright test tests/renderer/project-workspace.spec.ts tests/renderer/pinterest-accounts-ui.spec.ts --project=renderer --reporter=list
npx playwright test --project=renderer
npx playwright test tests/playwright/project-workspace.spec.ts tests/playwright/content-streams.spec.ts tests/playwright/niche-settings.spec.ts   # needs PLAYWRIGHT_STORAGE_STATE
```

Offline. `project-workspace.spec.ts` (14): category table (streams, accounts — "No account" for legacy — and article counts, archived streams ignored); Needs attention kinds and order (legacy board, stream without account, stream without category, categories without stream) and empty once everything is linked; free boards (inactive boards and boards of another live stream excluded, an archived stream frees its board, a stream's own boards free for itself); category suggestion (longest name, case-insensitive, none); "+ Stream" prefill (account, every free board, first primary, weight 1, suggested category; empty list when no board is free); "Create a stream" from a category; collapsible block (anchor, `<h2>` + `aria-expanded` button, folded body `hidden`); Pinterest block (account, stream, ★ primary "Board / Section", ×weight, one-click free-board button, Edit / Archive labels, legacy group, archived streams folded, archived accounts note, link to Pinterest Accounts; empty state); Needs attention (one action per kind, "Add a Pinterest account first", "Everything is linked."); page source: blocks Brand Profile → WordPress → Niche settings → Pinterest → Needs attention → Quick links, Niche folded, every anchor in the navigation, no write from the page. The TASK-091 stream-card render test was removed with the card (replaced by the Pinterest block tests).

Gated browser specs (desktop + mobile, read-only, skipped without a session): `project-workspace.spec.ts` (block order, navigation, side column, no horizontal scroll; Niche settings unfolds; "+ Stream" opens a prefilled dialog and Cancel saves nothing); `content-streams.spec.ts`, `niche-settings.spec.ts` and `pinterest-accounts.spec.ts` adapted to the workspace (Pinterest heading; Niche block unfolded first).

Validation (2026-11-02): see the TASK-092 entry in TASKS.md for the run results.

**Manual check:** open a project → the 5 status cards jump to their block; fold / unfold each block; WordPress table shows each category's stream and account; "+ Stream" on an account → dialog with the account's free boards (first ★), suggested category → Cancel; Needs attention: attach a legacy board to an account, link a stream to a category; phone width: side column below, no horizontal scroll.

# Pinterest Accounts, sections and multi-destination Content Streams (TASK-091, 2026-11-02)

```txt
npx playwright test tests/renderer/pinterest-accounts.spec.ts tests/renderer/pinterest-accounts-ui.spec.ts --project=renderer --reporter=list
npx playwright test --project=renderer
npx playwright test tests/playwright/pinterest-accounts.spec.ts            # chromium + mobile-chrome, needs PLAYWRIGHT_STORAGE_STATE
npx tsc --noEmit && npx eslint <changed files> && npx next build && git diff --check
```

Offline, no AI / image / WordPress / network call (fetch stubbed, AI engine replaced). `pinterest-accounts.spec.ts` (65), Clay Idea Lab fixture (accounts "Air Dry Clay Projects" and "Polymer Clay Ideas", boards, sections, streams) on an in-memory Supabase fake:

* **Accounts**: create (Business / Active defaults, every field mapped, blanks → null, invalid URL / type / status refused, no credential column ever written), update / archive, `isAccountInProject` (same user + same project).
* **Boards / sections**: board account / active / external id mapping (name-only update unchanged); section name kept as typed, `/` `\` line breaks / empty / > 100 refused; (de)activation; `findBlockingStream` (a board cannot move away from an account whose stream uses it); per-account counts.
* **Destinations**: several boards, same board with several sections; duplicate board + section refused (with and without section); one primary, primary active; weights 1–100; first active becomes primary; legacy `boardId` → one primary destination; `checkStreamDestinations` refuses a board of another account, a legacy board on a linked stream, a section of another board, a board of another project, and keeps the project-only rule for a legacy stream.
* **Distribution**: primary first and wins ties; 2 / 1 weights → 4 of 6; one destination per Pin, count preserved; deterministic.
* **Resolver** (`resolveGenerationDestinations`): board + section → every Pin with the exact names; stream Auto → weighted, inactive row never used; fallback to the primary when it is the only active one; inactive section skipped; refusals `board_account_mismatch`, `section_board_mismatch`, `board_inactive`, `section_inactive`, `board_not_found`, `stream_account_mismatch`, `board_not_in_stream`, `account_archived`, `account_not_found`, `no_active_destination`, `destination_required`.
* **`POST /api/pinterest/generate`**: stream Auto → 3 Pins on Pumpkins / Coasters / Easy board with `board_id`, `pinterest_account_id`, `pinterest_section_id`, one text call only, the model's "Invented Board" ignored, no board / section created; board + section → every Pin, CSV row "Air Dry Clay Projects/Coasters"; invalid destination → 400 before the generation row and the AI call, no insert; legacy free board + section unchanged and no new column written.
* **Routes**: Content Stream POST (account + destinations, primary written last, one primary), board of another account / section of another board refused before any insert, legacy `boardId`; PATCH account change refused while old boards stay (`destination_account_mismatch`), accepted with matching destinations, primary switch keeps row ids and one primary; account of another project refused. Accounts POST (project of another user → 403) / PATCH archive; sections POST (two in one board, foreign board 403) / PATCH deactivate; boards POST under an account, PATCH (de)activate, account of another project refused.
* **Form lists**: archived accounts hidden, boards / streams filtered by account (never another account's or an inactive board), stream boards = active destinations (primary first, once each), sections by board (inactive hidden), ids-only request, Legacy when no account, suggested board selects its account, blocking messages.
* **CSV / legacy**: exact "Board/Section", older free-text `pins.board_section` still exported, header unchanged (Pinterest's bulk format has no account column), UTM unchanged.
* **Migration 047 (static)**: extends `content_stream_boards` (no `content_stream_destinations`), partial unique indexes, one primary, primary active, composite FKs, no DROP TABLE / DELETE / TRUNCATE / DROP COLUMN, RLS on the new tables, no credential column.

`pinterest-accounts-ui.spec.ts` (4, offline render): account card fields, counts "1 · 1 · 2", stream names, legacy boards, archived accounts with Restore; stream card (account, ★ primary "Board / Section", ×weight, "Legacy — no account"); destination picker in account mode (lists + "Add a section"), Auto explanation, Legacy renders the former fields only.

Mutation check: making the distribution's ties go to the last destination fails 2 tests (primary-first and the route's Pin order).

**Migration 047 on a real Postgres** (2026-11-02, PGlite 0.2.17 in a scratch folder — no project dependency; script `tests/sql/047-pinterest-accounts.verify.mjs`, how to run in its header): minimal schema + migrations 007 / 030 / 031 / 032 + legacy rows, then 047 — **44 / 44 checks pass**: applies in one transaction; the 3 existing links kept, oldest per stream primary, all active weight 1; `pins.board_section` kept; no account created; account name unique per project (case-insensitive); type / status CHECK; board / stream → account of another project refused (FK); several sections per board, name unique per board (case-insensitive), no "/" or blank; same board with several sections in a stream; duplicates (with / without section) refused; section of another board refused (FK); second primary and inactive primary refused; weight 0 / 101 refused; account with boards cannot be deleted. RLS as `authenticated`: account in another user's project or for another user refused; section on another user's board refused; board of another account / board without account refused for a linked stream; same-account board + section accepted; legacy stream still links any board of its project; board of another project / foreign board refused; board moved to another user's project refused; stream linked to an account of another user refused; user B sees none of user A's accounts, sections or destinations; project delete still cascades with nothing left.

Validation (2026-11-02): TASK-091 specs 69 / 69; full renderer **1688 passed** (was 1619); `tests/playwright/pinterest-accounts.spec.ts` 8 skipped (no `PLAYWRIGHT_STORAGE_STATE` here — desktop + mobile, read-only); TypeScript OK; ESLint (changed files) OK; production build OK; `git diff --check` OK. No AI generation, image or WordPress call.

**Manual checks (after applying 047 by hand):**

1. `/pinterest-accounts`: create "Air Dry Clay Projects" and "Polymer Clay Ideas"; add boards and sections; deactivate / reactivate one; archive / restore an account; desktop and phone width (no horizontal scroll).
2. Project page: link the "Air Dry Clay" stream to its account; add 3 destinations (same board with 2 sections + another board), set primary and weights; save, reopen — the order, primary and weights are kept. Try to change the account without changing the boards → error.
3. Old single-board stream: shows "Legacy — no account", its board as the ★ primary destination, Command Center unchanged.
4. `/pinterest`: Account → Stream → Board "Auto" → generate 3 Pins (one text call): Pins spread over the stream's destinations; then a board + section; then "+" adds a section and selects it; Legacy still shows the free-text fields.
5. Export the CSV: "Pinterest board" = "Board/Section" with the exact names; links and UTM unchanged.

# Pinterest project gallery global subject (TASK-FIX-090, 2026-11-01)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-article-kind.spec.ts
npx playwright test --project=renderer
npx tsc --noEmit && npx eslint lib/pinterest/article-briefs.ts tests/renderer/pinterest-article-kind.spec.ts && npx next build && git diff --check
```

Offline, on the real post 642 "10 Air-Dry Clay Pumpkin Painting Ideas for Cozy Fall Decor" (fixture `tests/fixtures/pinterest/clay-pumpkin-painting-post.json`, read once via the public REST API; WordPress never written). Reproduction before the fix: `project_listicle`, number 10; the briefs of "4. Speckled Stoneware Look" and "6. Cottage-Style Wildflower Details" never named the pumpkin, and "floral" on section 6 → `UNGROUNDED_IMAGE_ELEMENTS`. `pinterest-article-kind.spec.ts` (+7): global subject "air-dry clay pumpkin painting" / anchor "pumpkin" on sections 4 and 6, brief and appended image brief carry the H1 subject, the exact section title, allowed and forbidden elements (+ "floral details (documented in this section)" on 6); "speckled stoneware finish on an air-dry clay pumpkin", "pumpkin with rust and charcoal speckles", floral / wildflower / flower details on the pumpkin → no issue; the same article without any flower wording → "floral" is `UNGROUNDED_IMAGE_ELEMENTS` again; a speckled stoneware mug → `IMAGE_SUBJECT_MISMATCH` (required pumpkin), a plain pumpkin on section 6 → mismatch (missing cottage, wildflower), a crochet hat → still ungrounded; tips_guide / generic_article briefs have no global subject and "floral" stays unproven for them; "12 Green Air-Dry Clay Ideas", "15 Polymer Clay Craft Ideas" and a French H1 → no global subject; stored `globalSubject` round trip, malformed one dropped; route on the real article (2 Pins → ideas 1 and 6): 201 with the global subject in the text prompt and on both stored briefs, 0 image calls; a vase instead of the pumpkin → 422 "Required subject: pumpkin.", no `pins` write, 0 image calls. Results: renderer suite **1619 passed**; TypeScript, ESLint (changed files), production build, `git diff --check` OK.

Real test (2026-11-01, local `next dev` on port 3002 with the uncommitted TASK-FIX-090 code, real Supabase / R2, founder session in Chrome; authorized paid calls; no publication, CSV, schedule or WordPress write): `/pinterest/from-wordpress`, post 642, 10 Pins, defaults (AI Integrated, AI-generated design). Log `Article kind: project_listicle`; `POST /api/pinterest/generate` **201 in 41 s**, one text call + one title repair (accepted), **no `IMAGE_SUBJECT_MISMATCH`**, no image-prompt repair, `Listicle: {"pins":10,"numbered":5,"articleImages":5,"textTreatment":"ai-design"}` (generation `56b03f27-e283-46c9-b6eb-0769f7b99b36`). Images: 10 calls (`openai/gpt-image-2.5-flare`; 5 AI designs on the article photos, 21.7–27.6 s each; 5 AI Integrated from the corrected briefs), all 1000×1500 JPEG (216–362 KB), the last batch in one 83 s request. Review (downloaded read-only from R2): every image shows a pumpkin with its section's finish — section 4 "Speckled Pumpkin — A pottery-inspired finish" (cream with rust and charcoal speckles, the case that failed), section 6 "Wildflower Pumpkin — Cottage-style painted detail" (terracotta with cream wildflowers and olive leaves), sage & cream dots, plum & copper, two-tone dusty blue / terracotta; AI designs with the "10" badge: ivory & gold, classic terracotta, dusty rose-to-apricot ombre, soft terracotta gingham, chalky white with taupe shading. No other object instead of the pumpkin; text readable, CTA present (the post has a Destination URL). Estimated cost ≈ $2.00 for the 10 images (≈ $0.20 each) + one text call and one title repair; billed amounts not read. The plan was 2 images; all 10 Pins were generated.

# Pinterest v3.3.0 — AI-generated design by default (TASK-088 + TASK-FIX-089 release, 2026-11-01)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-article-kind.spec.ts tests/renderer/pinterest-listicle.spec.ts tests/renderer/pinterest-composer-ui.spec.ts tests/renderer/social-content-studio.spec.ts
npx playwright test --project=renderer
npx tsc --noEmit && npx eslint . && npx next build && git diff --check
```

Offline. New / adapted: request schema default `ai-design`, explicit `omniflow-overlay` / `photo-only` kept; contract — a v2 Pin stored without `textTreatment` and every v1 Pin read as the overlay, every chosen mode is stored; `POST /api/pinterest/generate` (12-blanket article) — default run stores `ai-design` on the 6 numbered Pins, explicit overlay / Photo only stored as such, same visual titles, title / description / keywords / board unchanged, no date; project gallery with no treatment sent → `ai-design` contracts whose reference is the section's article photo, 0 image call in `generate`; tips guide → no composer contract; `paidImageCalls` (AI design 1, overlay 0, Photo only 0, stored without mode 0, AI Integrated / Classic 1) and "This action will generate N paid image(s). Continue?"; both global image actions wired to the confirmation (source level); form — AI-generated design Recommended and default, overlay / Photo only under Advanced, no "Experimental"; Pin details "AI-generated design · 1 paid image generation"; tips prompt rule (tips / advice / techniques in EN/FR/DE/ES, never "ideas"). The TASK-088 tests of the AI design path (one reference = the article photo, no retry, no overlay afterwards, failure → nothing stored and `failedPins`, unreadable photo → no image call, capability check) pass unchanged. Results: **renderer suite 1612 passed**; TypeScript OK; ESLint: the 2 errors reported are in the untracked `.claude/hooks/graphify-reminder.js` (not part of the app, not committed); production build OK; `git diff --check` OK.

Real test (2026-11-01, local `next dev` on port 3002, real Supabase / R2, founder session in Chrome, defaults untouched; authorized paid calls; no publication, CSV, schedule or WordPress write by this test):
* **tips_guide** — post 559 "25 Air Dry Clay Tips for Beginners to Get Better Results": `Article kind: tips_guide`, Vision 4 calls, `generate` 201 in 28.9 s (generation `316bf290-5947-4d83-8eef-ce4dedba96ea`), no `Listicle:` line. The form's default Pin count was used (4 Pins, not 2), so "Generate all images" made **4** AI Integrated calls in 41 s (`openai/gpt-image-2.5-flare`, 1024×1536 → 1000×1500 JPEG, 192–290 KB). Each image shows a tip: sanding with a sponge, dust and a mask ("25 Air Dry Clay Tips — Including advice for sanding dust"), brushing sealer on a painted bowl ("Seal a Clay Bowl Thoughtfully — One of 25 air dry clay tips"), scoring and slipping two parts ("A Stronger Clay Join — One of 25 practical clay tips", CTA "Discover the technique"), kneading ("25 Air Dry Clay Tips — Practical advice for better results"). The integrated text now says tips / advice / technique — never "ideas" (the earlier run had "25 ideas for better results").
* **project_listicle** — post 513 "12 Green Air-Dry Clay Ideas for Cute DIY Decor and Crafts": `Article kind: project_listicle`, alt texts used (0 Vision), `generate` 201 in 17.8 s, log `Listicle: {"pins":4,"numbered":2,"articleImages":2,"textTreatment":"ai-design"}` with **no treatment chosen** (generation `847562f0-4330-48b8-9cb6-89438d158806`). "Generate all images" (4 Pins, 36.9 s): the 2 numbered Pins went through `composer listicle_article_image ai-design model=openai/gpt-image-2.5-flare` (20.5 s / 22.5 s), the 2 others through AI Integrated. Review against the article's photos (read via the public REST API): "Layered Lime-Slice Magnet" and "Smiling Cactus in a Mini Pot" keep the same subject (same slice and leaf; same face, pot and plant), reframed to 2:3; badge "12", exact visual title, CTA ("Pin it now", "Save this Pin" — the Pins have a Destination URL); no OmniFlow overlay on top; text readable on a phone. The 2 AI Integrated Pins ("Meet the Tiny Clay Dinosaur", "A Green Clover Magnet") show their section's project.
* Calls: 8 image generations + 2 text calls + 4 Vision calls. Estimated cost ≈ $1.60 for the images (≈ $0.20 each, TASK-088 estimate) + text / Vision; billed amounts not read. The plan was 2 images per article; the form's default of 4 Pins doubled it.
* Not done by this test but seen in the server log between the two sessions: a `PATCH /api/pinterest/schedule` and 3 Pin edits on the earlier generation `dbcfdf79…` (made from the UI).

# Pinterest article kind — project ideas vs tips guides (TASK-FIX-089, 2026-11-01)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-article-kind.spec.ts tests/renderer/pinterest-composer-ui.spec.ts
npx playwright test --project=renderer tests/renderer/pinterest-*.spec.ts tests/renderer/wordpress-pins-coherence.spec.ts tests/renderer/niche-*.spec.ts tests/renderer/project-niche-clay-crafts.spec.ts tests/renderer/social-content-studio.spec.ts tests/renderer/ai-image-reference.spec.ts
npx tsc --noEmit && npx eslint <changed files> && npx next build && git diff --check
```

Offline (fake text model, fake Supabase, `generateImage` / `resolveImageModel` / `fetch` throw). Reproduction first: a 25-tip Clay article ("25 Air Dry Clay Tips for Beginners to Get Better Results", 25 numbered sections, one photo each) under the former code → number 25 detected and 2 of 3 Pins rejected `IMAGE_SUBJECT_MISMATCH` "no recognizable project". `pinterest-article-kind.spec.ts` (17): that article → `tips_guide` (number still detected); "12 Green Air-Dry Clay Ideas…", "15 Polymer Clay Craft Ideas", "10 Clay Magnet Projects", "Top 12 Crochet Blankets…" → `project_listicle`; "Why I Love Working With Clay" and "7 Reasons I Started Sculpting" (numbered, no project) → `generic_article`; tips words EN/FR/DE/ES (incl. German compounds) and project words; FR/DE/ES tips guides vs galleries; "Ideas With Tips" stays a gallery only with project sections; tip briefs (`focus: "tip"`, no contract, "Tip, action or technique represented", no "Pattern or project represented"); 25 faithful tip prompts → no issue, never "no recognizable project"; an invented vase on the crack tip → `IMAGE_SUBJECT_MISMATCH` (`expected: crack, join`, `detected: no recognizable tip or action`, `tip: true`) and the invented-element check still fires; `checkTipImage` FR/DE/ES actions and English heading words; stored brief round trip + tip image-brief header; project briefs identical with or without a kind; text prompt (tip vs project instruction). Route: tips, 3 Pins → 201 `articleKind: "tips_guide"`, one text call, "exact count: 25" kept, tip instruction in the prompt, no composer metadata (no `listicle_article_image`) even with `listicleTextTreatment: "ai-design"` and section photos, numbered titles kept, `link_url` / board / section unchanged, no UTM, no date, 0 image calls, one atomic insert; tips, 5 Pins → 201; an invented project on one tip → 422 on the tip, no `pins` write, generation failed, 0 image calls; the 12-ideas gallery → `project_listicle`, numbered Pins still `listicle_article_image`. `pinterest-composer-ui.spec.ts`: source-level checks of the badge, the hidden treatment group, AI Integrated default and the paid-image warning. Full Pinterest suite: **887 passed**.

Real AI test (2026-11-01, local `next dev` on port 3002 with the uncommitted TASK-FIX-089 code, real Supabase / R2, founder session in Chrome; authorized paid calls): `/pinterest/from-wordpress`, site clay.ciencia-y-tecnologia.com, post 559 "25 Air Dry Clay Tips for Beginners to Get Better Results" (25 numbered tips, 25 photos — read once beforehand via the public REST API, read-only: classified `tips_guide`, number 25 detected), selected from the post picker. Log `Article kind: {"kind":"tips_guide"}`; Vision 4 calls / 0 failure; `POST /api/pinterest/generate` **201 in 26.6 s**, one text call (`openai/gpt-6-luna`), no image-prompt or title repair, no `Listicle:` line (no `listicle_article_image`), no "no recognizable project" (generation `dbcfdf79-d5fd-4bb6-8673-f4ad92dc188d`). Images: `POST /api/pinterest/generate-images` 1 Pin in 22.5 s, then a second request that generated **3** Pins in parallel in 20.0 s → **4 image calls** (`openai/gpt-image-2.5-flare`, 1024×1536 → 1000×1500 JPEG, 186–300 KB) instead of the 2 planned. Review of the 4 images (downloaded read-only from R2): kneading a ball of clay by hand ("Air-Dry Clay Tips"); scored and slipped edges of two parts about to be joined ("Stronger Clay Joins"); a brush applying sealer to a painted bowl ("Sealing a Clay Bowl — Timing matters for the finish"); sanding a leaf-relief plaque with a sanding sponge, dust and a mask ("25 Clay Tips"). Each image shows a tip / action of the article, none is a gallery project; the bowl and plaque are supports of the action, not named by their sections. Integrated text readable; one subtitle says "25 ideas for better results" (AI-written text, not checked). No Pinterest publication, CSV, schedule or WordPress write. Estimated cost ≈ $0.80 for the 4 images (≈ $0.20 each, TASK-088 estimate) + 1 text call + 4 Vision calls; billed amounts not read. Images kept locally (scratchpad, not committed).

# Pinterest numbered Pins — text treatment / AI-generated design (TASK-088, 2026-10-31)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts tests/renderer/ai-image-reference.spec.ts tests/renderer/pinterest-composer-ui.spec.ts tests/renderer/pinterest-composer.spec.ts tests/renderer/pinterest-article-grounding.spec.ts tests/renderer/media-optimization.spec.ts
```

Offline (fake image model, fake `fetch`, fake Supabase / storage; no AI, no WordPress write). `pinterest-listicle.spec.ts` (+17): default `omniflow-overlay` (schema; overlay not stored, so Pins made before read the same; v1 always overlay); `POST /api/pinterest/generate` stores the chosen treatment on numbered Pins only, same visual titles, titles / descriptions / keywords / board unchanged, one text call; prompt carries subject, visual title, "15", language (English / Deutsch), niche, CTA only with a Destination URL, never the photo URL or the full Pin title; reference = the article photo re-encoded (JPEG, no EXIF, ≤ 1536 px); `generate-images` AI design → exactly one image call (`ai-integrated`, reference = the 1200×800 article photo), one GET of the photo, the model's flat 1024×1536 image stored 1000×1500 still flat (no panel / text added), `image_model` = the text model, contract `textTreatment: ai-design` + `aiRender { imageModel, aiTextUnverified: true }`, only `media_url` + `image_analysis` written, logs without prompt / base64 / photo URL / visual title; AI error → one call, no retry, no upload / insert / update, `failedPins` names the Pin and the reason; a non-2:3 answer refused; unreadable photo → no image call; the composer refuses to draw over an AI design; Photo only → flat photo stays flat (no panel), route: no image call, stored `photo-only`; display labels / image calls / unverified warning; old v1 / v2 contracts readable, malformed treatment / AI record refused; `describeImageFailures`. `ai-image-reference.spec.ts` (8, new): OpenRouter body adds only `input_references` (data URL) to `{ model, prompt, aspect_ratio: "2:3", quality: "high" }`; without a reference no catalog call and the exact former body; catalog cached; a model without references / with max 0 / without 2:3, or absent from the catalog → error before any POST; provider error never shows the key, prompt or reference. `pinterest-composer-ui.spec.ts` (+2): details "Designed by AI", "Text: …", warning (desktop + mobile, no overflow); generator source check (label, default, options, warning, sent only with an article). Updated: exact `readPinVisualFormat` shapes (+`textTreatment: null`, Hero / Materials & tools unchanged), the article-grounding safety check (the only reference is the AI-design one), the `optimizeImage` call count (+1 `pinterest-pin`).

Model check before coding (2026-10-31, OpenRouter image catalog, read-only GET): `AI_IMAGE_MODEL_TEXT` = `openai/gpt-image-2.5-flare` — input modalities text + image, output image, `input_references` 0–16, `aspect_ratio` includes 2:3, `quality` up to max; pricing input image $0.000008 / token, input text $0.000005 / token, output image $0.00003 / token.

Real test (2026-10-31, local `next dev` with the uncommitted TASK-088 code on the real Supabase / R2, founder session; authorized paid calls): `/pinterest/from-wordpress`, Clay Idea Lab, post 513 "12 Green Air-Dry Clay Ideas for Cute DIY Decor and Crafts", AI Integrated, AI recommends, 5 Pins, board "Air Dry Clay Projects", **AI-generated design** (warning shown). `POST /api/pinterest/generate` 201 in 29.8 s, one text call: 5 Pins, 3 numbered with `textTreatment: "ai-design"` (log `Listicle … textTreatment: "ai-design"`), no image call (generation `47c31917-269d-464b-b52b-bed4c0460c76`). "Generate image" on **2** numbered Pins only (1 "Smiling Cactus in a Mini Pot", 5 "Four-Leaf Clover Magnet" — both article photos 800×600 WebP): each 1 image call to `openai/gpt-image-2.5-flare` with the photo as reference, 20.3 s / 20.5 s model time (23–24 s per request), 1024×1536 → 1000×1500 JPEG (255 KB / 230 KB, no EXIF); cards show "Designed by AI", "Text: AI-generated design" and the unverified-text warning. Review: the subject of each source photo is kept and recognizable (same cactus face and terracotta pot, same leaf-veined clover with its gold heart, same scene extended to 2:3, nothing substituted — the clover keeps the source's three leaves); text exact and readable on mobile — "12" in a badge, "Smiling Cactus in a Mini Pot" / "Four-Leaf Clover Magnet", "Save this Pin"; text in the top third, photo dominant, no list or invented claim. Compared with the existing mushroom Pin (Classic AI Integrated, generated image): same editorial quality, but the AI design reuses the real article photo instead of a newly imagined object; compared with the overlay renders of the same ideas (v1), the subject is whole and the title is the idea, not the H1. Logs: no prompt, base64, key or photo URL. No Pinterest publication, CSV, schedule or WordPress write; the other 3 Pins kept no image. Estimated cost ≈ $0.20 per AI design (≈ 6 k output-image tokens at $0.00003 + reference / prompt input) → ≈ $0.40 for the test, plus one text call; actual billed amounts not read. Images kept for inspection (local, not committed): scratchpad `task-088-real/`.

---

# Pinterest numbered Pins — visual title and safe crop (TASK-087, 2026-10-31)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts tests/renderer/pinterest-composer.spec.ts
```

Offline (fake photos and AI answers; no AI, Vision, network or WordPress write). `pinterest-listicle.spec.ts` adds 21 cases. Visual title — a 12-idea article ("12 Green Air-Dry Clay Ideas for Cute DIY Decor and Crafts", the 7 production titles): 7 different titles, each its section's idea, never the H1, no 12, ≤ 42 characters; number in the badge, the full title not stored in the contract, read back from `pins.image_analysis`, label "Numbered list (article photo)"; without a section the specific title part ("Garden Caterpillar", "Smiling Cactus", "Leaf Dish to Frog", "Lime Slice Magnet") or the title without its number; list labels removed ("1.", "No. 3", "#4", "Idea 2:", "Idee 5 –"); a long source cut between words, no linking word at the end; DE / FR / ES / EN words kept; a taken title moves to the next candidate; an invented title or a number absent from the article rejected. Rendering — 800×600 photo with its subject at 85 % of the width: whole photo (1000×750), subject fully visible, panel ≤ 30 % and never over the photo, contrast ≥ 4.5:1; 4 variants of a reused photo: no corner crop, panel bottom / top, blur / plain backdrop, 4 different images, subject kept in each; a photo close to 2:3: centred cover crop, panel sides differ, subject visible; the longest visual title (42 characters) fits 2 lines, a longer text fails (no partial Pin); reference render (long H1, 800×600 photo, 3 numbered Pins → 3 × 1000×1500 JPEG, contact sheet `test-results/…/task-087-reference.png`); a v1 numbered Pin keeps its layout; Hero unchanged (no numbered layout, one image call). Routes — `POST /api/pinterest/generate` on a 12-idea article: 6 numbered Pins, 6 different visual titles, titles / descriptions / keywords / link / board / section unchanged, no `publish_date`, one AI call; `POST /api/pinterest/generate-images`: v2 Pin → no image model, one GET of the article photo, 1000×1500, only `media_url` + `image_analysis` written, OmniFlow tables only; a v1 Pin still regenerated with its stored contract. TASK-083 cases updated: the contract text is `{ displayTitle, number, cta }`; the reused-photo variants are panel bottom / top with another backdrop.

Preview on the real Clay photos (local, read-only GET of the 7 public article images, not committed): every subject whole (clover and frog included), panel 17–18 % of the height, 7 different visual titles.

Results (2026-10-31): TASK-087 cases 21/21; pinterest-listicle + pinterest-composer 187/187; full renderer suite 1562/1563 — the only failure is the pre-existing CRLF case `social-content-studio.spec.ts:829` (unchanged); TypeScript, ESLint, `next build` and `git diff --check` clean.

Real check (founder): generate the 12 Clay Pins again (AI Integrated, AI recommends), then "Generate image" on each numbered Pin only; expect 1000×1500, the idea's photo whole, a short title per idea, the number badge, the full titles unchanged.

---

# Pinterest near-duplicate title repair — candidates (TASK-FIX-086, 2026-10-31)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts -g "TASK-FIX-08[56]"
```

Offline (fake AI answers in sequence, no image, network or WordPress call). 24 new cases. Targets — one remaining duplicate (Pin 11 → Pin 1) gives one target naming Pin 1's title; 12 near-identical listicle titles give 11 targets, numbered ones keep 12. Prompt — EN / DE / FR / ES label, current and related title, accepted titles, angle, focus, real count, the word-overlap measure ("in any order", "fewer than half"), first 4 words, source title, 3 candidates, the candidates JSON shape; the generation prompt asks numbered titles not to copy the article title. Selection — Pin 1's words reordered refused by the validator; the first passing candidate kept (keeps 12, other Pins unchanged); contract-breaking candidates skipped, none left → refused with the reason; 4 / 0 candidates or candidates plus a title → invalid_schema; two repaired Pins: a candidate equal to the other's new title skipped. Route — Balanced and AI recommends, 12 Pins with one duplicate: 2 text calls, 201, one insert, 12 distinct titles, ≥ 6 with 12, description / keywords / image prompt / no image / section / link / board / board section kept, no `publish_date`, log `{pins:1, parsed:true, candidates:2, fallbacks:1, accepted:true, remainingIssues:0}`; no candidate passes (reordered words, 3 still too close, no 12, viral / best) → 422 `DUPLICATE_TITLE` Pin 11 → Pin 1, one repair, nothing saved, generation failed, no model text in the logs; Keyword flow EN / DE / FR / ES with candidates → 201. TASK-FIX-085 cases updated: the prompt reads "Write new titles in …"; a candidate inventing a number is now skipped (original `DUPLICATE_TITLE` 422).

Results (2026-10-31): TASK-FIX-085/086 cases 56/56; Pinterest suites (listicle, strategy, strategy-errors, generate-errors, generation-plan, regenerate-text) 230/230; full renderer suite 1541/1542 — the only failure is the pre-existing CRLF case `social-content-studio.spec.ts:829` (unrelated, unchanged); TypeScript, ESLint and `git diff --check` clean.

Production validation (2026-10-31, v3.1.3 / `0ae19e2`): "12 Green Air-Dry Clay Ideas for Cute DIY Decor and Crafts" (Clay Idea Lab, post 513), AI Integrated, AI recommends, 12 Pins, one click → 201 in 44 s, 12 Pins saved, 12 distinct titles, 7 containing 12 (Listicle / Article Promise), no `DUPLICATE_TITLE`, descriptions and keywords on every Pin, one request (`POST /api/pinterest/generate`), no image, no WordPress write. Request `cdg1::iad1::kvml6-1793459092407-953df5fd3cae`; the `Title repair` log line was not read. The previous run on v3.1.2 (`cdg1::iad1::vtd47-1793456438628-d9681e360414`) ended in 422 `DUPLICATE_TITLE` Pin 10 → Pin 1.

Images of the 7 numbered Pins (Generate image per Pin, same session): 7 × 1000×1500 JPEG, article photo + readable panel, no image-model call. Pins 1, 3, 5, 7, 9 show their idea; Pins 10 (clover) and 11 (lily-pad dish with frog) miss the subject — their 800×600 landscape photos, cover-cropped to 2:3 (attention crop, variant 0), keep only half their width. Panel text of Pins 5, 7, 9, 11 is the same shortened H1. Follow-up: TASK-087 (short visual title, safe crop); more varied numbered titles still open.

---

# Pinterest near-duplicate title repair (TASK-FIX-085, 2026-10-31)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts tests/renderer/pinterest-strategy-errors.spec.ts tests/renderer/pinterest-strategy.spec.ts tests/renderer/pinterest-generate-errors.spec.ts
```

Offline (fake AI answers in sequence, no image, network or WordPress call). `pinterest-listicle.spec.ts` adds 32 cases. Targets — 15 near-identical titles → the 14 later Pins are rewritten, the first kept, numbered Pins must keep 15; a batch with another failure gets no repair. Prompt — EN / DE / FR / ES language label, Pin index and angle, the real count rule, accepted titles only as constraints, every rule (4-word sequence, "N … Ideas for …", "Idea 1", "ultimate", 100 characters, exact JSON shape); no count → "never add a number". Answer contract — not JSON, extra field (per title or top level), title over 100 characters, wrong / repeated Pin, 15 removed, "Idea 2", "viral", "best", "ultimate" refused; a valid answer (fenced) accepted. Route — Balanced and AI recommends, 15 Pins with near-identical titles → exactly 2 text calls, 201, one insert, 15 distinct titles, 15 kept on every numbered Pin, angle / description / keywords / image prompt / section / link / board / board section kept, no `publish_date`, no image call, log `pins: 14, accepted: true`; Manual keeps its angle and is repaired; Keyword flow in German repaired with a German prompt; a repair that removes 15, invents a number (`UNSUPPORTED_NUMBER`), adds viral / best, is not JSON, has an extra field or stays near-identical → 422 `strategy_safeguard_failed`, one repair only, nothing saved, generation failed; a failed repair on 15 Pins → `issueCount` = body = log line = alert ("N problems found", items + "…and M more"), every issue `DUPLICATE_TITLE` with its Pin, no model text in the logs; a duplicate plus an invented number → no repair call.

Validation (2026-10-31): pinterest-listicle 100/100; full renderer **1517/1518** (the one failure is the pre-existing CRLF source-text case `social-content-studio.spec.ts:829`, unchanged); TypeScript OK, ESLint (touched files) OK, `next build` OK, `git diff --check` OK. Also fixed: a TypeScript error in `pinterest-generation-plan.spec.ts` introduced by TASK-FIX-084 (untyped `error`). No migration, no `.env` change, no real AI call, no WordPress call, no commit.

Real check (founder): rerun the 15-Pin generation that failed with `DUPLICATE_TITLE`; expect either the batch saved with 15 distinct titles (log `Title repair … accepted: true`) or a 422 listing the Pins still concerned.

---

# Pinterest numbered Pins — production fixes (TASK-FIX-084, 2026-10-31)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts tests/renderer/pinterest-generation-plan.spec.ts tests/renderer/pinterest-regenerate-text.spec.ts tests/renderer/pinterest-generate-errors.spec.ts tests/renderer/pinterest-ai-integrated.spec.ts tests/renderer/pinterest-strategy.spec.ts
```

Offline (no AI, network, WordPress write or storage). `pinterest-listicle.spec.ts` adds 25 cases: evidence — article without a number, 15 Pins requested, a title with "15" → 422 `strategy_safeguard_failed` `UNSUPPORTED_NUMBER` on Pin 3 `title`, no Pin saved (the prompt still numbers the plan "Pin 15 →", no longer evidence); a number the article gives still passes; titles with 15 on an 18-idea article refused. AI recommends — "15 ideas" with 3 / 7 / 15 Pins → ≥ 2 / 4 / 8 titles with 15, prompt "At least K of the N pins…", every Listicle / Article Promise title carries 15, one insert, no duplicate; numbered Pins anywhere and other angles free → saved; only 1 numbered of 3 (the production run) → 422 `LISTICLE_ANGLE_PLAN`, nothing saved; Manual → no numbered plan; Balanced → exact plan; no number → unchanged. integratedText — `subtitle` / `cta` outside it ignored; a disabled subtitle and cta written as null, "", "None" or a long text → dropped, saved with null; enabled `cta` null (`invalid_type`), "" (`too_small`), 61 characters (`too_big`) and `subtitle` 121 characters (`too_big`) → 422 `invalid_pin_plan`, `retryable`, one issue per Pin with the exact path (`pins.N.integratedText.cta`) and 1-based `pinIndex`, nothing saved, generation `failed`; an unknown key stays `unrecognized_keys`. Logs — the rejected-plan line has exactly `kind`, `step`, `model`, `role`, `responseLength`, `issues`, `issueCount` and none of the generated texts; invalid JSON does not log the `JSON.parse` message. Production bundle — the compiled chunks carry the numbered plan, `LIST_NUMBER_MISSING` and the AI-recommends instruction (skipped without `npx next build`). The two former `test.fail` cases are now normal passing tests. Updated: `pinterest-generation-plan.spec.ts` (diagnostics keys only kind / length / detail, no response text) and `pinterest-regenerate-text.spec.ts` (no model text in the diagnostics).

Validation (2026-10-31): pinterest-listicle 68/68 (bundle case included, after `npx next build`); full renderer **1485/1486** (the one failure is the pre-existing CRLF source-text case `social-content-studio.spec.ts:829`, unchanged); TypeScript OK, ESLint (touched files) OK, `next build` OK, `git diff --check` OK. Updated for the structured 422: `pinterest-generation-plan.spec.ts` (body now `retryable: true`, issues name `pins…` paths) and `social-content-studio.spec.ts:476` (parser called with options). No migration, no `.env` change, no real AI call, no WordPress call, no commit.

Real check (founder): the same "15 ideas" article, AI Integrated with the default "AI recommends", 15 Pins → ≥ 8 titles with 15 and no other count; one 3-Pin run with subtitle / CTA turned off → no `invalid_schema`. Vercel logs: no title or description text in `Pin plan rejected` lines.

---

# Pinterest number-aware titles + numbered Pins on article photos (TASK-083, 2026-10-31)

```txt
npx playwright test --project=renderer tests/renderer/pinterest-listicle.spec.ts tests/renderer/pinterest-composer.spec.ts tests/renderer/pinterest-generate-errors.spec.ts tests/renderer/pinterest-strategy.spec.ts tests/renderer/pinterest-strategy-errors.spec.ts
```

Offline (no AI, Vision, image model, network, WordPress write or real storage; article photos served by a fake `fetch`). `pinterest-listicle.spec.ts` (43): detection — H1 count in EN / DE / FR / ES ("15 …", "18 gemütliche…", "15 idées…", "15 ideas…", "Top 12…"); no number for years, measures ("5 mm"), durations ("20 minutos", "3 Days"), ordinals ("2nd", "1er"), positions ("Step 3", "Teil 2"), "10+", decimals and two counts; numbered list 1…N without gap → count when the H1 has none, not for a how-to title or a gap; subtitle count ("Cardigan: Size Guide, Steps & 6 Color Ideas") only when the list has that many items; no number → null; plan 1 / 3 / 4 / 5 / 7 / 10 Pins → 1 / 2 / 2 / 3 / 4 / 5 numbered, others Curiosity / Discovery / Problem → Solution, no repeat below 5; validation — faithful batches pass the listicle plan and every existing safeguard, `LIST_NUMBER_MISSING` (message), "3" instead of 15 refused (the invented-number check alone lets it through: "3" is a list label of the article), a count absent from the article refused by both checks, "best / viral / most popular" and "easy" refused unless the article says them, plan counts → `LISTICLE_ANGLE_PLAN`, duplicate titles still caught; prompt — exact angle order, the count, the forbidden promises; without a number the prompt is identical to the former one; images — section photo first, featured fallback, reused photo → next crop, foreign host / SVG / no photo → none; contract — number from the article, words from the Pin title, photo from the article, read back, label "Numbered list (article photo)", 0 image calls; long title shortened only while it keeps the number; invented number, text not from the title, CTA outside the fixed phrases, foreign photo rejected; rendering — contrast ≥ 4.5:1, EN / DE (ß, long compound) / FR / ES with and without CTA → 1000×1500 JPEG, 4 crop variants → 4 different images (panel bottom / top), the source buffer unchanged, a title that cannot fit throws; download — one GET with `redirect: "error"`, other hosts / IPs / localhost / `file:` never fetched, HTML / SVG / HTTP error / too-small image refused, featured fallback with warning, both unreadable → error; `POST /api/pinterest/generate` — 15 ideas / 3 Pins → 2 numbered, 18 ideas / 7 Pins → 4, 15 ideas / 5 Pins → 3, numbered Pins composed on article photos, the others Curiosity / Discovery / Problem → Solution without contract, `link_url` / board / section unchanged and no `publish_date` written; a numbered Pin without the number → 422 `LIST_NUMBER_MISSING`, no Pin, generation failed; article without a number → former prompt and balanced plan; Keyword flow (even with "15" in the keyword) unchanged; `POST /api/pinterest/generate-images` — no image-model call, one GET of the stored article photo, one 1000×1500 JPEG, `image_model` `omniflow-composer/article-image`, only `media_url` + `image_analysis` written, only `generations` / `pin_images` / `pins` written; section photo unreadable → featured image + warning; both unreadable → nothing uploaded or written, Pin unchanged; a stored URL outside the allowed hosts (169.254.169.254) is never fetched; Regenerate image → same photo, next crop, different image, same text and source. Updated: `pinterest-generate-errors.spec.ts` fixtures of post 2119 ("6 Festive Crochet Cat Patterns…") and post 1489 (three numbered ideas) now follow the numbered plan (their article photos are on another host than the test site, so their image paths are unchanged); `pinterest-composer.spec.ts` template list typed without the new format.

Validation (2026-10-31): targeted specs pinterest-listicle 43/43, pinterest-generate-errors + listicle 68/68; full renderer **1460/1461** (the one failure is the pre-existing CRLF source-text case `social-content-studio.spec.ts:829`, unchanged); TypeScript OK, ESLint (touched files) OK, `next build` OK, `git diff --check` OK. No migration, no `.env` change, no real AI call, no commit.

Controlled real test (pending founder approval — not run): one listicle article (e.g. a "15 … Ideas" post with section photos), 3 Pins then 7 Pins, Classic; check ≥ 2 / ≥ 4 titles with the exact number, the other angles, no "best / viral"; then "Generate images": numbered Pins show the article's own photos with the title and number readable on a phone, no image-model cost for them, Destination URL / board / section / dates unchanged; one "Regenerate image" → same photo, other crop. Cost: one text call (+ image calls for the non-numbered Pins only).

---

# Pinterest Regenerate text fix + bulk (TASK-082, 2026-10-29)

```txt
npx playwright test tests/renderer/pinterest-regenerate-text.spec.ts tests/renderer/pinterest-regenerate-text-ui.spec.ts --project=renderer --reporter=list
```

Offline (no AI call, no network, no image model). `pinterest-regenerate-text.spec.ts` (34): fixture shaped like the real rejected answer (`{"pins":[{"title":"The Color Choice Behind This 2026 Crochet Sweater Idea",…,"keywords":[…]}]}`) fails the generation schema with `pins.0.angle / keywords / board / image_prompt / visualFormat` (root cause) and passes the text-only schema; valid answer, keywords array, comma string, extra spaces, ```json fence accepted; missing title / description / keywords, empty or non-string keywords, too long title, unknown field, 0 or 2 Pins refused with the field named; invalid answer → 422 `invalid_pin_plan`, retryable, "The Pin was not modified.", **no write**, one AI call; success writes only title / description / keywords (image, link, board, section, date and the other Pin kept); content safeguards unchanged (the real answer, off-topic for the scarf fixture, is refused by `UNSUPPORTED_NUMBER`); prompt asks for the text-only structure, the generation prompt unchanged. Bulk runner: 3 Pins strictly sequential (max 1 in flight) with progress "1 of 3"…, a failure in the middle does not stop the others, retry of the failed Pin only, a `rate_limited` stops the batch (rest "not processed"), each call is the one-Pin route; the dialog only runs after Continue, sits in the selection bar, never references the image generator, link, section or date. `pinterest-regenerate-text-ui.spec.ts` (6): labeled button visible on every card with and without image at 1440 px and 390 px; bulk button disabled with no selection, "Regenerate text for 3 Pins" with 3; summary shows Regenerated / Failed / Not modified and the failed Pin's reason.

Pinterest renderer suite (2026-10-29): 614 passed, 1 failed — `social-content-studio.spec.ts` "actions: copies, edit…", which fails identically on the unmodified `HEAD` (pre-existing, unrelated: a source-text assertion on `article-pin-results.tsx`, not touched here).

**Manual check (founder, costs one text generation per Pin):** on `/pinterest/<id>`, click "Regenerate text" on one Pin → new text, same image / link / board / date. Select 3 Pins → "Regenerate text for 3 Pins" → confirm → progress "1 of 3" … → summary; "Try again" only reruns the failed ones.

# Pinterest Regenerate text (TASK-076, 2026-10-24)

```txt
npx playwright test tests/renderer/pinterest-regenerate-text.spec.ts --project=renderer --reporter=list
```

Offline, `tests/renderer/pinterest-regenerate-text.spec.ts` (19) — AI text call stubbed, Supabase in-memory fake recording every write, WordPress a fake `fetch`: keyword Pin → one AI call, one `pins` update with only title / description / keywords; image, `image_prompt`, `image_analysis`, link, board, section, date and the other Pin kept; niche Content Stream, Brand Profile, angle and sibling titles in the prompt, no link; OmniFlow article Pin → H1, article text and the stored section (`<pin_plan>`) in the prompt; existing WordPress post Pin → post re-read with GET only, its content in the prompt; AI URLs stripped from all three fields; refused with nothing written: other angle, invented number (an article number passes), color / material / project absent from the article (`UNGROUNDED_TEXT_ELEMENTS` on description / keywords / title), Home Decor furniture absent from the article, another source section, title too close to another Pin, prompt scaffolding echoed, provider error, invalid JSON; ownership 404 / 403 (Pin, project), deleted article → 409 `source_unavailable`, article of another project → `project_mismatch`; route source: 401, UUID, checks before the shared `pinterest/regenerate-pin` rate limit, no image / Vision / storage module, no UTM; UI source: button route, loading, ref double-click guard, error toast, placement after "Regenerate image" on the grid, in the Pin dialog and on article result cards, history → `/pinterest/[id]` → grid.

Validation (2026-10-24): TypeScript OK, ESLint (touched files) OK, focused 19/19, Pinterest + WordPress-to-Pinterest + safeguard specs 260/261, full renderer **1278/1279**, production build OK, `git diff --check` OK. The one failure (`social-content-studio.spec.ts` "actions: copies, edit…") is pre-existing and unrelated: it fails identically without this change — the working copy is checked out with CRLF line endings and the test looks for a `\n`-joined snippet.

**Manual check (founder, costs one text generation per click):** on `/pinterest/<id>` (keyword Pins) and on an article result page, click "Regenerate text" on a Pin with an image → new title / description / keywords, same image, link, board, section and date; double-click → one request; with a safeguard failure the toast explains it and the Pin is unchanged.

## TASK-076 follow-up — button not visible (2026-10-24)

Reported: no "Regenerate text" on `/pinterest/eb71c988-…`. Cause (code, not cache): on the grid the button was only the icon-only copy inside the image overlay — rendered only for Pins **with an image**, without visible text (accessible name only) and at `opacity-0` on desktop (`lg`) until hover. The dev server was `next dev` started at 17:01, after the TASK-076 files were written (Next 16 dev uses `.next/dev`, separate from `next build`), so no stale cache. Fix: a labeled "Regenerate text" button in the body of every card (overlay icon kept after "Regenerate image").

```txt
npx playwright test tests/renderer/pinterest-regenerate-text-ui.spec.ts --project=renderer --reporter=list
set PLAYWRIGHT_STORAGE_STATE=path	outhenticated-state.json
set PLAYWRIGHT_PIN_GENERATION_URL=/pinterest/{generation-id}
npx playwright test tests/playwright/pinterest-regenerate-text.spec.ts --project=chromium
```

`pinterest-regenerate-text-ui.spec.ts` (4, offline): the real `PinTable` is server-rendered with React (router + selection providers only; the test redirects Playwright's component-testing JSX runtime to React's) and loaded in Chromium — every card (keyword Pin with image, Pin without image / link / angle, article AI Integrated scheduled Pin) shows a visible, enabled "Regenerate text" button at 1440 px and 390 px; the overlay icon follows "Regenerate image". Without the fix, 2 of the 4 fail. Gated `tests/playwright/pinterest-regenerate-text.spec.ts` (skipped without a session): on the real page, grid button visible with its text → click → one `POST /api/pinterest/pins/<id>/regenerate-text` (intercepted, answered 422 by the test — no AI call, nothing written) and its error toast; the Pin dialog shows the same button and sends a second POST.

# Pinterest step briefs require the project (TASK-075, 2026-10-21)

```txt
npx playwright test tests/renderer/pinterest-article-grounding.spec.ts tests/renderer/pinterest-generate-errors.spec.ts --project=renderer --reporter=list
```

Offline: every brioche step brief carries "Required subject: … must explicitly mention cardigan and must show a cardigan", also in the brief appended to the image prompt; the real Pin 2 answer (gauge swatch alone) is refused, a swatch beside the crochet cardigan passes; clothing / outfit / garment / fashion piece are refused as "no recognizable project"; headed sections and Home Decor briefs get no such line; route: a step Pin showing only a swatch → 422 `IMAGE_SUBJECT_MISMATCH` (Pin 2, "Expected: cardigan…"), no Pin insert, generation `failed`.

Validation (2026-10-21): TypeScript OK, ESLint (touched files) OK, grounding + Clay + Home Decor + niche + generate/strategy error specs 142/142, Pinterest + WordPress + social + niche renderer specs 992/992, production build OK, `git diff --check` OK. One controlled real AI call before the fix (7 Pins, post 1957, nothing saved): only Pin 2 refused, swatch-only image prompt.

# Pinterest generate errors (TASK-074, 2026-10-21)

```txt
npx playwright test tests/renderer/pinterest-generate-errors.spec.ts --project=renderer --reporter=list
```

Offline route tests (Supabase, AI engine, rate limit, boards and the WordPress read replaced; `fetch` blocked): `AbortError` / `TimeoutError` → 504 `ai_timeout`, generation `failed`, no Pin insert; article-grounded call gets `timeoutMs` 120000, keyword call none; safeguard failure → 422, nothing saved; non-JSON answer → 422 `invalid_pin_plan`; provider 503 → unchanged 500 `generation_failed`; refused Pin insert → 500 `server_error`, generation `failed`, never `completed`; a retry after a timeout saves its Pins once on its own generation; `maxDuration = 180`. Against the previous route the 5 timeout cases fail (500), the 4 others pass.

Validation (2026-10-21): TypeScript OK, ESLint (touched files) OK, focused 9/9, Pinterest + WordPress + social + niche renderer specs 987/987, production build OK, `git diff --check` OK. One controlled real AI call (7 Pins, post 1957, same prompt as the route, nothing saved): 19.9 s with the local FAST model.

# Pinterest step sections expect the article project (TASK-073, 2026-10-21)

```txt
npx playwright test tests/renderer/pinterest-article-grounding.spec.ts --project=renderer --reporter=list
```

Offline, on the heading structure of the real brioche cardigan article: the H1's first object is the main project (cardigan / sweater / scarf; a later "tote bag" never wins; none → null); 7 Pins → steps 1, 2, 3, 5, 6, 8, 9, each brief "cardigan of this article — step: …"; a neutral crochet cardigan prompt passes every step; an article color (forest green) passes, an absent one (purple) is refused; a bag alone is refused with "Expected: cardigan. Detected: bag. Missing: cardigan."; an image without the project is still refused; a cardigan with a tote the article never mentions passes the subject check but is still flagged as an invented element; a title without a project keeps the former step-word check; Home Decor briefs unchanged; Clay keeps the project check — headed sections unchanged, step sections expect the H1 project (vase).

Validation (2026-10-21, tests hardened the same day): TypeScript OK, ESLint (touched files) OK, focused 46/46, Home Decor + Clay + niche specs 63/63, Pinterest + WordPress + social + niche renderer specs 978/978, production build OK, `git diff --check` OK. Real article re-checked offline (public GET only): 7 sections expect `cardigan`. No AI call.

# Pinterest coatigan = cardigan (TASK-072, 2026-10-20)

```txt
npx playwright test tests/renderer/pinterest-article-grounding.spec.ts --project=renderer --reporter=list
```

Offline: `coatigan(s)` → `cardigan` (never a separate object); a coatigan image prompt, with or without a tote bag, passes a cardigan section; a cardigan section without a recognized cardigan is still refused (expected cardigan, detected bag); other objects unchanged.

Validation (2026-10-20): TypeScript OK, ESLint (touched files) OK, focused 34/34, Pinterest suite + niche specs 415/415, production build OK, `git diff --check` OK. No AI call.

# Pinterest Destination URL (TASK-071, 2026-10-19)

```txt
npx playwright test tests/renderer/pinterest-destination-url.spec.ts tests/renderer/pinterest-utm.spec.ts tests/renderer/pinterest-wordpress-post-source.spec.ts tests/renderer/social-content-studio.spec.ts --project=renderer --reporter=list
```

Offline (in-memory Supabase and WordPress fakes, no AI). `pinterest-destination-url.spec.ts` (21): valid manual URL kept as typed; invalid URLs (no scheme, relative, `ftp:`, `javascript:`, spaces, credentials) refused with the message; blank = no link; accepted with every source while Research URLs stay refused with an article; typed URL wins over the permalink; route writes `link_url: destination.linkUrl` and the prompt call carries no destination; PATCH `{ linkUrl }` sets / changes / removes and writes only `link_url`; another user's Pin → 403, nothing written; link and text edits never mixed; PATCH route and `updatePinLink` without AI; bulk dialog and per-Pin editor wired through PATCH; existing post with permalink (GET only, no write, not in the prompt); no permalink / draft / foreign host / invalid link → no URL + warning; WordPress 403 / 500 / network error → `WordPressReadError`, nothing written; OmniFlow article unchanged; WordPress never written; UTM: clean saved URL → `pin-01` / `pin-02` in the CSV only, no duplicates, parameters and fragment kept, UTM builder never imported by the save paths. Six older specs updated to the new rule (`pinterest-ai-integrated`, `pinterest-article-grounding`, `pinterest-custom-pin-count`, `pinterest-wordpress-post-source`, `social-content-studio` ×3).

Manual check (no paid call needed beyond one normal generation): generate with a Destination URL → every Pin of `/pinterest/[id]` shows it in its detail; select 2 Pins → "Add destination URL" → both changed, the others not; "Edit destination URL" → Remove URL → "No destination URL"; export CSV with UTM → `?utm_source=pinterest&utm_medium=organic&utm_content=pin-01`, the Pin detail still shows the clean URL; from an existing published post → summary shows its permalink and the Pins get it; from a draft → amber notice, Pins without link, warning toast; the WordPress post is unchanged.

Validation (2026-10-19): TypeScript OK, ESLint (touched files) OK, focused 21/21, full renderer 1229/1229, production build OK, `git diff --check` OK.

---

# Pinterest CSV UTM tracking (TASK-070, 2026-10-19)

```txt
npx playwright test tests/renderer/pinterest-utm.spec.ts tests/renderer/pinterest-csv.spec.ts --project=renderer --reporter=list
```

Offline (no network, no Supabase, no AI). `pinterest-utm.spec.ts` (15): exact three parameters; `pin-01` / `pin-02` / `pin-03` in CSV order and deterministic; no link → empty cell (row number still counted); option off / omitted → URL unchanged; other parameters kept with their encoding (`utm_campaign` / `utm_term` included); old OmniFlow UTM replaced, never duplicated; `#fragment` kept; non-ASCII encoded by `URL`, comma-containing link quoted in the CSV; relative / invalid / `mailto:` left as is; the Pin object is not mutated; no-link CSV identical to the previous output; UTM module and CSV builder import no AI / network / database; both export entry points pass `{ utmTracking }` with `useState(true)`; only `lib/csv/pinterest.ts` imports the UTM builder.

Manual check: export a generation with a linked Pin, open the CSV — Link ends with `?utm_source=pinterest&utm_medium=organic&utm_content=pin-01`; uncheck "Add UTM tracking", export again — Link is the stored URL; reopen the Pin — its link is unchanged.

Validation (2026-10-19): TypeScript OK, ESLint (touched files) OK, focused 21/21, full renderer 1208/1208, production build OK, `git diff --check` OK.

---

# Legal pages (TASK-069, 2026-10-18)

```bash
npx playwright test tests/renderer/legal-pages.spec.ts --project=renderer --reporter=list
```

Offline (7 tests): every footer route has content and an `app/(legal)/<slug>/page.tsx`; `isLegalPath` makes only those paths public; inline links point to existing legal pages; the Privacy Policy names the real processors and the five Facebook permissions; the Data Deletion page has the steps Meta requires; the Cookie Policy matches the cookie and localStorage names in the code; the GDPR page covers Art. 7, 15–18, 20, 21.

Manual: signed out, open `/privacy`, `/terms`, `/gdpr`, `/cookies`, `/data-deletion`, `/legal-notice` (no redirect to `/login`); the footer shows on `/login` and `/register`; signed in, the same pages open (no redirect to `/dashboard`) and the sidebar footer lists them.

# Facebook Pages (TASK-068, 2026-10-15)

```bash
npx playwright test tests/renderer/facebook-content.spec.ts --project=renderer --reporter=list
npx playwright test tests/renderer/social-content-studio.spec.ts tests/renderer/social-content-history.spec.ts tests/renderer/medium-summary.spec.ts tests/renderer/medium-sources.spec.ts --project=renderer --reporter=list
npx playwright test tests/playwright/facebook.spec.ts tests/playwright/wordpress-social-content.spec.ts --project=chromium   # needs PLAYWRIGHT_STORAGE_STATE (+ PLAYWRIGHT_WP_ARTICLE_ID, PLAYWRIGHT_PROJECT_ID, PLAYWRIGHT_FACEBOOK_CONTENT_ID)
```

Offline, `tests/renderer/facebook-content.spec.ts` (31) — Supabase (fake client), WordPress (fake fetch, GET only) and the Meta Graph API (fake fetch behind the real `MetaGraphClient`, 50 ms timeout) are all simulated; no AI call, no Meta call:

* Generation: (1) OmniFlow article — `WordPressArticleContext`, exact permalink, article image, default First comment, WordPress GETs only; (2) existing WordPress post — source ref, permalink, Content Stream through the mapped category; (3-5) prompt with the article sections, `<niche_context>` (niche, Content Stream), Brand Profile, no URL anywhere; (6) German article → "Write in German", an English post refused; (7) invented number refused, corrective retry with the feedback, `invalid_post` after two failures; (8/11) URLs and domains written by the model removed (scheme, `www.`, bare domains, any `host.tld/path`), only the permalink kept; no permalink → only No link, warnings; (12) saved row (platform, sources, language, post, CTA, comment text, link placement, Content Stream, image, `cta_url`); (13-14) another user → 403.
* Link placement: (9-10) First comment → no URL in the post, comment = lead-in + exact permalink; Main post → permalink at the end, no comment; No link → nothing; (11) edits refuse any URL / domain in every field, unknown placement refused; (15) publish needs `connectionId` + `confirm: true`; Page id must be digits.
* Meta client: token never in a URL (Bearer header, `appsecret_proof` = HMAC of the token), OAuth secret / tokens in the POST body; error mapping (190 → expired, 10 / 200 → permission, 100/33 → Page unavailable, 4 → rate limit, 506 → duplicate), Meta message never kept, `fbtrace_id` kept; (21) timeout → `timeout` + ambiguous; (22) OAuth answer without token → `oauth_failed`.
* Publication: (17-18) photo post, id saved before the comment request, comment with lead-in + permalink, only `graph.facebook.com` called (26: no WordPress write); text post without image; (19-20) comment refused → `partial`, publish again refused, Retry comment calls `/comments` only; post refused → `failed`, no comment, Retry posts once (one row); (21) timeout → `unknown`, Retry adopts the post found on the Page by exact text (no second `/photos`), or posts once when the Page does not have it; (23-24) expired token / deleted Page → `failed`, clear message, one call; concurrent click while a fresh lock exists → `in_progress`, no call; (16) the Page token and App Secret never appear in any log line (errors and timeouts included); (14) every publication store query filters on the caller.
* Tokens / OAuth: `SOCIAL_TOKEN_ENCRYPTION_KEY` only (missing key throws, a WordPress ciphertext cannot be opened); encrypted state and pending cookies bound to user + project, expiring after 10 min, tampered → null; constant-time state compare; exact minimal scope list, `business_management` only on request, no profile / group scope; config without secret → null.
* Schema / routes / UI (source checks): token column absent from the `authenticated` grant, REVOKE ALL, UNIQUE constraints, Content Stream RLS check, link needs URL; routes check ownership + same project, separate publish limit (no trial cap), generation limit = Medium; no JSON response body mentions a token; Page must have `CREATE_CONTENT`; Facebook available, Instagram / Reels / TikTok Coming soon, sidebar entry, Studio panel; client components import no server module and never call Meta.

Updated: `social-content-studio.spec.ts` (platform statuses), `social-content-history.spec.ts` (active platforms, sidebar), `tests/playwright/wordpress-social-content.spec.ts` (Facebook enabled, 3 Coming soon). Browser spec `tests/playwright/facebook.spec.ts` (7, every API mocked): Facebook page and sidebar; Page picker (lists, read-only Page disabled, select body); Studio generation (one request, link to the review page); First comment on/off preview without URL; publish success through the confirmation dialog; partial publication → only Retry comment, which calls `/retry-comment` only.

Results 2026-10-15: 31/31; Social Content Studio + Medium specs 148/148 (with the new spec); full renderer **1186/1186**; TypeScript, ESLint (excluding the untracked `.claude/` and `.opencode/`), `next build` and `git diff --check` pass. Browser specs **skipped** (no authenticated session locally). No AI call, no Meta call.

**Real test (founder approval required — one text generation, one post on a test Page):** prerequisites: migrations 045 + 046 applied; Meta app (Business, Facebook Login) with the redirect URI `<app URL>/api/social/connections/facebook/oauth/callback`; `META_APP_ID`, `META_APP_SECRET`, `SOCIAL_TOKEN_ENCRYPTION_KEY` set; a **test** Facebook Page you manage (your account has a role on the Meta app).

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | `/facebook` → Connect a Facebook Page (test project) → accept the five permissions | Page picker lists your Pages; Select → "Connected", Page name + ID; no token visible in the URL, the page or the network responses | ☐ |
| 2 | Verify | "connected and reachable" toast | ☐ |
| 3 | Studio of a **published** article → Generate Facebook post | Post in the article language, nothing invented, Link: First comment, article image | ☐ |
| 4 | Open it → edit the text, try to add a URL → Save | URL refused with a clear message; a plain edit is saved | ☐ |
| 5 | Publish to Facebook → Publish now | Photo post on the Page without link; first comment by the Page = lead-in + exact permalink; status "Published + comment"; "View on Facebook" opens it | ☐ |
| 6 | Click Publish / Retry again | No button to publish again; no second post on the Page | ☐ |
| 7 | Second post with Main post / No link | Link at the end of the post / no link anywhere, no comment | ☐ |
| 8 | Disconnect Page | Row back to "No Facebook Page connected"; published posts still on Facebook | ☐ |
| 9 | Check the WordPress article | Unchanged | ☐ |

Record the date, the Page id and the results here and in TASKS.md (TASK-068). Delete the test posts on Facebook afterwards if wanted.

---

# TASK-061 — Real WordPress validation on R2 + production R2 activation (planned 2026-10-11)

Manual, founder-run, in this order. Costs one WordPress article generation (featured + internal images); everything else makes no AI call. Prerequisites: local `MEDIA_STORAGE_PROVIDER=r2` + the six `R2_*` variables; migrations 042 / 043 applied (verified 2026-10-11); a connected **test** WordPress site (≥ 5.8) with Media Library access. Background: Pinterest already runs on R2 locally (25 optimized Pins under `images/pinterest/`, 1000×1500 JPEG ≈ 280-330 KB, read-only check 2026-10-11); `images/wordpress/` is still empty.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Generate an article (Keyword method, with internal images) with R2 enabled | Generation completes; article page shows every image | ☐ |
| 2 | Check the files under `images/wordpress/` in bucket `omniflow-media` | `images/wordpress/<user>/<generation>/FEATURED.webp` (+ `IMAGE_N.webp`); each URL `https://media.n8nflow.org/images/wordpress/...` answers 200 with `Content-Type: image/webp`, longest side ≤ 1600 px; stored URLs start with `https://media.n8nflow.org/` | ☐ |
| 3 | Save as Draft on WordPress; note the Media Library count | One post, `wp_post_id` saved; media named `<slug>-featured.webp` / `<slug>-<n>.webp`; `wordpress_media_assets` rows keyed `storage:omniflow-media/images/wordpress/...` | ☐ |
| 4 | Publish / save the same article again | Same `wp_post_id` updated; Media Library count unchanged — **no new media** (logs: `media_featured … result=reused`) | ☐ |
| 5 | Start a publish, interrupt it (close the tab / cut the network), then publish again | "Publication status is uncertain…" or the final status; the retry updates the **same** post; no duplicate post, no duplicate media | ☐ |
| 6 | Two simultaneous publishes (two tabs, Publish within a few seconds) | One runs, the other gets `409 publish_in_progress` ("wait and refresh"); one post, no duplicate media | ☐ |
| 7 | Check WordPress | Exactly one post for the article (by slug), content / date updated, featured image set, no duplicate attachments | ☐ |
| 8 | Vercel: add `R2_ENDPOINT`, `R2_BUCKET`, `R2_PUBLIC_URL`, `R2_REGION`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (Production, server-side), flag still `supabase`; redeploy | App unchanged (Supabase URLs); no `NEXT_PUBLIC_` R2 variable | ☐ |
| 9 | Only if 1-7 passed: set `MEDIA_STORAGE_PROVIDER=r2` on Vercel, redeploy, generate one Pin | Pin URL starts with `https://media.n8nflow.org/images/pinterest/`, thumbnail displays; old Supabase images still display | ☐ |

Failure handling: WebP refused or not displayed by the WordPress host → switch the `wordpress-article` profile to its JPEG fallback (`lib/media/media-profiles.ts`, separate small fix) and redo steps 1-4. Duplicate post or media → stop, keep the flag on `supabase` in production, open a fix task with the publish logs (`[wordpress publish]` lines, no secrets). Rollback after step 9: flag back to `supabase` + redeploy (R2 URLs already stored keep working, nothing is migrated).

Record the date, the article / post ids and each step's result in this table and in TASKS.md (TASK-061).

---

# TASK-105 — Image model choice (2026-12-07)

Offline (no network, keys are placeholders, fetch / Supabase / rate limit / storage simulated):

```bash
npx playwright test tests/renderer/image-model-choice.spec.ts --project=renderer --reporter=list
```

46 tests: shipped catalog valid; 16 invalid catalogs refused (duplicate id, reserved `default`, unknown provider, forbidden key variable, URL or key field, no 2:3, resolution / quality not allowed, undated price, non-https source, negative price, bad model id, schema version, `to_confirm` price without its note or with a figure); **Seedream "Variable / to be confirmed"**: estimate kind `to_confirm`, no `$` figure in any label, recorded estimate NULL with `estimateKind: "to_confirm"`; **real cost**: absent / null / string / negative / NaN `usage.cost` → NULL (never 0, never the estimate), stated 0 → 0, a Pin with several calls → NULL unless every call stated one, a failed call → no estimate and no cost; a flux image without `usage.cost` keeps estimate 0.048 and cost NULL; unknown / disabled / key missing / broken catalog → coded refusal while `default` keeps working; public metadata without key, key name or endpoint; estimates (per image × calls + references, token → variable, unknown, 0 calls) and labels never "free" or fixed for variable prices; Pin requirements (AI-generated design needs a reference); wrapper: catalog model → OpenRouter body `{ model, prompt, aspect_ratio: "2:3", resolution: "1K" }` with `usage.cost` traced, default payloads byte-identical to before, explicit flare keeps `size`, reference checked live before the paid call, incompatible model / reference refused with **zero** requests, provider 502 → one POST, no reroute, no key in logs; route: batch recorded per image (model, provider, choice, params, estimate 0.048, real cost 0.048), default recorded with variable estimate and null cost, unknown model / missing key / client price, URL or key → 400 **before the rate limit and with zero provider requests**, retry keeps the first model (another → 409 `image_model_locked`), selection may change model while earlier images keep their record, pre-055 generation retries with default, **double click: two concurrent server requests that both read the generation as `none` before either claims it → two claim attempts, one 200 + one 409 `conflict`, a single paid call** (the atomic conditional UPDATE decides, not the button; removing its condition makes the test fail), same for a single-Pin regeneration sent twice with two different models (one call, the recorded model is the one called), token model → null estimate, provider failure stores nothing; UI (source level): selector before the button, selector change and Cancel call nothing, one request per click, single-Pin regenerate goes through the dialog, client components never import the server catalog.

Catalog 2026-12-07.1 (+4 tests, 50 in total): 10 models without duplicate provider id; prices and reference limits of FLUX 3.1 (high_1k $0.015), Recraft V2 ($0.022, 0 reference), MAI-Image-2.7 Flash (token: variable), Qwen Image 2.1 Turbo ($0.0184) / Pro ($0.046); each added model reaches OpenRouter with its own id and only its published parameters (FLUX 3.1 `resolution 1K` + `quality high`; Recraft and MAI `aspect_ratio` only; Qwen `resolution 1K`); Recraft with a reference → refused with zero requests and disabled with the reason for AI-design Pins; a batch with Qwen Image 2.1 Pro → that model called and recorded (estimate 0.046, real cost NULL when not stated); selector layout markers (source level).

Visual check of the selector (2026-12-07, real local UI, founder signed in by hand in a Playwright-driven Chromium, generation `65df3026-…`, one Pin selected — local state only, no generation clicked): 1440 px field 288 px, menu 416 px wide starting at the field, inside the viewport; 768 px same; 375 px field 311 px (full row, the actions wrap below), menu 365 px (x 5 → 370), inside the viewport; page and menu horizontal overflow 0 at every width; 11 options, none clipped, no label overlapping the check; long provider · price labels wrap on two lines. Keyboard: Enter opened the menu and Escape closed it; the screenshots show "Default (current routing)" still selected afterwards (the script's own text comparison of the trigger reported a mismatch, so this point rests on the screenshots).

Output size policy (follow-up 3, +12 tests, **62** in this file; +4 in `pinterest-listicle.spec.ts`, +3 in `pinterest-composer.spec.ts`; all offline, image sizes simulated): target / requested sizes equal the `pinterest-pin` profile and `IMAGE_CONFIG.size`; `storedPinSize()` matches the **real optimizer** for 832×1248 (kept), 1000×1500 (kept), 1024×1536 and 2048×3072 (→ 1000×1500), 1004×1496 (→ 1000×1496), 996×1504 (→ 996×1500); 1024×1024, 1536×1024, 900×1500 refused; an enlarged or wrongly reduced file is caught after processing; Pin kinds (classic, AI Integrated, AI-generated design, numbered Pin on its article photo, Hero, Step-by-step); announcement per model and mode (FLUX 3 → "Expected 832×1248 … never enlarged" in every model-image mode; tiers without observation → "not guaranteed"; GPT entries and Default → 1000×1500 except AI Integrated calls; layouts → 1000×1500; article photo → nothing); mixed-batch confirmation lines; FLUX estimate unchanged ($0.048). Route, FLUX 3 on a photo Pin: provider returns 832×1248 / 1000×1500 / 2048×3072 → stored 832×1248 / 1000×1500 / 1000×1500, `dimensions` = `{ target, output: "model-image", received, stored, targetMet }`, request `aspect_ratio 2:3 + resolution 1K` without `size`, **announced size = stored size**; 1024×1024 → one paid call, nothing stored, log "1 paid image call succeeded (received 1024x1024; provider cost $0.0480); nothing stored, not retried automatically"; Default → 1024×1536 received, 1000×1500 stored. AI-generated design: 832×1248 now **stored** (was refused), 1000×1500 and 2048×3072 → 1000×1500, wrong ratio logged after one call. Step-by-step layout with 832×1248, 2048×3072 or square photos → always one 1000×1500 file, every received size recorded (`output: "omniflow-layout"`).

Full non-regression: `npx playwright test --project=renderer` (Pinterest, Facebook image variants, WordPress, quotas, optimization). Before TASK-105: 1887 passed; with TASK-105 (2026-12-07 follow-up): **1933 passed**; after follow-up 3, run alone (no ESLint or browser in parallel): **1956 passed, 0 failed** in 2.1 min. Under parallel load the timing test `pinterest-local-contrast.spec.ts` "records the local-analysis rendering overhead" can exceed its 4× ratio (4.25× seen with a browser check running; 3.10× in the clean run) — unrelated to TASK-105.

ESLint scope: `npx eslint . --ignore-pattern ".claude/**"` — clean (all project code, tracked and new TASK-105 files). A bare `npx eslint .` also lints the founder's untracked `.claude/hooks/graphify-reminder.js` and reports 2 `no-require-imports` errors there: out of scope, not modified.

## TASK-105 real validation (founder approval required — paid calls)

Status (2026-12-07): **FLUX 3 Image: two paid calls made on purpose by the founder** (local server, production Supabase + R2, AI-generated design Pin `e0554e80-…`): image obtained and OpenRouter activity confirmed by the founder, **0.048 USD each, 0.096 USD total**; the dev server log shows call 1 (AI-design Pin `e0554e80-…`) refused at **832×1248** and call 2 (Pin `1d042662-…`) **stored at 832×1248** instead of 1000×1500 — both billed; the size handling is now one policy (TASKS.md TASK-105 follow-up 3: smaller 2:3 images stored at their own size and announced before the call); database metadata **verified by the founder** with the read-only SQL below (2026-12-07): Pin `1d042662-6e74-4531-82da-fd25fd001f2f` version 2 active and Pin media, `black-forest-labs/flux-3-image` / `openrouter` / choice `flux-3-image`, 1 call, estimate 0.0480 USD, real cost 0.048000 USD, previous version kept inactive; Pin `e0554e80-7562-4e27-ab27-0e88325730e9` only its initial version (nothing created by the refused call); `dimensions` NULL as expected (calls before the correction). **Not validated in real yet:** the `dimensions` record and sizes after the correction, and every other model. Migration 055 is applied (founder); never replay it.

Preconditions: `OPENROUTER_IMAGE_API_KEY` set; a **test** generation with at least one **Classic or Photo only** Pin (one paid call per Pin — avoid Step-by-step Pins: 1 + panels calls, and AI-generated design Pins unless the step is about references).

**Three different things — do not mix them up:**

* **Catalog entry chosen** — what the selector sends, recorded in `pin_images.image_model_choice` (`flux-3-image`, `gpt-image-2.6-flare`, …).
* **Model really called** — recorded in `pin_images.image_model` (provider model id) and `image_generation_params.calls[].model`, to compare with the OpenRouter activity page.
* **"Default (current routing)"** — no catalog entry: `image_model_choice = 'default'`; the server routing of Rule #11 picks flare (no text: `size 1024x1536`) or sunburst (text / AI design: `aspect_ratio 2:3, quality high`) with the payloads of before TASK-105. **Testing Default does not validate an explicit Flare or Sunburst choice** (catalog path, catalog parameters, `catalogVersion` recorded), and testing explicit Flare does not validate Default: each needs its own image.

**Step 1 — one image only, then stop.** One image with **one extra model: FLUX 3 Image** (fixed catalog price, so estimate vs real cost is a clean comparison). Single Pin "Regenerate image" → choose FLUX 3 Image → check the summary (model, 1 image, 2:3, 1 quota unit, `~$0.048 (estimate)`) → Cancel once (no request in the Network tab, nothing on OpenRouter) → reopen → Continue (double click: one request). Expected: `image_model_choice = 'flux-3-image'`, `image_model = 'black-forest-labs/flux-3-image'`, `image_provider = 'openrouter'`, params `aspectRatio 2:3, resolution 1K`, `image_cost_estimate_usd = 0.048`, `image_cost_usd` = OpenRouter `usage.cost` or NULL (never 0 by default). Stored image 1000×1500 JPEG, previous version kept. **Wait for the founder's validation before step 2.**

**Step 2 — after the founder's go, one image per remaining entry:**

| # | Selector (catalog entry) | Model really called (`image_model`) | Expected record |
| --- | --- | --- | --- |
| 2 | Nano Banana 2.1 | `google/gemini-nano-banana-2.1` | estimate NULL, `estimateKind: "variable"`; real cost from `usage.cost` |
| 3 | Seedream 5.5 | `bytedance-seed/seedream-5-5` | estimate NULL, `estimateKind: "to_confirm"`; note the real cost here (0.02 or 0.035 hints at the tier, but the catalog switches to `per_image` only from an official source) |
| 4 | GPT Image 2.6 Flare (explicit) | `openai/gpt-image-2.6-flare` | `image_model_choice = 'gpt-image-2.6-flare'`, `catalogVersion` present, `size 1024x1536` on a photo Pin; estimate NULL (`variable`) |
| 5 | GPT Image 2.6 Sunburst (explicit) | `openai/gpt-image-2.6-sunburst` | `image_model_choice = 'gpt-image-2.6-sunburst'`; on a photo Pin the catalog request is `size`; quality `high` only for text / AI design formats |
| 6 | FLUX 3.1 Image | `black-forest-labs/flux-3-1-image` | estimate 0.015 (`high_1k`), params `2:3, 1K, quality high` |
| 7 | Recraft V2 (photo Pin only — no reference) | `recraft/recraft-v2` | estimate 0.022; disabled for an AI-generated design Pin |
| 8 | MAI-Image-2.7 Flash | `microsoft/mai-image-2.7-flash` | estimate NULL (`variable`) |
| 9 | Qwen Image 2.1 Turbo | `qwen/qwen-image-2.1-turbo` | estimate 0.0184 |
| 10 | Qwen Image 2.1 Pro | `qwen/qwen-image-2.1-pro` | estimate 0.046 |
| 11 | Default (current routing) | `openai/gpt-image-2.6-flare` on a photo Pin (sunburst on a text Pin) | `image_model_choice = 'default'`, no `catalogVersion`, payload identical to before TASK-105 |

Founder FLUX 3 test (generation `65df3026-63c8-4308-bc5f-8efb21f680fb`, Pins `1d042662-…` stored and `e0554e80-…` refused) — read-only check of the metadata already stored, in the Supabase SQL editor (no write, no grant or policy change; the transaction is read-only and rolled back):

```sql
begin transaction read only;

select id, image_status, image_model_choice
from generations
where id = '65df3026-63c8-4308-bc5f-8efb21f680fb';

select pi.pin_id, pi.version, pi.is_active, pi.created_at,
       pi.image_model, pi.image_provider, pi.image_model_choice,
       pi.image_cost_estimate_usd, pi.image_cost_usd,
       pi.image_generation_params ->> 'catalogVersion' as catalog_version,
       pi.image_generation_params ->> 'estimateKind'   as estimate_kind,
       pi.image_generation_params ->> 'imageCalls'     as image_calls,
       pi.image_generation_params -> 'calls'           as calls,
       pi.image_generation_params -> 'dimensions'      as dimensions,
       pi.url = p.media_url                             as is_pin_media
from pin_images pi
join pins p on p.id = pi.pin_id
where p.generation_id = '65df3026-63c8-4308-bc5f-8efb21f680fb'
  and (p.id::text like '1d042662-%' or p.id::text like 'e0554e80-%')
order by pi.pin_id, pi.version;

rollback;
```

Expected: `generations.image_model_choice = flux-3-image`; for `1d042662-…`, the newest version active, `image_model = black-forest-labs/flux-3-image`, `image_provider = openrouter`, `image_model_choice = flux-3-image`, `image_cost_estimate_usd = 0.0480`, `image_cost_usd = 0.048` (or NULL if OpenRouter stated no cost — never the estimate), `catalog_version` = the catalog live at the call (`2026-12-07` or `2026-12-07.1`, before `.2`), `calls[0].params` = 2:3 + `1K` (no pixel size); `dimensions` **NULL** (written only since follow-up 3, after this call — the 832×1248 size is known from the server log only); for `e0554e80-…`, **no version** created by the refused call (the previous image stays active).

Each time also check: Cancel → no request and no OpenRouter activity; double click on Continue → one request; the size line of the confirmation, then the stored size = `image_generation_params.dimensions.stored` (1000×1500 only when announced; never enlarged) and `received` = the provider's real size — if a model's real size differs from what was announced, record it as `observedOutput` in the catalog; image without metadata; the previous version is kept in "versions". SQL check (read-only): `select image_model, image_provider, image_model_choice, image_generation_params, image_cost_estimate_usd, image_cost_usd from pin_images order by created_at desc limit 6;`. Record date, Pin ids and real costs in TASKS.md (TASK-105). If a real cost differs from the catalog estimate, update `pricing` + `verifiedAt` from the official endpoint record (never from the observed cost alone).
