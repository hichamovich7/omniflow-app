# API.md

# API Conventions

All API routes live under:

```txt
/api/
```

Response format:

## Success

```json
{
  "data": {},
  "error": null
}
```

## Error

```json
{
  "data": null,
  "error": {
    "message": "Human readable error",
    "code": "error_code"
  }
}
```

---

# Authentication

Protected endpoints must:

1. Verify authenticated user.
2. Verify ownership of requested resource.
3. Verify available credits.
4. Execute business logic.
5. Register credit transaction.
6. Return typed response.

Authentication uses:

```txt
Supabase Auth Session
```

Never expose service_role keys to the client.

---

# Rate Limiting

Applied to AI-cost-incurring endpoints via `lib/rate-limit.ts` (`checkRateLimit()`), backed by the `api_rate_limits` table (fixed window counter, see DATABASE.md). Returns `429` with code `rate_limited` when exceeded.

| Endpoint                             | Limit      |
| ------------------------------------- | ---------- |
| POST /api/pinterest/generate          | 60 / hour  |
| POST /api/pinterest/generate-images   | 20 / hour  |
| POST /api/research                    | 60 / hour  |
| POST /api/analyze                     | 60 / hour  |
| POST /api/wordpress/generate          | 20 / hour  |
| POST /api/wordpress/generate-from-url | 20 / hour  |
| POST /api/wordpress/sites/test        | 30 / hour  |
| POST /api/wordpress/[id]/publish      | 15 / hour  |
| POST /api/wordpress/suggest-keywords  | 30 / hour  |

Not applied to CRUD endpoints (projects, boards, schedule, pin-images) — these don't call an external AI/scraping provider. `wordpress/sites/test` and `wordpress/publish` are the exception among non-AI endpoints: both make real external HTTP requests to a third-party WordPress host OmniFlow doesn't control, with real side effects (a live post appearing/updating on the user's site), so they're rate-limited like the AI endpoints — `publish` deliberately below `wordpress/generate`'s 20/hour since a single publish can fan out into up to ~5 sequential WordPress requests (image uploads + post create/update), plus since TASK-FIX-049 up to 8 tag lookups/creations and 2 Rank Math calls.

## Trial Usage Cap

A separate, lightweight **lifetime** cap (`profiles.total_generations_used`, migration 023) — distinct from the hourly window above and from the future Credits System (TASK-011/012, still PLANNED). Same `checkRateLimit()` call, opted into per endpoint via `{ enforceTrialLimit: true }`; checked (and incremented) only after the hourly window check has already passed. Returns `403` with code `trial_limit_reached` when exceeded — a different status than the hourly `429 rate_limited`, since this is a hard per-account ceiling rather than a "try again later" throttle. Configurable via `TRIAL_GENERATION_LIMIT` (default 10; see `docs/DECISIONS.md` for the cost math behind the default and the current production value). Bypassed by the same two mechanisms as the hourly check, in the same priority order: `ADMIN_EMAIL` first, then the `rate_limit_bypass` table.

Applied to:

| Endpoint                              |
| -------------------------------------- |
| POST /api/pinterest/generate           |
| POST /api/pinterest/generate-images    |
| POST /api/wordpress/generate           |
| POST /api/wordpress/generate-from-pins |

---

# POST /api/pinterest/generate

Generate Pinterest content.

## Description

Creates one generation request and produces Pinterest content using AI.

## Request

```json
{
  "projectId": "uuid",
  "keyword": "badezimmer inspiration schrank",
  "language": "de",
  "pinsRequested": 10,
  "board": "Boho Bathroom Ideas",
  "boardSection": "Appetizers",
  "websiteUrl": "https://example.com",
  "pinterestUrl": "",
  "analysisId": "uuid",
  "textOverlayMode": "auto"
}
```

`pinsRequested` is required: any whole number from 1 to 30 (custom number of Pins, TASK-046 — `pinsRequestedSchema`, `lib/validations/pinterest.ts`). A number or a numeric string is accepted; 0, negatives, decimals, values above 30, empty / non-numeric values and booleans are rejected with HTTP 400 `invalid_request` (`Choose between 1 and 30 Pins.` / `The number of Pins must be a whole number.`) — never rounded or clamped. The form's presets (1, 3, 5, 7, 8, 10, 20, 30) are shortcuts only; defaults are unchanged (10, or 5 with `wordpressArticleId`). With balanced angles (Legacy Composite, Photo Only, AI Integrated `balanced`) the prompt gives each pin its angle from the round-robin plan (`buildPinterestAnglePlan()`: every angle once before any repeats) and the strategy check refuses a complete batch whose per-angle count is outside `floor(n/5)`–`ceil(n/5)`; Pins sharing an angle (any batch above 5) are compared pairwise and near-copies are refused (`near-duplicate-variant`, HTTP 422 `strategy_safeguard_failed`, nothing saved). No destination URL is ever added: `website_url` only stores the request's `websiteUrl`, and `link_url` is never written by this route.

`board` is optional. When provided, every generated pin is assigned to that board name (existing board matched case-insensitively, or created) instead of the AI's per-pin suggestion.

**Pinterest account destination (TASK-091).** Instead of `board` / `boardSection`, the request can name a configured destination by ids: `pinterestAccountId` (required in this mode), then `contentStreamId` and / or `boardId`, and `boardSectionId` (needs `boardId`). Mixing them with `board` / `boardSection` → 400 `invalid_request` ("Use either a Pinterest account destination or a free-text board, not both."). Checked **before any AI call or write** (`resolveGenerationDestinations()`, `lib/pinterest/destinations.ts`): the account is the caller's, in the project and not archived; the stream is in the project and linked to that account; the board is in the project, belongs to that account, is active and — with a stream — is one of the stream's active destinations; the section belongs to that board and is active. Any mismatch → 400 with the code `account_not_found`, `account_archived`, `stream_not_found`, `stream_account_mismatch`, `board_not_found`, `board_account_mismatch`, `board_inactive`, `board_not_in_stream`, `section_not_found`, `section_board_mismatch`, `section_inactive`, `no_active_destination` or `destination_required` — no generation row, no AI call, no Pin. Board chosen → every Pin goes to it (and its section). Stream only ("Auto") → each Pin gets **one** active destination of the stream, deterministic smooth weighted round-robin, primary first (first Pin, wins ties — the fallback); inactive boards / sections / rows are skipped; no Pin is duplicated on several boards and the batch size is unchanged. The model's per-Pin board is ignored in this mode and no board or section is ever created; no extra AI request picks a board. Each Pin stores `board` / `board_section` (exact configured names), `board_id`, `pinterest_account_id`, `pinterest_section_id`. Legacy requests (no `pinterestAccountId`) are unchanged and write none of the new columns.

`boardSection` is optional and only meaningful together with `board`. Trimmed; an empty/whitespace-only value is treated as absent. Max 100 characters; rejected (HTTP 400 `invalid_request`) if it contains `/`, `\`, a line break, or another control character — `/` is Pinterest's own Board/Section separator (see the CSV export below). Rejected with the message `Select a board before entering a board section.` when present without `board`. When accepted, every generated pin in the batch stores the same `board_section` value (`pins.board_section`, migration 032) — it is never AI-suggested per pin, same convention as `board` itself.

`websiteUrl`/`pinterestUrl` are optional (TASK-023). Normally carried over silently from a Research result via "Continue to Generate" — recorded on the generation for provenance only, not injected into the AI prompt.

`analysisId` is optional (TASK-024). When provided, it must reference a `content_analyses` row owned by the caller; its theme/audience/tone/category/summary are injected into the AI system prompt via `buildAnalysisContext()`, alongside Brand Profile. Carried over from a Research result's "Analyze" step, same query-param handoff as `websiteUrl`/`pinterestUrl`.

`textOverlayMode` is optional, defaults to `auto` (TASK-034). One of `auto` (the AI decides `photo` vs `text-overlay` per pin), `always` (every pin forced to `text-overlay`), `never` (every pin forced to `photo`). Only meaningful for projects whose `niche` allows text overlay (`lib/ai/niche-visual-conventions.ts`) — for any other niche the server ignores the submitted value and always uses `never`. Each generated pin stores the resolved `visual_format` (`photo` / `text-overlay`) and, when applicable, `overlay_text` — both consumed by `POST /api/pinterest/generate-images` to route the image call and build its prompt.

`generationMode` is optional and defaults to `legacy-composite`, so every pre-existing client payload keeps its exact behavior (TASK-041 Phase 2). It is a discriminated union: `legacy-composite` (the fields above, including `textOverlayMode`), `photo-only` (no text settings; the server forces `textOverlayMode = never`, stores `visual_format = photo-only`), or `ai-integrated` (requires an `aiIntegrated` object). No request field selects a provider or a model — image routing stays server-owned (`AI_IMAGE_PROVIDER`, `AI_IMAGE_MODEL`, `AI_IMAGE_MODEL_TEXT`); unknown top-level keys are dropped and unknown `aiIntegrated` keys are rejected. `referenceImageUrl` (TASK-013) is accepted only for `legacy-composite` (and for payloads without `generationMode`); for `ai-integrated` and `photo-only` any present value is rejected with HTTP 400 `invalid_request` before any Vision or provider call, because a reference is not yet sent to the image model (TASK-042).

```json
{
  "generationMode": "ai-integrated",
  "aiIntegrated": {
    "creativeFormat": "hero-pin | pattern-guide | editorial-story | ai-chooses",
    "strategy": "ai-recommends | balanced | manual",
    "manualAngle": "curiosity | problem-solution | listicle | discovery | article-promise",
    "headline": { "mode": "generate" } | { "mode": "exact", "text": "..." },
    "subtitle": { "mode": "generate" } | { "mode": "exact", "text": "..." } | { "mode": "none" },
    "cta": { "mode": "generate" } | { "mode": "exact", "text": "..." } | { "mode": "none" },
    "maximumTextLines": 4,
    "importance": { "headline": "high | medium | low | none", "subtitle": "medium", "cta": "low" }
  }
}
```

`importance.<element> = none` disables that element (Headline, Subtitle or CTA): it is not requested from the AI (the planning prompt says to omit the key), never persisted (`_pinterestAiIntegrated.text.<element>` is `null`, whatever the model returned) and never rendered (the image prompt asks for a composition without it). It counts for no line of `maximumTextLines`. Two combinations are rejected with HTTP 400 `invalid_request`: exact text on an element whose importance is `none`, and a request where Headline, Subtitle and CTA are all disabled (by text mode `none` or importance `none`) — use Photo Only for an image without text. Defaults and the behavior with all three elements enabled are unchanged.

`manualAngle` is required when `strategy = manual` and forbidden otherwise. Exact strings are 1-120 characters and their line count cannot exceed `maximumTextLines` (2-6). For `ai-integrated` the server ignores the submitted `language` and uses the owned project's `default_language` (falling back to the submitted value only when the stored one is unsupported). The FAST role returns the final `integratedText` (`headline` / `subtitle` / `cta`) for `Generate` fields; the server substitutes exact strings verbatim, checks presence and the line budget, and persists the resolved contract under `pins.image_analysis._pinterestAiIntegrated`. `strategy = manual` applies the chosen angle to every pin; balanced angle coverage is enforced only for `balanced` and legacy modes.

`destinationUrl` is optional (TASK-071), with every source (keyword, Research, OmniFlow article, existing WordPress post): an absolute `http://` / `https://` URL, max 2048 characters, no spaces or credentials (`optionalDestinationUrlSchema`, `lib/pinterest/destination-url.ts`); blank = none; otherwise 400 `invalid_request` "Enter a full destination URL starting with http:// or https:// (e.g. https://example.com/article/).". The route calls `resolvePinDestination()`: the typed URL (trimmed, kept as typed), else — existing WordPress post only — the post's verified permalink (`verifiedPostPermalink()`: the `link` returned by the same GET, only when the post is `publish` and the link points into the connected site; never rebuilt from a slug), else none. That value is written to every Pin's `link_url`; it is **never passed to `buildPinterestPinsPrompt()`** and never carries UTM parameters (TASK-070 adds them to the CSV only). An existing post without a usable permalink still generates, with `link_url = null` and `destinationWarning` in the response. OmniFlow articles get no automatic link (their permalink is not stored). Success response data: `{ generationId, status, pinsGenerated, linkUrl, destinationWarning }` (`linkUrl` / `destinationWarning` nullable).

`visualStyle` is optional (TASK-078): `"classic"` (default — unchanged behavior) or `"auto-variety"`, every generation mode. `"auto-variety"` requires `wordpressArticleId` or `wordpressPost`; otherwise 400 `invalid_request` "Auto variety is only available for Pins generated from a WordPress article." before any AI call. With it, `buildArticleGrounding()` plans one visual archetype per Pin (`lib/pinterest/visual-archetypes.ts`, deterministic, only archetypes the article supports), the `<pin_plan>` gives each Pin its archetype after the section assignment, and each saved Pin stores it in `pins.image_analysis._articleSource.brief.archetype` (`{ id, label, composition, elements }`); `generate-images` appends it to the image prompt with the rest of the brief. Validation, the image_prompt repair, the response shape, `link_url` and every other column are unchanged. No extra AI call, no reference image.

TASK-079 (Template Composer) adds two `visualStyle` values: `"hero"` and `"materials-and-tools"` (`"step-by-step"` was withdrawn on 2026-10-29 (replaced by the planned TASK-080 Pinterest Detailed Tutorial Infographic): it is no longer an accepted value → 400 `invalid_request` before any AI call). They require an article source (otherwise 400 `invalid_request` "The Hero and Materials & tools formats are only available for Pins generated from a WordPress article.") and `generationMode: "photo-only"` (otherwise 400 on `generationMode`: the image is a photo without text, OmniFlow renders the words). Right after the article is loaded — **before** Vision, the text call or any write — the route checks the article proves the format (`composerEligibility()`, `lib/pinterest/composer/content.ts`: Hero = a title of ≤ 90 characters, or its part before ":"; Materials & tools = a Materials / Ingredients / Tools heading in EN/DE/FR/ES with ≥ 3 short list items); otherwise **422 `visual_format_unavailable`** with a message naming what is missing ("…Choose another visual format."), nothing created. With `"auto-variety"`, a Pin whose planned archetype is `finished_project` / `hero_lifestyle` / `materials_and_tools` gets the matching template when the article proves it (never the same template twice in a row; Materials at most once per batch; a `tutorial_steps` archetype keeps its TASK-078 layout); the others keep their TASK-078 archetype. Each composed Pin is saved with `visual_format: "photo-only"`, no `overlay_text` / banner templates / AI Integrated contract, its brief without archetype, and `pins.image_analysis._pinterestComposer` = `{ templateType: "hero" | "materials_and_tools", templateVersion: "v1", sourceSections, sourceHeadings, renderedBy: "omniflow-composer", language, status: "planned", warnings, text }` — the exact text to render, copied from the article and verified against it (`verifyComposerText()`; an unverifiable Auto variety Pin falls back to its archetype). Contracts stored earlier with `templateType: "step_by_step"` (v1, and v2 with `layout`, `panelCount`, `panels[]`) are still read; none is created any more. The Hero CTA (one of the fixed localized "save" phrases of `cta-messages.ts`) is set only when the Pins have a Destination URL. The `<pin_plan>` tells the model a composed Pin's image_prompt is one single photo with no text. Response shape unchanged.

`wordpressArticleId` is optional (TASK-044 phase 2, Social Content Studio) — the `wordpress_generations.id` of the article the Pins are written from, sent by `/pinterest/create?source=wordpress`. An internal reference only, never a destination URL. When present:

* The Zod schema rejects `websiteUrl` / `pinterestUrl` (Research source URLs — message `Research source URLs cannot be combined with an article source. Use the Destination URL field for the link of your Pins.`) and `analysisId` alongside it — HTTP 400 `invalid_request`.
* After the project ownership check, `loadArticlePinterestSource()` (`lib/social/pinterest-from-article.ts`, selects only) requires the article and its generation to be the caller's (403 `forbidden`), both `completed` (409 `article_not_completed`), unknown → 404 `not_found`, and the article's project must be `projectId` (400 `project_mismatch`).
* The article becomes the prompt's existing `analysisContext` slot (`buildArticlePinterestContext(article, keyword)`): H1, meta title, meta description, the submitted keyword as primary keyword, SEO keywords, featured image described (never linked), a content excerpt (≤ 6 000 chars; images, links and every bare URL / domain removed) and the instruction never to write a URL. The permalink, `source_url`, image URLs and any other URL are never sent. Same prompt (`pinterest-pins-v10`), model role, parser, strategy safeguards (the article is the evidence for numbers) and every generation mode / option as the keyword flow.
* `language` is the submitted one in every mode (the article's by default in the form) — the AI Integrated project-language inheritance does not apply.
* Below 5 Pins, a balanced batch (legacy / Photo Only / AI Integrated `balanced`) must use distinct angles, else 422 `strategy_safeguard_failed` (`DUPLICATE_ANGLE`). `pinsRequested` keeps the existing options (max 30).
* Any URL the model writes anyway is removed from `title`, `description` and `keywords` before saving. `generations.website_url` / `pinterest_url` stay `null`; `pins.link_url` comes only from `destinationUrl` (below).
* Boards are only matched, never created (`findOrCreateBoardIds(..., { create: false })`): a board name without a real board stays free text on the Pin with `board_id = null`.
* After completion, `generations.source_wordpress_generation_id` is set best-effort (migration 040); if the migration is not applied the generation still succeeds and a warning is logged. The article is never modified.

`wordpressPost` is optional (TASK-051, Volet A) — `{ "siteId": "uuid", "postId": 1527 }`, an existing post of a connected WordPress site (never generated by OmniFlow), sent by `/pinterest/from-wordpress`. Same rules as `wordpressArticleId` (no `websiteUrl` / `pinterestUrl` / `analysisId`); both together → 400 `invalid_request` (`Choose either an OmniFlow article or an existing WordPress post, not both.`). `loadWordPressPostPinterestSource()` checks the connection (404 `not_found` / 403 `forbidden`) and its project (403), then reads the post with **one GET** (`/wp-json/wp/v2/posts/<id>?_embed=wp:featuredmedia,wp:term`); WordPress errors map to `unauthorized` 502 (credentials rejected), `forbidden` 403 (e.g. a draft the account cannot read), `not_found` 404, `timeout` 504, `network` / `invalid_response` / `http` 502 and `empty_content` 422 (empty or password-protected post). The post's project must be `projectId` (400 `project_mismatch`). Content Streams come from the post's WordPress categories mapped to OmniFlow categories. Nothing is ever written to WordPress.

**Article-grounded Pins (TASK-051, both article sources).** The article is parsed into a `WordPressArticleContext` (`lib/wordpress/article-context/`: sections, visual attributes really present, images, no URL, instruction-like text neutralized). Before the AI call each Pin is assigned a subject section (`planArticlePinSections()`, spread over the article) and gets a visual brief; the section photo is described in text — descriptive alt / caption, else one VISION call per planned section (≤ 5, best-effort, images of the connected site / OmniFlow storage only; never sent to the image model). The prompt (`pinterest-pins-v13`, `articleGrounded`) receives the structured sections and a `<pin_plan>` with every brief and asks for `sourceSectionId` per Pin. Extra 422 `strategy_safeguard_failed` reasons: a Pin without a planned section (`MISSING_SOURCE_SECTION`), two Pins on the same section (`DUPLICATE_SOURCE_SECTION`), an image_prompt that does not show its section's project (`IMAGE_SUBJECT_MISMATCH`), or (English articles, `UNGROUNDED_IMAGE_ELEMENTS`) project elements absent from the article (other projects such as a cowl, yarn weights such as chunky, techniques, motifs, fibers, chromatic colors; negated mentions and neutral backdrops are ignored). Each Pin stores its section and brief in `pins.image_analysis._articleSource`. After completion `generations.source_type` / `source_wordpress_site_id` / `source_wordpress_post_id` are set best-effort (migration 044). Only counts are logged for image descriptions.

**Repair candidates (TASK-FIX-086).** Each targeted Pin also names the title(s) it is too close to ("do not imitate its words, its first words or its structure"), and the prompt states the real measure: titles are compared by shared words in any order — reordering another title's words is still a near-duplicate; share fewer than half of the words with every other title; never reuse the first 4 words; do not copy the source title. The model answers `{"titles":[{"pinIndex":N,"candidates":["…","…","…"]}]}` (1–3 candidates, strict; the single `"title"` form is still read as one candidate). Candidates breaking the contract (count dropped, "Idea 2", unsupported "best / viral / ultimate"…) are skipped; then, Pin by Pin, the first candidate the batch validator (`validateBatch`, the exact check of the first generation) accepts is kept. A Pin left without any → 422 with the original problems (`rejected: "still_invalid"`, or the contract reason); nothing saved. Still one extra request, no second loop, the `DUPLICATE_TITLE` threshold unchanged. Log: `Title repair: {pins, parsed, rejected?, candidates?, fallbacks?, accepted, remainingIssues}` — counts only. The generation prompt of a numbered plan also asks numbered titles not to all copy the article title and to share fewer than half of their words.

**Near-duplicate title repair (TASK-FIX-085).** When every safeguard failure of a batch is `DUPLICATE_TITLE` (and no image-prompt repair ran), the route makes **one** extra text call (`repairTitles()`, `lib/pinterest/title-repair.ts`, FAST role, 30 s): the later Pin of each too-close pair gets a new title; angle, section, description, keywords, image_prompt, language, link, board, section and date are kept. The prompt lists each Pin (1-based index, angle, focus = its article section or the keyword, description, current title), the language, the source title, the article's real count (numbered Listicle / Article Promise titles keep exactly it; never another number nor the Pin count), the titles already accepted as diversity constraints, and the rules (vary the start and structure, no 4-word sequence of another title, no "N … Ideas for …" pattern repeated, no "Idea 1 / Part 2" numbering, no "best / viral / most popular / ultimate / easy / free", ≤ 100 characters). The answer must be exactly `{"titles":[{"pinIndex":N,"title":"…"}]}` — strict (no other field), one entry per targeted Pin; it is refused when a numbered title loses the count, a title is artificially numbered or adds a hype word absent from the source. The whole batch is then validated again (invented numbers, listicle plan, duplicates…). Success → saved as one batch. Failure → 422 `strategy_safeguard_failed` with the problems still found (the original ones when the answer was unusable); nothing saved. Applies to every strategy (Manual keeps its angle) and every flow; never an image call. Log: `Title repair: {pins, parsed, rejected?, accepted, remainingIssues}` — counts and fixed reasons only. `issueCount` in the body, the log line and the alert ("N problems found", "…and M more") is the same total.

**Evidence of numbers and claims (TASK-FIX-084).** `UNSUPPORTED_NUMBER` / `UNSUPPORTED_CLAIM` (and the listicle "best / viral / popular" check) compare the Pin text with the source only: for an article, `articleClaimEvidence()` (`lib/social/pinterest-from-article.ts`) = keyword, H1, meta title / description, SEO keywords, featured image description, article body and photo texts, and the photo descriptions (`articleGrounding.evidence`); for Keyword / Research, keyword + the Research analysis as before. OmniFlow's `<pin_plan>` ("Pin 1 → … Pin N →"), prompt instructions and other Pins' titles are never evidence: before, any number up to the requested Pin count passed (a "15 … Ideas" title on an article without a number, 15 Pins requested, was accepted). Same rule for single-Pin regeneration and "Regenerate text" (keyword + article; no longer the sibling titles or the replaced title).

**Number-aware listicle Pins (TASK-083, both article sources).** `detectListicleNumber()` (`lib/pinterest/listicle.ts`) reads a count the article really states: a number in the H1's main clause ("15 Cozy Crochet Blanket Ideas…"; a count only in a subtitle — "Cardigan: Size Guide, Steps & 6 Color Ideas" — counts only when the numbered list has exactly that many items), else a reliable numbered list (headings `1.` … `N.` without gap, N ≥ 3, not a how-to title). Years, measures, durations, prices, ordinals, positions ("Step 3"), open counts ("10+") and two different counts are ignored; digits only (EN / DE / FR / ES titles). Balanced angles (Legacy Composite, Photo Only, AI Integrated `balanced`) and, since TASK-FIX-084, AI Integrated `ai-recommends`; never AI Integrated `manual` (the user's explicit angle). Keyword and Research requests never get here. When a number is found: the prompt gives each Pin its angle from `buildListicleAnglePlan(n, { articleKind })` — numbered slots (Listicle, then Article Promise) spread evenly from Pin 1 (slot k at `ceil(k·n/K)`), `K = ceil(n/2)` (3 → 2, 5 → 3, 7 → 4, every other Pin) for a `tips_guide` / `generic_article`, and **about 30 % in a project gallery** (`project_listicle`, TASK-FIX-098): `K = max(1, ceil(n × 0.30))` (5 → 2, 10 → 3, 12 → 4 on Pins 1, 4, 7, 10, 15 → 5, 20 → 6), the others rotating Curiosity, Discovery, Problem → Solution; the `ai-recommends` minimum is the plan's own K — and asks every Listicle / Article Promise title to carry the exact digits and the article's promise, never another count, never the number of Pins, never "best", "viral", "most popular" or "easy". With `ai-recommends` (TASK-FIX-084) the prompt only fixes the numbered slots ("at least K of the N pins use the listicle or article-promise angle: pins 1, 3, …; for the other pins, choose the strongest grounded angle") and the check is a minimum: fewer than `ceil(n/2)` Listicle / Article Promise Pins → `LISTICLE_ANGLE_PLAN`; their positions and the other angles are free. `validateListicleBatch()` replaces the even-balance check for that batch (every other safeguard still runs): angle counts different from the plan (balanced) → `LISTICLE_ANGLE_PLAN`; a Listicle / Article Promise title without the number → `LIST_NUMBER_MISSING` (`field: "title"`); "best / viral / popular" (EN / DE / FR / ES) absent from the article → `UNSUPPORTED_CLAIM` — all 422 `strategy_safeguard_failed`, retryable, nothing saved. Each numbered Pin then gets the composer contract `listicle_article_image` (below) on one of the article's own photos — its section's photo, else the featured image; a photo reused in the batch gets the next crop variant — when the photo is on the connected site or OmniFlow storage; without a usable photo the Pin keeps its usual image path. The response body is unchanged. Only counts are logged (`Listicle: {source, pins, numbered, articleImages}`).

`generations.reference_image_url` exists in the database schema but has no corresponding request field yet — deferred to TASK-013 (Image Analysis).

## Response

```json
{
  "data": {
    "generationId": "uuid",
    "status": "processing"
  },
  "error": null
}
```

## Credits

Consumes credits.

Amount depends on:

* Number of pins
* Selected model

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
insufficient_credits
invalid_language
invalid_analysis
invalid_pin_plan
strategy_safeguard_failed
visual_format_unavailable
ai_timeout
generation_failed
```

`visual_format_unavailable` (HTTP **422**, TASK-079): the chosen Hero / Materials & tools format is not proven by the article (no title short enough, no list of ≥ 3 materials). Returned before Vision, the text call or any write; nothing is created and no credit is used.

`ai_timeout` (HTTP **504**, TASK-074): the text model did not answer before its timeout (the provider's `AbortError` / `TimeoutError`). Message: `The AI model took too long to answer. Nothing was saved and no credit was used. Try again, or request fewer Pins.` The generation row is marked `failed` with that message; no board, Pin or image is created. Formerly this fell into the generic 500 `generation_failed` "Generation failed. Please try again.". Article-grounded generations (OmniFlow article or existing WordPress post) give the text call 120 s instead of the provider's 60 s default; the route declares `maxDuration = 180`. `generation_failed` (HTTP 500) keeps the provider / empty-response / invalid-JSON messages; a refused Pin insert stays HTTP 500 `server_error` (one insert statement: no Pin is partially saved, the generation is marked `failed`).

`invalid_pin_plan` (HTTP **422**): the planning model's response was not a complete, valid Pin plan — truncated (for example cut off by the output-token limit), not JSON, ambiguous, or valid JSON that fails the existing Zod contract. The message is `The AI could not create a complete Pin plan. No images were generated. Please try again.` The plan is parsed by `parsePinterestGenerationPlan()` (`lib/pinterest/generation-plan.ts`), which accepts a complete JSON value optionally wrapped in a Markdown code fence or plain text, and **never repairs** a truncated response. When it fails, no board is created, no pin is written and no image request is made; the generation row is marked `failed`, and only diagnostics without any model text are logged server-side (TASK-FIX-084: `kind`, `step`, `model`, `role`, `responseLength`, a fixed-vocabulary `detail`, the schema `issues` (path + Zod code) and `issueCount` — no preview, no tail, no `JSON.parse` message, which quotes the response). Since TASK-FIX-084 a schema failure also returns `retryable: true`, `issues` (one per path at fault: `code` = Zod code, `field` = exact path such as `pins.0.integratedText.cta`, `pinIndex` 1-based, fixed `message` / `action` — never the value the model wrote) and `issueCount`. AI Integrated: before the schema check, the `integratedText` elements the user turned off (mode `none` or importance `none`) are removed — a disabled `subtitle` / `cta` written as `null`, `""`, `"None"` or a long text no longer fails the plan (they were never used); enabled elements and unknown keys stay strict (`invalid_type`, `too_small`, `too_big`, `unrecognized_keys`). The same removal applies to single-Pin regeneration of an AI Integrated Pin.

`strategy_safeguard_failed` (HTTP **422**, formerly `invalid_strategy_plan` with the single message "AI returned Pinterest content that failed strategy safeguards. Try again."): the plan is valid but fails a strategy safeguard. The safeguards are unchanged (`validatePinterestStrategyBatch()`, `validateDistinctAngles()`, `validateArticleGroundedPins()`); the error now says which one failed. Body (`buildStrategySafeguardError()`, `lib/pinterest/strategy-errors.ts`; type `ApiError` in `types/api.ts`):

```json
{
  "data": null,
  "error": {
    "code": "strategy_safeguard_failed",
    "message": "The AI's Pins were rejected by 2 quality checks. Nothing was saved.",
    "retryable": true,
    "issueCount": 2,
    "issues": [
      { "code": "DUPLICATE_TITLE", "pinIndex": 2, "relatedPinIndex": 1, "field": "title",
        "message": "Pin 2's title is too close to Pin 1's title.",
        "action": "Try again so each Pin gets a distinct title." },
      { "code": "UNBALANCED_ANGLES", "field": "angle",
        "message": "The Pins do not cover the five Pinterest angles evenly (expected 1 per angle; got curiosity=2, listicle=0).",
        "action": "Try again — a new attempt usually balances the angles." }
    ]
  }
}
```

`pinIndex` / `relatedPinIndex` are 1-based and absent for a batch-wide problem; `field` ∈ `angle`, `title`, `description`, `image_prompt`, `sourceSectionId`; `issues` is capped at 20 (`issueCount` keeps the total). Issue codes — one per existing check:

```txt
UNBALANCED_ANGLES          per-angle count outside floor(n/5)–ceil(n/5) (balanced batches) — batch-wide
DUPLICATE_ANGLE            article flow below 5 Pins: an angle used twice
ANGLE_MISMATCH             single-Pin regeneration returned another angle
DUPLICATE_TITLE            title similarity ≥ 0.8 (batch pair, or a sibling on regeneration)
DUPLICATE_PIN              same-angle variants with description or image similarity ≥ 0.95
UNSUPPORTED_NUMBER         number absent from the keyword / analysis / article evidence
UNSUPPORTED_CLAIM          "free" or "beginner/easy" claim absent from the evidence
MISSING_SOURCE_SECTION     article-grounded Pin without a planned sourceSectionId
DUPLICATE_SOURCE_SECTION   two Pins on the same planned section (always enforced for project_listicle, TASK-FIX-096)
SOURCE_SECTION_MISMATCH    project_listicle (TASK-FIX-096): Pin N does not echo the section OmniFlow assigned to slot N (sourceSectionId ≠ plan[N], or sourceSectionIndex ≠ that section's list number) — details: the expected list number
IMAGE_SUBJECT_MISMATCH     image_prompt does not show the section's primary subject (visual subject contract, TASK-077 — an accessory or form alone never counts; issue carries subject.required) or, without a contract, its project (Home Decor rooms: its room + ≥ 2 visual anchors). tips_guide articles (TASK-FIX-089): the tip, action or technique of the section instead of a project — subject.tip: true, detected "no recognizable tip or action" when none is shown; never "no recognizable project"
UNGROUNDED_IMAGE_ELEMENTS  checked-vocabulary terms absent from the article (English articles; Home Decor anchors also for German). Objects (projects, accessories; Home Decor furniture) must come from the Pin's own section; materials, colors, motifs, techniques are article-wide. The <pin_plan> lists the allowed elements and those of other sections
```

**Deterministic section assignment for project galleries (TASK-FIX-096).** For a `project_listicle` article, `lib/pinterest/section-assignment.ts` fixes one distinct project section per Pin before Vision and the text call: only `subject` sections count, never the introduction (`s0`), FAQ, support / advice, related-post blocks or headings outside the numbered list; with a numbered list only its numbered items at the list's heading level are kept (a numbered sub-step inside a project never counts). Fewer Pins than projects → spread over the list (10 of 12 → projects 1–5, 7–11); same article and count → same plan. **More Pins than projects → 422 before any AI call, Vision call, generation row or write:**

```json
{ "data": null, "error": { "code": "insufficient_article_sections", "retryable": false, "message": "This article lists 12 projects, but 13 Pins were requested. Each Pin of a project list is built from a different project: request 12 Pins or fewer. Nothing was generated and no credit was used." } }
```

Each `<pin_plan>` line carries `sourceSectionId`, `sourceSectionIndex` (the project's list number) and `sourceSectionTitle`; the model echoes all three per Pin (response schema: `sourceSectionIndex` number or digits, `sourceSectionTitle` string, both optional and never stored). The server checks the id and the number against the slot (`SOURCE_SECTION_MISMATCH`); the title echo is informative only (it may be translated). `DUPLICATE_SOURCE_SECTION` stays on. Any section issue keeps the batch away from the title repair (which runs only when every issue is `DUPLICATE_TITLE`) and the image-prompt repair. Logs: `Section assignment: {"stage":"planned","pins":12,"eligibleSections":12,"sections":["s3",…],"distinct":true}` and, on an accepted batch, `{"stage":"verified",…}` — section ids and counts only. `tips_guide`, `generic_article`, Keyword and Research flows are unchanged. The title repair call gets `max_tokens = 2000 + 120 × 3 × Pins` (room for reasoning models) and its log line adds `providerError` (`empty_response` / `timeout` / `http_error` / `stream_error` / `other`) when the call fails.

**One targeted repair (TASK-067, extended by TASK-077).** Article-grounded batches whose failures are all `UNGROUNDED_IMAGE_ELEMENTS` and / or `IMAGE_SUBJECT_MISMATCH` on a section with a visual subject contract get **one** image_prompt-only text call (30 s): listed elements removed, the required subject named with its English anchor; title, description, angle and other fields kept. The whole batch is then validated again. Any other failure, a failed / unparsable repair, or a batch still invalid after it → the original 422; nothing is saved (no Pin insert, generation `failed`).

`IMAGE_SUBJECT_MISMATCH` message (TASK-067): "Pin 1 does not clearly represent the article section. Expected: kitchen, green and orange palette. Detected: generic interior. Missing: kitchen, green, orange." — action "Try again, or review the article section." With a visual subject contract (TASK-077) the message ends with "Required subject: amigurumi." and the action becomes "Try again: the image must show amigurumi as its main subject, other elements only beside it. Or review the article section." Expected / Detected / Missing are fixed-vocabulary terms (`PinterestStrategyIssue.subject`), never article or model text; each part is left out when empty. The check depends on the project niche: Home Organization & Decor (and its aliases) uses the room / furniture / color / material / style / mood anchors of `lib/pinterest/home-decor-anchors.ts` (English + German spellings); every other niche (Crochet, Clay…) keeps the project-noun check.

`retryable` is true when every issue can pass on a new attempt (all current checks depend on the model's output — table `RETRYABLE`); other errors carry no `retryable` and get no retry button. Texts are fixed templates filled only with safe tokens (angle names, counts, digits, checked-vocabulary terms): never a prompt, a secret, a section id or raw model text. `generations.error_message` stores the message plus the first three issue messages. The server log line (`strategySafeguardLogLine()`) holds only `step`, `model`, `role`, `issueCount` and per issue `reason`, `code`, 0-based `pinIndex`, `field`.

---

# GET /api/pinterest/generations

Status: NOT IMPLEMENTED. History uses server-side Supabase queries directly, not an API route.

---

# GET /api/pinterest/generations/[id]

Status: NOT IMPLEMENTED. Replaced by GET /api/generations/[id] (see below).

---

# POST /api/pinterest/generate-images

Generate images for all pins in a generation.

Code (TASK-099): the route keeps the auth, ownership, rate limit, batch, concurrency and `image_status` handling; the per-Pin pipeline (classic, AI Integrated, legacy composite, composer, AI-generated design, storage, `pin_images`) lives in `lib/pinterest/pin-image-generation.ts` (`generatePinImage`), moved unchanged and shared with "Regenerate complete Pins".

## Description

Batch generates Pinterest-optimized images. Processes up to 10 pins per batch with max 3 concurrent requests. Supports image versioning — each call creates a new version without overwriting existing images. Pins with `visual_format = photo` use OpenAI (gpt-image-1, or `AI_IMAGE_PROVIDER`/`AI_IMAGE_MODEL`); pins with `visual_format = text-overlay` always route through OpenRouter to `AI_IMAGE_MODEL_TEXT` instead, with `overlay_text` rendered explicitly in the prompt (TASK-034).

The route dispatches on the stored `visual_format` before any composition step (TASK-041 Phase 2):

| `visual_format` | Model routing | Prompt | After the provider returns |
| --- | --- | --- | --- |
| `ai-integrated` | `AI_IMAGE_MODEL_TEXT` via OpenRouter; body `{ model, prompt, aspect_ratio: "2:3", quality: "high" }` | `buildAiIntegratedImagePrompt()` — exact approved headline/subtitle/CTA, creative-format direction, strict no-extra-text constraint | Sharp re-encodes the file to strip all embedded metadata (EXIF, XMP, C2PA content credentials — TASK-FIX-033; pixels unchanged), then validates it (readable, `png`/`jpeg`/`webp`, ratio 2:3 ±0.01, non-empty). The metadata-free file is stored; no SVG, banner or text is drawn |
| `photo-only` | `AI_IMAGE_PROVIDER` / `AI_IMAGE_MODEL` (unchanged) | `buildImagePrompt()` (blanket no-text constraint) | Same metadata stripping and validation; no CTA banner, no headline |
| `photo` / `text-overlay` (Legacy Composite) | Unchanged | Unchanged | Unchanged: CTA banner, headline template selection, Quality Gate and raw source companion |

**Image model routing (TASK-FIX-097, 2026-11-05).** Two server-only variables, never chosen by the client: `AI_IMAGE_MODEL_TEXT` (recommended `openai/gpt-image-2.6-sunburst`) for every image with integrated text — AI-generated design of a numbered Pin (`resolveImageModel('ai-integrated')`, article photo as `input_references`), `ai-integrated` Pins (tips guides, keyword Pins) and legacy `text-overlay` Pins; `AI_IMAGE_PROVIDER` / `AI_IMAGE_MODEL` (recommended `openrouter` / `openai/gpt-image-2.6-flare`) for every image without text — `photo-only`, the photo of composed Pins (Hero, Materials & tools, Step-by-step panels), Legacy Composite `photo` Pins and WordPress images. OmniFlow overlay / Photo only numbered Pins make no image call. Request bodies are unchanged: text formats `{ model, prompt, aspect_ratio: "2:3", quality: "high"[, input_references] }`, other formats `{ model, prompt, size: "1024x1536" }` (WordPress `1024x1024`); `complexity` (an OpenRouter passthrough of these models) is not sent. A reference is only sent after the free catalog check (`GET /api/v1/images/models`: `input_references` ≥ 1 and `aspect_ratio` 2:3, cached 1 h). An OpenRouter refusal (unknown / unavailable model, moderation…) throws `OpenRouter image generation failed (model <id>, HTTP <status>): <provider message>` — one call, no retry, no other model; that Pin's image fails and nothing is stored for it. The catalog (2026-11-05) lists a single endpoint (OpenAI) for both 2.6 models, so OpenRouter has no other provider to route to.

**Image model choice (TASK-105, 2026-12-07).** Request body (strict — any other field → 400 `invalid_request`):

```json
{ "generationId": "uuid", "pinIds": ["uuid"], "imageModel": "flux-3-image" }
```

`imageModel` is optional: `"default"` or absent = the routing above, unchanged; otherwise an `id` of `config/image-models.json`. The client never sends a key, an endpoint or a price; the server resolves the id from its own catalog (`resolveImageModelChoice()`, `lib/ai/image-models/catalog.ts`). Order of checks — every refusal happens **before the rate limit and before any provider call**: auth → body → generation ownership → model (`image_model_unknown` 400, `image_model_disabled` 400, `image_model_unavailable` 400 when the model's key variable is not set on the server, `image_model_catalog_invalid` 500 — the default still works) → Pins → compatibility (`image_model_incompatible` 400: a numbered Pin in "AI-generated design" needs a model accepting a reference image, and the Pin's `visual_format` must be in the model's `compatibleFormats`) → rate limit `pinterest/generate-images` (unchanged: 20/hour + trial cap, one unit per request) → media storage → atomic claim: `UPDATE generations SET image_status = 'processing', image_model_choice = <id> WHERE id = … AND image_status IN ('none','completed','partial','failed')` — 0 rows → 409 `conflict` (double click / second tab: no second batch).

The resolved choice is one immutable object passed to every image call of the request (`generatePinImage(context.imageModelChoice)` → `generateImage({ modelChoice })`): changing the selector afterwards changes nothing. An explicit model is used for **every** call (photo, Step-by-step panels, AI Integrated, AI-generated design with reference); `default` keeps the per-format routing. Catalog model request: OpenRouter `POST /api/v1/images` with `{ model: providerModelId, prompt, aspect_ratio: "2:3", resolution: "1K"[, quality][, input_references] }` for `dimension: "aspect_ratio"` models; flare / sunburst (`dimension: "size"`) keep `{ model, prompt, size: "1024x1536" }` for images without text and `{ …, aspect_ratio: "2:3", quality: "high" }` for AI Integrated. One call per image, no automatic retry, no fallback to another model or provider; a reference image is still checked against OpenRouter's catalog first.

**Retry vs new request.** With no `pinIds` and `image_status` `partial` / `failed`, the request is a **retry**: it uses `generations.image_model_choice` (null on generations made before migration 055 → `default`); a different `imageModel` → 409 `image_model_locked` "A retry keeps the image model of the first request. Select the Pins to regenerate them with another model." With `pinIds` (selection or single-Pin "Regenerate image") the request is new and may use another model; its choice becomes the generation's stored choice.

**Recorded per image (`pin_images`, migration 055).** `image_model` (model really called), `image_provider`, `image_model_choice`, `image_generation_params` (`{ catalogVersion?, imageCalls, calls: [{ provider, model, params: { size | aspectRatio, resolution?, quality?, referenceImages } }], estimateKind: "fixed" | "variable" | "to_confirm" | "unknown", dimensions: { target, output, received[], stored, targetMet } }` — sizes: TASK-105 follow-up 3; a model image is stored at min(received, 1000×1500) per side, never enlarged, refused when not 2:3; an OmniFlow layout is always 1000×1500), `image_cost_estimate_usd` (catalog price × calls + references; null when the price is per token, to be confirmed or unknown) and `image_cost_usd` (sum of OpenRouter `usage.cost` when every call stated a number ≥ 0, else null — never 0 by default, never the estimate). Existing rows keep null — never inferred. Responses and logs never contain a key, the prompt or image data.

An `ai-integrated` pin whose `image_analysis` lacks a valid `_pinterestAiIntegrated` contract fails that pin instead of guessing text. Local recomposition routes stay restricted to legacy `text-overlay` pins.

**Article kind (TASK-FIX-089).** Before any visual format, `POST /api/pinterest/generate` classifies an article source with `classifyArticleKind()` (`lib/pinterest/article-kind.ts`, pure, deterministic): `"tips_guide"` when the H1 promises tips / tricks / hacks / mistakes / techniques / advice / "ways to improve" (FR conseils, astuces, erreurs, techniques; DE Tipps, Tricks, Fehler, Techniken; ES consejos, trucos, errores, técnicas) — unless it also promises ideas / projects and ≥ 3 section headings name a project; `"project_listicle"` when a count is detected (`detectListicleNumber`) **and** the article has several distinct projects (an ideas / projects / patterns / crafts title word in the four languages, or ≥ 3 section headings naming a project concept or object); `"generic_article"` otherwise. The 201 response adds `articleKind` (`null` for keyword / Research Pins); the log line `Article kind: {"kind":…}` carries the value only. Effects: only `project_listicle` numbered Pins get `listicle_article_image` (TASK-083 / 087 / 088 unchanged); `tips_guide` and `generic_article` keep the detected number for titles (listicle angle plan and `LIST_NUMBER_MISSING` unchanged) and their Pins follow the chosen generation mode (`listicleTextTreatment` is ignored). For `tips_guide` (project check niches; Home Decor keeps its room check), each brief stored in `pins.image_analysis` carries `focus: "tip"` and no subject contract, the text prompt and the appended image brief ask for "the tip, action or technique of this section", and the grounded check verifies the image_prompt shows it (`checkTipImage`: a fixed action vocabulary in EN/FR/DE/ES — knead, smooth, crack, paint, varnish, thickness, dry, join, moisture, shape, texture, tools, tension — else, in English, a content word of the heading). Failure → 422 `IMAGE_SUBJECT_MISMATCH` with `subject.tip: true`, nothing saved, no image call. No migration.

**Global subject of a project gallery (TASK-FIX-090).** For a `project_listicle` article (project-check niches, English H1), a subject section whose heading names no project concept gets `globalSubject: { label, anchors }` in its brief (`pins.image_analysis`, no migration): `articleGlobalSubject(title)` keeps the H1 head (before ":", "|", a spaced dash or " for / to / with … "), drops the count and the gallery word (ideas, projects, patterns, crafts…) — "air-dry clay pumpkin painting" — and keeps as anchors the words that are not materials, colors, crafts, seasons or sizes ("pumpkin"); none left → no global subject (former checks). `represented` becomes "<label> — <section subject>", and the brief (text prompt and appended image prompt) adds "Article global subject (from the H1): …" and "Required subject: … must explicitly mention <anchor> … with this section's variation ("<exact section heading>") on it". The check (`checkGlobalSubject`) passes when the image_prompt names an anchor **and** the section's variation — a heading word (≥ 4 letters, prefix match, minus look / style / details…) or a documented synonym the section itself contains; otherwise `IMAGE_SUBJECT_MISMATCH` with `subject.required` = the anchor (no automatic repair). Documented synonyms (`DOCUMENTED_SYNONYMS`, `lib/pinterest/article-briefs.ts`): `floral` (patterns) is proven by floral, florals, wildflower(s), flower detail(s), flower motif(s) in the source — used by `UNGROUNDED_IMAGE_ELEMENTS` for project galleries only; the prompt-side vocabulary is unchanged. A malformed stored `globalSubject` is dropped on read.

**AI-generated design by default (v3.3.0).** `listicleTextTreatment` now defaults to `"ai-design"` (`DEFAULT_LISTICLE_TEXT_TREATMENT`, `types/pinterest.ts`); an explicit `"omniflow-overlay"` or `"photo-only"` is always kept. It only applies to the numbered Pins of a `project_listicle` article (TASK-FIX-089) — tips guides and other articles never get `listicle_article_image` and follow the generation mode (AI Integrated by default). `buildListicleComposerMetadata` now stores `textTreatment` for every chosen mode (overlay included); a stored v2 contract **without** `textTreatment` (Pins made before v3.3.0) and every v1 contract still read as `"omniflow-overlay"` (`STORED_LISTICLE_TEXT_TREATMENT_FALLBACK`), so existing Pins and their "Regenerate image" keep their mode. `generate-images` is unchanged: it reads the stored mode; an AI design needs the readable article photo as reference (no image call otherwise), never falls back to another mode, adds no OmniFlow overlay, and a failure stores nothing. Paid image count for the UI confirmation: `paidImageCalls(pins)` (`lib/social/pin-display.ts`) — AI design / AI Integrated / Classic / legacy = 1, Step-by-step v2 = 1 + panels, overlay / Photo only numbered Pins = 0. For a `tips_guide` the text prompt adds: items are tips / advice / techniques in the article language, never "ideas" or "projects".

**Numbered Pins: text treatment (TASK-088).** `POST /api/pinterest/generate` accepts an optional `listicleTextTreatment`: `"ai-design"` (default since v3.3.0 — see above; experimental in v3.2.0), `"omniflow-overlay"` (the TASK-087 panel, the v3.2.0 default) or `"photo-only"`; any other value → 400 `invalid_request` "Invalid article image text treatment". It only affects the numbered Pins of an article source (`listicle_article_image` v2), whatever the `visualStyle`; keyword Pins never send it. The v2 contract gains two optional strict keys: `textTreatment` (stored only when it is not the overlay — Pins made before, without it, read as the overlay) and, after an AI design, `aiRender: { imageModel, aiTextUnverified: true }`. The rest of the contract keeps the template version (`v2`), the photo (`source.imageUrl` / `imageKey`), `displayTitle` and `number`. In `POST /api/pinterest/generate-images`: **overlay** and **photo only** read the article photo (GET, allowed hosts) and render it locally, no image call (`photo-only`: the photo alone — centred cover close to 2:3, else whole on a blurred copy of itself; no text). **AI design**: the article photo, re-encoded by OmniFlow (JPEG, metadata dropped, ≤ 1536 px), is sent as **one reference** to `AI_IMAGE_MODEL_TEXT` through `generateImage({ visualFormat: "ai-integrated", reference })` — OpenRouter body `{ model, prompt, aspect_ratio: "2:3", quality: "high", input_references: [{ type: "image_url", image_url: { url: "data:image/jpeg;base64,…" } }] }`; before the paid call the model's capabilities are read from OpenRouter's image catalog (`GET /api/v1/images/models`, cached one hour) and a model without `input_references` or 2:3 is refused (`ImageReferenceUnsupportedError`) — never a silent text-only fallback. The prompt (`buildListicleAiDesignPrompt()`, `lib/pinterest/composer/ai-design.ts`) uses only the validated contract: visual title, the article's number, language, niche, section subject, and the CTA only with a Destination URL. One image call per Pin, no automatic retry; the model's 2:3 image is stripped of metadata and stored at 1000×1500 **with no OmniFlow overlay** (the composer refuses to draw over an AI design); `pin_images.image_model` = the model. The text in the image is not verified (`aiTextUnverified`); `pins.title`, description, keywords, link, UTM, board, section and dates stay the official text and are never changed. On failure nothing is stored, the Pin keeps its image, and the response's `data` gains `failedPins: [{ pinId, message }]` (e.g. `AI-generated design failed for the Pin "…": <reason>. Its previous image is kept.`); `imagesFailed` counts it as before. Logs carry the Pin id, model, duration and reason — never the prompt, the photo URL or image data.

**Numbered Pins, v2: short visual title and safe crop (TASK-087).** Numbered Pins created from now on store `_pinterestComposer` with `templateType: "listicle_article_image"`, `templateVersion: "v2"` and `text: { displayTitle, number, cta }` (strict; `source` unchanged). The full Pin title stays in `pins.title` (Pinterest, CSV, SEO) and is no longer copied into the contract. `displayTitle` (≤ 42 characters, no AI call) is taken from the source by `listicleDisplayTitleCandidates()` (`lib/pinterest/composer/content.ts`): the Pin section's subject (heading without its list label), else the specific part of the Pin title after ":", "—", "–" or a comma, else the title without its number — list labels ("1.", "No. 3", "#4", "Idea 2:") and linking words at either end removed, cut between words, never the article's number (it goes to the badge). Two numbered Pins of a batch never get the same `displayTitle` (`taken`, next candidate). `verifyComposerText()` checks it is a run of words of the Pin title or of the article and carries no number absent from the article; the Pin title must still carry the number. Rendering (`renderListicleV2()`): a compact opaque panel (≤ 30 % of the height, typically 17–18 %) with the number in a rust badge, the visual title in Inter Bold 60→38 px on 2 lines at most, and the small CTA only with a Destination URL; contrast ≥ 4.5:1. Crop: a photo whose centred cover crop to 2:3 keeps ≥ 80 % of its width / height is cover-cropped from the **centre** (panel on its calmer edge); any other photo (e.g. an 800×600 WordPress upload, which would keep 50 %) is shown **whole** — scaled to 1000 px wide above or below the panel, never covered by it — on a blurred copy of itself. Variants (a photo reused in the batch, or "Regenerate image": stored `crop` + version − 1) only change the panel side and the backdrop (blur / plain), never a corner zoom. No focal-point data exists in OmniFlow, so none is used; no Vision or AI call is added. v1 contracts (TASK-083) are still read and re-rendered with their former layout.

**Numbered Pins on an article photo (TASK-083).** A `_pinterestComposer` contract with `templateType: "listicle_article_image"` makes **no image-model call**: the stored `source.imageUrl` (else `source.fallbackUrl`, the featured image — warning `SOURCE_FALLBACK_FEATURED`) is read with one GET (`lib/pinterest/composer/article-image.ts`: no redirect, 15 s timeout, raster `image/*` only, ≤ 15 MB, shorter side ≥ 400 px; the host must be OmniFlow media storage or one of the caller's `wordpress_sites` — re-checked at render time, IP literals and local names refused). The WordPress file is never modified or written back. `renderComposedPin()` crops it to 1000×1500 (variant = stored `source.crop` + version − 1: full photo, two 1.2× corner zooms, a 1.4× centred zoom; even variants put the panel at the bottom, odd ones at the top) and draws the Pin's validated title with the number in the accent colour (a leading number on its own line), plus the fixed localized CTA only with a Destination URL; same opaque panel, contrast ≥ 4.5:1, margin and fit checks as Hero. `pin_images.image_model` = `omniflow-composer/article-image`. Same storage, activation, failure and "only `media_url` + `image_analysis` written" rules as the other composed Pins; "Regenerate image" re-reads the same photo with the next crop.

**Composed Pins (TASK-079).** A Pin whose `image_analysis` holds a valid `_pinterestComposer` contract takes its own branch, checked before the table above: **one** image call (`AI_IMAGE_PROVIDER` / `AI_IMAGE_MODEL`, `visualFormat: "photo-only"`) with `buildImagePrompt()` + the article brief + a "single photo, no collage / panels, no text, letters, numbers or lists" instruction (the article text OmniFlow draws is never sent to the image model); then `renderComposedPin()` (`lib/pinterest/composer/render.ts`, Sharp/Pango with the bundled Inter fonts, in memory, opaque panels, contrast ≥ 4.5:1, 1000×1500) and the `pinterest-pin` JPEG profile. Storage: the file is uploaded to the active media storage (Supabase `generated-images` or R2, same keys as other Pins); the `pin_images` row is inserted **inactive**, then the previous active row is deactivated and the new one activated; `pins` gets only `media_url` and `image_analysis` (contract `status: "rendered"`). Any failure (unreadable photo, text that cannot fit, storage error, row refused) fails that Pin: nothing partial is stored, an uploaded file is removed, the current image stays active, and the user can retry. With `pinIds` (Regenerate image) the stored template, sources and text are reused as they are — the Pin text, `link_url`, `publish_date`, board and UTM are never written; a Hero CTA is left out if the Pin no longer has a Destination URL. No `.source` companion is stored for composed Pins (they are not recomposable). **Older Step-by-step Pins** (format withdrawn on 2026-10-29 (replaced by the planned TASK-080 Pinterest Detailed Tutorial Infographic)): their stored contract is still honored by Regenerate image — v1 = one photo and the step cards; v2 = the finished-project call, then one call per stored panel prompt (4 image calls at most, in memory, one upload; a failed call stops there and stores nothing).

## Request

```json
{
  "generationId": "uuid",
  "pinIds": ["uuid", "uuid"]
}
```

`pinIds` is optional. When provided, generates images only for the specified pins (supports regeneration of pins that already have images). When omitted, generates images for all pins without images.
```

## Response

```json
{
  "data": {
    "generationId": "uuid",
    "imagesGenerated": 10,
    "imagesFailed": 0,
    "status": "completed"
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
not_found
generation_not_completed
image_generation_failed
```

---

# POST /api/wordpress/generate

Generate a WordPress SEO article (TASK-028, Option 1: keyword → article).

## Description

Creates one `wordpress_generations` row and synchronously produces a full article: an outline is planned first (title, slug, meta description, H2 sections, featured + 2-3 internal image prompts), then the full Markdown body is written from that outline, then all images are generated and their `{{IMAGE_N}}` markers resolved into the Markdown before the `wordpress_articles` row is written. A single request can take up to ~60 seconds (2 text calls + up to 4 image calls, no async job queue — see RULES.md Rule #15, deferred).

The article prompt receives the typed keyword as primary keyword, the project Brand Profile, the research notes and every Core Settings / Structure / SEO keyword / manual URL option; it may only use URLs explicitly provided and must not invent facts (TASK-FIX-044). The structured FAQ (unless `includeFaq` is `false`) is rendered into `content` as one "FAQ" section; since TASK-FIX-055 the rendered items are also saved on `wordpress_articles.faq` (migration 039) right after the article insert — best-effort, like the quality report, so a missing column never fails the generation. The pins and URL routes do the same. `addExternalLink()` only inserts one verified link on an anchor phrase that already exists in the article — it never rewrites the article. Since TASK-FIX-057 its sources are, in order: an outbound link the article already has to a provided URL (kept, never duplicated); the manual URLs, then the URLs written in `researchNotes`; then the web search, plus at most one fallback search. A URL must be absolute http(s), not on the project's connected WordPress site (`getWordPressSiteByProjectId()` — `siteUrl`, www-insensitive host), not an image file, shortener, tracking (`utm_*`, `gclid`, …) or search-redirect URL, answer 2xx to a real GET (browser-like User-Agent, redirects followed; the final URL must still be external and non-image), and — when the search reports its results (`url_citation` annotations) — be one of them, copied exactly. Anchor: the model's phrase (exact, then case/apostrophe-tolerant), else the shortest 2–6-word phrase of a prose sentence sharing the most words with the source title / URL / topic. No reliable source → article unchanged, `outbound_link` Quality Gate warning.

The `201` response also carries `data.quality`, the Quality Gate V1 report (`lib/wordpress/quality-check.ts`, TASK-FIX-045): `{ status: "passed" | "warning" | "failed", qualityIssues: string[], warnings: string[], checks: { key, status, message }[] }`. It is informational — a `failed` status never blocks or changes the saved article. Since TASK-FIX-046 it is also saved on `wordpress_generations.quality_report` (migration 037, best-effort — a failed save never fails the generation) and read back by `getWordPressArticleByGenerationId()` (`lib/queries/wordpress.ts`, which returns a Zod-validated `qualityReport` or `null`) for the `/wordpress/[id]` review page. There is no separate `GET` endpoint: the review page is a Server Component reading through that query. `POST /api/wordpress/generate-from-pins` and `POST /api/wordpress/generate-from-url` return the same field.

Option 2 (reference image) is not implemented. Option 3 (external source → article) is implemented as a separate route, `POST /api/wordpress/generate-from-url` (see below) — this route only ever accepts `source_type: "keyword"`.

## Request

```json
{
  "projectId": "uuid",
  "keyword": "small bathroom storage ideas",
  "language": "en"
}
```

Required: `projectId`, `keyword` (1-200 chars after trim) and `language`. Every other field is optional. `manualExternalUrls` accepts either a comma-separated string (`"https://a, https://b"`) or a `string[]` — both normalize to the same trimmed list (max 10 URLs, 500 chars each, valid URLs). Accepting the array form keeps the schema idempotent: the form validates with `generateArticleSchema` and sends the normalized `parsed.data` (TASK-FIX-056 — the previous string-only field rejected every keyword generation with "Invalid input: expected string, received array"). `seoKeywords` stays a `string[]`; `researchNotes` and `hookBrief` stay strings.

On a validation failure the `400 invalid_request` `error.message` is a readable message for the first invalid field in page order (`formatArticleValidationError()`, `lib/wordpress/article-form-validation.ts`) — e.g. "Select a project", "Select an article language", "Primary keyword is required", "One of the URLs is not a valid URL" — never Zod's raw "Invalid input: …" text. `POST /api/wordpress/generate-from-url` uses the same formatter ("Source URL is required", "Paste the source text to use as research context").

## Response

```json
{
  "data": {
    "generationId": "uuid",
    "status": "completed"
  },
  "error": null
}
```

Fetch the full article via a server-side Supabase query (`lib/queries/wordpress.ts`, `getWordPressArticleByGenerationId()`) at `/wordpress/[generationId]` — there is no separate `GET /api/wordpress/generations/[id]` route, same pattern as Pinterest's results page.

## Credits

Not yet enforced — TASK-011 (Credits System) is still PLANNED, same as `/api/pinterest/generate`.

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
invalid_request
invalid_project
generation_failed
server_error
```

If image generation partially fails, the article still completes — failed markers are stripped from the content rather than left as raw `{{IMAGE_N}}` text, and `wordpress_article_images.url` / `wordpress_articles.featured_image_url` are `null` for the images that failed.

---

# POST /api/wordpress/suggest-keywords

Suggest SEO keywords related to a Main Keyword, for the "SEO Keywords" block on "1-Click Blog Post" (TASK-FIX-036, Option 1 / Keyword mode only).

## Description

A single FAST-role AI call (`lib/ai/prompts/wordpress-keyword-suggestions-prompt.ts`) that returns a short list of semantically related keywords/phrases for the given Main Keyword. This is a language-model brainstorm, not a real NLP/SERP tool — no search volume, keyword difficulty, or scraped ranking data is involved or implied to the model or the user. Does not create or modify any row — purely a suggestion call, the result only ever reaches `wordpress_generations.seo_keywords` if and once the user submits the generation form with it.

## Request

```json
{
  "projectId": "uuid",
  "keyword": "small bathroom storage ideas",
  "language": "en",
  "targetCountry": "United States"
}
```

`targetCountry` is optional — mirrors Core Settings' Target Country when set, omitted otherwise.

## Response

```json
{
  "data": {
    "keywords": ["bathroom organization", "small space storage", "..."]
  },
  "error": null
}
```

## Credits

Not yet enforced — same as `/api/wordpress/generate`. Not subject to the Trial Usage Cap (see above) — a lightweight, cheap auxiliary FAST call, not a full article generation, same treatment as `wordpress/sites/test`.

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
invalid_request
invalid_project
suggestion_failed
server_error
```

---

# POST /api/wordpress/generate-from-url

Generate a WordPress SEO article from an external source (TASK-028, Option 3: URL or pasted text → article, DECISIONS.md 2026-08-12).

## Description

The external source (a scraped URL, or text pasted directly) is used **only as research context** — a structured summary of its topics, angles, and key points, extracted by a dedicated prompt (`lib/ai/prompts/source-context-summary.ts`) explicitly instructed to never reproduce the source's sentences, structure, or phrasing. That summary feeds into the exact same outline → full-article pipeline as `POST /api/wordpress/generate` (Option 1) — same prompts, same 10-block AEO structure, same image generation. The source content itself is never persisted, and the generated article is never a rewrite or close paraphrase of it.

Creates one `wordpress_generations` row (`source_type: "url"`) immediately, before any scrape/AI call, with a placeholder `keyword` (the raw URL, or the first line of the pasted text) — replaced with an AI-derived keyword (from the scraped page title, or the summary's own theme for pasted text) once generation succeeds, so the stored record matches what was actually targeted.

## Request

```json
{
  "projectId": "uuid",
  "language": "en",
  "categoryId": "uuid",
  "sourceType": "link",
  "sourceUrl": "https://example.com/blog/post-title"
}
```

Or, for pasted text:

```json
{
  "projectId": "uuid",
  "language": "en",
  "sourceType": "pasted",
  "pastedContent": "..."
}
```

`categoryId` is optional. `sourceType` is `"link"` or `"pasted"` — exactly one of `sourceUrl` (required for `"link"`, max 2000 chars) / `pastedContent` (required for `"pasted"`, max 12000 chars — same cap the Firecrawl scrape provider already enforces) must be present, never both.

There is no `keyword` or `researchNotes` field — both Option 1 fields are inapplicable here (the keyword is derived server-side, and the "research notes" fed into the outline prompt are the AI-generated source summary, not free user text).

## Response

Same shape as `POST /api/wordpress/generate`:

```json
{
  "data": {
    "generationId": "uuid",
    "status": "completed"
  },
  "error": null
}
```

## Credits

Not yet enforced — same as `/api/wordpress/generate`.

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
invalid_request
invalid_project
invalid_category
generation_failed
server_error
```

`generation_failed` covers both scrape failures (e.g. the source site blocks automated access, returns no readable content, or isn't supported by the scrape provider — same classification as `POST /api/research`) and AI generation failures (same classification as `POST /api/wordpress/generate`).

---

# POST /api/wordpress/generate-from-pins

Generate a unified WordPress SEO article from selected Pinterest pins (TASK-028, Option 4).

## Description

Reached from the Pinterest Results page's selection toolbar ("Generate WordPress Article"), not from the `/wordpress` form's Source toggle. `projectId` and `language` are never sent in the request — both are derived server-side from the selected pins (their shared generation's `project_id`, and the pins' own `language`). All selected pins must belong to the same generation, or the request is rejected.

Same outline → full-article pipeline as Option 1 (`lib/ai/prompts/wordpress-article-prompt.ts`, unchanged), but the outline is synthesized from the pins' combined theme (`lib/ai/prompts/wordpress-from-pins-prompt.ts`) into one cohesive article, not a concatenation of the pins.

Images follow a strict split (see `docs/DECISIONS.md` 2026-07-17): the featured image is **always** freshly generated via `generateImage()` (role IMAGE) from a prompt describing the article's unified theme, never a specific pin. Internal images (up to 3) are **always** the already-generated active `pin_images` image of the selected pins, copied by their existing public Supabase Storage URL — no new `generateImage()` call, no re-upload. `addExternalLink()` runs the same as Option 1, after the article is written and before `{{IMAGE_N}}` marker resolution (candidates: `externalUrl`, then research-note URLs; an existing link counts only when it points to `externalUrl` or a Pin `link_url` — TASK-FIX-057). The primary keyword is the source Pinterest generation's `generations.keyword` (fallback: the most frequent pin keyword), passed to both the outline and the article prompts with the Brand Profile and research notes; the FAQ is rendered into `content` as for Option 1 (TASK-FIX-044).

Pins context and editorial promise (TASK-FIX-047): `buildPinSummaries()` (`lib/wordpress/pins-context.ts`) passes each selected Pin's title, description, keywords, `overlay_text`, a style summary of `image_analysis` (mood, lighting, colors, materials, Strategy angle — omitted when absent or malformed), `board`, `board_section`, the name of the non-archived Content Stream linked to its board (`content_stream_boards`, via `listBoardOccupants()`) and a validated http(s) `link_url` to both the outline and the article prompts, inside one `<pins_context>…</pins_context>` data block (fields collapsed to one line, delimiter tags stripped, 600 chars max) that the model is told never to treat as instructions. Board, section and Content Stream only frame the theme and are never to be published as facts. The pins outline (`wordpress-from-pins-outline-v3`) must return a `promise` string (required by `buildWordpressPinsOutlineSchema`); the article prompt receives it through the pins-only `pinsContext` option of `buildWordPressArticlePrompt()` with the rules to deliver on it, develop the Pins' ideas rather than their teaser, invent nothing and keep title/outline/images/content consistent. Pin `link_url` values are the only Pin URLs the article may use (optional, copied exactly, never inserted by code) and are added to the Quality Gate's `allowedUrls`; with no `link_url`, the prompt forbids adding any Pin URL. The keyword and URL methods do not pass `pinsContext`, so their prompts are unchanged.

Fewer than 3 pins is allowed (the UI warns "may lack enough source material" before navigating, and the API logs a warning) but is not a hard block.

## Request

```json
{
  "pinIds": ["uuid", "uuid", "uuid"],
  "researchNotes": "Optional free-text guidance",
  "categoryId": "uuid",
  "externalUrl": "https://example.com/useful-source"
}
```

`pinIds` is required, 1-20 uuids. `researchNotes` is optional (max 2000 chars). `categoryId` is optional and must belong to the same project as the selected pins' generation. `externalUrl` (TASK-FIX-048) is optional: one http(s) URL, max 500 chars, blank = none; anything else is rejected with `invalid_request` "Enter a valid URL starting with http:// or https://". It is stored in `wordpress_generations.manual_external_urls` (the keyword method's existing column), listed in the article prompt as a URL to link only if relevant, at most once, copied exactly, and added to the Quality Gate `allowedUrls`. Any later Markdown link to an authorized URL (Pin `link_url` or `externalUrl`) is turned back into plain text (`keepFirstLinkOnly()`), and `addExternalLink()` keeps a link the article already has to that URL as the verified outbound link instead of adding a second one (TASK-FIX-057). With no `externalUrl`, behavior is unchanged: `addExternalLink()` still adds its web-search-verified source when it finds one (best-effort — never an invented URL).

## Response

Same shape as `POST /api/wordpress/generate`:

```json
{
  "data": {
    "generationId": "uuid",
    "status": "completed"
  },
  "error": null
}
```

## Credits

Not yet enforced — same as `/api/wordpress/generate`. Subject to the same lifetime Trial Usage Cap (see above).

## Possible Errors

```txt
unauthorized
rate_limited
invalid_json
invalid_request
not_found
forbidden
invalid_category
generation_failed
server_error
```

`not_found` — one or more selected pins don't exist. `forbidden` — the caller doesn't own the generation the pins belong to. `invalid_request` also covers selecting pins that span more than one generation. `invalid_category` — the category doesn't belong to the pins' project.

---

# POST /api/wordpress/categories

Create a WordPress category (project-scoped, TASK-032) — an OmniFlow-native record, independent of any real WordPress site.

## Request

```json
{
  "projectId": "uuid",
  "name": "Home Decor"
}
```

`name` max 60 characters. A URL-safe `slug` is derived from `name` server-side (`slugify()`) and stored alongside it.

## Response

```json
{
  "data": {
    "category": { "...": "full wordpress_categories row" }
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_json
invalid_request (duplicate name within the same project)
invalid_project
forbidden
server_error
```

---

# PATCH /api/wordpress/categories/[id]

Rename a category and/or map it to a real WordPress category term.

## Request

```json
{
  "name": "Updated Name",
  "wpCategoryId": 4
}
```

Both fields optional (partial update) — `name` (max 60 chars, re-derives `slug`) and/or `wpCategoryId` (a real WordPress term id from `GET /api/wordpress/sites/[id]/categories`, or `null` to unmap; omitting the field leaves the existing mapping unchanged).

## Response

```json
{
  "data": {
    "category": { "...": "full wordpress_categories row" }
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request (duplicate name within the same project)
not_found
forbidden
```

---

# DELETE /api/wordpress/categories/[id]

Delete a category. Articles previously assigned to it are not deleted — `wordpress_articles.category_id` is set to `null` (ON DELETE SET NULL, falls back to "Uncategorized").

## Response

```json
{ "data": { "success": true }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
server_error
```

---

# POST /api/wordpress/sites/test

Validate a WordPress Application Password before it is stored (TASK-035). No resource is created — this is a pure credential check via `GET /wp-json/wp/v2/users/me`.

## Description

Called from the "Test Connection" button in the Project form's WordPress Connection section, and re-run server-side (never trusted from the client alone) by `POST /api/wordpress/sites` and `PATCH /api/wordpress/sites/[id]` before any write.

## Request

```json
{
  "siteUrl": "https://example.com",
  "wpUsername": "admin",
  "applicationPassword": "xxxx xxxx xxxx xxxx xxxx xxxx"
}
```

## Response

```json
{
  "data": { "connected": true, "displayName": "admin" },
  "error": null
}
```

## Credits

Not applicable.

## Possible Errors

```txt
unauthorized
rate_limited
invalid_json
invalid_request
connection_failed
```

---

# POST /api/wordpress/sites

Create the WordPress connection for a Project (TASK-035). One connection per project — `project_id` is unique on `wordpress_sites`.

## Request

```json
{
  "projectId": "uuid",
  "siteUrl": "https://example.com",
  "wpUsername": "admin",
  "applicationPassword": "xxxx xxxx xxxx xxxx xxxx xxxx"
}
```

## Response

```json
{
  "data": {
    "site": {
      "id": "uuid",
      "project_id": "uuid",
      "user_id": "uuid",
      "site_url": "https://example.com",
      "wp_username": "admin",
      "created_at": "2026-07-28T00:00:00.000Z"
    }
  },
  "error": null
}
```

`encrypted_application_password` is never included in the response — the returned shape is always `WordPressSitePublic`.

## Credits

Not applicable.

## Possible Errors

```txt
unauthorized
invalid_json
invalid_request
invalid_project
forbidden
connection_failed
server_error
```

`invalid_request` (400) is also returned if the project already has a connection (unique constraint on `project_id`) — disconnect it first.

---

# PATCH /api/wordpress/sites/[id]

Replace an existing WordPress connection's credentials (TASK-035). Full replace only — all 3 fields (`siteUrl`, `wpUsername`, `applicationPassword`) are required on every call, no partial update, since WordPress auth validity is a property of the whole triple and it is always re-tested server-side before the write.

## Request

```json
{
  "siteUrl": "https://example.com",
  "wpUsername": "admin",
  "applicationPassword": "xxxx xxxx xxxx xxxx xxxx xxxx"
}
```

## Response

Same shape as `POST /api/wordpress/sites`.

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
forbidden
connection_failed
server_error
```

---

# DELETE /api/wordpress/sites/[id]

Disconnect a Project's WordPress site (TASK-035). Before deleting, resets any of the project's `wordpress_articles` rows with `publish_status in ('scheduled', 'published')` back to `draft` / `wp_post_id = null` — prevents a stale `wp_post_id` from colliding with an unrelated post if the user later connects a different WordPress site to the same project.

## Response

```json
{ "data": { "success": true }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
server_error
```

---

# GET /api/wordpress/sites/[id]/categories

Fetch the connected WordPress site's real categories, for the category-mapping UI at `/wordpress/categories` (TASK-035).

## Response

```json
{
  "data": {
    "categories": [
      { "id": 12, "name": "Home Decor", "slug": "home-decor" }
    ]
  },
  "error": null
}
```

Capped at 100 categories (`per_page=100`, WordPress's REST API maximum) — a known limitation for sites with more, see DECISIONS.md.

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
connection_failed
```

---

# GET /api/wordpress/sites/[id]/posts

Searches the posts of a connected WordPress site for "Pinterest from a WordPress post" (TASK-051). Read-only: one GET to `/wp-json/wp/v2/posts` with the stored Application Password (decrypted server-side only); no AI call, no database write.

## Query

```txt
search   optional, title or keyword, ≤ 100 chars (empty = latest posts)
status   publish (default) | draft — drafts need an account that can edit posts
page     1-50, 10 posts per page
```

## Description

1. Auth, UUID, Zod query (`wordpressPostSearchSchema`).
2. Rate limit `wordpress/search-posts` (120/hour).
3. `loadOwnedWordPressSite()`: the connection must be the caller's (404 / 403).
4. `searchWordPressPosts()` (`lib/wordpress/post-reader.ts`): `?search=&status=&per_page=10&page=&_embed=wp:featuredmedia,wp:term`.

## Response

```json
{
  "data": {
    "posts": [
      {
        "id": 1527,
        "title": "10 Free Colorful Crochet Scarf Patterns: Stripes, Ombre and Waves",
        "date": "2026-10-02T09:00:00",
        "status": "publish",
        "categories": ["Crochet Scarf Patterns"],
        "featuredImage": { "url": "https://…/featured.jpg", "alt": "…", "caption": "" }
      }
    ],
    "page": 1,
    "hasMore": false
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized (OmniFlow session) / invalid_id / invalid_request   401 / 400
not_found / forbidden                                             404 / 403
unauthorized (WordPress rejected the credentials)                 502
forbidden (drafts not allowed for this account)                   403
timeout                                                           504
network / invalid_response / http                                 502
rate_limited
```

---

# POST /api/wordpress/sites/[id]/categories/import

Bulk-imports real WordPress categories as OmniFlow categories, already mapped (TASK-FIX-006). Fixes the sequencing bug where the mapping UI on `/wordpress/categories` never rendered for a project with zero OmniFlow categories — import no longer depends on one existing first.

## Request

```json
{ "categoryIds": [4, 1, 5] }
```

`categoryIds` are WordPress term ids, as returned by `GET /api/wordpress/sites/[id]/categories`.

## Description

Re-fetches categories from the connected WordPress site server-side (never trusts client-supplied names) via the same `fetchCategories()` call as the GET endpoint, then for each selected id:

* If an OmniFlow category with the same name (case-insensitive) already exists for the project, its `wp_category_id` is filled in only if it was previously unset — an existing mapping is never overwritten.
* Otherwise, a new `wordpress_categories` row is created with `name` = the WordPress category's name and `wp_category_id` already set — no second manual mapping pass needed.

## Response

```json
{
  "data": {
    "categories": [
      { "id": "uuid", "project_id": "uuid", "name": "Home Decor", "wp_category_id": 4 }
    ]
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
forbidden
connection_failed
```

Not rate-limited — a bounded, one-shot user action (not AI-cost-incurring, not polled), same precedent as `GET /api/wordpress/sites/[id]/categories`.

---

# PATCH /api/wordpress/[id]

Reassigns an already-generated article's category (TASK-FIX-007). `[id]` is the `wordpress_generations.id`, matching `DELETE /api/wordpress/[id]` and `POST /api/wordpress/[id]/publish`. The generation-time form was previously the only place `category_id` could be set.

## Request

```json
{ "categoryId": "uuid-or-null" }
```

## Description

`categoryId` must belong to a `wordpress_categories` row owned by the caller **and** scoped to this generation's own `project_id` — cross-project assignment is rejected (`invalid_request`), since a category's `wp_category_id` mapping is only meaningful for the WordPress site connected to its own project. Purely a local update: if the article already has a `wp_post_id`, the new category is not pushed to WordPress by this call — it only takes effect the next time `POST /api/wordpress/[id]/publish` runs.

## Response

```json
{ "data": { "article": { "...": "full wordpress_articles row" } }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
forbidden
```

---

# DELETE /api/wordpress/[id]

Delete a WordPress article generation and its associated article/images (CASCADE). `[id]` is the `wordpress_generations.id`, matching `PATCH /api/wordpress/[id]` and `POST /api/wordpress/[id]/publish`.

## Description

Storage cleanup is best-effort and runs before the DB delete: every file under `wordpress-images/{user_id}/{id}/` (featured + internal images, see `docs/DATABASE.md`) is listed and removed. A failure here (or an already-absent file) is logged and swallowed, never surfaced to the user or allowed to block the deletion. `wordpress_articles` and `wordpress_article_images` both have `ON DELETE CASCADE` to `wordpress_generations` (migration 012), so deleting the generation row is enough — no separate deletes needed. Deleting a generation does **not** delete or unpublish the corresponding post on the live WordPress site if one was already sent via `POST /api/wordpress/[id]/publish` — only the OmniFlow-side record is removed.

## Response

```json
{ "data": { "success": true }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
server_error
```

---

# POST /api/wordpress/[id]/export

Builds the Copy Markdown / Copy HTML export of an article on demand, optionally with automatic internal links (TASK-FIX-052). Called only when the user clicks a Copy button with "Include internal links" on — never while rendering `/wordpress/[id]`. `[id]` is the `wordpress_generations.id`. Read-only: nothing is written to Supabase or WordPress; the stored `wordpress_articles.content` is never modified.

## Description

1. Auth (`supabase.auth.getUser()`), UUID check, Zod body (`exportArticleSchema`, `lib/validations/wordpress-export.ts`), ownership (`generation.user_id`).
2. Base export from the stored article: `exportToHtmlForWordPress()` (HTML) or `exportToMarkdownForWordPress()` (Markdown), the leading H1 stripped as before.
3. `includeInternalLinks: false`, or no connected WordPress site → the base export is returned unchanged (`internalLinks.status: "skipped"`), WordPress is not contacted.
4. `includeInternalLinks: true` with a connected site → rate limit `wordpress/export` (60/hour), then `prepareArticleExport()` (`lib/wordpress/export-with-links.ts`): same context as the publish path (`buildInternalLinkContext()` — resolved focus keyword per method, `buildWordPressTags()` names, H1 title, mapped `wp_category_id`, `article_size`, current `wp_post_id` / slug excluded) and same `linkContent()` fetch / scoring / limits / anchors as described under `POST /api/wordpress/[id]/publish`. One difference: tag ids are only looked up (`findExistingTagId()`, `GET /wp-json/wp/v2/tags?search=`), never created. HTML links are `<a href="URL">anchor</a>`; Markdown links are `[anchor](URL)` (parentheses / spaces encoded) and never HTML. Markdown is scanned by block (fenced / indented code, ATX / setext headings, quotes, tables, HTML blocks, lists, paragraphs) and inline protected spans (code, images, links, autolinks, bare URLs, inline HTML, escapes): only plain text of paragraphs and list items outside the FAQ can receive a link, and a paragraph already holding a link is skipped. Headings and word count for scoring and the 3 / 5 limit come from the rendered HTML, so both formats select the same way.
5. Never blocking: WordPress unreachable or erroring → the base export with `internalLinks.status: "failed"`; logs `[wordpress export] step=internal_links_fetch http=… message=…` only.

## Request

```json
{
  "format": "markdown",
  "includeInternalLinks": true
}
```

## Response

```json
{
  "data": {
    "format": "markdown",
    "content": "A [cozy living room](https://example.com/cozy-living-room-checklist/) starts with…",
    "internalLinks": {
      "status": "inserted",
      "insertedCount": 1,
      "links": [
        { "postId": 118, "url": "https://example.com/cozy-living-room-checklist/", "anchor": "cozy living room" }
      ],
      "warnings": []
    },
    "availablePosts": 12
  },
  "error": null
}
```

`internalLinks` has the same shape and statuses as in the publish response. `availablePosts` is the number of published, allowed, non-current posts considered — `0` on a new blog (no published post), a failure or when skipped; the client uses it to tell "no published articles" from "no relevant article".

## Credits

Not applicable (no AI call).

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
forbidden
rate_limited
```

A WordPress problem is never an error: the original export is returned. On any request failure the client copies its own original export.

---

# POST /api/wordpress/[id]/rewrite

"Rewrite article" (TASK-046). Regenerates the full text of a completed article as a **new version**: a new `wordpress_generations` row (every option column copied: keyword, language, `source_type`, `research_notes`, `source_pin_ids`, `source_url`, Core Settings, Structure toggles, `seo_keywords`, `manual_external_urls`) with its own `wordpress_articles` / `wordpress_article_images` rows. `[id]` is the previous `wordpress_generations.id`. The previous version is only read — never updated or deleted — and stays in WordPress History. Nothing is sent to WordPress. No migration: the two versions are not linked in the database; the client opens the new one with `?rewrittenFrom=<previous id>` to show a link back.

## Description

1. Auth, UUID check, Zod body (`rewriteArticleSchema`, `lib/validations/wordpress-rewrite.ts`: `{ "confirm": true }` exactly — the confirmation given in the dialog; anything else → 400, no AI call).
2. Ownership (`generation.user_id`, project `user_id`), then generation and article `completed` with non-empty content, else 409 `article_not_ready`.
3. Rate limit `wordpress/rewrite` (20/hour) + trial cap, same family as the other WordPress generators.
4. `prepareRewriteSource()` (`lib/wordpress/rewrite-article.ts`): images → `{{IMAGE_N}}` markers, FAQ section → `{{FAQ}}` line, H2 headings (the reused outline), Markdown link URLs. FAQ: regenerated when `resolveArticleFaq()` finds Q/A (stored `faq` column, or the H3 FAQ section for articles before migration 039), kept verbatim when the section is not parseable, none otherwise.
5. Insert the new generation (`processing`), resolve niche context (project niche + article category's Content Streams + project niche settings) and the connected site URL.
6. One text call (`TEXT_ROLE`, `ARTICLE_MAX_TOKENS` / `_LARGE`, prompt `wordpress-rewrite-v1`, `lib/ai/prompts/wordpress-rewrite-prompt.ts`) with the original options, Brand Profile, research notes, niche blocks and the current article. No outline call, no image generation, no web search.
7. `finalizeRewrittenContent()`: stored H1 forced, every image marker exactly once (a dropped one is put back), FAQ rendered from the regenerated items (`applyFaqSection()`) or the original section put back. Quality Gate (`runArticleQualityCheck()`) with the stored title / meta title / meta description / slug, the original H2s and markers, the original links as allowed URLs.
8. Images in the previous version's storage folder (`<user>/<previous generation>/…`, removed when that version is deleted) are copied to `<user>/<new generation>/…` and the URLs replaced; other URLs (reused Pin images) are kept. A failed copy keeps the original URL and returns a warning.
9. Insert the new article (title, slug, meta title, meta description, category, featured image prompt / URL kept; no `wp_post_id`, default `publish_status`), its image rows, mark `completed`, then `saveQualityReport()` and `saveArticleFaq()` on the new rows.

## Request

```json
{ "confirm": true }
```

## Response (201)

```json
{
  "data": {
    "generationId": "uuid (new version)",
    "previousGenerationId": "uuid",
    "status": "completed",
    "quality": { "status": "passed", "qualityIssues": [], "warnings": [], "checks": [] },
    "warnings": []
  },
  "error": null
}
```

## Credits

No credit is debited (same as the other WordPress generators — credits are deferred); the call counts toward the hourly limit and free-trial generations.

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request      (confirmation missing)
not_found
forbidden
article_not_ready    (409)
rate_limited
invalid_rewrite      (422 — invalid JSON / format from the AI, new version marked failed)
generation_failed    (500 — provider error, new version marked failed)
server_error
```

On any failure the previous version is unchanged; only the new generation row is marked `failed` (visible in history, like any failed generation).

---

# POST /api/wordpress/[id]/social (removed)

Social Content Studio phase 1 (TASK-044) generated 5 unsaved Pins here. Removed in phase 2: the Pinterest card on `/wordpress/[id]` now opens `/pinterest/create?source=wordpress&articleId=<id>`, which uses `POST /api/pinterest/generate` with `wordpressArticleId` (see that endpoint) so the Pins are saved like any other generation. `lib/validations/social.ts` was removed with it.

---

# POST /api/social/medium-summary

Medium summary from a WordPress article (TASK-062): a Medium-ready title, subtitle, 300-600-word summary and a CTA to the original article, returned for copy / download and **saved to the Medium history** (`social_content_generations`, migration 045, TASK-063). **Never published**: no Medium API call, no Medium token, no WordPress write.

## Request

Exactly one source (`mediumSummaryRequestSchema`, strict):

```json
{ "wordpressArticleId": "<wordpress_generations.id>" }
```

```json
{ "wordpressPost": { "siteId": "<wordpress_sites.id>", "postId": 1527 } }
```

```json
{ "pinterestGenerationId": "<generations.id>" }
```

The third form (TASK-063) summarizes the article a Pinterest generation was made from. Used by Regenerate in the Medium history, by "Generate Medium summary" on a Pinterest generation (TASK-064) and by "From Pinterest Pins" on `/medium`.

## Description

1. Auth, JSON, Zod.
2. Rate limit `social/medium-summary` (30/hour) + lifetime trial cap (`enforceTrialLimit`), after validation.
3. Source (`lib/social/medium-summary.ts`, read-only):
   * **OmniFlow article** — `loadOmniflowArticleMediumSource()`: generation and project owned by the caller (404 / 403), article `completed` (409). If the article has a `wp_post_id`, the connection of its project (owned) is read with one `GET /wp-json/wp/v2/posts/<wp_post_id>` to get its `link`; a failed read only removes the link.
   * **Existing post** — `loadWordPressPostMediumSource()`: connection then its project owned by the caller (same checks as TASK-051), one `GET /wp-json/wp/v2/posts/<postId>` (`getWordPressPost()`; 401 / 403 / 404 / timeout / empty / password-protected → `WordPressReadError`). Language: detected from the post text (stopwords en / fr / es / de), else the project's default language.
   * **Pinterest generation** — `loadPinterestGenerationMediumSource()`: the generation must be the caller's (404 / 403); its article is loaded with one of the two loaders above — `source_wordpress_generation_id` (OmniFlow article) or `source_type = external_wordpress_post` + site + post id — else `422 no_article_source` (keyword generation: nothing to summarize). The article's project must be the generation's (`400 project_mismatch`). Pins and their destination URLs are never read.
   * The shared `WordPressArticleContext` (TASK-051) is built from the article; every text is URL-free and neutralized.
4. **Permalink** (`validateMediumPermalink()`): WordPress's own `link`, kept only when the post `status` is `publish` and the link points into the connected site (`toAllowedInternalUrl()` — same host, port, base path, http(s), no credentials). Never rebuilt from a slug. Otherwise the summary has no link and `warnings` explains it.
5. Generation (`generateText`, role `FAST`, prompt `medium-summary-v1`): the article as data between `<article>` tags, its language, the rules (summary of the key ideas, no invention, no URL / link / hashtag / HTML / CTA / Pinterest mention, natural tone, no copying). The model never receives a URL.
6. Checks (`checkMediumSummary()`): subtitle + summary 300-600 words; every number present in the article (ordered-list markers ignored); on English articles, no project detail absent from the article (TASK-051 checked vocabulary: cowl, merino, chunky, colors…); detected language = source language; at most 30 % of 10-word sequences copied verbatim. A refused or unreadable answer gets **one** corrective retry naming the problems, then `422 invalid_summary`. An article under 350 words is refused before any AI call (`422 article_too_short`).
7. Assembly (`assembleMediumSummary()`): any link / URL / HTML written by the model is removed; the CTA is added by code in the article language — EN "Want to explore the complete article? / Read the full guide on our blog →" (FR / ES / DE translated) — with the exact permalink as the **only** link.
8. **Image** (`lib/social/medium-image.ts`, `selectMediumImage()`): one image already in the article, placed after the subtitle — Markdown `![alt](url)`, HTML `<img src="url" alt="alt">`. Order: the featured image (OmniFlow article: the WordPress post's featured image when the post was read, then `featured_image_url`), else the most relevant internal image (descriptive alt, `subject` section, words of the title; ties → document order). The URL is used **exactly as found** and only if `isPublicArticleImageUrl()` accepts it: `https:`, no credentials, no IP / local host, no signed URL (`token`, `signature`, `X-Amz-*`, `X-Goog-*`, `expires`), host = the connected site (www-insensitive, subdomains accepted) — plus, for an OmniFlow article only, OmniFlow's public storage (`NEXT_PUBLIC_SUPABASE_URL` under `/storage/v1/object/public/`, `R2_PUBLIC_URL`). Alt: the image's own alt or caption when not generic (`isGenericAltText`), else built from the verified section heading / article title (`buildFeaturedImageAltText`, no AI). No image is generated, downloaded, copied to R2 / Supabase, or re-hosted; no extra request. No valid image → no image + a warning.
9. **Save** (`saveMediumSummary()` → `lib/queries/social-content.ts`, TASK-063): one insert into `social_content_generations` — user, project of the source, `platform = medium`, `status = completed`, `source_type` + source ids (OmniFlow generation; site + WordPress post id; Pinterest generation + its article's ids), source title, language, title, subtitle, Markdown, HTML, word count, image URL / alt, CTA URL. RLS also checks project and sources ownership. **A failed save never loses the summary**: it is returned with `id: null` and a warning ("could not be saved…", or "Medium history is not available yet (database migration 045 not applied)…" when the table is missing).

## Response

```json
{
  "data": {
    "title": "Bright Crochet Scarves for Cold Days",
    "subtitle": "A short tour of the colorful scarf ideas from our latest guide.",
    "markdown": "# …\n\n*…*\n\n…\n\n---\n\n**Want to explore the complete article?**\n[Read the full guide on our blog →](https://site.example/post/)\n",
    "html": "<h1>…</h1>…<a href=\"https://site.example/post/\">Read the full guide on our blog →</a></p>\n",
    "wordCount": 412,
    "ctaUrl": "https://site.example/post/",
    "imageUrl": "https://site.example/wp-content/uploads/2026/10/featured.jpg",
    "imageAlt": "Five colorful crochet scarves on a wooden bench",
    "language": "en",
    "warnings": [],
    "id": "<social_content_generations.id or null>"
  },
  "error": null
}
```

`ctaUrl` is `null` and `warnings` holds the no-permalink message when the article is not published or its link could not be verified. `imageUrl` / `imageAlt` are `null` and `warnings` holds the no-image message when no public image of the article passes the checks.

## Possible Errors

```txt
unauthorized / invalid_json / invalid_request                      401 / 400 / 400
not_found / forbidden / article_not_completed                      404 / 403 / 409
WordPress read (existing post): unauthorized / network / http      502
WordPress read: forbidden / not_found / timeout / empty_content     403 / 404 / 504 / 422
article_too_short / invalid_summary / no_article_source            422
project_mismatch (Pinterest generation and article projects differ) 400
generation_failed                                                   500
rate_limited / trial_limit
```

A save failure is not an error: `200` with `id: null` and a warning.

---

# DELETE /api/social/generations/[id]

Deletes one saved social content item — a Medium summary of `/medium` (TASK-063) or a Facebook post of `/facebook` (TASK-068). The UI always asks for confirmation first. A Facebook post already published stays on the Page; its publication record is kept.

## Description

1. Auth (`401 unauthorized`), UUID (`400 invalid_id`).
2. `deleteSocialContentGeneration()`: `DELETE … WHERE id = :id AND user_id = :caller` (+ RLS). Nothing else is touched: the source article, WordPress post, Pinterest generation and Pins stay as they are; nothing is sent to WordPress or Medium.

## Response

```json
{ "data": { "id": "<id>" }, "error": null }
```

## Possible Errors

```txt
unauthorized / invalid_id                                           401 / 400
not_found (does not exist or is not the caller's)                   404
delete_failed                                                       500
```

---

# Facebook Pages (TASK-068)

Facebook **Pages** only — never a personal profile, never a group. No scheduling (separate task). Every call to Meta is made by the server (`lib/social/meta/graph-client.ts`, native `fetch`, Graph API `META_GRAPH_API_VERSION`, default `v25.0`); the browser only talks to these OmniFlow routes and never receives a token. Tokens travel to Meta in the `Authorization` header or a POST body — never in a URL — with `appsecret_proof`. Logs carry Meta codes / `fbtrace_id` only. The WordPress article is only read (GET), never modified.

Meta errors are mapped (`lib/social/meta/errors.ts`) to fixed kinds and plain-language messages: `token_expired` (190, 102, subcodes 458-467), `permission_denied` (10, 200-299, 1705), `rate_limited` (4, 17, 32, 341, 613), `temporarily_blocked` (368), `page_unavailable` (803, 100/33), `duplicate_post` (506), `invalid_link` (1609005), `invalid_image` (324), `timeout` / `network` (a write that may have been applied — `ambiguous`), `oauth_failed`, `unknown`. Meta's own message text is never returned or logged.

Meta permissions requested (`META_PAGE_SCOPES`, strictly minimal): `pages_show_list` (list Pages), `pages_manage_posts` (post), `pages_read_engagement` (required by the previous one; reads recent Page posts to settle a timeout), `pages_manage_engagement` (first comment), `pages_read_user_content` (required by the previous one; reads the post's comments to settle a timeout). `business_management` only when the person asks for it after Meta returned no Page (Pages owned by a Business Portfolio). With Standard Access only people with a role on the Meta app can connect; other users need Advanced Access (App Review + Business Verification).

Server configuration (`.env.example`): `META_APP_ID`, `META_APP_SECRET`, optional `META_GRAPH_API_VERSION`, `SOCIAL_TOKEN_ENCRYPTION_KEY`. Missing → generation still works; connection / publication routes answer `503 meta_not_configured` (or redirect with `reason=not_configured`).

## POST /api/social/facebook-post

Generates and saves one Facebook Page post from a WordPress article. Body — exactly one source, same schema as Medium (`mediumSummaryRequestSchema`): `{ "wordpressArticleId" }`, `{ "wordpressPost": { "siteId", "postId" } }` or `{ "pinterestGenerationId" }` (a Pinterest generation made from an article).

1. Auth, JSON, Zod (`400`). Rate limit `social/facebook-post` 30 / hour + lifetime trial cap (same as Medium).
2. `loadFacebookPostSource()`: the Medium loaders (ownership of article / connection / project / Pinterest generation, WordPress GET only, `WordPressArticleContext`, `validateMediumPermalink`, article images) + project niche, niche settings, Brand Profile and the live Content Streams of the article's category (OmniFlow category, or the project categories mapped to the post's WordPress terms).
3. `generateFacebookPost()`: prompt `facebook-post-v1` (role FAST; article as data, URL-free; niche blocks + `<facebook_rules>`; Brand Profile), JSON `{ post, cta, firstComment }`, cleaned (Markdown, HTML, every URL / domain removed — `lib/social/facebook-text.ts`), checks: 30-180 words, every number present in the article, TASK-051 vocabulary on English articles, language, ≤ 30 % verbatim 10-word sequences, no "link in the comments / bio". One corrective retry, then `422 invalid_post`. Article under 120 words → `422 article_too_short`.
4. Saved in `social_content_generations` (`platform = facebook`): post, CTA, first-comment lead-in, `link_placement` (`first_comment` when a permalink exists, else `none`), `cta_url` = validated permalink, article image, language, Content Stream.

Response: `SavedFacebookPost` — `{ id, title, post, callToAction, firstCommentText, linkPlacement, ctaUrl, imageUrl, imageAlt, language, wordCount, contentStreamId, warnings[] }` (`id: null` + warning when the save failed — e.g. migration 046 not applied). Nothing is published.

Errors: `unauthorized` 401 · `invalid_json` / `invalid_request` 400 · rate / trial limit 429 / 403 · `forbidden` 403 · `not_found` 404 · `article_not_completed` 409 · `article_too_short` / `invalid_post` / `no_article_source` 422 · WordPress read errors (as Medium) · `generation_failed` 500.

## PATCH /api/social/generations/[id]

Edits a saved Facebook post before publication. Body (strict): `{ "post": string 1-3000, "callToAction": string ≤ 160, "firstCommentText": string ≤ 160, "linkPlacement": "first_comment" | "main_post" | "none" }`. No field may contain a URL or domain (`400 invalid_request` — "OmniFlow adds the article link itself"). Without a permalink only `none` (`422 link_unavailable`). Refused once the post is on Facebook or while its result is being checked (`409 already_published` — editing is allowed only before any publication or after a failure that left no post). Only the caller's own Facebook row (`404 not_found`). Returns the updated row.

## POST /api/social/generations/[id]/publish

"Publish to Facebook" — manual, after a confirmation dialog. Body (strict): `{ "connectionId": uuid, "confirm": true }`. `maxDuration` 60 s.

1. Auth, UUID, Zod (`400`). Rate limit `social/facebook-publish` 20 / hour (separate from generation; no trial cap — no AI cost).
2. The content must be the caller's Facebook row, `completed` (`404` / `422 not_publishable`). The connection is the **Page the person chose** (TASK-102: any connected Page of the project): it must be the caller's and belong to the content's project (`409 no_page_connected`), not `expired` / `revoked` (`409 connection_expired` / `connection_revoked`). One draft → one Page: `409 other_page_publication` (message names the Page and points to "Create new post with this image" — the UI shows it with a link to that action) while the draft is scheduled, publishing, published, partially published or unknown on another Page (a cancelled schedule or a failure without post does not block); `500 publications_unreadable` when that cannot be checked (fails closed). Meta configured (`503 meta_not_configured`). Token decrypted on the server (`409 connection_expired` when unreadable).
3. `publishFacebookContent()` (`lib/social/facebook-publish.ts`):
   * a `social_publications` row `publishing` is inserted (UNIQUE content + Page — a concurrent click gets `409 in_progress`; an existing published / partial row `409 already_published`; an existing failed row is retried);
   * the post: `POST /{page-id}/photos` (`url` = article image, `caption` = message) when there is an image, else `POST /{page-id}/feed` (`message`). Message = post + CTA (+ permalink when `main_post`). Its id (and `GET /{post-id}?fields=permalink_url`) is saved **before** anything else (`published`);
   * when `first_comment`: `POST /{post-id}/comments` with lead-in + permalink. Failure → `partial` (`comment_status` failed / unknown) — the post stays published.
   * Post refused → `failed`, no comment. Timeout / network on a write → `unknown`.
4. A `token_expired` answer marks the connection `expired`; `page_unavailable` / `permission_denied` mark it `error`.

Response: `{ "publication": SocialPublication (without locked_at), "warning": string | null }` — `warning` is the plain-language message of the step that failed (the request itself succeeded).

## POST /api/social/publications/[id]/retry

Retry of the post step (status `failed`, `unknown`, or `publishing` with a lock older than 90 s). Body `{ "confirm": true }`. Same auth, rate limit and connection checks (the publication's own connection, same Page — TASK-102: never another Page of the project; when its connection was deleted and the **same** Page was reconnected in the same project, the row is linked to the new connection first; otherwise `409 no_page_connected`). An `unknown` / interrupted attempt first reads `GET /{page-id}/published_posts` (since the attempt − 5 min) and adopts a post with the exact same text — it is **never posted twice**; if no post matches (`error_code` `post_not_found`, the response `warning` explains it) or Facebook cannot be read, the row stays `unknown` and nothing is posted (TASK-100 fix, 2026-11-15 — before, a post not found was sent again). A `failed` attempt is sent again (with the current, possibly edited, text). Errors: `409 already_published` / `in_progress`, as above.

## POST /api/social/publications/[id]/retry-comment

"Retry comment" — the first comment only (post already on Facebook, `comment_status` failed / unknown / stale pending). Body `{ "confirm": true }`. Always on the publication's own Page (same rule as Retry). The post is never sent again. An `unknown` comment is first looked up in `GET /{post-id}/comments` (same text, written by the Page). Errors: `409 comment_not_retryable` / `in_progress`.

## POST /api/social/generations/[id]/schedule

"Schedule" (TASK-100). Body `{ "connectionId": uuid, "date": "YYYY-MM-DD", "time": "HH:MM", "timeZone": IANA zone, "confirm": true }` (strict). Same auth, ownership, completed-content, project-Page (the chosen Page of the project), one-Page-per-draft (`409 other_page_publication`), connection-status checks and `social/facebook-publish` rate limit as publish; the chosen Page is frozen on the row (`external_account_id`, `connection_id`) — a later change of the project's category → Page suggestion never moves it; refused when the link is in the first comment and the Page lacks `pages_manage_engagement`. The wall-clock time is converted to UTC in the given zone (`lib/social/schedule-time.ts`); past, < 5 minutes, > 90 days ahead or a time skipped by a clock change → `422 invalid_schedule`. **No Meta call and no token read**: the row is saved `scheduled` with the exact text / image / comment of Publish now (`publicationContent()`), `scheduled_at` (UTC) and `scheduled_timezone`. A `cancelled` row, or a `failed` one without post, is scheduled again with the current text. Response `{ publication, warning: null }`. Errors: `409 already_scheduled` / `post_not_retryable` / `no_page_connected` / `comment_not_allowed`, `503 meta_not_configured`.

## POST /api/social/generations/[id]/image-variants

"Generate image variants" (TASK-101). Body `{ "count": 1 | 2 | 3, "confirm": true }` (strict). Auth, valid id, Zod, hourly rate limit `social/facebook-image-variants` (10 / h per request), the caller's own Facebook draft (`404 not_found` otherwise). Allowed whatever the publication status (since the TASK-101 extension, 2026-11-18): generating never changes the draft or its publication — a published or scheduled post keeps its content, and the new images can start new posts. **Quota before any call**: `reserveTrialUnits()` reserves `count` trial units at once (1 unit per image call, atomic — `reserve_trial_usage`, migration 050) → `403 trial_limit_reached` when not enough remain, `503 quota_unavailable` when it cannot be checked (nothing generated). Then one `generateImage()` call per angle (`hero`, `lifestyle`, `detail` — first `count`), size `1024x1536`, prompt from the draft's title + plain text (no URL, no visual reference), optimised to `facebook-feed-portrait` (4:5 JPEG 1024x1280) and stored under `images/facebook/` (R2) or `generated-images` (Supabase). Response `{ batchId, unitsUsed, variants: [...], failures: [{ position, angle, message }] }` — partial failure keeps the successful variants. **The draft's image is not changed, no Meta / WordPress call, no `social_publications` write.**

## POST /api/social/generations/[id]/derived-posts

"Create new post with this image" (TASK-101 extension / TASK-103, migration 051). Body `{ "variantId": uuid | null, "requestId": uuid, "confirm": true }` (strict; `variantId` null = the draft's WordPress image; `requestId` generated once per confirmation by the UI). Auth, Zod, the caller's own Facebook draft (`404 not_found`), usable even when that draft is published or scheduled. Order: (1) a draft already created with this `requestId` → returned as is (`reused: true`, no AI call, no quota) — or `409 request_reused` if it belongs to another draft; (2) the image: a variant of this draft or the variant this draft was itself created with, of the same user (`404 variant_not_found`), or its WordPress image (`422 no_image` when none); (3) the source article still exists (`409 source_unavailable`); (3b) **atomic reservation of `requestId`** (`social_draft_creation_requests`, migration 052) — an identical request still running → `409 request_in_progress` ("This post is still being written…"), still `pending` after 120 s → `409 request_expired` (never taken over: no second AI call), the same id for another draft → `409 request_reused`, a finished one → its draft (`reused: true`); only a reservation released before anything was consumed (quota refused) is taken over; 052 missing → `503 migration_required` (nothing generated); after a successful AI call a save error is retried in place (no new AI call) — if it keeps failing, `500 save_failed` and the id stays consumed (never billed twice); (4) **existing text limits**: `checkRateLimit('social/facebook-post', 30 / h, enforceTrialLimit)` — 1 unit per request, before any read or AI call (`429` / `403 trial_limit_reached`); (5) the article is re-read (same loaders as `POST /api/social/facebook-post`) and one post is written for the image's visual angle, knowing the article's earlier posts (`facebook-post-v1` + angle guidance + `<previous_posts>`; up to 2 AI text calls, a near-copy of an earlier post is sent back once). The new row: same project and source columns, `image_url` = the reused image (no image call, no file copy), `source_image_url` = the WordPress image, `derived_from_generation_id`, `origin_image_variant_id`, `visual_angle`, `creation_request_id`. Response `{ draft, reused }`. **The original draft, its publication and its variants are only read; no Meta call, no `social_publications` write.** Errors also `422` from the generator (`article_too_short`, `invalid_post`), `503 migration_required` (051 missing).

## PATCH /api/social/generations/[id]/image

Choose the draft's image (TASK-101). Body `{ "variantId": uuid | null }` (strict; `null` = back to the WordPress image). Auth, Zod, rate limit `social/facebook-image-select` (60 / h), the caller's own Facebook draft. The variant must belong to **this draft and this user** (`404 variant_not_found` otherwise). `409 image_locked` as above. Updates only `image_url`, `image_alt`, `selected_image_variant_id` (and, the first time, `source_image_url` / `source_image_alt` = the WordPress image). Response: the updated draft. No Meta / WordPress call, no `social_publications` write; Publish now and Schedule then send the selected image.

## PATCH /api/social/publications/[id]/schedule

"Reschedule" — body `{ "date", "time", "timeZone", "confirm": true }`. Only while `scheduled` (conditional update); refused with `409 page_disconnected` / `page_replaced` / `connection_expired` when the publication's Page is no longer connected to the project (never moved to another Page). TASK-102: when the Page was disconnected then reconnected (same Page, same project), Reschedule is the explicit confirmation that links the row to the new connection; the cron then publishes it on that Page. Errors: `409 not_scheduled` (already claimed by the cron, published or cancelled), `422 invalid_schedule`.

## POST /api/social/publications/[id]/cancel

"Cancel schedule" — body `{ "confirm": true }`. `scheduled` → `cancelled` (conditional update); a cancelled row is never claimed by the cron. `409 not_scheduled` when too late (already publishing).

## GET /api/cron/facebook-scheduled

Facebook scheduling queue (TASK-100), called by an external scheduler (the operator's VPS crontab, every 5 minutes — not enabled yet; no Vercel cron). **Not a user route**: no session (the proxy lets `/api/cron/` through); requires `Authorization: Bearer <CRON_SECRET>` (constant-time compare; missing secret → `503 cron_not_configured`, wrong one → `401`). Service-role client; at most 5 due rows (oldest first), each claimed with a conditional update `scheduled → publishing` (`scheduled_at <= now`), so overlapping runs never publish twice. Before any Meta call the row's connection is re-read (by id + user): missing, other Page, other project, `expired` / `revoked`, deleted content or Meta not configured → `failed` with a plain message, nothing sent. Otherwise the TASK-068 post step runs unchanged: post → id saved → first comment; comment failure → `partial` ("Retry comment"); timeout → `unknown` ("Retry" checks the Page first) — the cron never retries on its own. Response `{ data: { due, ran, blocked, skipped, errors } }`; logs carry counts only.

## GET /api/social/connections

The caller's connected Facebook Pages — safe columns only (Page id and name, status, granted permissions, dates); the token column is never selected (the session role cannot read it). `503 migration_required` before migration 046.

## GET /api/social/connections/facebook/oauth/start?projectId=<uuid>[&business=1]

Full-page navigation (never `fetch`). Checks the session and the project, rate limit `social/facebook-connect` 20 / hour, sets the encrypted httpOnly cookie `omniflow_meta_oauth` (anti-CSRF `state`, user, project; 10 min, path `/api/social/connections/facebook`) and redirects to the Facebook Login dialog with `META_PAGE_SCOPES` (+ `business_management` with `business=1`). On a problem: redirect to `/facebook?connect=error&reason=<code>` (`invalid_project`, `not_configured`, `rate_limited`).

## GET /api/social/connections/facebook/oauth/callback

Meta's redirect. Checks the `state` against the cookie (same user, not expired, constant-time compare), exchanges the code (`POST /oauth/access_token`, secret in the body) then for a long-lived user token (`fb_exchange_token`), reads `GET /me/permissions` and requires `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`. The user token is kept only in the encrypted httpOnly cookie `omniflow_meta_pending` (10 min) — nothing is written to the database. Redirects to `/facebook?connect=select&projectId=<id>`, or `connect=error&reason=` `state_mismatch` / `denied` / `oauth_failed` / `missing_permissions` / `not_configured`. No token, code or Meta message is ever put in the URL.

## GET /api/social/connections/facebook/pages?projectId=<uuid>

Pages the person manages (`GET /me/accounts`, with the pending cookie's user token): `{ pages: [{ id, name, canPublish }], canComment }` — `canPublish` = task `CREATE_CONTENT`; `canComment` = `pages_manage_engagement` granted. Never a token. `409 selection_expired` without a valid pending cookie for this user and project; Meta errors → `502 <kind>`.

## POST /api/social/connections/facebook/select

Body (strict): `{ "projectId": uuid, "pageId": digits }`. Project ownership (`404`), pending cookie (`409 selection_expired`). The Pages are read again on the server; the Page must be in the list (`404 page_not_found`) with `CREATE_CONTENT` (`403 page_not_publishable`). Only that Page's token is stored, encrypted (`SOCIAL_TOKEN_ENCRYPTION_KEY`), with the service-role client (TASK-102, migration 053: upsert on project + platform + Page — a new Page is added next to the project's other Pages; a Page already connected to the project is refreshed in place: same id, new token, status `active`, no duplicate). `500 save_failed` when the row cannot be written (e.g. migration 053 not applied). The pending cookie is cleared; the user token is discarded. Returns the safe connection row.

## POST /api/social/connections/[id]/verify

One read `GET /{page-id}?fields=id,name` with the stored Page token. Saves the status: `active`, `expired` (token error or unreadable token), `error` (Page unreachable / permission); a temporary Facebook problem keeps the previous status. Response `{ status, message }`.

## DELETE /api/social/connections/[id]

"Disconnect Page": deletes the caller's connection (one Page — the project's other Pages stay connected) and its encrypted token (`404 not_found` otherwise). Scheduled posts of that Page are not sent while it is disconnected (blocked `page_disconnected` at their time) — never on another Page. Posts already on Facebook stay there; publication records keep their history (`connection_id` set to NULL). Removing OmniFlow's access on Facebook's side is done by the person in their Facebook settings.

---

# POST /api/wordpress/[id]/publish

Publish an article to its project's connected WordPress site via the REST API (TASK-035). `[id]` is the `wordpress_generations.id`, matching the existing `DELETE /api/wordpress/[id]`.

## Description

Steps 1–2 run in parallel with tags / internal links within the time budget since TASK-FIX-059 (see "Time budget" below).

1. Uploads the featured image (if any) to the WP media library. Since TASK-FIX-059 a failure or timeout is **not** fatal: `featured_media` has no URL-fallback on the WP side, so the post is sent without it (an existing featured image is kept on an update) and a warning is returned.
   Alt text (TASK-FIX-057, `lib/wordpress/image-alt-text.ts`): every upload sends `alt_text` as a query parameter of `POST /wp-json/wp/v2/media`; when the response does not echo it, one `POST /wp-json/wp/v2/media/{id}` `{ "alt_text" }` follows. Featured image: the article H1 (article language), plus the resolved focus keyword once when the H1 does not already contain it, max 125 chars, generic values ("featured image", "image 1", "generated image"…) never sent. Internal images: their stored `wordpress_images.alt_text`, or the featured value when generic. No AI or vision call; the stored article is never modified. Alt text not saved → warning in `warnings`, never blocking.
2. Uploads internal/body images to the WP media library (same alt text rule), rewriting their URLs in the post content on success — a failure on any individual internal image is non-fatal, the original (already public) Supabase Storage URL is kept in the content instead.
3. Resolves the article's mapped WordPress category (`wp_category_id`); an unmapped category is omitted from the payload (WordPress defaults to "Uncategorized"), non-fatal.
4. Computes `status`/`date` from `mode` and calls `POST /wp-json/wp/v2/posts` (or `POST /wp-json/wp/v2/posts/{id}` to update, if `wp_post_id` is already set — falling back to create on a 404). The post body is `exportToHtmlForWordPress()` (TASK-FIX-008), not the plain `exportToHtml()` used for OmniFlow's own reading view — it strips the leading `# {title}` line from `content` first, since the post's `title` field (rendered as an H1 by the WP theme) already carries it; sending both stacked two H1s on the published page.
   Payload (TASK-FIX-049, `lib/wordpress/publish-post.ts`): `title` = the H1 `article.title` (no longer `meta_title`, which is reserved for Rank Math), `content`, `excerpt` = `meta_description`, `slug` = `wordpress_articles.slug` sent explicitly (WordPress never re-derives it from the title), `categories`, `tags`, `featured_media`, `status`, `date`.
   Focus keyword (`resolveFocusKeyword()`, TASK-FIX-050): Keyword method → `wordpress_generations.keyword`; URL method → the same column only once the generation is `completed` (the AI-resolved keyword), never a URL or the `Pasted content` placeholder; Pins method → never `wordpress_generations.keyword` (a synthesized "Pin title + Pin title" label) but the source Pinterest `generations.keyword`, read via `pins.generation_id` by `getPinsSeoSource()` (`lib/queries/wordpress.ts`) — only when every selected Pin shares one keyword. Empty, URL-like or > 200-character values are rejected; no reliable value → no focus keyword and a warning.
   Tags (`lib/wordpress/tags.ts`): built only from stored data, in this order — `seo_keywords`, the selected Pins' `pins.keywords` (Pins method), the resolved focus keyword (articles store no tags) — no AI call, no minimum, max 8, deduplicated case/space/hyphen-insensitively, empty, placeholder and > 60-character values dropped, original casing kept, the pin-title label never used. No tag at all → the post is sent without `tags` and a warning is returned. Each name is looked up with `GET /wp-json/wp/v2/tags?search=` (exact case-insensitive name match) and reused, else created with `POST /wp-json/wp/v2/tags`; a tag WordPress refuses to create is skipped, never blocking.
   Internal links (TASK-FIX-051, `lib/wordpress/internal-links.ts`), after the tags are resolved and before the post is sent: `GET /wp-json/wp/v2/posts?status=publish&per_page=100&page=N&_fields=id,link,slug,title,excerpt,categories,tags,status` (never the post content), following `X-WP-TotalPages`, at most 5 pages (500 most recent posts), 8 s per request and 15 s in total. Kept: `status: publish` only, not the post being updated (`wp_post_id`, or the same slug), and only `link` values on the configured site (same host, `www.` ignored, same port, under the site's base path, http/https, no credentials) — the canonical `link` is used as is, never rebuilt from a slug; other URLs are ignored with a warning. Deterministic scoring, no AI call: primary keyword (the resolved focus keyword) in the post title/slug +6 or excerpt +3; each SEO keyword (the tag names) in title/slug +4 or excerpt +2 (max 8); shared significant words between the article title + H2/H3 and the post title +1 each (max 4); shared category +2; shared tags +2 each (max 4). A post needs a lexical score ≥ 2 and a total ≥ 4. Limit: 3 links for a `small` article (or < 1000 words when no size is stored), 5 for `medium` / `large`. The HTML is tokenized (tags vs text, quoted attributes intact) and only text nodes inside `<p>`/`<li>` are touched: never in headings, existing links, images/figures, code, quotes, tables, or the FAQ section (from an FAQ H2/H3 to the next H2); never in a paragraph that already contains a link; one link per paragraph, per post and per URL (URLs already linked in the article are skipped). The anchor is a phrase present in the text — the matched keyword or the longest 2–6-word phrase of the target title — with its original casing; generic anchors ("click here", "cliquez ici", "read more"…) are refused. No match → HTML unchanged. Never blocking: a WordPress error sends the post without new links (`status: "failed"` + warning); logs carry step, HTTP code and message only.
5. Rank Math (`lib/wordpress/seo/rank-math.ts`), after the post exists: `GET /wp-json/rankmath/v1` checks that `/rankmath/v1/updateMeta` is exposed for `POST`, then `POST /wp-json/rankmath/v1/updateMeta` with `{ "objectType": "post", "objectID": <wp post id>, "meta": { "rank_math_title": getMetaTitle(article), "rank_math_description": meta_description, "rank_math_focus_keyword": keyword } }` (`rank_math_canonical_url` only when explicitly provided — never today). Empty values are omitted, never sent (Rank Math deletes a meta sent empty); `permalink` is never sent. Route and args (`objectType` string, `objectID` integer, `meta`) verified on the connected site's public namespace index — Rank Math 1.0.279 + PRO, 2026-09-26. Never blocking: namespace absent → warning "Rank Math was not detected."; route missing, HTTP error or `false` answer → warning "Rank Math metadata could not be saved." and a log line with only step, article/post ids, HTTP code and message. The post, slug, content and tags stay as sent; a retry updates the same post and overwrites the same meta keys.
5b. FAQPage JSON-LD (TASK-FIX-055, `lib/wordpress/faq-schema.ts`). Rank Math only outputs a FAQPage for its own FAQ block or a FAQ schema added by hand; OmniFlow sends plain HTML and writes only title / description / focus keyword, so it adds one `<script type="application/ld+json">` FAQPage after the body (after internal linking) — never when `include_faq` is `false`, the FAQ is empty / invalid / absent, the HTML already contains a Rank Math / Yoast FAQ block or a FAQPage schema, or a saved question/answer is not visible in the content. Built from `wordpress_articles.faq` only (legacy rows: read-only parse of the H3 FAQ section), as plain text (links kept as anchor text, no URL except `@context`), `<`, `>`, `&`, U+2028/2029 escaped as JSON unicode sequences. The post's saved `content.raw` must still contain the exact script; otherwise (kses without `unfiltered_html`, or no raw content returned) the same post is re-sent without it, a warning is returned and a log line carries only step, ids and result. Republishing replaces the content, so a post never holds two schemas.
6. Persists `wp_post_id` / `publish_status` / `published_at` / `scheduled_at` (migration 020, TASK-FIX-007 — the WP-side target datetime, only set for `mode: "schedule"`, cleared otherwise), or `publish_status: 'failed'` + `publish_error` on failure — never a silent failure.

## Idempotency, lock and uncertain outcomes (TASK-FIX-058)

* **Lock** (migration 042): before any WordPress call, `acquirePublishLock()` sets `publish_status = 'publishing'` + `publish_started_at = now()` in one conditional UPDATE (only when no other publish is active, or the active one is older than 90 s). Busy → `409 publish_in_progress`. Released (`publish_started_at = null`) by every terminal write. Column missing (042 not applied) → logged `step=publish_lock result=unavailable_migration_042_not_applied`, publish continues without the lock.
* **Reconciliation** (`lib/wordpress/publish-reconcile.ts`): when `wp_post_id` is empty, `GET /wp-json/wp/v2/posts?slug=<slug>&status=any&context=edit` (read-only, trash excluded). A post is adopted only if its slug (decoded, case-insensitive like WordPress) **and** raw title (trimmed) match the article exactly and no other article of the same project holds its id (`isWordPressPostIdClaimed()`); oldest match first; a claim check that errors means "not adopted". Same slug with another title → never adopted. Lookup failure → normal creation. Adopted → updated with this attempt's payload.
* **Immediate id save**: every id obtained (created, updated, adopted) is written to `wordpress_articles.wp_post_id` before the FAQ re-send, Rank Math and the final write. Failures and uncertain outcomes never clear a known id.
* **Timeouts** (`WORDPRESS_TIMEOUTS_MS`, `lib/wordpress/rest-client.ts`): image download 15 s, media upload 25 s, alt-text update 8 s, tag lookup/create 8 s, post create/update 20 s, slug lookup 8 s, each Rank Math call 10 s — ceilings, further capped by the time budget (see "Time budget"). Errors carry a `kind`: `http`, `timeout`, `network`, `invalid_response` (2xx whose JSON is unreadable or has no post id — never a raw `SyntaxError`) or `budget` (not sent, no time left).
* **Create whose answer is lost** (timeout, network, invalid 2xx) or 5xx: reconciliation by slug + exact title first. Found → adopted, saved, updated. 5xx and confirmed absent → `502 publish_failed`. Timeout / network / invalid 2xx with nothing found, or the lookup itself failing → `504 publish_uncertain` (`publish_status = 'uncertain'`) — never retried automatically. An update (known id) that times out → `504 publish_uncertain` with the id kept.
* **Logs**: one line per step — `[wordpress publish] attempt=<uuid> generation=<id> article=<id> step=<supabase_load|publish_lock|media_featured|media_internal_item|media|tags|reconcile_before_create|internal_links|post_create|post_update|reconcile_after_create|save_post_id|faq_resend|rank_math|save_final|lock_release|publish_end> ms=<n> [http=<n>] [wp_post_id=<n>] [count=<n>] [result=<code>]`. `result=time_limit` marks a step skipped or cut by the time budget. Never credentials, content or HTML.

## Media reuse (TASK-FIX-060)

Before any `POST /wp-json/wp/v2/media`, each image (featured and internal, every method — Keyword, Pins, URL, rewritten versions) goes through `obtainReusableMedia()` (`lib/wordpress/media-reuse.ts`) with the site's `wordpress_media_assets` mapping (migration 043, see `docs/DATABASE.md`):

* Key: `resolveSourceAsset()` (`lib/wordpress/media-source.ts`) — `storage:<bucket>/<path>` for Supabase Storage URLs and declared CDN origins (`{ baseUrl, bucket }`), `url:<host><path>` otherwise. The URL downloaded stays the stored one; CDN URLs must be public, stable and without short expiry. Stored article URLs and already-exported content are never rewritten.
* Mapped on the connected site URL → `GET /wp-json/wp/v2/media/<id>?context=edit&_fields=id,source_url,media_type,alt_text` (8 s, `WORDPRESS_TIMEOUTS_MS.mediaLookup`, capped by the budget). Found image → reused, its current `source_url` replaces the internal image URL, `featured_media` = the same id; missing alt text completed with `POST /wp-json/wp/v2/media/<id>` (an update, never a new upload). 404 / 410 / 400 / not an image → one new upload, mapping updated; the old attachment is never deleted. Check timeout / 5xx / auth error → reused unverified.
* Not mapped → claim row inserted (unique `(wordpress_site_id, source_asset_key)`), image downloaded and hashed (SHA-256); a completed row with the same hash on the same site, still found on WordPress, is reused; else uploaded. The mapping is saved at once, before the post. Unique collision → the row is re-read and its attachment reused, waiting for a claim in progress (500 ms polls, bounded by the preparation deadline — out of time = the usual "could not be uploaded" fallback, never a second copy). Claim older than 90 s → taken over. A failed upload removes its own claim row (or frees the claim of a mapped row).
* Migration 043 not applied, or any database error → upload exactly as before, logged once `step=media_reuse result=unavailable_migration_043_not_applied` (or `store_error`); the publish never fails because of the mapping. Warnings are unchanged: shown only when an image could not be put on WordPress.
* Logs: `media_featured` / `media_internal_item` `result=uploaded|reused|reused_hash|reused_unverified`, `media_verify`, `media_reuse_claim result=collision`, `media_reuse_wait result=time_limit`, `media_reuse count=<reused> result=done|unavailable` — ids and codes only, never URLs, credentials or content.

## Time budget (TASK-FIX-059)

The route never relies on per-request timeouts alone: `createPublishBudget()` (`lib/wordpress/publish-budget.ts`) derives deadlines from `maxDuration` (60 s, unchanged): end = start + 60 s − 5 s safety margin; **finish** = end − 4 s (final save, lock release, JSON answer) = 51 s; **post** = finish − 6 s (one reconciliation lookup after a lost answer) = 45 s; **preparation** = post − 20 s (the post write's own slot) = 25 s. Every WordPress call takes a timeout capped to the time left before its deadline and is not started below 2 s (5 s for a write — a shorter write could only end "uncertain"). A write never sent for lack of time has error kind `budget`: a known outcome (`502 publish_failed`), never `uncertain`.

1. **Preparation** (by 25 s), in parallel: media uploads (`lib/wordpress/publish-media.ts`, at most 3 at a time, featured first) ∥ tags (3 at a time) → internal links ∥ reconciliation lookup. Internal image URLs are replaced by inert placeholder tokens before the HTML export so links can be inserted while uploads run; each token becomes the uploaded URL or, on failure/timeout, the original Supabase Storage URL (as before). Images whose URL is not in the content are not uploaded. Featured image failed / out of time → post sent **without** `featured_media` (an existing featured image is left untouched on an update) + warning "Featured image could not be uploaded — the post was sent without a new featured image.". Tags not tried in time → "Some tags were skipped because the time limit was reached."; internal links not done in time → status `skipped` + "Internal links were skipped because the time limit was reached.".
2. **Post** create/update (by 45 s), then `wp_post_id` saved at once (unchanged). Reconciliation and idempotency rules above are unchanged.
3. **Secondary steps** (by 51 s): FAQ re-send — without time for a write, skipped with "WordPress filtered the FAQ schema and there was no time left to re-send the post without it — publish again to fix it."; Rank Math — not awaited past the deadline, "Rank Math metadata was skipped because the time limit was reached — publish again to save it.".

A success with warnings keeps `published` / `scheduled` / `draft`. `failed` = post neither created nor updated; `uncertain` = outcome unknown after reconciliation. Every terminal write goes through `saveTerminal()` (final status + lock release, errors logged, never replacing the response); a `finally` frees the lock alone (`publish_started_at = null`) when that write failed. The Publish control shows "Published to WordPress" / "Published, but …" (one known warning) / "Published to WordPress with N warnings." / "Publication status is uncertain. Check WordPress before retrying." / the failure message.

## Errors

| Status | `error.code` | Meaning |
|---|---|---|
| 409 | `publish_in_progress` | Another publish of this article holds the lock. Nothing sent to WordPress. |
| 502 | `publish_failed` | Real failure — the post was neither created nor updated (credentials, WordPress refusal, 5xx with the post confirmed absent, or "Not enough time left to send the post to WordPress." when the budget ran out before the write was sent). Since TASK-FIX-059 a featured image upload failure is **not** a failure (warning). `publish_status = 'failed'`, `wp_post_id` kept if known. |
| 504 | `publish_uncertain` | WordPress did not confirm the outcome. `publish_status = 'uncertain'`, `wp_post_id` kept if known. The Publish control shows "Publication status is uncertain. Check WordPress before retrying." — a non-JSON 5xx (platform timeout) or a network error is shown the same way. A retry reconciles first and never creates a duplicate of a post it can find. |

## Request

```json
{
  "mode": "draft",
  "scheduledDate": "2026-08-01",
  "scheduledTime": "09:00"
}
```

`scheduledDate`/`scheduledTime` are required (and validated to be in the future) only when `mode` is `"schedule"`. `mode: "schedule"` maps to WordPress `status: "future"` with `date` formatted as `YYYY-MM-DDTHH:MM:SS` (no timezone suffix — WordPress interprets this as site-local time and auto-publishes via WP-Cron with zero further action from OmniFlow).

## Response

```json
{
  "data": {
    "wpPostId": 42,
    "publishStatus": "scheduled",
    "publishedAt": null,
    "viewUrl": "https://example.com/?p=42",
    "rankMath": "saved",
    "internalLinks": {
      "status": "inserted",
      "insertedCount": 1,
      "links": [
        { "postId": 118, "url": "https://example.com/cozy-living-room-checklist/", "anchor": "cozy living room" }
      ],
      "warnings": []
    },
    "faqSchema": "added",
    "warnings": []
  },
  "error": null
}
```

`faqSchema` (TASK-FIX-055) is `"added"` (kept by WordPress), `"not_added"` (no schema decided) or `"removed"` (filtered by WordPress, post re-sent without it + warning "The FAQ schema was filtered out by WordPress — the post was sent without it."). Never turns a publish into `publish_failed`, except when the re-send itself fails.

`rankMath` is `"saved"`, `"not_detected"` or `"failed"`; `warnings` holds the non-blocking messages shown as warning toasts by the Publish control — Rank Math not detected / not saved, "No reliable tags found — the post was sent without tags.", "Tags could not be found or created on WordPress — the post was sent without tags." and "No reliable focus keyword found — the Rank Math focus keyword was left empty.". A Rank Math problem never turns a publish into `publish_failed`.

`internalLinks.status` (TASK-FIX-051) is `"inserted"` (at least one link added), `"none"` (no relevant post / no usable anchor — content unchanged), `"skipped"` (not run — empty content) or `"failed"` (posts could not be loaded — content unchanged). Its `warnings` (posts not loaded, some pages not loaded, only the 500 most recent posts considered, N URLs ignored) are also appended to the top-level `warnings`. An internal-links problem never turns a publish into `publish_failed`.

## Credits

Not applicable.

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
forbidden
rate_limited
no_connection
publish_failed
```

On `publish_failed`, the error message is surfaced verbatim to the user and also persisted to `wordpress_articles.publish_error`; a 401/403 from WordPress specifically yields "WordPress rejected the connection credentials — reconnect in Project settings" rather than a generic message.

---

# GET /api/pinterest/pin-images

List all image versions for a pin.

## Request

Query parameter: `?pinId={uuid}`

## Response

```json
{
  "data": {
    "versions": [
      {
        "id": "uuid",
        "pin_id": "uuid",
        "url": "https://...",
        "is_active": true,
        "version": 2,
        "created_at": "..."
      }
    ]
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_request
not_found
forbidden
```

---

# PATCH /api/pinterest/pin-images/[id]

Set an image version as the active image for its pin.

Updates `pins.media_url` to the selected version's URL.

## Response

```json
{
  "data": {
    "pinId": "uuid",
    "activeImageId": "uuid",
    "url": "https://..."
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
```

---

# DELETE /api/pinterest/pin-images/[id]

Delete an image version. Cannot delete the only remaining version.

If the deleted version was active, the most recent remaining version is promoted.

Deletes the image file from Supabase Storage.

## Response

```json
{
  "data": {
    "deleted": true
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
invalid_request (cannot delete only version)
```

---

# PATCH /api/pinterest/pins/[id]

Manual edit of a saved Pin's text (TASK-044 phase 2, result cards of `/pinterest/create`), or of its destination URL (TASK-071: "Add destination URL" for selected Pins — one PATCH per Pin — and "Edit destination URL" in the Pin detail). No AI call.

**Destination URL body** — a body with a `linkUrl` key is a link edit: `{ "linkUrl": "https://example.com/article/" }` sets or replaces it, `{ "linkUrl": null }` or `""` removes it (`updatePinLinkSchema`, strict: no other key; same URL rule as `destinationUrl` of `POST /api/pinterest/generate`, 400 `invalid_request` otherwise). `updatePinLink()` checks ownership exactly like the text edit (403, nothing written), then writes **only** `link_url` — title, description, keywords, image, board and schedule unchanged, nothing regenerated, no UTM stored. Returns the updated row.

## Description

Auth, UUID, Zod body (`updatePinTextSchema`, strict), then `updatePinText()` (`lib/pinterest/pin-text.ts`): the Pin's generation must belong to the caller (403 otherwise, nothing written). Updates only `title`, `description` and `keywords` (keywords trimmed and re-joined with `, `). `board`, `board_id`, `board_section`, `link_url`, `media_url`, `publish_date` and the image metadata are never touched.

## Request

```json
{ "title": "max 100 chars", "description": "max 500 chars", "keywords": "a, b, c" }
```

## Response

The updated `pins` row: `{ "data": { ...pin }, "error": null }`.

## Possible Errors

```txt
unauthorized      401
invalid_id        400
invalid_json      400
invalid_request   400  (empty / too long field, unknown key)
not_found         404
forbidden         403
generation_failed 500  (update failed)
```

---

# POST /api/pinterest/pins/[id]/regenerate

Regenerates the text of one saved Pin from its source WordPress article (TASK-044 phase 2) or its source existing WordPress post (TASK-051). `maxDuration = 60`.

## Description

1. Auth, UUID, Zod body (`regeneratePinSchema`, strict).
2. `prepareArticlePinRegeneration()` (selects only): the Pin's generation is the caller's (403), the article is the caller's and completed (403 / 404 / 409), and the article's project is the Pin's project (400 `project_mismatch`).
3. Rate limit `pinterest/regenerate-pin` (30/hour) with the trial cap — after the checks, so a rejected request never consumes budget.
4. `regenerateArticlePin()` (`lib/social/pinterest-from-article.ts`): same `buildPinterestPinsPrompt()` with `pinsRequested: 1`, the generation's keyword and language, the Pin's mode (from `visual_format`), the article context (no URL) plus "rewrite one Pin with the `<angle>` angle" and the other Pins' titles to differ from. AI Integrated Pins reuse their stored settings with the existing Manual strategy set to the Pin's angle. The result must keep the angle and pass `validatePinterestStrategyBatch()` (grounded claims) and title diversity against the siblings, else 422 `strategy_safeguard_failed` (same structured body, `scope` "pin": no `pinIndex`, message "The regenerated Pin was rejected by N quality check(s). The Pin was not changed."); URLs are removed from the text.
5. One update of that Pin: `title`, `description`, `keywords`, `image_prompt`, `overlay_text` (text-overlay Pins only), `image_analysis` (angle / AI Integrated text). Board, section, link, image and schedule are kept — an existing image is not regenerated.

## Request

```json
{ "wordpressArticleId": "uuid" }
```

or, for a Pin made from an existing WordPress post (re-read with one GET after the Pin ownership check):

```json
{ "wordpressPost": { "siteId": "uuid", "postId": 1527 } }
```

An article-grounded Pin keeps its `_articleSource` section and visual brief: the rewrite is grounded on them and must pass the same grounded-Pin checks.

## Response

The updated `pins` row.

## Possible Errors

```txt
unauthorized / invalid_id / invalid_json / invalid_request   401 / 400
not_found              404
forbidden              403
article_not_completed  409
project_mismatch       400
rate_limited / trial_limit_reached
invalid_pin_plan       422
strategy_safeguard_failed 422 (structured: retryable + issues)
generation_failed      500
```

---

# POST /api/pinterest/pins/[id]/regenerate-text

Pin regeneration (TASK-076, TASK-082, **TASK-099**) for one saved Pin, whatever its source (keyword / Research, OmniFlow article, existing WordPress post). Two explicit modes (TASK-099) — both write a **coherent creative package**: new **title, description, keywords and `image_prompt`**, the new prompt written from the new title / description, the Pin's section and its angle, never the stored prompt:

* `text-and-image-prompt` (default, also with no body): **one text AI call, no image call**; the current image (`media_url`, `pin_images`) is kept.
* `complete`: the same text call, then **at most one image call** made from the new prompt (the Pin's own image mode: classic / AI Integrated / AI-generated design = 1 paid image; a numbered Pin on the article photo = 0 paid images, re-rendered from the photo). Text, prompt and image are written **together**, only once the image is stored. Step-by-step Pins (one image per panel) are refused (422 `multi_image_pin`).

`maxDuration = 120`. Code: `app/api/pinterest/pins/[id]/regenerate-text/route.ts`, `lib/pinterest/pin-text.ts` (`preparePinTextRegeneration`, `regenerateAndSavePinText`, `regenerateCompletePin`, `assertCompleteRegenerationAllowed`), `lib/pinterest/regenerate-text.ts` (`regeneratePinText`, `imagePromptProblem`), `lib/pinterest/pin-image-generation.ts` (`generatePinImage` — the per-Pin pipeline of `POST /api/pinterest/generate-images`, moved unchanged).

## Request

```json
{ "mode": "text-and-image-prompt" }
```

`mode`: `"text-and-image-prompt"` (default) or `"complete"` (`regeneratePinTextRequestSchema`, strict — any other key or mode → 400 `invalid_request`; malformed JSON → 400 `invalid_json`; an empty body = the default mode).

## Description

1. Auth (401), UUID (400), body (400). The source is resolved server-side.
2. `preparePinTextRegeneration()` (selects only + WordPress GET): the Pin and its generation are the caller's (404 / 403), the project is the caller's (404 / 403). Source from the generation row: `source_type = 'external_wordpress_post'` → the post is read again (`loadWordPressPostPinterestSource`, GET only); `source_wordpress_generation_id` → the OmniFlow article (`loadArticlePinterestSource`, owned + completed); otherwise a keyword generation. An article Pin whose article / post reference is gone → 409 `source_unavailable` (never rewritten from the keyword alone). An article of another project → 400 `project_mismatch`. Context: the generation's keyword and language, project niche + niche settings, the Content Stream of the Pin's board plus the article category's Streams, the Brand Profile (project description), the article context (no URL) and the Pin's stored source section / visual brief.
3. `complete` only, **before any AI call and before the rate limit**: a Pin whose mode needs several image calls (`readPinVisualFormat().imageCalls > 1`, Step-by-step) → 422 `multi_image_pin`; the generation's `image_status = 'processing'` → 409 `conflict`; media storage resolved (misconfigured → 500 `storage_unavailable`, never after a paid call).
4. Rate limit `pinterest/regenerate-pin` (30/hour, trial cap) — **the same bucket** as `POST /api/pinterest/pins/[id]/regenerate`, after the checks. `complete` also takes one slot of `pinterest/generate-images` (20/hour, trial cap) after the text bucket.
5. `regeneratePinText({ withImagePrompt: true })`: same `buildPinterestPinsPrompt()` (1 Pin, the Pin's mode, AI Integrated settings with the Manual strategy set to the Pin's angle; `tipsGuide` for a `tips_guide` article), the instruction to rewrite the title / description / keywords **and write a brand-new image_prompt** from them (and from the Pin's section in `<pin_plan>`) with the Pin's angle — the stored prompt is **never sent** to the model —, the other Pins' titles and the current title to differ from. A Pin that is **not numbered** in a numbered article (`detectListicleNumber`; numbered = a `listicle_article_image` composer Pin or a Listicle / Article Promise angle) also gets "its image_prompt must not show any number, count, badge or list"; numbered Pins keep the current count rules. **One** text AI call (`FAST`); Vision is never called. URLs written by the model are removed (every source). Rejected (nothing written):
   * **Answer contract (TASK-099):** `rewriteImagePrompt` structure `{"pins":[{"title","description","keywords":[...],"image_prompt"}]}`, validated by `regeneratedPinPackageResponseSchema` — the TASK-082 text contract (exactly one Pin; `title` 1-100, `description` 1-500, `keywords` array or comma string; `angle` / `sourceSectionId` optional and checked when echoed; other generation fields tolerated and discarded; unknown key rejected) plus a **required** `image_prompt` (1-2000). No automatic second AI call;
   * **Image prompt (TASK-099, `imagePromptProblem`):** empty after URL removal, the stored prompt reused (normalized match), the replaced title quoted inside it (when the title changed), or — not-numbered Pin — the article's count as a number or a "badge" / "numbered" / "numeral" → 422 `invalid_pin_plan` with `issues[0].field = "image_prompt"`. Never a fallback to the old prompt;
   * provider error → 500 `generation_failed`; unparsable plan, empty text after URL removal, or prompt scaffolding in the output (`<article>`, `pin_plan`, `sourceSectionId`, `image_prompt`, "visual brief"…) → 422 `invalid_pin_plan`;
   * 422 `strategy_safeguard_failed` (structured, scope "pin"): `ANGLE_MISMATCH`, `UNSUPPORTED_NUMBER` / `UNSUPPORTED_CLAIM` (numbers / claims absent from the keyword and source), `DUPLICATE_TITLE` (vs the other Pins), `MISSING_SOURCE_SECTION` (article Pin that left its stored section), and new `UNGROUNDED_TEXT_ELEMENTS` (article Pins: a material, color, technique, motif or project of the fixed vocabularies — Home Decor: rooms / furniture / colors / materials, English + German — named in the title, description or keywords but absent from the article; `field` = `title` / `description` / `keywords`). TASK-099: the new `image_prompt` also passes the generation's article checks (`validateArticleGroundedPins` on the Pin's stored section, with the article kind `project_listicle` / `tips_guide` / `generic_article` and the section text): `IMAGE_SUBJECT_MISMATCH` (the section's project, the tip of a tips_guide section, the H1 subject), `UNGROUNDED_IMAGE_ELEMENTS`, `DUPLICATE_SOURCE_SECTION` / `MISSING_SOURCE_SECTION` (the stored section is kept).
6. `text-and-image-prompt`: **one** update of that Pin: `title`, `description`, `keywords`, `image_prompt`.
   `complete`: `generatePinImage()` with the Pin in memory (new text + prompt) — classic / AI Integrated prompts are built from the new `image_prompt`; a composer Pin keeps its template — then **one** update of the Pin row with `title`, `description`, `keywords`, `image_prompt`, `media_url` (+ the fields the image pipeline already wrote: `title_banner_template`, diagnostics / composer render metadata). Image failure (provider, sanitize, optimize, storage) → nothing written: 502 `image_failed`, message naming the Pin ("… Its previous text and image are kept."). A refused Pin-row update after the image was stored → the new `pin_images` row is deactivated, the previous active image restored, the new file removed, same 502.
   Kept in both modes: `id`, `generation_id`, `image_analysis` angle / AI Integrated text / article source, `overlay_text`, `link_url` (UTM included), board / `board_id` / `board_section`, `publish_date`, status, `visual_format`. No new generation, no other Pin changed, WordPress never written. UTM stay CSV-only. Logs carry reasons and field names only — never the model's text or the prompt.

## Response

The updated `pins` row.

## Possible Errors

```txt
unauthorized           401
invalid_id             400
not_found              404  (Pin, generation, project or article)
forbidden              403
project_mismatch       400
article_not_completed  409
source_unavailable     409
WordPress read errors  (same codes as the existing-post flow)
rate_limited / trial_limit_reached
invalid_json / invalid_request 400 (TASK-099: body)
invalid_pin_plan       422  (TASK-082: structured — "… The Pin was not modified.", retryable: true, issues[0].field = title | description | keywords | image_prompt | pins)
strategy_safeguard_failed 422 (structured: retryable + issues)
multi_image_pin        422  (TASK-099, complete: Step-by-step Pin — before any AI call)
conflict               409  (TASK-099, complete: images of this generation are being generated)
storage_unavailable    500  (TASK-099, complete)
image_failed           502  (TASK-099, complete: names the Pin; text, prompt and image unchanged)
generation_failed      500
```

---

# PATCH /api/pinterest/schedule

Apply or clear schedule dates for pins in a generation.

## Description

Sets publish_date on all pins in a generation based on start date, time, and frequency. Supports "Spread by Days" and "Spread by Hours" modes.

**Time zone (TASK-048).** `startDate` + `startTime` are the wall-clock date and time the user typed, and `timeZone` (required) is the IANA zone they were typed in — the browser's zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`), since projects have no zone setting. The server converts that wall time to UTC exactly once (`zonedWallTimeToUtc()`, `lib/scheduling/timezone.ts`) and stores the UTC instant in `publish_date` (`timestamptz`, unchanged). It never uses its own runtime zone and never assumes the typed time is UTC. Example: `13:00` + `Europe/Madrid` on 2026-09-22 → `2026-09-22T11:00:00Z` (12:00Z in winter). Days mode keeps the same wall time on every day (13:00 stays 13:00 across a summer / winter change); hours mode adds a real elapsed interval to the first instant. `startTime` accepts `HH:mm` or `HH:mm:ss`. Missing / invalid zone (not an IANA name — offsets and abbreviations refused) → 400 `Invalid time zone. Reload the page and try again.`; a time skipped by a daylight-saving change (e.g. 02:30 on the spring-forward night) → 400 with an explicit message; a repeated autumn time resolves to its first occurrence. "Start date must be in the future" is judged on the converted instant. Only the Pins of the request are written; Pins scheduled before the fix are never rewritten.

## Request (Apply Schedule — Days Mode)

```json
{
  "generationId": "uuid",
  "action": "apply",
  "mode": "days",
  "startDate": "2026-07-01",
  "startTime": "09:00",
  "timeZone": "Europe/Madrid",
  "frequency": "daily"
}
```

## Request (Apply Schedule — Hours Mode)

```json
{
  "generationId": "uuid",
  "action": "apply",
  "mode": "hours",
  "startDate": "2026-07-01",
  "startTime": "09:00",
  "timeZone": "Europe/Madrid",
  "interval": "2h"
}
```

## Request (Clear Schedule)

```json
{
  "generationId": "uuid",
  "action": "clear"
}
```

## Response

```json
{
  "data": {
    "updatedPins": 10
  },
  "error": null
}
```

## Frequencies (Days Mode)

```txt
daily
every_2_days
every_3_days
weekly
weekday
```

## Intervals (Hours Mode)

```txt
30m
1h
2h
4h
```

## Possible Errors

```txt
unauthorized
forbidden
invalid_json
not_found
invalid_schedule
past_date
```

---

# POST /api/pinterest/export-csv

Status: NOT IMPLEMENTED. CSV export is client-side via ExportCsvButton component (lib/csv/pinterest.ts).

The `Pinterest board` column is `board` alone, or `board/board_section` when the pin has a section (`formatPinterestBoardCell()`) — never a separate `Board_Section` column, and never `/Section` with no board.

---

# POST /api/projects

Create project.

## Request

```json
{
  "name": "Bathroom Blog DE",
  "description": "German Pinterest project"
}
```

## Response

```json
{
  "data": {
    "projectId": "uuid"
  },
  "error": null
}
```

---

# GET /api/projects

Status: NOT IMPLEMENTED. Project listing uses server-side Supabase queries directly, not an API route.

---

# PATCH /api/projects/[id]

Update project.

## Request

```json
{
  "name": "Updated Project",
  "description": "Optional description",
  "is_default": true
}
```

All fields are optional. When is_default is true, the previous default project is unmarked.

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
invalid_json
invalid_request
```

---

# PUT /api/projects/[id]/facebook-page-categories

Suggested Facebook Page per WordPress category of the project (TASK-102, migration 053). Only a suggestion for the Page selector on `/facebook/[id]`: no publication, schedule or Meta call reads it, and an existing publication or schedule keeps its own Page.

## Request

```json
{ "categoryId": "uuid", "pageId": "1234567890" }
```

Strict (Zod `facebookPageCategorySchema`, `lib/validations/facebook.ts`). `pageId: null` removes the suggestion of that category.

## Checks

Auth (`401`), valid project id (`400 invalid_id`), the caller's project (`404 not_found`), a category of **that** project owned by the caller (`404 category_not_found`), a Facebook Page connected to **that** project (`409 page_not_connected`). Upsert on (project, category) — one suggested Page per category. RLS re-checks the same rules (`lib/queries/facebook-page-mappings.ts`).

## Response

```json
{ "data": { "mapping": { "id": "uuid", "project_id": "uuid", "wordpress_category_id": "uuid", "external_account_id": "1234567890" } }, "error": null }
```

`mapping: null` after a removal. Errors also `503 migration_required` (053 not applied), `500 save_failed`. Never a token.

---

# PUT /api/projects/[id]/niche-settings

Save a project's niche settings (TASK-045, migration 041). Writes only `projects.niche_settings` of the owned project. Generations never call it — they read the column best-effort.

## Request

```json
{
  "settings": {
    "version": 1,
    "fields": {
      "tone": { "custom": ["playful but precise"], "disabled": ["beginner-friendly voice"] },
      "subNiches": { "disabled": ["polymer-clay"] }
    }
  }
}
```

`settings: null` resets to OmniFlow's recommended values (stored as `NULL`). Fields: `tone`, `audience`, `keywords`, `pinterestAngles`, `visualStyle`, `cta` (`{ custom: string[] ≤ 20, each 1-200 chars, no link/domain; disabled: string[] }`) and `subNiches` (`{ disabled: slug[] }`). Unknown keys are rejected (Zod `saveNicheSettingsSchema`, `lib/niche/settings.ts`). Settings are normalized before saving (trimmed, deduplicated, empty → `NULL`).

## Response

```json
{ "data": { "settings": { "version": 1, "fields": { "...": "..." } } }, "error": null }
```

## Possible Errors

```txt
unauthorized         401
invalid_id           400
invalid_json         400
invalid_request      400  (Zod — first issue message)
not_found            404
forbidden            403
migration_required   503  migration 041 not applied: "Niche settings cannot be saved yet: …"
server_error         500
```

---

# DELETE /api/projects/[id]

Delete project.

Only project owner can delete.

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
```

---

# POST /api/boards

Create a board.

## Request

```json
{
  "projectId": "uuid",
  "name": "Boho Bathroom Ideas",
  "pinterestAccountId": "uuid | null",
  "isActive": true,
  "externalId": "string | null"
}
```

TASK-091: `pinterestAccountId`, `isActive`, `externalId` optional. The account must be the caller's, in the same project and not archived (400 `account_forbidden` / `account_archived`).

TASK-093: a name already used in the project (unique per project — another project may reuse it) → 409 `duplicate_name` "A board with this name already exists in this project — attach the existing board instead." (attach it with `PATCH /api/boards/[id]` `{ "pinterestAccountId": "…" }`).

## Response

```json
{
  "data": {
    "boardId": "uuid"
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
forbidden
invalid_json
invalid_request
invalid_project
duplicate_name (409, TASK-093 — was server_error before)
server_error
```

---

# GET /api/boards

Status: NOT IMPLEMENTED. Board listing uses server-side Supabase queries directly, not an API route (same convention as Projects).

---

# PATCH /api/boards/[id]

Rename a board; since TASK-091 also attach it to a Pinterest account, (de)activate it or set its external id. Only the provided fields are written.

## Request

```json
{
  "name": "Updated Board Name",
  "pinterestAccountId": "uuid | null",
  "isActive": false,
  "externalId": "string | null"
}
```

`pinterestAccountId` must be an account of the board's own project (400 `account_forbidden`). Moving a board to another account — or back to none — while a non-archived Content Stream of another account still uses it → 409 `board_in_use_by_other_account`.

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
invalid_json
invalid_request
account_forbidden
board_in_use_by_other_account
```

---

# DELETE /api/boards/[id]

Delete a board.

Pins previously assigned to this board are not deleted — `pins.board_id` is set to null (ON DELETE SET NULL). The free-text `pins.board` value is untouched.

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
```

---

# GET /api/tasks

Lists the caller's tasks (every status except `cancelled`), oldest first — TASK-FIX-042 (Command Center Phase 2b). The dashboard reads tasks server-side directly; this route exists for client refreshes.

## Response

```json
{
  "data": { "tasks": [ { "id": "uuid", "title": "Create 20 Crochet Sweaters Pins", "status": "pending", "pinned_to_today": true, "...": "..." } ] },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
```

---

# POST /api/tasks

Creates a task. Used by Today's Priorities ("Add priority") and by a dashboard recommendation's "Add to priorities" (the click is the acceptance, so the task lands as `pending`, never `suggested`).

## Request

```json
{
  "title": "Create 20 Crochet Sweaters Pins",
  "source": "manual | automatic",
  "type": "content_creation",
  "projectId": "uuid | null",
  "contentStreamId": "uuid | null",
  "boardId": "uuid | null",
  "dueDate": "YYYY-MM-DD | null",
  "priority": "low | medium | high",
  "pinnedToToday": true,
  "replaceTaskId": "uuid (optional)"
}
```

Only `title` is required. `source` defaults to `manual`, `type` to `custom` (any of the 11 `tasks.type` values except `weekly_review`, which is created server-side only). `recurring` cannot be sent by a client. Every referenced project / content stream / board is re-read and must belong to the caller.

At most **3 open priorities** (`pinned_to_today` with status `pending`/`scheduled`/`postponed`). At the limit the request fails with `priorities_full` (409) unless `replaceTaskId` names one of the caller's open priorities — that task is then unpinned (it stays a pending task, nothing is deleted) and the new one takes its slot.

## Response (201)

```json
{ "data": { "task": { "id": "uuid", "status": "pending", "pinned_to_today": true, "...": "..." } }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_json
invalid_request
project_forbidden
content_stream_forbidden
board_forbidden
not_found          (replaceTaskId)
priorities_full    (409)
server_error
```

---

# PATCH /api/tasks/[id]

Edits a task, changes its status, or pins/unpins it.

## Request

Any subset (at least one field):

```json
{
  "title": "string",
  "description": "string | null",
  "projectId": "uuid | null",
  "dueDate": "YYYY-MM-DD | null",
  "priority": "low | medium | high",
  "status": "pending | scheduled | completed | skipped | postponed | cancelled",
  "pinnedToToday": false
}
```

`suggested` can never be set by a client. `status: "completed"` stamps `completed_at`; `skipped` stamps `skipped_at`. **Delete is `status: "cancelled"`** (soft, history kept) — there is no DELETE handler. Pinning (or reopening a pinned task) is refused with `priorities_full` when 3 open priorities already exist.

## Response

```json
{ "data": { "task": { "...": "..." } }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
project_forbidden
priorities_full    (409)
server_error
```

---

# POST /api/tasks/weekly-review

Sunday analytics review routine (`tasks.type = 'weekly_review'`, `source = 'recurring'`, `recurrence_rule = 'FREQ=WEEKLY;BYDAY=SU'`).

## Request

```json
{ "action": "start | complete | reopen", "occurrenceDate": "YYYY-MM-DD" }
```

* `start` — creates the caller's routine if it doesn't exist yet (idempotent; a partial unique index allows at most one live routine per user). `occurrenceDate` ignored.
* `complete` — upserts that Sunday's `task_occurrences` row with `status = 'completed'`. The routine itself is never completed.
* `reopen` — sets that Sunday's occurrence back to `pending`.

`occurrenceDate` is required for `complete`/`reopen` and must be a Sunday (local calendar).

## Response

```json
{ "data": { "routine": { "id": "uuid", "...": "..." }, "occurrence": { "occurrence_date": "2026-09-27", "status": "completed", "...": "..." } }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_json
invalid_request
not_found     (reopen before the routine exists)
server_error
```

---

# DELETE /api/content-streams/[id]

TASK-094. Permanently delete one of the caller's Content Streams — **only once archived** (archive with `PATCH` `{ "status": "archived" }` first). Its destinations (`content_stream_boards`) and publishing activity are deleted with it (`ON DELETE CASCADE`); tasks and social publications lose only the link (`SET NULL`); boards, sections and Pins are untouched. `200` — `{ "data": { "success": true } }`. Errors: `unauthorized`, `invalid_id`, `not_found`, `forbidden`, `stream_not_archived` (409), `server_error`.

---

# PUT /api/content-streams/[id]/publishing-activity

Records — or updates — how many Pins were published outside OmniFlow for this content stream on one day, or how many are expected from another tool on a future day (TASK-FIX-043, `status` TASK-FIX-053; table `content_stream_publishing_activity`). Upsert on `(user_id, content_stream_id, activity_date)`: saving the same day again updates the row — this is also how an expected entry is edited, or confirmed as published once its day has come. Never writes to `pins`.

## Request

```json
{
  "activityDate": "2026-09-25",
  "publishedCount": 5,
  "note": "Created and published with another tool",
  "source": "external",
  "status": "published"
}
```

* `activityDate` — local `YYYY-MM-DD`, a real date (past, today or future).
* `publishedCount` — integer 0–1000.
* `note` — optional, trimmed, max 500 chars; empty becomes `null`.
* `source` — `manual` (default) or `external`.
* `status` — optional, `published` or `expected`. Omitted → derived from the date: future = `expected`, today or earlier = `published`. `published` on a future day is refused (`future_date`). `expected` stays allowed on today / past days (an unconfirmed entry edited without being confirmed).

Checks, in order: session (`401`), UUID (`400`), Zod body (`400`), stream exists (`404`) and belongs to the caller (`403`), `published` not on a future day (`400`). RLS `WITH CHECK` enforces the same ownership in the database.

"Future" = after today's **Europe/Madrid** calendar day (TASK-FIX-054, `PROJECT_TIME_ZONE`), whatever the server runtime zone; `activityDate` is a calendar date compared as `YYYY-MM-DD`, never shifted through UTC. When the database lacks the `status` column (migration 038 not applied), the route answers `503 schema_outdated` with a message naming the migration instead of a generic `500`.

## Response

```json
{ "data": { "activity": { "id": "uuid", "content_stream_id": "uuid", "activity_date": "2026-09-25", "published_count": 5, "note": "…", "source": "external", "status": "published", "...": "..." } }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request
not_found
forbidden
future_date
schema_outdated
server_error
```

# DELETE /api/content-streams/[id]/publishing-activity?activityDate=YYYY-MM-DD

Removes the entry (confirmed or expected) of this content stream for one local day (TASK-FIX-053). Never writes to `pins`.

Checks, in order: session (`401`), UUID (`400`), `activityDate` a real `YYYY-MM-DD` (`400 invalid_request`), stream exists (`404`) and belongs to the caller (`403`), an entry exists for that day (`404 not_found`). The delete is scoped to the session user explicitly and by RLS.

## Response

```json
{ "data": { "deleted": true }, "error": null }
```

## Possible Errors

```txt
unauthorized
invalid_id
invalid_request
not_found
forbidden
server_error
```

## Content stream status (`POST /api/content-streams`, `PATCH /api/content-streams/[id]`)

`status` accepts `active`, `planned`, `warming`, `paused`, `archived` (`planned` added by TASK-FIX-043 / migration 036). Any transition is allowed, including `planned → warming` and `planned → active`.

## Pinterest account and destinations (`POST /api/content-streams`, `PATCH /api/content-streams/[id]`) — TASK-091

```json
{
  "pinterestAccountId": "uuid | null",
  "destinations": [
    { "boardId": "uuid", "sectionId": "uuid | null", "isPrimary": true, "isActive": true, "weight": 2 },
    { "boardId": "uuid", "sectionId": null, "isActive": true, "weight": 1 }
  ]
}
```

* `pinterestAccountId` — null / absent = legacy stream (not linked). Must be the caller's, in the stream's project, not archived (400 `account_forbidden` / `account_archived`).
* `destinations` — replaces the stream's whole list (rows kept by board + section keep their id; missing rows removed; the primary flag is cleared first and set last). Absent = unchanged. Max 50. Zod: no duplicate board + section, at most one primary, a primary is active, weight 1–100; without a primary the first active destination becomes primary. Each board must be the caller's, in the project and — for a linked stream — of the stream's account (400 `board_forbidden`, `board_account_mismatch`); each section must belong to its board (400 `section_forbidden`, `section_board_mismatch`). The "one board per active stream" rule still applies per board (409 `board_taken`). All checked before any write.
* PATCH changing `pinterestAccountId` without `destinations` → 400 `destination_account_mismatch` when a current board belongs to another account.
* `boardId` (pre-TASK-091 contract) is still accepted: it becomes a single primary active destination (null clears). Sending both `boardId` and `destinations` → 400 `invalid_request`.
* A destination write failure after the stream itself was saved is reported as `boardWarning` (partial success), as before.

---

# POST /api/pinterest-accounts

TASK-091. Create a Pinterest account in one of the caller's projects. Manual entry only — no password, cookie or token field exists.

## Request

```json
{
  "projectId": "uuid",
  "name": "Air Dry Clay Projects",
  "username": "@airdryclayprojects",
  "profileUrl": "https://www.pinterest.com/airdryclayprojects/",
  "mainKeyword": "air dry clay",
  "websiteUrl": "https://clayidealab.com",
  "language": "en",
  "market": "US",
  "accountType": "business",
  "status": "active",
  "notes": "Pinned daily"
}
```

Only `projectId` and `name` are required. `accountType` `business` (default) / `personal`; `status` `active` (default) / `paused` / `archived`. Blank optional fields are stored as null; URLs are validated.

## Response

`201` — `{ "data": { "account": { …pinterest_accounts row } }, "error": null }`

## Possible Errors

```txt
unauthorized
invalid_json
invalid_request
invalid_project
forbidden
duplicate_name (409 — same name in the project, case-insensitive)
server_error
```

---

# PATCH /api/pinterest-accounts/[id]

TASK-091. Edit any field above except `projectId`. Archive = `{ "status": "archived" }` (restore = `active`). Archiving changes nothing on boards, streams or Pins (deleting: `DELETE` below, TASK-094).

## Possible Errors

```txt
unauthorized
invalid_id
invalid_json
invalid_request (also: nothing to update)
not_found
forbidden
duplicate_name
server_error
```

---

# DELETE /api/pinterest-accounts/[id]

TASK-094. Permanently delete one of the caller's accounts (archived or not). Its Content Streams (archived ones too) and its boards are **detached first** — `pinterest_account_id = null`, they become legacy and keep their sections, destinations and Pins — then the account row is deleted; Pins lose only their account link (`ON DELETE SET NULL`). Order: streams, boards, account (each step harmless alone; no transaction).

`200` — `{ "data": { "detachedStreams": 2, "detachedBoards": 4 } }`. Errors: `unauthorized`, `invalid_id`, `not_found`, `forbidden`, `server_error`.

---

# POST /api/board-sections

TASK-091. Add a section to one of the caller's boards (account page, and "Add section" in the Pinterest form).

```json
{ "boardId": "uuid", "name": "Pumpkins", "externalId": "string | null" }
```

Name kept as typed (trimmed), ≤ 100 characters, no `/`, `\` or line break. `201` — `{ "data": { "section": { …row } } }`. Errors: `unauthorized`, `invalid_json`, `invalid_request`, `not_found`, `forbidden`, `duplicate_name` (409 — same name in the board, case-insensitive), `server_error`.

---

# PATCH /api/board-sections/[id]

TASK-091. `{ "name"?: string, "externalId"?: string | null, "isActive"?: boolean }` — rename or (de)activate. Pins keep the section name they were generated with. Errors: as above plus `invalid_id`.

---

# DELETE /api/board-sections/[id]

TASK-094. Permanently delete one of the caller's sections. Content Stream destinations on it are removed with it (`ON DELETE CASCADE`; a stream left without primary uses its first active destination, as everywhere). Pins keep their section name (`pins.board_section`, still exported in the CSV) and lose only `pinterest_section_id` (`SET NULL`). `200` — `{ "data": { "success": true } }`. Errors: `unauthorized`, `invalid_id`, `not_found`, `forbidden`, `server_error`.

---

# POST /api/research

Research a topic from a keyword, website, or blog using Firecrawl.

## Request

```json
{
  "projectId": "uuid",
  "sourceType": "website",
  "input": "https://example.com/blog/bathroom-storage"
}
```

`sourceType` is one of `keyword`, `website`, `blog`. `input` must be a valid URL when `sourceType` is `website` or `blog`; any non-empty string (max 500 chars) when `keyword`.

`pinterest` is intentionally not accepted here — Firecrawl does not support scraping pinterest.com (confirmed via live testing: 403, "we do not support this site"), every submission failed. The `research_results.source_type` CHECK constraint still allows `pinterest` at the database level so historical rows remain valid and readable; only new submissions are rejected (`invalid_request`).

## Response

```json
{
  "data": {
    "researchId": "uuid",
    "title": "Bathroom Storage Ideas | Example Blog",
    "content": "# Bathroom Storage Ideas\n\n...",
    "sourceUrl": "https://example.com/blog/bathroom-storage"
  },
  "error": null
}
```

For `sourceType: "keyword"`, `content` is an aggregation of the top 3 web search result snippets (title, description, URL), not full page content.

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
invalid_request
invalid_project
research_failed
```

---

# DELETE /api/research/[id]

Delete a research result. No PATCH — results are immutable once created.

## Response

```json
{
  "data": {
    "success": true
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
```

---

# GET /api/research

Status: NOT IMPLEMENTED. Research history uses server-side Supabase queries directly, not an API route (same convention as Projects/Boards).

---

# POST /api/analyze

Analyze a research result into a structured summary (theme, keywords, audience, tone, category, summary) — TASK-024.

## Request

```json
{
  "researchResultId": "uuid"
}
```

## Response

```json
{
  "data": {
    "analysisId": "uuid",
    "theme": "Small bathroom storage",
    "keywords": "bathroom storage, small bathroom ideas, ...",
    "audience": "Homeowners with small bathrooms looking for space-saving solutions",
    "tone": "Practical, inspirational",
    "category": "Home Organization",
    "summary": "Covers space-saving storage solutions for small bathrooms..."
  },
  "error": null
}
```

Idempotent: if a `content_analyses` row already exists for `researchResultId`, it's returned as-is without calling the AI again. The referenced research result must belong to the caller and have `status: "completed"`.

## Possible Errors

```txt
unauthorized
forbidden
rate_limited
invalid_json
invalid_request
invalid_research_result
analysis_failed
```

---

# GET /api/credits

Status: DEFERRED to TASK-011.

---

# GET /api/credit-transactions

Status: DEFERRED to TASK-011.

---

# POST /api/stripe/create-checkout

Status: DEFERRED to TASK-012.

---

# POST /api/webhooks/stripe

Status: DEFERRED to TASK-012.

---

# GET /api/generations/[id]

Returns one generation with all generated pins.

## Response

```json
{
  "data": {
    "generation": {
      "id": "uuid",
      "keyword": "bathroom storage",
      "language": "en",
      "pinsRequested": 10,
      "status": "completed",
      "imageStatus": "completed"
    },
    "pins": []
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
```

---

# DELETE /api/generations/[id]

Delete a generation and all associated pins (CASCADE).

## Response

```json
{
  "data": {
    "deleted": true
  },
  "error": null
}
```

## Possible Errors

```txt
unauthorized
invalid_id
not_found
forbidden
```

---

# Error Codes

## Authentication

```txt
unauthorized
forbidden
```

## Credits

```txt
insufficient_credits
```

## Validation

```txt
invalid_request
invalid_language
invalid_project
invalid_json
invalid_id
```

## Rate Limiting

```txt
rate_limited
```

## Generation

```txt
generation_failed
provider_error
```

## Storage

```txt
upload_failed
csv_generation_failed
storage_unavailable
```

`storage_unavailable` (500, TASK-049): `MEDIA_STORAGE_PROVIDER=r2` with an incomplete / invalid R2 configuration, or an invalid `MEDIA_STORAGE_PROVIDER` value. Returned by `POST /api/pinterest/generate-images` (before any image is generated) and `POST /api/pinterest/pin-images/recompose`. WordPress generations fail with their usual error before any AI call. Never a fallback to Supabase.

## Image optimization (TASK-050)

Every new public image is optimized server-side before storage (`lib/media/optimize-image.ts`, profiles in `lib/media/media-profiles.ts`). No endpoint and no response shape change; only the stored file differs:

* `POST /api/pinterest/generate-images`, `POST /api/pinterest/pin-images/recompose`: `pin_images.url` / `pins.media_url` / `storage_path` end in `.jpg` (JPEG 1000×1500, smaller images kept at their size). An image that cannot be optimized fails that Pin (generation) or returns 500 `storage_error` (recomposition) — the original PNG is never stored.
* WordPress generation (Keyword / Pins / URL): featured and internal image URLs end in `.webp` (longest side ≤ 1600).
* `POST /api/wordpress/[id]/publish`: media upload filenames use the image's real extension (`<slug>-featured.webp`, `<slug>-1.jpg` for a reused Pin image, `.png` for older images).
* `POST /api/pinterest/pin-images/recompose/preview` is unchanged (PNG preview, never stored).

## Media storage (TASK-049)

No new endpoint and no public upload route: every upload stays server-side in the existing routes, through `lib/storage/` (`createMediaStorage()`).

* `MEDIA_STORAGE_PROVIDER=supabase` (default): unchanged buckets, paths and public URLs.
* `MEDIA_STORAGE_PROVIDER=r2`: new images are written to Cloudflare R2 and their URLs start with `https://media.n8nflow.org/images/…` (`pinterest/<user>/<generation>/<pin>/<version>.<ext>`, `wordpress/<user>/<generation>/<MARKER>.png`). Response shapes are unchanged — only the URL host differs.
* Affected routes: `POST /api/pinterest/generate-images`, `POST /api/pinterest/pin-images/recompose` (image to the active storage, `.source` photo always Supabase), `DELETE /api/pinterest/pin-images/[id]`, `DELETE /api/generations/[id]`, `DELETE /api/wordpress/[id]` (R2 cleanup best-effort, whatever the flag, when R2 is configured), WordPress generation (Keyword / Pins / URL), `POST /api/wordpress/[id]/rewrite` (R2 images copied inside R2), `POST /api/wordpress/[id]/publish` (R2 URLs keyed `storage:<R2_BUCKET>/<key>` for media reuse).
* A failed R2 upload fails that image like a failed Supabase upload did (no URL saved).

---

# Future Endpoints (Not MVP)

Do not implement yet.

```txt
POST /api/pinterest/publish

POST /api/images/generate

POST /api/team/invite
```

WordPress publishing (previously listed here as `POST /api/wordpress/publish`) was implemented as `POST /api/wordpress/[id]/publish` under TASK-035 — see that section above and DECISIONS.md for the path-naming rationale.
