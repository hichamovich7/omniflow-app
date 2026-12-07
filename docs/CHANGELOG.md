# CHANGELOG.md

# OmniFlow Changelog

Todos los cambios relevantes del proyecto deben registrarse aquí.

Formato:

```txt id="f9uxqy"
Fecha
Versión
Cambios
```

No registrar cambios menores de formato o comentarios.

---

# [Unreleased]

### Pinterest — choose the image model — TASK-105 (2026-12-07)

* **"Image model" selector** next to Generate Images / Regenerate (n) / Retry (n) on `/pinterest/[id]`, and inside the new "Regenerate this image?" dialog of a single Pin. "Default (current routing)" (flare / sunburst, unchanged) stays pre-selected. Catalog 2026-12-07.2: GPT Image 2.6 Flare, GPT Image 2.6 Sunburst, Nano Banana 2.1, FLUX 3 Image, Seedream 5.5, FLUX 3.1 Image, Recraft V2, MAI-Image-2.7 Flash, Qwen Image 2.1 Turbo, Qwen Image 2.1 Pro (all OpenRouter, prices from the official endpoint records) — `config/image-models.json`, validated server-side.
* **Confirmation** shows model, paid images, format, quota unit and the estimated cost (per-image price, "Variable" for token-billed models, "Variable / to be confirmed" when the applicable price tier is not confirmed — Seedream 5.5 —, or "Unknown"; never a guessed figure); Cancel and selector changes call nothing; one request per click (client guard + atomic server claim).
* **Server:** `imageModel` validated (catalog, enabled, key configured, compatible with the Pins) before the rate limit and any provider call; the choice is frozen for the request; a batch retry keeps the first model (`409 image_model_locked`); no fallback, no automatic retry. Client keys, URLs or prices are refused (strict body).
* **Traceability (migration 055 — applied by the founder 2026-12-07; no effect on the version currently deployed; TASK-105 code not deployed, real validation not done):** `generations.image_model_choice`; per image `pin_images.image_provider`, `image_model_choice`, `image_generation_params`, `image_cost_estimate_usd`, `image_cost_usd` (OpenRouter `usage.cost`; NULL when not stated — never 0, never the estimate). Older images untouched.
* Shared wrapper `generateImage()` gains an optional choice and call trace; Facebook and WordPress unchanged (default routing).
* Selector readable: wider field on desktop, menu below the field and up to 26rem wide, bounded by the screen on mobile, long labels wrap without touching the check.
* Real tests: two FLUX 3 Image calls made on purpose by the founder, both billed (0.048 USD each, 0.096 USD in total, OpenRouter activity confirmed); per the server log both returned 832×1248 — the first (AI design) was refused, the second stored at 832×1248; database metadata verified by the founder with read-only SQL on 2026-12-07 (stored Pin: version 2 active, FLUX 3 via OpenRouter, estimate 0.0480 and real cost 0.048000 USD; refused call: no version created; `dimensions` NULL since the calls predate the size correction); other models not validated in real.
* **One output size policy for every Pinterest mode** (`lib/pinterest/pin-image-size.ts`): a model image is stored at min(received, 1000×1500) per side — never enlarged, not 2:3 refused; the AI-generated design no longer refuses a smaller 2:3 image after the paid call; composed Pins stay 1000×1500 layouts. The confirmation states the size each kind of Pin will get ("1K" is not read as a pixel size: 1000×1500 only when 1024×1536 is requested, the observed size when known — FLUX 3: 832×1248 —, otherwise "not guaranteed"). Requested, received and stored sizes recorded in `image_generation_params.dimensions` (no migration). A Pin failing after paid calls logs them; nothing is retried automatically. Catalog 2026-12-07.2 (`observedOutput`); no price tier changed, estimates unchanged.
* Size wording of the confirmation: a size seen in the founder's tests is shown as "Size observed in tests: 832×1248 … Not guaranteed for later calls", and a requested 1024×1536 as "a requested size, not a provider guarantee"; no line presents a size as guaranteed. Read-only SQL for the founder's FLUX Pin added to TESTING.md. Backlog: TASK-106 (recover a paid result after a storage / database failure — not implemented).
* Tests: new `image-model-choice.spec.ts` (62, offline — incl. two concurrent server requests for the double click, the NULL real cost and the size policy per mode), +4 listicle and +3 composer size tests; full renderer 1956 passed (run alone, 2026-12-07). Docs: API, DATABASE, ARCHITECTURE (adding a model, verifying a price), DEPLOYMENT (keys), UI_UX, DECISIONS, TESTING (+ real validation, one image per model), TASKS, in-app Guide.

### Facebook — several Pages per project — TASK-102 (2026-11-19)

* **Several Facebook Pages per project**: "Add another Page" connects one more Page without replacing the others; each Page has its own Verify / Reconnect / Disconnect; reconnecting a Page refreshes it (no duplicate). Existing connections keep working unchanged.
* **Choose the Page before Publish now / Schedule** on `/facebook/[id]`: pre-selected only when the project has one Page or the article's WordPress category is mapped to exactly one Page; ambiguous or unmapped → the person chooses. The preview, the confirmation dialogs and the history name the Page.
* **Suggested Page per WordPress category** in the project page ("Facebook Pages" section, `PUT /api/projects/[id]/facebook-page-categories`). A suggestion never moves a scheduled or published post.
* **Frozen target Page**: Retry, Retry comment, Reschedule and the cron always use the publication's own Page. One draft targets one Page (`409 other_page_publication`); publishing on several Pages at once is TASK-104 (planned). A disconnected Page is reported, never replaced by another Page; after reconnecting the same Page, user actions continue on it (a scheduled post needs "Reschedule" as explicit confirmation).
* **Migration 053** (`053_add_facebook_multiple_pages.sql`, applied by the founder 2026-11-19 — together with 054): UNIQUE (project_id, platform, external_account_id) on `social_connections` instead of (project_id, platform); new table `facebook_page_category_mappings` (RLS). 049 stays reserved; 046-052 untouched.
* Tests: new `facebook-multi-pages.spec.ts` (17, Meta simulated). Docs: DATABASE, API, UI_UX, DECISIONS, TESTING (+ real test checklist), TASKS, in-app Guide.
* Follow-up before deployment: the "one post → one Page" refusal (`other_page_publication`) is explained on the post page with a **Create new post with this image** link; **migration 054** versions the cron's `service_role` rights (`SELECT, UPDATE` on `social_publications`, granted by hand in production after the TASK-100 incident — nothing else); rights check added to the deployment test; offline PGlite check of 053 + 054 (`tests/sql/053-054-facebook-pages-grants.verify.mjs`); TASK-104 now states: same content on several Pages without text regeneration or AI quota, independent publication / status / retries per Page.

### Facebook — clearer "Post image" block — TASK-101 / TASK-103 UI (2026-11-19)

* Same-size cards (4:5 image, title up to 2 lines, actions at the bottom) in a grid that follows the panel width: no button overflows its card any more, even with long titles.
* Each image has a blue full-width **Create new post** button; **Use this image** (outlined) appears only while the image can still be changed. The image in use is outlined and marked **Selected image** with a check.
* **Generate images** sits apart in the block header. The lock message now depends on the status: scheduled (cancel the schedule to change the image), being published, or already on Facebook (no cancel suggestion).
* Display only: no API, quota, AI, storage, publication or scheduling change.

### Facebook — a new post from each image — TASK-101 extension / TASK-103 (2026-11-18)

* **New "Create new post with this image"** on every image of a Facebook post (the WordPress image and the generated variants), even when the post is already published or scheduled: OmniFlow writes a new, separate draft of the same article — its own text, call to action and first comment, written from the article for that image's angle and different from the earlier posts. The image is reused: no image generation. The dialog shows the cost before you confirm (1 text generation, counted like "Generate Facebook post").
* The original post never changes. Each draft is edited, published or scheduled on its own; several posts of one article can go to the same Page, and retrying one post never posts it twice. A double click creates one post only.
* **Generate image variants** is now available on published or scheduled posts too (it never changes them).
* History: **Group by article** on `/facebook`, and "Posts from this article" on each post — image, text, Page, date, status and Facebook link.
* Migration **051** (`derived_from_generation_id`, `origin_image_variant_id`, `visual_angle`, `creation_request_id`, ownership trigger) — applied. Migration **052** (`social_draft_creation_requests`: the request is reserved before any quota or AI call — two identical clicks cost one text generation at most; the second shows "This post is still being written…"; one request is never charged twice, even after a timeout or a save error) — applied.

### Facebook — image variants for a draft — TASK-101 (2026-11-15)

* **New "Post image"** on a Facebook post: the WordPress article image stays the default; **Generate image variants** creates 1, 2 or 3 new vertical (4:5) images from the post's title and text (hero shot, lifestyle scene, close-up detail). The dialog shows how many image calls will be counted before you confirm.
* Preview every option and click **Use this image**; you can always go back to the WordPress image. Generating never changes the post image and never publishes anything; Publish now and Schedule send the image you chose.
* Quota: 1 unit per image call, reserved before any call (concurrent requests cannot pass the limit); if one image fails, the others are kept and the result says which one failed. Locked while the post is scheduled, being published or on Facebook.
* Migration **050** (`social_content_image_variants`, `source_image_url`, `selected_image_variant_id`, `reserve_trial_usage()`) — applied in production. Media profile `facebook-feed-portrait` now active (4:5 JPEG 1024x1280).

### Facebook — scheduled post without first comment (TASK-100 production fix, 2026-11-15)

* **Fixed:** a scheduled post published by the cron stopped right after the post was created — its Facebook id was not saved and the first comment never sent (the row stayed "Publishing…"). The default clock now applies even when none is given.
* **Safer "Retry"** after an uncertain result: OmniFlow only looks for the post on the Page; found → linked, then the first comment; not found or Page unreadable → stays "Result being checked", **nothing is posted again**. A refused post ("failed") is still sent again; the first "Publish now" is unchanged.
* Tests: 5 new offline tests (cron without clock, failure after the post, Retry and Retry comment without duplicates). Not deployed yet.

### Facebook — schedule Page posts — TASK-100 (2026-11-13)

* **New "Schedule"** on a Facebook post: date, time and an explicit time zone; the dialog shows the target Page and the chosen time (and UTC) before confirmation. Past times, less than 5 minutes ahead and more than 90 days ahead are refused; the instant is stored in UTC.
* **Reschedule / Cancel schedule** while the post has not started; a cancelled post is never published. Status "Scheduled" / "Schedule cancelled" on the post and in the history.
* Published by OmniFlow's own queue (cron route called every 5 minutes by an external scheduler, `CRON_SECRET`) with the same flow as "Publish now": post, its Facebook id saved, then the first comment only once the post exists. No duplicate across overlapping runs; a failed comment is retried alone; an uncertain result is checked on the Page before any retry. A disconnected or replaced Page blocks the post with an error — never sent to another Page.
* Migration **048** (statuses `scheduled` / `cancelled`, `scheduled_at`, `scheduled_timezone`), `CRON_SECRET`; no Vercel cron (`vercel.json` declares none). Publish now unchanged; still one Page per project.

### Pinterest — regenerate text + image prompts, or complete Pins — TASK-099 (2026-11-08)

* **Regeneration now rewrites the image prompt too.** "Regenerate text + prompt" (one Pin) and "Regenerate text + image prompts" (selection) write new titles, descriptions, keywords **and** a new image prompt that matches them — one text AI generation per Pin, no image generated, the current image is kept. The old prompt is never reused.
* **New "Regenerate complete Pins"** in the selection dialog: the same, then one new image per Pin made from the new prompt. The dialog shows the exact number of paid images before you confirm; Step-by-step Pins (several images) are left out of this mode. If a Pin's image fails, that Pin keeps its previous text, prompt and image and the message names it.
* Unchanged: URLs, UTM, boards, sections, dates and publication status; distinct titles, unique sections and the article checks (project lists, tips guides, other articles); numbered Pins keep the article's count, the other Pins never ask for a badge or that count. No migration.

### Pinterest — fewer numbered Pins in project galleries — TASK-FIX-098 (2026-11-06)

* **About 30 % of the Pins are numbered for project galleries** (`project_listicle`), instead of at least half: `max(1, ceil(Pins × 0.30))` — 5 Pins → 2, 10 → 3, 12 → 4 (Pins 1, 4, 7, 10), 15 → 5, 20 → 6. A single Pin is still numbered. The numbered Pins are spread evenly over the batch; the others use Curiosity, Discovery or Problem → Solution without the number. With "AI recommends", the minimum follows the same count.
* Tips guides and other articles are unchanged (at least half numbered titles, never `listicle_article_image`). Number detection, one distinct section per Pin, the "more Pins than projects" refusal, titles / descriptions / keywords / boards / sections / URLs / UTM / dates, the duplicate and invented-number checks, image generation and AI models are unchanged. No migration.

## v3.7.1 — GPT Image 2.6 models + one project per Pin in project lists — TASK-FIX-097 + TASK-FIX-096 (2026-11-05)

Patch release: the two sections below (TASK-FIX-097 and TASK-FIX-096, the latter committed in `59ff27b` and released here).

### Images — OpenAI Image 2.6 models — TASK-FIX-097 (2026-11-05)

* **Images with text** (AI-generated design of numbered Pins, AI Integrated Pins such as tips guides, legacy text-overlay Pins) use `AI_IMAGE_MODEL_TEXT` = `openai/gpt-image-2.6-sunburst`; **images without text** (Photo only, the photo of Hero / Materials / Step-by-step Pins, Legacy Composite photos, WordPress images) use `AI_IMAGE_PROVIDER=openrouter` + `AI_IMAGE_MODEL` = `openai/gpt-image-2.6-flare`. The routing already existed and is unchanged; `.env.example` now documents these values.
* An image model OpenRouter refuses now fails with a clear message naming the model and the HTTP status — one call, no retry, never another model.
* Article reference photos, the 2:3 format, 1000×1500 output, compression, OmniFlow overlay / Photo only / Legacy Composite and Pins v1/v2 are unchanged. No migration. Founder real test passed locally (2026-11-05): excellent image and text quality with sunburst.

### Pinterest — one different project per Pin in project lists — TASK-FIX-096 (2026-11-03)

* **Project ideas articles** (for example "12 Easy Crochet Cardigan Patterns"): OmniFlow now decides which project each Pin is about before the AI writes anything — Pin 1 on project 1, Pin 2 on project 2… — never the introduction, FAQ, general advice or related posts. The AI writes titles, descriptions, angles and keywords, but can no longer pick or change a Pin's project; a Pin that does not keep its project is refused ("Pin 2 is not built from the article project OmniFlow assigned to it"), and two Pins on the same project are still refused.
* Asking for more Pins than the article has projects now stops right away with a clear message ("This article lists 12 projects, but 13 Pins were requested…") — no AI call, nothing saved, no credit used.
* Near-duplicate titles are still fixed automatically when they are the only problem. The automatic title fix now also works with text models that reason before answering (it used to get an empty answer and fail).
* Tips articles, other articles, Keyword and Research Pins are unchanged. No migration.

## v3.7.0 — Visual readability pass — TASK-095 (2026-11-02)

* **Whole app** (validated mockup): a slightly darker page background so cards stand out, visible card borders, a visible border on every button and input (≥ 3:1), darker secondary text, stronger status badges, an "info" color, and messages with one color and icon per type (info, success, warning, error). Same blue, same font, same layout. Dark mode adjusted the same way.
* **Pinterest Accounts**: sections are blue chips with their own ×; Edit / Archive / Delete written on the account (Delete in red); board actions outlined with a tooltip; counts become three tiles (amber when an account has no Content Stream yet); legacy boards are shown as a warning with "Attach to an account".
* **Project page — Pinterest block**: outlined actions, red delete, the primary destination highlighted, missing category / destination in amber, free boards as blue dashed buttons.
* No behavior change, no migration.

## v3.6.0 — Delete Pinterest accounts, boards, sections and archived Content Streams — TASK-094 (2026-11-02)

* **Pinterest Accounts**: trash icon on each account (archived ones too) and on each board, small × on each section. Deleting an account keeps its boards and Content Streams — they become "without account" (legacy); only the account is deleted.
* **Project page**: archived Content Streams get a trash icon. A stream must be archived before it can be deleted; its destinations and publishing activity go with it, boards / sections / Pins are kept.
* Deleting a section removes it from the streams that used it; Pins keep their section name in the CSV.
* Every delete lists its consequences and asks to type SUPPRIMER. New routes: `DELETE /api/pinterest-accounts/[id]`, `DELETE /api/board-sections/[id]`, `DELETE /api/content-streams/[id]` (archived only). No migration.

## v3.5.0 — Attach an existing board instead of a duplicate-name error — TASK-093 (2026-11-02)

* "Add board" on a Pinterest account now offers **New board** or **Existing board**: the second lists this project's boards without account and attaches the chosen one ("Attach board") — sections and Pins follow it.
* Typing the name of a board that already exists in the project no longer ends on "A board with this name already exists": the dialog says where it is — a legacy board gets an "Attach to <account>" button, a board of another account is named. "Create board" stays disabled while the exact name is taken.
* `POST /api/boards`: a duplicate name is now a 409 `duplicate_name` (was a 500 `server_error`).
* Board names stay unique per project only — another project can reuse the same name; nothing is shared between projects. No migration.

## v3.4.0 — Pinterest accounts, board sections, multi-destination Content Streams and the one-page project workspace — TASK-091 + TASK-092 (2026-11-02)

Migration `047_add_pinterest_accounts_and_sections.sql` applied by hand on Supabase on 2026-11-02 (required before deploying this version).

### One-page project workspace — TASK-092

* The project page now gathers everything on one page, in the validated order: header (Generate Pins, Generate article, Edit Project), five status cards, in-page navigation, then foldable **Brand Profile → WordPress → Niche settings → Pinterest** blocks, with **Needs attention** and **Quick links** on the side (below on a phone).
* WordPress block: connection, article counts and a Category → Content Stream → Pinterest account → Articles table.
* Pinterest block: Account → Content Stream → destinations tree; "+ Stream" opens the stream dialog prefilled with the account, all its free boards (first one primary) and a suggested WordPress category; free boards are added to a stream in one click.
* Needs attention lists boards / streams without account, streams without WordPress category and categories without stream, each with its fix — nothing linked automatically.
* No migration, no new endpoint (TASK-091 routes reused). The former Content Streams card section is replaced by the Pinterest block.

### Pinterest Accounts, board sections and multi-destination Content Streams — TASK-091

* New hierarchy: **Project → Pinterest Account → Content Stream → Board → Section → Pin**. Migration `047_add_pinterest_accounts_and_sections.sql` (additive, applied by hand on 2026-11-02 — required **before** deploying): `pinterest_accounts` (manual entry — no password, cookie or token), `boards.pinterest_account_id` / `is_active` / `external_id`, `pinterest_board_sections`, `content_streams.pinterest_account_id`, `pins.pinterest_account_id` / `pinterest_section_id`. `content_stream_boards` is extended, not duplicated: `id` key, optional `section_id`, `is_primary` (one per stream, always active), `is_active`, `weight` 1–100; existing links stay, the oldest of each stream becomes primary. RLS: a linked stream can only use its account's boards; a section always belongs to its board.
* New page **Pinterest → Accounts** (`/pinterest-accounts`): accounts with their details and Streams / Boards / Sections counts, create / edit / archive; boards and sections created, renamed and (de)activated by hand; legacy boards listed apart, never linked automatically.
* Content Stream dialog: Pinterest account + **Pinterest destinations** (several boards, the same board with several sections, primary, active, weight). Stream cards show the account and destinations; streams without account show "Legacy — no account" and work as before.
* Pinterest form: the Board block becomes **Pinterest account → Content Stream → Board → Section** (each list filtered by the one above, "+" adds a section on the spot); "Legacy — free board" keeps the former fields. With a stream and Board "Auto", each Pin gets one active destination of the stream — primary first, then by weight, deterministic, never duplicated and with no extra AI request; the model can no longer invent the board in this mode.
* API: `POST /api/pinterest-accounts`, `PATCH /api/pinterest-accounts/[id]`, `POST /api/board-sections`, `PATCH /api/board-sections/[id]`; `/api/boards` and `/api/content-streams` accept the new fields (the former `boardId` still works); `/api/pinterest/generate` accepts `pinterestAccountId` / `contentStreamId` / `boardId` / `boardSectionId`, all checked before any AI call.
* CSV unchanged: "Pinterest board" = exact "Board/Section" names; older free-text sections still exported.

## v3.3.1 — Pinterest: project gallery sections inherit the article's subject — TASK-FIX-090 (2026-11-01)

* Reported on "10 Air-Dry Clay Pumpkin Painting Ideas for Cozy Fall Decor": ideas such as "4. Speckled Stoneware Look" and "6. Cottage-Style Wildflower Details" name a finish, not an object, so their brief never said "pumpkin" and the check stopped on `IMAGE_SUBJECT_MISMATCH`; "floral" was also refused because the article says "wildflowers".
* In a project gallery, a section that names no project of its own now inherits the H1's subject ("air-dry clay pumpkin painting"): the brief and the image prompt carry the H1 subject, the exact section title, the allowed and the forbidden elements, and the check requires the pumpkin with the section's variation (a heading word such as "speckled", or a synonym the section documents). Another object (a stoneware mug) is still rejected.
* Documented synonyms: "floral" is accepted only when the source itself says floral, florals, wildflower(s) or flower details; the invented-element check is otherwise unchanged.
* Tips guides, other articles, galleries whose H1 names no object ("12 Green Air-Dry Clay Ideas") and non-English articles are unchanged. No migration.

## v3.3.0 — Pinterest: AI-generated designs by default, tips articles no longer treated as project galleries — TASK-088 + TASK-FIX-089 (2026-11-01)

* **AI-generated design is now the default** for the numbered Pins of a real project gallery: the article photo is sent to the image model as a reference, which keeps the subject and draws the visual title, the number and the CTA (only with a Destination URL); OmniFlow adds no overlay afterwards. One paid image generation per numbered Pin. It is marked Recommended; **OmniFlow overlay** and **Photo only** stay available under "Advanced" and are always respected when chosen.
* Pins made before keep the mode they were made with (a numbered Pin without a stored mode stays the overlay); every new Pin stores its mode, so "Regenerate image" reuses it. No silent fallback between modes; a failed image saves nothing and keeps the previous image.
* Every "Generate images" for several Pins asks first: "This action will generate N paid images. Continue?", with the exact number of paid images from each Pin's own mode (overlay and Photo only Pins cost none).
* Tips guides: titles and text written into the image call the items tips / advice / techniques in the article language — never "ideas".
* Keyword and Research flows unchanged. No migration.

### TASK-FIX-089 — tips articles are no longer treated as project galleries

* Reported case: "25 Air Dry Clay Tips for Beginners to Get Better Results" was handled as a gallery of 25 projects (numbered article-photo Pins) and the generation stopped with `IMAGE_SUBJECT_MISMATCH` "no recognizable project": its sections are tips and actions, not objects.
* Every article source is now classified before the visual format: **Project ideas** (`project_listicle` — a stated count and several distinct projects), **Tips & tricks** (`tips_guide` — tips, tricks, mistakes, techniques… in English, French, German and Spanish) or **Article** (`generic_article`). A number in the title alone never makes a project gallery. The type is shown as a badge on the source card.
* Only project galleries get numbered Pins composed on the article photos (`listicle_article_image`, unchanged for them). A tips guide keeps the number in its titles, but each Pin image is created by AI Integrated from its tip; the brief and the prompt ask for the tip, action or technique of the section, and the check now verifies that the image shows that tip (fixed action vocabulary in four languages, or the heading's own words in English) instead of a project. The invented-element check and every other safeguard still run; `IMAGE_SUBJECT_MISMATCH` stays active.
* Generator: for a tips guide the article-photo text options are hidden, AI Integrated stays selected, and a note warns that each Pin uses one paid image generation. Titles, descriptions, links, UTM, boards, sections and dates unchanged; no migration.

## v3.2.0 — Pinterest numbered Pins: text treatment, with an experimental AI-generated design — TASK-088 (2026-10-31)

* New "Article image text treatment" in the generator for numbered Pins on the article's photo: **OmniFlow overlay** (default, unchanged), **AI-generated design** (experimental — the article photo is sent as a reference to the configured text image model, which designs the Pin with its title and number; one image generation per Pin) and **Photo only** (the photo without text). Works with every visual format, Auto variety included; Classic, Hero and Materials & tools Pins are unchanged.
* AI design: the model's capability to take a reference image in 2:3 is checked before the paid call (no silent text-only fallback); no OmniFlow text is added afterwards; the text in the image is marked unverified. Pinterest title, description, keywords, links, UTM, boards and dates are never changed.
* A failed AI design saves nothing, keeps the previous image and names the Pin in the message. Contract `listicle_article_image` v2 gains optional `textTreatment` / `aiRender` in `pins.image_analysis`; no migration.

## v3.1.4 — Pinterest numbered Pins: short visual title and safe article-image crop — TASK-087 (2026-10-31)

* Production check (v3.1.3, "12 Green Air-Dry Clay Ideas for Cute DIY Decor and Crafts"): 4 of 7 numbered images showed the same shortened H1, the panel took up to 45 % of the Pin, and two 800×600 article photos lost their subject (a landscape photo cropped to 2:3 keeps half its width).
* The image now shows a short title of the Pin's own idea, taken from the article (its section, else the specific part of the Pin title), on two lines at most, with the article's number in a small badge. The full Pin title, description, keywords, links, UTM, boards and dates are unchanged.
* The photo dominates: a compact panel (≤ 30 % of the height, about 17–18 %). A landscape photo is shown whole on a blurred copy of itself instead of being cropped; a photo close to 2:3 is cropped from the centre. Variants for a reused photo change the panel side and backdrop, never a corner zoom.
* No AI or Vision call added; Pins made before keep their layout. Contract `listicle_article_image` v2 in `pins.image_analysis`; no migration.

## v3.1.3 — Fix: the last near-duplicate title after the repair — TASK-FIX-086 (2026-10-31)

* Production (v3.1.2, 12 Pins, "12 Green Air-Dry Clay Ideas for Cute DIY Decor and Crafts"): the title repair ran but the new title of Pin 10 kept most words of Pin 1's title — the check compares words in any order — so the batch failed on one title (422, nothing saved).
* The repair now names, for each Pin, the title it must not imitate, states how closeness is measured, and asks for up to 3 candidates; OmniFlow keeps the first candidate that passes the same checks as the first generation. Still one extra request; the duplicate threshold is unchanged; numbered titles keep the article's count.
* No candidate passes → the same 422 with the Pins concerned; nothing saved. Logs carry counts only.
* The first generation of a numbered article asks numbered titles not to all copy the article title.

## v3.1.2 — Fix: Pinterest near-duplicate titles repaired once before failing — TASK-FIX-085 (2026-10-31)

* Production: a 15-Pin batch was rejected by `DUPLICATE_TITLE` (Pins 1, 3, 5, 7, 9, 11 — the same "15 … Ideas for …" pattern). The safeguard stays; when it is the only failure, OmniFlow now asks the model once for new titles for the Pins concerned only, then validates the whole batch again.
* The repair keeps each Pin's angle, section, description, keywords, image prompt, language, link, board and dates; numbered titles keep exactly the article's count. Answers that drop the count, invent a number, add "best / viral / most popular / ultimate", number the Pins artificially ("Idea 2") or carry any extra field are refused. Never an image call.
* Still failing → the same structured 422 with the Pins still concerned; nothing saved. Logs carry counts and fixed reasons only.
* "ultimate" (and its DE / FR / ES forms) added to the unsupported promises of numbered batches.

## v3.1.1 — Fix: Pinterest numbered Pins in production — TASK-FIX-084 (2026-10-31)

* Production test of v3.1.0 (4ec0bc2): one numbered title for 15 Pins on a "15 ideas" article, and a 422 `invalid_schema` on a plan carrying `subtitle` / `cta`. Causes: the numbered plan only ran with Balanced angles, while AI Integrated starts in "AI recommends"; `subtitle` / `cta` inside `integratedText` were validated even when the user had turned them off.
* "AI recommends" now gets the numbered plan when the article states a reliable count: at least half of the Pins (3 → 2, 7 → 4, 15 → 8) use Listicle / Article Promise with the article's exact number; the other Pins keep the model's choice. Manual stays the user's explicit angle. The form's default is unchanged.
* Invented numbers: the check no longer counts OmniFlow's own Pin plan ("Pin 1 … Pin 15"), prompt instructions or other Pins' titles as evidence — before, a title with the requested Pin count passed on an article without that number. Same for single-Pin regeneration and "Regenerate text".
* AI Integrated: disabled `headline` / `subtitle` / `cta` are dropped before the schema check; enabled ones stay strict. A rejected plan returns a structured 422 (`invalid_pin_plan`, `retryable`, `issues` with the exact path, e.g. `pins.0.integratedText.cta`); nothing is saved.
* Logs: no model text any more — preview / tail and the `JSON.parse` message removed; kind, step, model, role, length, paths, codes and counts only.
* No migration, no new endpoint; Keyword and Research flows unchanged.

## v3.1.0 — Pinterest: number-aware titles + numbered Pins on article photos — TASK-083 (2026-10-31)

* Pinterest from an OmniFlow article or an existing WordPress post: when the article states an exact count (number in the H1's main clause, or a numbered list 1…N without gap that is not a tutorial), at least half of the Pins (3 → 2, 5 → 3, 7 → 4) get a Listicle or Article Promise title with that exact number; the others use Curiosity, Discovery or Problem → Solution. Before, the balanced plan gave 3 Pins a single Listicle angle and the prompt asked for unnumbered titles.
* New safeguards for those batches only (422, retryable, nothing saved): `LIST_NUMBER_MISSING` (numbered angle without the number — catches "3" for a 15-item article even when "3" appears in the article as a list label), `LISTICLE_ANGLE_PLAN`, and "best / viral / most popular" (EN / DE / FR / ES) refused unless the article says it. Invented numbers, duplicates, "easy / free" claims, sections and image-subject checks unchanged.
* Each numbered Pin is composed by OmniFlow on one of the article's own photos (section photo, else the featured image; reused photo → another crop / layout): new composer format `listicle_article_image`, 1000×1500, no image-model call, the photo read with GET only from the connected site or OmniFlow storage and never modified; the visible number and words come from the validated title, the CTA only with a Destination URL. Without a usable photo the Pin keeps its usual image.
* No number → exactly the former behavior. Keyword and Research flows, AI Integrated manual / AI-recommended strategies, Destination URL, UTM, boards, sections, dates, CSV, scheduling and WordPress untouched. No migration (contract stored in `pins.image_analysis._pinterestComposer`).

## Pinterest: "Regenerate text" fix + bulk text regeneration — TASK-082 (2026-10-29)

* Fix: "Regenerate text" failed with `invalid_schema` (`[pinterest-pins-v13] Regenerated Pin text plan rejected`). Cause: the regeneration told the model to rewrite only the title, description and keywords, but validated its answer against the **full generation schema** (`angle`, `board`, `image_prompt`, `visualFormat` required, `keywords` a string). The model obeyed and returned only the three text fields — keywords often as an array — so every such answer was refused. Now the regeneration asks for and validates a dedicated text-only contract (`regeneratedPinTextResponseSchema`): exactly one Pin, `title`, `description`, `keywords` required, no unknown field; keywords as an array or a comma string are normalized deterministically, strings trimmed, a ```json fence tolerated. Content safeguards unchanged (numbers, claims, ungrounded elements, duplicate titles, prompt leaks, echoed angle / section).
* An invalid answer returns a structured 422 naming the field ("The AI returned an invalid or missing keywords. The Pin was not modified."), retryable, with "Try again" in the toast; nothing is written. Still one AI call per click — no automatic second attempt.
* New: "Regenerate text for N Pins" in the selection bar of `/pinterest/[id]`, after a confirmation ("This will use one text AI generation per Pin. Images and links will not change. Continue?"). Pins go one by one through the existing route (same auth, ownership, rate limit and trial cap), progress "2 of 5", a failure does not stop the batch, a rate / trial limit stops it; the summary shows regenerated / failed / not modified and can retry only the Pins not regenerated. No migration, no new endpoint, images / links / boards / sections / dates never touched.

## Fix: Auto variety 500 "context is not defined" — TASK-FIX-081 (2026-10-29)

* Pinterest from a WordPress article with **Auto variety** returned a 500 in production (`ReferenceError: context is not defined`, `/api/pinterest/generate`). The TypeScript source was correct: the production minifier inlined `eligibleArchetypes()` into the `.map()` of `planVisualArchetypes()` and kept the shorthand keys `{ context, section, brief }` after renaming the parameters. `lib/pinterest/visual-archetypes.ts` now builds the archetype input in one helper with explicit keys; behavior, archetypes and every safeguard unchanged.
* The failure happened while planning (before the `generations` row, the text call and any write): no Pin, board, credit or WordPress change. Classic, Hero, Materials & tools, keyword flows, regeneration, UTM, CSV, Destination URL and scheduling untouched.

## Pinterest Step-by-step format withdrawn — TASK-079 (2026-10-29)

* The **Step-by-step** visual format is removed from the selector and from the API (`visualStyle: "step-by-step"` → 400 before any AI call); Auto variety never uses it. It did not give a real tutorial: a planned **Pinterest Detailed Tutorial Infographic** (TASK-080 — finished project, materials, one image per step, numbers, the article's exact instructions, assembly, result) will replace it once implemented and tested.
* Pins made earlier with Step-by-step keep their image and metadata (v1 / v2 contracts); they are still displayed and "Regenerate image" still works for them. No migration; UTM, CSV export, Destination URL, scheduling and WordPress untouched.

## Pinterest article Pins: Template Composer — Hero, Materials & tools, Step-by-step — TASK-079 (2026-10-28)

* The article form's **Visual format** (formerly "Visual style") now offers Classic (default), Auto variety and composed formats (Step-by-step withdrawn on 2026-10-29, see above): **Hero** (project photo + article title, a CTA only with a Destination URL), **Materials & tools** (photo + the article's Materials / Ingredients list, plus a Tools list when the article has one) and **Step-by-step** (finished project + 3–5 numbered step cards). Keyword and Research flows unchanged.
* Composed Pins: the image model draws **one photo without any text** (photo model, one call per Pin — no call per step); OmniFlow renders every word with Sharp (bundled Inter fonts, accents, wrapping, shrink-to-fit, safe margins, opaque panels, contrast ≥ 4.5:1 checked) at 1000×1500, then the existing `pinterest-pin` JPEG profile. New `lib/pinterest/composer/` (`content.ts`, `render.ts`, `pipeline.ts`).
* The text comes from the article only: title, list items, step labels ("Step 1", "Runde 2", "Étape 3", "Paso 1"…) and step titles are copied verbatim, shortened deterministically (parentheses dropped, cut at a separator, "…"), then verified against the article — an invented material, step or number is rejected. EN, DE, FR, ES headings and inline lists are recognized.
* Eligibility is checked before any AI call: an explicitly chosen format the article cannot prove (no list of ≥ 3 materials, fewer than 3 numbered steps) → 422 `visual_format_unavailable` with a clear message, no Vision call, no text call, nothing created. A composed format requires Photo only (it replaces AI Integrated / Legacy for the image; the AI Integrated settings are hidden).
* Auto variety now uses the real templates when the article proves them (finished project / lifestyle → Hero, materials → Materials & tools, tutorial → Step-by-step), never twice in a row, Materials and Step-by-step at most once per batch; the other Pins keep their TASK-078 archetype.
* Stored in `pins.image_analysis._pinterestComposer` (`templateType`, `templateVersion: "v1"`, `sourceSections`, `renderedBy: "omniflow-composer"`, verified text; no migration). "Regenerate image" keeps the template, sources and text; the Pin text, Destination URL / UTM, schedule and board are never written. The new image version is recorded inactive and only replaces the current one once everything is saved; any failure stores nothing (an uploaded file is removed) and the current image stays.
* Each Pin shows its format: a badge on result cards and in the Pin grid; format, sources, status and warnings in Pin Details and on result cards; older Pins read "Classic". User Guide section updated.
* Not touched: UTM, CSV export, Destination URL, scheduling, WordPress, Medium, Facebook, keyword flows, existing images and generations, migrations. No reference library, no Pinterest scraping, no new dependency.

## Pinterest article Pins: Auto variety visual archetypes — TASK-078 Phase A (2026-10-28)

* New option **Visual style** on Pins made from a WordPress article (OmniFlow article or existing post): **Classic** (default — exactly the former behavior) or **Auto variety**. Keyword and Research flows are unchanged; `visualStyle: "auto-variety"` without an article → 400.
* Auto variety gives every Pin of the batch a composition family (new `lib/pinterest/visual-archetypes.ts`): lifestyle hero, step-by-step tutorial, materials & tools, collage grid, hands in action, finished project, variations, problem / solution, product showcase, minimal editorial, recipe card, before / after. Each niche (Crochet, Clay, Home Decor, Recipes, other) has its recommended order.
* An archetype is only chosen when the article backs it: steps (a step section, or numbered "Step / Row / Round" markers in EN, DE, FR, ES), a materials or ingredients section (EN, DE, FR, ES headings) or at least two materials named, two colors for variations, an explicit before/after or problem section. Home Decor never gets tutorial, materials, hands or finished-object layouts; Recipes never a product showcase.
* Controlled, deterministic diversity: no archetype repeats before the eligible ones are used, never twice in a row when another is possible; same article and count → same plan.
* The archetype changes the layout only. The visual subject contract (TASK-077) comes first in the brief, every safeguard and the single image_prompt repair are unchanged, the fixed forbidden list (text, logos, brand names) stays, and the archetype forbids written step text, numbers or lists inside the image.
* Stored in the Pin's brief (`pins.image_analysis._articleSource.brief.archetype`, no migration), so "Regenerate image" keeps it; a malformed stored archetype is ignored. The archetype label is shown on article result cards, the Pin grid and Pin Details.
* Not touched: UTM, CSV export, Destination URL, scheduling, WordPress, image storage (R2, 1000×1500 JPEG), keyword flows. No reference image is sent to the image model, no Pinterest scraping, no new AI call, no migration (the reference library and migration 047 are Phase B).

## Pinterest article Pins: multilingual visual subject contract per section — TASK-077 (2026-10-28)

* Reported on post 2119 ("6 Festive Crochet Cat Patterns for Ornaments, Amigurumi & Gifts"): Pins drawn as a kitten ornament or a hat instead of the amigurumi. The H1 subject was the first object named (`ornament`), accessories could stand in for the project, and an object named in one section was accepted in another.
* Visual subject contract per section (`PinVisualBrief.subjectContract`, `lib/pinterest/article-briefs.ts`): one primary subject from the section heading, else (step section) from the H1; supporting elements from that section only; elements of other sections forbidden. In the H1 a project wins over a form or an accessory (→ `amigurumi`). The brief asks for the primary subject as the visible, dominant main subject with its English anchor ("amigurumi crochet toy").
* Multilingual concepts (new `lib/pinterest/subject-concepts.ts`): canonical ids with English, German, French and Spanish aliases, niche-only heading hints (Crochet "cat" → amigurumi), roles project / form / accessory; generic words (object, craft, decoration, clothing…) are never a subject. The image prompt (English) must name the concept; negated mentions do not count.
* Primary subject before accessories: a hat, scarf or ornament alone → `IMAGE_SUBJECT_MISMATCH` with `subject.required` ("Required subject: amigurumi."). Objects must be proven by the Pin's own section; materials, colors, motifs and techniques stay article-wide. Home Decor: only curated pieces (sofa, curtains, bar cart…), no H1 inheritance; room sections keep the TASK-067 check.
* Automatic repair limited to **one** text call (30 s), now for every article niche, when all failures concern the image_prompt (`UNGROUNDED_IMAGE_ELEMENTS`, or a contract `IMAGE_SUBJECT_MISMATCH`): names the anchor, removes unsupported accessories, keeps every other field; the whole batch is validated again. If the final validation fails, the original 422 is returned and **nothing is saved** (no Pin, generation `failed`).
* Real AI test on post 2119: 5 Pins accepted on the first answer. Briefs stored before the contract keep the former checks.
* User Guide: new "Pinterest visual checks" section (`lib/guide/content.ts`). No "Style reference only" label is added to the interface (Pinterest inspiration is not implemented).
* Limits: Pinterest inspiration remains "Style reference only — performance not verified"; no Pinterest metrics are collected (no table, no migration). UTM, Destination URL, WordPress and other prompts unchanged. No migration, no new endpoint.

## Home Decor Pins: furniture grounded per section + one image_prompt repair — TASK-067 follow-up 2 (2026-10-25)

* Reported again on post 1489 (Pin 6, `UNGROUNDED_IMAGE_ELEMENTS`) after the prompt fix. Audit: both reported request ids encode 19:18Z and 19:55Z, before the production deployment of commit 4a78c94 (20:20Z) — the fix was most likely not live yet (the Vercel `dpl_` id could not be mapped without a Vercel token). Architecture gap found anyway: the Home Decor element check used the whole article, so a section's Vision ("two glass shelves" of the bar cart, section 7) allowed shelves in the curtain Pin (section 9).
* Now: checked furniture in a Home Decor image_prompt must come from the Pin's own section (heading, text, alt, caption, that section's Vision description); colors and materials stay article-wide. The `<pin_plan>` "Never show" list is per section. Single-Pin regeneration checks against the live section text plus the stored brief.
* One targeted repair (`lib/pinterest/image-prompt-repair.ts`): when the only failures are Home Decor `UNGROUNDED_IMAGE_ELEMENTS`, one text call removes the listed terms from those image_prompts (30 s timeout); title, description, angle and every other field kept; the whole batch is validated again before saving. Unusable / failed / still-invalid repair → the original structured 422, nothing saved. Logs: counts only.
* Vocabulary: "Samtvorhang / Samtvorhänge" now reads as velvet (it was not recognized). Crochet, Clay, UTM, Destination URL and WordPress unchanged.
* Tests: Home Decor case 14 (per-section shelves, synonyms), route cases in `pinterest-generate-errors.spec.ts` (faithful Pin saved without repair; failed repair ×3 → 422 nothing saved; successful repair saves with the same titles / descriptions; other failures never repaired).

## Home Decor Pins: the prompt forbids furniture the section does not name — TASK-067 follow-up (2026-10-25)

* Reported: WordPress post 1489 ("Neo Deco Wohnzimmer", German, 7 Pins) rejected with `UNGROUNDED_IMAGE_ELEMENTS` — "Pin 6's image adds elements the article never mentions: shelves." Audit: Pin 6 = section "9. Samtvorhänge in Waldgrün oder Burgunderrot" (curtains, window, sofa, walnut, cream); no "Regal" / "Wandboard" / "shelf" anywhere in the post (text, 13 alt texts, 13 captions, featured image). The only near term, "Glasablagen", is the bar cart's glass tiers in section 7. Vision descriptions are part of the evidence, so a Vision-seen shelf would have been accepted: the model invented the shelves. Correct rejection, guard unchanged.
* Fix (prompt only): every Home Decor brief in `<pin_plan>` now lists the furniture / decor named in its section as the only pieces allowed ("Do not add any other furniture, storage or decorative element this section does not name") and the checked furniture the article never mentions ("Never show …", e.g. shelves). New helpers `sectionHomeFurniture()` / `absentHomeFurniture()` in `lib/pinterest/home-decor-anchors.ts`. Vocabulary, validator, thresholds, UTM, Destination URL, Crochet / Clay unchanged.
* Tests: `pinterest-home-decor-grounding.spec.ts` case 13 (18 total) reproduces the post.

## Pinterest: "Regenerate text" for saved Pins — TASK-076 (2026-10-24)

* New "Regenerate text" action next to "Regenerate image" on the Pin grid of `/pinterest/[id]` (opened from History), in the Pin Details dialog and on the article result cards: new title, description and keywords for one Pin — loading state, double clicks ignored, clear error toast ("the Pin was not changed").
* New `POST /api/pinterest/pins/[id]/regenerate-text`: session, Pin / generation / project ownership, source resolved server-side (keyword, OmniFlow article, existing WordPress post re-read with GET), same `pinterest/regenerate-pin` hourly budget and trial cap, same prompt and angle with niche, Content Stream, Brand Profile and the full article context (stored section kept). One text AI call, never the image model.
* Same safeguards as the generation (angle, distinct title, numbers / claims only from the source, AI URLs removed) plus a new `UNGROUNDED_TEXT_ELEMENTS` check: article Pins may not name a material, color, technique, motif, project (Home Decor: room / furniture) absent from the article; prompt text echoed in the output is refused.
* Only `title`, `description`, `keywords` are written; image, image prompt, overlay / AI Integrated text, link, board, section, schedule, generation and other Pins kept. On failure nothing is written. UTM, Destination URL, WordPress and other prompts unchanged. No migration.
* Tests: new `pinterest-regenerate-text.spec.ts` (19).
* Follow-up: the grid only had the hover-only icon on Pins with an image, so the action looked missing — every card now shows a labeled "Regenerate text" button (with or without image, desktop and mobile). New UI tests `pinterest-regenerate-text-ui.spec.ts` (4) and gated browser spec `tests/playwright/pinterest-regenerate-text.spec.ts`.

## Pinterest article Pins: step Pins must show the project — TASK-075 (2026-10-21)

* On the brioche cardigan article, Pin 2 ("2. Make and measure a textured gauge swatch") was rejected (422, "Expected: cardigan. Detected: no recognizable project."): the AI pictured a gauge swatch alone. The check was right.
* Step sections that take the article's project now carry a "Required subject" line in their visual brief (text prompt and image prompt): the image description must explicitly mention and show the cardigan; a sample, tool or material alone is not enough.
* No alias added; generic words (clothing, outfit, garment, fashion) still never count. Home Decor, safeguards, UTM, Destination URL and WordPress unchanged.
* Tests: 4 new grounding cases, 1 new route case (422, nothing saved).

## Pinterest generate: AI timeout answered as 504 — TASK-074 (2026-10-21)

* A 7-Pin generation from an existing WordPress post failed in production with HTTP 500 after 66.6 s: the AI text call hit its 60 s timeout and the abort was reported as a generic "Generation failed".
* A timeout now returns HTTP **504** `ai_timeout` ("The AI model took too long to answer. Nothing was saved and no credit was used…"); the generation is marked failed, no Pin is saved.
* Article-grounded generations give the AI text call 120 s (was 60 s); the route declares `maxDuration = 180`. Keyword / Research generations unchanged.
* Prompts, safeguards, UTM, Destination URL, database and WordPress unchanged.
* Tests: new `pinterest-generate-errors.spec.ts` (9, offline).

## Pinterest article Pins: step sections expect the article's project — TASK-073 (2026-10-21)

* Step-by-step articles ("Autumn Brioche Crochet Cardigan: Size Guide, Steps…") had their correct cardigan Pins rejected ("does not clearly represent the article section. Detected: cardigan."): step headings name no project, so the check required a word of the step heading instead.
* When a section heading names no project, the check now expects the project named first in the article title (cardigan, sweater, scarf…) — in the subject check, the error message ("Expected: cardigan") and the visual brief ("cardigan of this article — step: …"). An accessory never replaces it.
* Home Decor unchanged; titles without a recognizable project keep the former rule; the invented-element check is unchanged. No prompt, UTM, Destination URL, database or WordPress change.
* Tests: 7 new offline cases in `pinterest-article-grounding.spec.ts`.

## Pinterest article Pins: "coatigan" counts as a cardigan — TASK-072 (2026-10-20)

* A Pin built from a cardigan section was rejected ("expected: cardigan; detected: bag") when its image prompt said "coatigan" (taken from the article photo's alt text) next to a tote. `coatigan` / `coatigans` are now spellings of `cardigan` in the object vocabulary — not a new object.
* Other checks unchanged: a cardigan section with no recognized cardigan is still rejected; tote → bag, prompts, UTM, Destination URL, database and WordPress untouched.
* Tests: 5 new offline cases in `pinterest-article-grounding.spec.ts`.

## Pinterest Destination URL — TASK-071 (2026-10-19)

* **Destination URL (optional)** in the Pinterest form, on every source (keyword, Research, OmniFlow article, existing WordPress post): http(s) only, clear error otherwise; saved as typed in every generated Pin's `pins.link_url`; never sent to the AI. Blank = no link, as before.
* **Existing WordPress post**: its verified permalink (published, inside the connected site — read from the GET already made) is shown in the summary and used automatically as the Pins' destination unless another URL is typed. No permalink → Pins without link and a warning. WordPress is never written.
* **After generation** (`/pinterest/[id]`): "Add destination URL" for the selected Pins and "Edit destination URL" (add / change / remove) in the Pin detail — through the existing `PATCH /api/pinterest/pins/[id]` with `{ linkUrl }`, ownership checked, only `link_url` written, no AI call.
* UTM (TASK-070) unchanged: added to the CSV only, never stored. No migration, no new endpoint, prompts unchanged.
* Tests: new `pinterest-destination-url.spec.ts` (21, offline); six older source-level specs updated from "no link" to the new rule.

## Pinterest CSV: UTM tracking per Pin — TASK-070 (2026-10-19)

* New option **Add UTM tracking**, checked by default, on every Pinterest CSV export (generation page, selection, board page, History menu). Each Pin link in the CSV gets `utm_source=pinterest&utm_medium=organic&utm_content=pin-01`, `pin-02`… (row order in that CSV).
* New pure helper `lib/analytics/utm.ts`; `generatePinterestCsv(pins, { utmTracking })` (off when omitted). Earlier OmniFlow UTM replaced, other parameters and `#fragment` kept, no link → nothing added, no URL invented. The "Link" cell is now CSV-escaped like the other text columns.
* CSV only: `pins.link_url`, the database, WordPress and other platforms unchanged. No endpoint, no migration, no AI call. Guide "Export" section updated.
* Tests: new `pinterest-utm.spec.ts` (15, offline).

## Legal pages — TASK-069 (2026-10-18)

* New public pages: **Terms of Service** (`/terms`), **Privacy Policy** (`/privacy`), **GDPR rights** (`/gdpr`), **Cookie Policy** (`/cookies`), **Data Deletion** (`/data-deletion`, the instructions URL Meta requires for the Facebook app) and **Legal Notice** (`/legal-notice`). English, written from what OmniFlow actually does (processors, Facebook permissions, cookies, retention).
* Readable signed in or out (`lib/legal/routes.ts`, used by the session proxy). Footer on the sign-in / sign-up pages and the legal pages; legal links in the sidebar footer; consent line on the sign-up form.
* Operator details (name, address, registration, VAT, contact email, governing-law country) are `[…]` placeholders in `lib/legal/content.ts` — **to fill before production**.
* In-app Guide: new "Privacy & Legal" section. DEPLOYMENT.md: the three Meta legal URLs.
* Tests: new `legal-pages.spec.ts` (7, offline). No dependency, no migration.

## Facebook Pages: generate, review and publish — TASK-068 (2026-10-15)

* **Facebook in OmniFlow**: Facebook is enabled in the sidebar and in the Social Content Studio. "Generate Facebook post" turns a WordPress article (OmniFlow article, existing WordPress post, or Pins made from an article) into a Facebook Page post: text, call to action and first-comment text, in the article's language, using the project niche, the article's Content Stream and the Brand Profile — nothing invented (numbers, materials, techniques, results checked against the article, one corrective retry). The image is a picture of the article. Saved in the Facebook history (`/facebook`).
* **Link options**: First comment (no link in the post, the Page adds the exact article link as the first comment — an editorial choice, no reach guarantee), Main post, or No link. The link is always the validated WordPress permalink, added by OmniFlow; no URL is accepted in the text. Without a permalink, only No link.
* **Facebook Page connection** (official Meta API, Facebook Login): one Page per project, Page picker, Verify, Reconnect, Disconnect Page. Facebook Pages only — never a personal profile or a group. Minimal permissions (`pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, `pages_manage_engagement`, `pages_read_user_content`); `business_management` only on request. The Page token is stored encrypted (new `SOCIAL_TOKEN_ENCRYPTION_KEY`), unreadable by the browser session, never in a URL, a response or a log.
* **Manual publication**: "Publish to Facebook" → confirmation → post published and saved, then the first comment. Comment failure → "Partially published" + "Retry comment" (the post is never published twice). A timeout is checked on the Page before any retry. Clear messages for expired connection, missing permission, deleted Page, rate limit. No scheduling yet.
* Instagram, Reels and TikTok now show "Coming soon".
* Migration **046** (`social_connections`, `social_publications`, Facebook columns on `social_content_generations`) — to apply by hand after 045. New env variables in `.env.example`: `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_API_VERSION`, `SOCIAL_TOKEN_ENCRYPTION_KEY`. No new dependency (native fetch). The WordPress article is never modified.
* Tests: new `facebook-content.spec.ts` (31, offline) and browser `facebook.spec.ts` (7, gated); three specs updated. Full renderer 1186/1186, TypeScript, ESLint, build pass.

## Home Decor Pins no longer rejected for "not showing the project" — TASK-067 (2026-10-14)

* **Before:** Pins from a German Home Decor article failed with "Image description: the image description does not show the project of its article section." The check compared words of the (German) section heading with the (always English) image prompt, and was built for Crochet / Clay "projects". In English it also let a living room pass for a kitchen section, or a generic "cozy" interior.
* **Now:** for Home Organization & Decor projects, each image must show its section's room and at least two of the section's anchors — furniture, palette, material, style — taken from a controlled English / German vocabulary (`lib/pinterest/home-decor-anchors.ts`: umlauts, ß, plurals, compounds such as Küchenschränke or Eichenholz; no free translation). A generic interior, the wrong room, or furniture / materials / colors absent from the article (German articles included) are refused. The Pin plan sent to the AI lists each section's anchors.
* Error message: "Pin 1 does not clearly represent the article section. Expected: kitchen, green and orange palette. Detected: generic interior. Missing: …" with "Try again, or review the article section."
* Crochet, Clay and other niches keep the project check unchanged. Anti-invention, 2:3, angles, boards and the no-destination-URL rule unchanged. No migration, no endpoint, no AI call in tests.
* Tests: new `tests/renderer/pinterest-home-decor-grounding.spec.ts` (17). Full renderer 1155/1155, TypeScript, ESLint, build pass.

## Understandable Pinterest strategy-safeguard errors — TASK-066 (2026-10-14)

* **Before:** any rejected batch showed only "AI returned Pinterest content that failed strategy safeguards. Try again." **Now:** 422 `strategy_safeguard_failed` (was `invalid_strategy_plan`) with `retryable`, `issueCount` and `issues[]` (`code`, `pinIndex`, `relatedPinIndex`, `field`, `message`, `action`) — 11 codes, one per existing check (`UNBALANCED_ANGLES`, `DUPLICATE_ANGLE`, `ANGLE_MISMATCH`, `DUPLICATE_TITLE`, `DUPLICATE_PIN`, `UNSUPPORTED_NUMBER`, `UNSUPPORTED_CLAIM`, `MISSING_SOURCE_SECTION`, `DUPLICATE_SOURCE_SECTION`, `IMAGE_SUBJECT_MISMATCH`, `UNGROUNDED_IMAGE_ELEMENTS`). Same for single-Pin regeneration.
* Generator form: inline panel with the count, Pin, field, explanation and action; "Try again" only when retryable (user click, resends the same form). Regeneration buttons: toast with the first problem and a "Try again" action when retryable.
* Safeguards, thresholds, Zod validation, niche / Content Stream rules, anti-invention and no-URL rules unchanged. Texts never contain a prompt, a secret or raw model output; server logs keep only codes, step, Pin index, field, model and role.
* New `lib/pinterest/strategy-errors.ts`, `components/pinterest/strategy-safeguard-alert.tsx`; `ApiError` type in `types/api.ts`. No migration, no new endpoint, no AI call.
* Tests: new `pinterest-strategy-errors.spec.ts` (19) and browser spec `pinterest-safeguard-error.spec.ts` (2, gated); three specs updated. Full renderer 1137/1138 (timing benchmark flaky under load, passes alone), TypeScript, ESLint, build pass.

## Medium from Pins and from the Medium page — TASK-064 (2026-10-12)

* **Pinterest generation → "Generate Medium summary"**: new button in the action bar and in the selection bar of a Pinterest generation. It summarizes the WordPress article the Pins were made from (the article stays the source of truth), saves it and opens it in `/medium`. Pins created from a keyword have no article: the button is disabled with an explanation.
* **`/medium` → "New Medium summary"**: choose From OmniFlow WordPress article, From existing WordPress article or From Pinterest Pins, pick the source in place (lists of completed articles and of Pins made from an article, or the WordPress post search), then "Generate Medium summary"; the history below refreshes.
* No new endpoint (uses `POST /api/social/medium-summary` with `{ pinterestGenerationId }` from TASK-063), no migration, no prompt change, no Medium API, no WordPress write.
* Tests: new `tests/renderer/medium-sources.spec.ts` (9). Full renderer 1119/1119, TypeScript, ESLint, build pass.

## Medium in the sidebar with saved history — TASK-063 (2026-10-12)

* **Sidebar → Platforms → Medium** is now active (Facebook and LinkedIn stay disabled).
* **`/medium`**: every saved Medium summary, newest first, filtered by project, source (OmniFlow article / WordPress post / Pinterest generation), date (7 / 30 / 90 days) and status; each card shows the title, a preview, project, platform, source, date, status, image and CTA URL, with Open, Copy Markdown, Copy HTML, Download Markdown, Regenerate (new entry, the old one kept) and Delete (confirmation dialog). **`/medium/[id]`**: the full summary with the same actions.
* **Saved automatically**: each Medium summary that passes its checks is stored with its project and source in the new table `social_content_generations` (**migration 045 — to apply by hand**), and the generator links to it. If saving fails (or 045 is not applied), the summary is still shown with a warning — nothing is lost.
* New source for `POST /api/social/medium-summary`: `{ pinterestGenerationId }` (the article the Pinterest generation was made from). New `DELETE /api/social/generations/[id]`.
* The table already accepts Facebook, Instagram, Reels and TikTok for later; no content is generated for them. No Medium API, no WordPress write, Pinterest unchanged. TASK-044's own migration is now 046 (reserved).
* Tests: new `tests/renderer/social-content-history.spec.ts` (22); `medium-summary.spec.ts` adapted (41). Full renderer 1110/1110, TypeScript, ESLint, build pass.

## Medium summary from WordPress articles — TASK-062 (2026-10-11)

* **Generate Medium summary** in the Social Content Studio (Medium card, now available) of `/wordpress/[id]`, and on `/pinterest/from-wordpress` for a selected existing post. Result: Medium title, subtitle, 300-600-word summary in the article language, CTA "Want to explore the complete article? / Read the full guide on our blog →" with the article's **exact** permalink (FR / ES / DE translated).
* New `POST /api/social/medium-summary` and `lib/social/medium-summary.ts`: ownership of the article / connection / project (as TASK-051), shared `WordPressArticleContext`, WordPress read with GET only; `generateText` (FAST, `medium-summary-v1`); checks for the word range, numbers and (English) project details absent from the article, language and verbatim copying, with one corrective retry; any URL written by the model removed — the permalink is the only link, and only when WordPress reports the post published on the connected site; otherwise no link and a warning.
* **Image:** the article's featured image, else its most relevant internal image (descriptive alt, subject section), placed after the subtitle as `![alt](url)` / `<img src="url" alt="alt">` with the exact public HTTPS URL found in the article — only on the source site (plus OmniFlow's public storage for OmniFlow articles); never generated, downloaded or copied to R2 / Supabase; alt from the image or built from the verified heading; none valid → no image + warning (`lib/social/medium-image.ts`).
* Result card: preview (with the image), word count, CTA URL, image URL, Copy Markdown, Copy HTML, Download Markdown, Regenerate summary.
* Not saved (storage audit: no compatible social history — no migration), no Medium API or token, no WordPress write, nothing published. Rate limit `social/medium-summary` (30/h) + trial cap.
* Tests: new `tests/renderer/medium-summary.spec.ts` (41, of which 12 for the image); `social-content-studio.spec.ts` and browser `wordpress-social-content.spec.ts` adapted (API mocked). Full renderer 1088/1088, TypeScript, ESLint, build pass. Guide: Social Content Studio updated, new "Medium summary" section.

## Docs: TASK-065 planned — Pinterest CSV export tracking (2026-10-14)

* `docs/TASKS.md`: new PLANNED task **TASK-065**. The read-only audit found that the CSV export is browser-only and never recorded, and that "planned" only means `pins.publish_date` is set.
* Recommended solution:
  * two nullable columns on `pins` (`last_exported_at`, `last_export_hash`), no new table;
  * a content fingerprint compared with the last export;
  * five statuses: Not scheduled / Scheduled — CSV not exported / Exported / Export outdated / Export status unknown.
* The coverage grid keeps counting OmniFlow-scheduled Pins. A separate mention will show the scheduled Pins not exported yet.
* OmniFlow can never confirm a Pinterest import.
* Task numbering: next task 066. No code, migration or schema change.

## Docs: TASKS.md status audit, TASK-061 planned (2026-10-11)

* `docs/TASKS.md`: new ACTIVE TASK **TASK-061** (P0 — real WordPress validation on R2, then production R2 activation), a Status board (Ready to test / Planned / Blocked / Obsolete, P0-P2 roadmap) and a Task numbering section (one counter for `TASK-` and `TASK-FIX-`, next 061; collisions TASK-045…051 / TASK-FIX-045…051 kept and listed; commit `964bcc7` "TASK-038" = TASK-FIX-015; next migration 045).
* Former ACTIVE TASK entries moved to "Recent implementation log", each with its verified commit and status; stale "not committed", "Do not commit automatically" and "apply by hand" mentions corrected — every entry is committed and pushed, and every table / column / bucket of migrations 001-044 is present in the live database (read-only check).
* TASK-051 marked completed (committed, pushed, real test passed); TASK-027 obsolete; TASK-047 blocked; TASK-044 history migration renumbered 038 → 045.
* `TESTING.md` (TASK-061 checklist), `DATABASE.md` (migration status), `DEPLOYMENT.md` (R2 variables, buckets), `PROJECT.md` (WordPress implemented, Reference Image implemented, Pinterest URL input obsolete, platform roadmap), migration notes below and in `DECISIONS.md` marked applied.
* Guide (`lib/guide/content.ts`, text only): Command Center — Credits are shown for information, generations do not consume them yet (free-trial generations are the limit); Generate — reference images for AI Integrated are planned, not "soon".
* Documentation only: no code logic, `.env`, migration or data change.

## Pinterest source chooser — access to "existing WordPress article" (TASK-051 UX, 2026-10-11)

* `/pinterest`, `/pinterest/create` and `/pinterest/from-wordpress` show a "Pin source" choice under the header: From keyword, From OmniFlow WordPress article, From existing WordPress article (→ `/pinterest/from-wordpress`).
* Dashboard quick action "Generate from existing WordPress article".
* Without a connected WordPress site the option is disabled with an explanation and a "Connect a WordPress site" link. Navigation only: no AI call, no WordPress write; existing flows, prompts and rules unchanged; no migration. New specs `tests/renderer/pinterest-source-chooser.spec.ts` (9) and `tests/playwright/pinterest-source-chooser.spec.ts` (4 per browser project).

## Pinterest from WordPress articles — shared WordPressArticleContext — TASK-051 (2026-10-11)

* **Existing WordPress posts → Pinterest (new source):** `/pinterest/from-wordpress` — pick a connected site, search posts by title or keyword (published, or drafts when the account can edit posts), see title / date / status / category / featured image, select, review the summary, then the existing Pinterest form. New `GET /api/wordpress/sites/[id]/posts`; `POST /api/pinterest/generate` and Pin regeneration accept `wordpressPost: { siteId, postId }`. WordPress is only read (GET); 401 / 403 / 404 / timeout / empty / password-protected posts give clear errors.
* **OmniFlow articles → Pinterest (improved):** the article is the source of truth. New shared extractor `lib/wordpress/article-context/` (sections H1/H2/H3 with their text and images, chrome / ads / related posts / hidden text removed, instruction-like text neutralized, visual terms only when really present). Each Pin gets a real section of the article and a visual brief (Article subject … Forbidden elements) used by the text prompt (`pinterest-pins-v13`, article flow only) and appended to the image prompt; Pins showing something absent from the article (e.g. a cowl or a chunky scarf in a scarf list) are refused. Article photos are described in text only (alt text first, else VISION) — never used as image references.
* Each Pin keeps its source section (`pins.image_analysis._articleSource`, shown as a badge on the result cards); the summary lists the subjects found in the article.
* Migration 044 (applied in Supabase on 2026-10-11): `generations.source_type`, `source_wordpress_site_id`, `source_wordpress_post_id`; written best-effort; the history shows "From WordPress post". `source_wordpress_generation_id` unchanged for OmniFlow articles.
* Unchanged: no destination URL (`link_url` / `website_url` empty), no board created, no WordPress write, no automatic Pinterest publication, niche rules, Content Streams, angles, custom Pin count, Quality Gate, 1000×1500 images, keyword flow. New specs `pinterest-article-grounding.spec.ts` (29) and `pinterest-wordpress-post-source.spec.ts` (29). Real controlled test passed on 2026-10-11 (5 Pins on the colorful crochet scarf article, ≈ 0.23 USD — see TESTING.md).
* Board pre-selection for article Pins ignores generic words (free, easy, ideas…) and plurals, so "crochet scarf pattern" wins over "Free Crochet Cat Patterns" for a scarf article.

## Image optimization before storage + media profiles — TASK-050 (2026-10-11)

* New `lib/media/media-profiles.ts`: the single configuration of output size, fit, format, quality, size limit, transparency, extension, content type and R2 prefix per platform / use. Active: `pinterest-pin` (exactly 1000×1500, JPEG q88), `wordpress-article` (longest side ≤ 1600, WebP q85) and its explicit JPEG fallback. Planned (configuration only, refused by the optimizer): Facebook feed 1080×1359 / 1080×1080, story 1080×1920, cover 851×315; Instagram post 1080×1350 / 1080×1080, story / reel 1080×1920; TikTok and Reels 1080×1920.
* New `lib/media/optimize-image.ts` (sharp, already installed): EXIF orientation, downscale only, format + quality, metadata stripped, quality stepped down to fit the size limit, explicit `ImageOptimizationError` — never a silent upload of the original PNG.
* New Pins (generation and manual recomposition) stored as `.jpg` / `image/jpeg` 1000×1500; new WordPress images as `.webp` / `image/webp`, on Supabase and R2 alike. One stored variant per use.
* `.source` photos unchanged (raw bytes, Supabase), now always named `.source.png` (same as every existing source). New R2 prefix `images/instagram/`.
* WordPress publish: upload filenames take the image's real extension (`mediaFilename()`), `.png` kept for old images; media reuse unchanged.
* Unchanged: existing images and URLs (no migration), prompts, provider image size, schema. No AI call. Guide updated (AI Images, WordPress Publishing). New offline spec `media-optimization.spec.ts` (20); assertions of `pinterest-image-metadata`, `media-storage-r2`, `wordpress-outline-model`, `wordpress-pins-coherence`, `wordpress-pipeline-quality` and `wordpress-seo-alt-outbound` specs adapted (PNG → JPEG / WebP paths, fake image bytes replaced by a valid 1×1 PNG).

## Cloudflare R2 media storage behind a feature flag — TASK-049 (2026-10-11)

* New `lib/storage/`: common `MediaStorage` interface (upload, read, remove, list, public URL), Supabase provider (exact historical calls), Cloudflare R2 provider, provider detection and config validation. R2 client = dependency-free AWS SigV4 over `fetch` + `node:crypto` (no new package).
* `MEDIA_STORAGE_PROVIDER` = `supabase` (default — behavior unchanged) | `r2`. R2 variables server-only (`R2_ENDPOINT`, `R2_BUCKET`, `R2_PUBLIC_URL`, `R2_REGION`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`); placeholders added to `.env.example`.
* With `r2`: new Pinterest images → `images/pinterest/<user>/<generation>/<pin>/<version>.<ext>`, new WordPress images → `images/wordpress/<user>/<generation>/<MARKER>.png`, public URLs on `https://media.n8nflow.org`. Prefixes reserved for `images/facebook/`, `videos/reels/`, `videos/facebook/`, `videos/tiktok/`.
* Misconfigured R2 or failed upload → explicit error before any paid AI call / no URL saved; never a silent fallback to Supabase.
* Pinterest `.source` photos stay in Supabase. Deletes clean R2 folders best-effort; rewrite copies R2 images inside R2; WordPress media reuse keys R2 URLs by bucket + key. `next.config.ts` allows `media.n8nflow.org` for `next/image`.
* Unchanged: existing Supabase URLs and paths, schema (no migration, no backfill), prompts, image quality / format, reference images. No AI call. New offline spec `media-storage-r2.spec.ts` (27); real R2 smoke test OK.

## WordPress publish: media reused instead of re-uploaded — TASK-FIX-060 (2026-10-11)

* P1 after TASK-FIX-059: every publish attempt re-uploaded the featured and internal images, filling the WordPress Media Library with copies on each retry / republish.
* Migration `043_add_wordpress_media_assets.sql` (apply manually — applied (verified 2026-10-11)): `wordpress_media_assets` — `user_id`, `wordpress_site_id`, `wordpress_site_url`, `source_asset_key`, `source_hash`, `wp_media_id`, `wp_media_url`, `upload_started_at`, `created_at`, `updated_at`; unique `(wordpress_site_id, source_asset_key)`; RLS on user + site ownership. No backfill, nothing existing modified.
* New `lib/wordpress/media-source.ts`: storage-independent key (`storage:<bucket>/<path>`) for Supabase Storage URLs and declared CDN origins, `url:<host><path>` fallback — a provider switch keeps every mapping.
* New `lib/wordpress/media-reuse.ts` + `lib/queries/wordpress-media-assets.ts`: lookup → `GET /wp/v2/media/<id>` → reuse (no `POST /wp/v2/media`); missing / not an image / other site URL → one new upload, mapping updated, the old attachment never deleted; claim row inserted before uploading so concurrent publishes never upload twice (collision re-read, bounded wait, stale claim takeover); identical bytes reused through `source_hash` (rewritten versions); mapping saved before the post. Missing table or database error → plain upload as before + one log warning.
* `rest-client.ts`: `downloadSourceImage()`, `uploadMediaBytes()`, `getMedia()`, `updateMediaAltText()` (`uploadMedia()` unchanged for callers); `publish-media.ts` / `publish-post.ts` take an optional `mediaStore`; the publish route passes the site's store.
* Unchanged: prompts, article content, Quality Gate, Rank Math, FAQ schema, idempotency / lock / time budget. No `.env` change, no AI call. Guide updated. New offline spec `wordpress-media-reuse.spec.ts` (24); one source assertion of `wordpress-seo-alt-outbound.spec.ts` adapted.

## WordPress publish: global time budget, the post always first — TASK-FIX-059 (2026-10-09)

* Bug (P0.1, regression after TASK-FIX-058): sequential media uploads (featured image up to 48 s, aborting the publish on timeout), tags and internal links all ran before the post with no global ceiling, so the route hit Vercel's 60 s limit — 504 "uncertain", then 409 for 90 s on retry, every retry re-uploading everything.
* New `lib/wordpress/publish-budget.ts`: deadlines from `maxDuration` (unchanged, 60 s) — preparation by 25 s, post write by 45 s, secondary steps by 51 s, answer before ~55 s; per-call timeouts capped to the time left; `withDeadline`, `mapWithConcurrency`.
* New `lib/wordpress/publish-media.ts`: media uploads at most 3 at a time, featured first; featured image failed / out of time → post sent without `featured_media` + warning (no more 502); internal image → Storage URL kept (as before) + warning; placeholder tokens let internal links run during the uploads. Nothing deleted.
* `sendArticleToWordPress()`: media ∥ tags (3 at a time) → internal links ∥ reconciliation, then the post, then FAQ re-send and Rank Math only with time left — skipped steps return explicit warnings, status stays `published` / `scheduled` / `draft`. Reconciliation, immediate `wp_post_id` save and no-duplicate rules unchanged.
* `rest-client.ts`: optional `TimeoutLimiter` on media, tag, post and lookup calls; new error kind `budget` (not sent → real failure, never "uncertain").
* Route: terminal writes through `saveTerminal()` (errors logged, never replacing the outcome), lock freed in `finally` when the final write failed.
* Publish control: "Published to WordPress" / "Published, but the featured image could not be uploaded." / "Published to WordPress with N warnings." / "Publication status is uncertain. Check WordPress before retrying." / failure.
* Unchanged: prompts, article content, Quality Gate, FAQ schema rules, Rank Math meta, `maxDuration`. No migration, no `.env` change, no AI call. Guide updated. New offline spec `wordpress-publish-budget.spec.ts` (20); 3 source assertions of older specs adapted to the new wiring.

## WordPress publish: idempotent publish, lock and uncertain outcomes — TASK-FIX-058 (2026-10-06)

* Bug (P0 audit): a publish could show a failure although WordPress had created the post (answer lost, platform timeout, FAQ re-send error after creation), and the retry created a duplicate — `wp_post_id` was only saved at the very end and nothing looked for an existing post before creating.
* Reconciliation (`lib/wordpress/publish-reconcile.ts`): without `wp_post_id`, `GET /wp/v2/posts?slug=&status=any&context=edit`; adopted only on exact slug + raw title and when no other article of the project holds the id; never on a slug-only match. Also run after a create whose answer is lost (timeout, network, unreadable 2xx, 5xx).
* `sendArticleToWordPress()` saves every created / updated / adopted id at once (`onPostId`), before FAQ re-send and Rank Math; new `WordPressPublishUncertainError`; structured step logs (`lib/wordpress/publish-log.ts`).
* `rest-client.ts`: explicit timeouts on media, tags, post write, lookup and Rank Math calls; error `kind` (`http` / `timeout` / `network` / `invalid_response`); guarded JSON parsing; new `findPostsBySlug()`.
* Lock: migration **042** `wordpress_articles.publish_started_at` + `publish_status = 'publishing'` set by one conditional UPDATE; `409 publish_in_progress` for a concurrent publish; stale after 90 s; released on every end. Works without 042 (lock skipped and logged).
* New statuses `publishing` / `uncertain`; `504 publish_uncertain`. Publish control: `try/catch/finally`, non-JSON and network errors shown as uncertain, double-click guard, confirmation before retrying an unconfirmed publish; badges "Publishing…" / "Unconfirmed — check WordPress". Disconnecting a site also resets `uncertain` / `publishing` rows.
* Unchanged: prompts, article content, Rank Math meta, FAQ schema rules, internal links, Quality Gate, tags. Existing duplicates are never deleted. No parallel uploads yet (P1). Guide updated. New offline spec `wordpress-publish-idempotency.spec.ts` (34). **Migration 042 must be applied by hand in Supabase** (applied — verified 2026-10-11).

## Pinterest: Fix scheduling timezone conversion — TASK-048 (2026-10-04)

* Bug: 13:00 chosen → 15:00 shown → CSV `15:00:00` → 17:00 on Pinterest. The server built the date in its own zone (UTC) and the CSV wrote the browser's local hour, which Pinterest reads as UTC.
* New `lib/scheduling/timezone.ts`: IANA validation, wall time + zone → UTC once (summer / winter time, skipped and repeated times), display in a zone.
* `PATCH /api/pinterest/schedule`: new required `timeZone` (IANA); `startTime` accepts seconds; `calculateDaySchedule()` / `calculateHourSchedule()` take the zone (same wall time every day in days mode). Database unchanged (`publish_date timestamptz` holds the real UTC instant).
* Schedule dialog: sends the browser's zone, preview in that zone ("Times in …"), default date from the browser calendar.
* CSV "Publish date": UTC `YYYY-MM-DDTHH:mm:ss` (UTC getters, no local conversion).
* Dashboard coverage / week plan: Pins bucketed by Europe/Madrid day; planned-Pins query with one day of margin.
* No migration; Pins scheduled before the fix are not modified. Guide (Scheduling) updated. New offline spec `pinterest-schedule-timezone.spec.ts` (24). Real Pinterest import test pending.

## Pinterest + WordPress: Custom number of Pins and Rewrite article — TASK-046 (2026-10-04)

Only these two improvements; third improvement TBD; no other feature.

* **Custom number of Pins.** `pinsRequested` accepts any whole number from 1 to 30 (`pinsRequestedSchema` / `validatePinsRequested()`, `lib/validations/pinterest.ts`; `PINS_MIN`, `PINS_MAX`, `DEFAULT_PINS_REQUESTED` = 10, `DEFAULT_ARTICLE_PINS_REQUESTED` = 5 in `types/pinterest.ts`). The Pins select keeps its presets and gains "Custom…" + a number field with inline validation (no request on an invalid value). Same field for Pinterest normal, from a WordPress article and Regenerate.
* **Angles.** `buildPinterestAnglePlan()` (round-robin: every angle once before any repeat). The prompt (`pinterest-pins-v12`) gives the exact per-pin angle for counts other than 5 / 10 (wording for 5 and 10 unchanged). `validatePinterestStrategyBatch()` checks balance for any complete batch (`floor(n/5)`–`ceil(n/5)` per angle) and compares every pair of Pins sharing an angle for near-copies (was 10 Pins only). No destination URL added; image rules unchanged.
* **Rewrite article.** New `POST /api/wordpress/[id]/rewrite` + "Rewrite article" card and confirmation dialog on `/wordpress/[id]` (`components/wordpress/rewrite-article-button.tsx`). Creates a new version (new generation + article rows, original options copied) from the existing article as outline and source (`lib/wordpress/rewrite-article.ts`, prompt `wordpress-rewrite-v1` in `lib/ai/prompts/wordpress-rewrite-prompt.ts`): same H1 / H2 / images / slug / meta / category / links, FAQ regenerated or kept, Quality Gate re-run, images copied to the new storage folder. One text call, no image or web-search call, never published; the previous version is untouched and linked from the new page (`?rewrittenFrom=`). No migration.
* `lib/ai/prompts/wordpress-article-prompt.ts`: voice and formatting directives extracted into `buildArticleVoiceNotes()` / `buildArticleFormattingNotes()` (shared with the rewrite prompt; article prompt text unchanged).
* Guide: Generate (Pinterest), WordPress Generator and Social Content Studio sections updated.
* Tests: new offline `pinterest-custom-pin-count.spec.ts` (16) and `wordpress-rewrite-article.spec.ts` (28); new browser `tests/playwright/pins-count-and-article-rewrite.spec.ts` (skipped without session); `pinterest-generation-plan.spec.ts` (7-Pin fixture now uses distinct variants, prompt id v12) and `social-content-studio.spec.ts` (2 Pins now valid, new default constants) updated.

## AI / Projects: Per-project niche settings — Niche Profiles Phase 2, TASK-045 (2026-09-28)

* Migration `041_add_project_niche_settings.sql`: nullable `projects.niche_settings jsonb` (NULL = OmniFlow recommended values; no RLS change, no backfill). **Apply manually in Supabase — applied (verified 2026-10-11).**
* `lib/niche/settings.ts`: versioned Zod schema `{ version: 1, fields: { tone, audience, keywords, pinterestAngles, visualStyle, cta: { custom, disabled }, subNiches: { disabled } } }` — only customizations are stored; parse (invalid / future version → defaults), normalize, Recommended / Custom / Disabled resolution, editing helpers. Custom values: ≤ 20 per field, 1-200 chars, no links or domain names.
* `resolveNicheContext()` gains `settings`, applied after the Content Stream sub-niche and the niche profile; disabled sub-niches no longer match streams. Priority text in the prompts: safety → explicit options → source facts → project settings → Content Stream → niche → Brand Profile → generic; a "Project settings: customized" line when applied.
* Settings read best-effort (`lib/queries/niche-settings.ts`) in WordPress keyword / Pins / URL, Pinterest normal, Pinterest from article and Pin regeneration. Tone, audience, keywords shared; angles and CTA Pinterest-only; visual style in image prompts.
* New `PUT /api/projects/[id]/niche-settings` (auth, UUID, ownership, Zod; writes only `niche_settings`; `503 migration_required` before 041).
* `/projects/[id]`: new "Niche settings" section (`components/projects/niche-settings-section.tsx`) — pre-filled values, Disable / Enable, Add custom value, Reset field, Reset to defaults, Save, Create new Content Stream (existing dialog, new optional `initialName`). Guide (Projects) updated.
* Tests: new offline `tests/renderer/niche-settings.spec.ts` (27); new browser `tests/playwright/niche-settings.spec.ts` (4, skipped without `PLAYWRIGHT_STORAGE_STATE`); Phase 1 spec priority wording updated.

## AI: Niche Profiles — Phase 1, Shared Core + Niche-Specific Configuration (2026-09-28)

* New `lib/niche/` (`types.ts`, `profiles.ts`, `resolve.ts`, `prompt-blocks.ts`): typed profiles (shared identity, WordPress rules, Pinterest rules, visual rules, aliases, sub-niches) for Crochet, Clay Crafts & DIY, Home Organization & Decor, Food & Recipes, plus a generic fallback. Aliases (`Clay`, `Clay Crafts`, `clay-crafts-diy`, `Home Decor`, `Recipes`…) resolve case/accent/punctuation-insensitively to one profile; unknown niches are accepted with the generic profile and their own label.
* `resolveNicheContext()`: generic → niche → Content Stream sub-niche. Streams come from the chosen WordPress category (keyword, URL, Pins), the Pins' boards (Pins), the chosen board (Pinterest) and the article's category (Pinterest from article, Pin regeneration) — new read-only, best-effort `lib/queries/niche-context.ts`.
* Prompts: delimited `<niche_context>` + `<wordpress_rules>` (WordPress) or `<pinterest_rules>` (Pinterest) + `<visual_rules>` (image prompts), with usage rules and the context priority (safety → explicit options → source facts → Content Stream → niche → Brand Profile → generic). WordPress outline + article for keyword, Pins and URL; Pinterest normal, from article and Pin regeneration. No niche and no stream → prompts unchanged.
* Visual conventions: alias/case-tolerant lookup; new `Clay Crafts & DIY` "Modern Handmade" convention (overlay off and default templates, as before).
* Contradictions fixed: Pinterest board line uses the niche context; light mood allowed when the niche asks for it (no camera settings / studio setups); title examples are structure only; neutral photography genres; "easy" / "beginner-friendly" are voice only; Brand Profile never overrides source facts or explicit options (`buildBrandProfileContext`); WordPress internal links are added by the server, never by the model.
* Prompt ids: `pinterest-pins-v11`, `wordpress-outline-v4`, `wordpress-article-v4`, `wordpress-from-pins-outline-v4`. No migration, no UI change, no destination URL change (`link_url` stays empty in the article flow, CSV unchanged). Guide (Projects → Niche) updated.
* Tests: new offline `tests/renderer/niche-profiles.spec.ts`; `project-niche-clay-crafts.spec.ts` updated for the Clay convention; prompt-id assertions bumped.
* Phase 2 (not done): per-project customization with migration 041 `projects.niche_settings`.

## UI: Dashboard Content streams — sort by Status (2026-09-28)

* `/dashboard` "Content streams": the Status header is a button with an arrow (and a "Status" button above the mobile cards). Cycle: most urgent first (Create now → Needs content → Needs setup → Warming → On track → Paused) → least urgent first → original order. Stable for equal statuses; `aria-sort` + accessible label.
* Choice remembered per browser in `localStorage` (`omniflow:dashboard-streams-status-sort`), in-memory fallback; server / first render keep the original order. The "Planned · not started yet" section is unchanged.
* New `lib/dashboard/stream-status-sort.ts`, client `components/dashboard/content-streams-table.tsx`, shared helpers `components/dashboard/content-stream-labels.ts`; `content-streams-overview.tsx` stays a Server Component. Guide (Dashboard) and `docs/UI_UX.md` updated.
* No database, API or AI change. New offline spec `tests/renderer/dashboard-stream-status-sort.spec.ts` (10 cases).

## Product: "Clay Crafts & DIY" niche suggestion (2026-09-28)

* `components/projects/project-form.tsx`: `Clay Crafts & DIY` added to `NICHE_SUGGESTIONS` (the canonical curated list, now exported for tests). The list is now sorted alphabetically; existing labels unchanged.
* Niches are stored by label in `projects.niche` (free text, no DB constraint), so the identifier `clay-crafts-diy` is documentary only — no slug column, no mapping. Content Streams inherit the niche from their project.
* No entry in `lib/ai/niche-visual-conventions.ts` (founder decision): the niche uses `DEFAULT_NICHE_CONVENTION` (object framing, no text overlay, no `torn-paper`). Unknown niches stay accepted and fall back to the default.
* No migration, API, prompt or AI change. New offline spec `tests/renderer/project-niche-clay-crafts.spec.ts` (8 cases).

## UI: WordPress Categories — compact, expandable project cards (2026-09-27)

* `/wordpress/categories`: each project card is compact by default (chevron, name, site domain + "Connected" / "No WordPress site", category count, "Import from WordPress" / "New Category"). Expanded: the existing category list (rename / delete) and WordPress mapping, unchanged and kept mounted while hidden.
* Chevron toggle with `aria-expanded`, `aria-controls` and "Show / Hide details for {project}"; the name / summary area also toggles; actions sit outside it and never toggle. "Expand all" / "Collapse all" added.
* State remembered per project in `localStorage` (`omniflow:wp-category-card-open:<id>`), compact for new projects; in-memory fallback when storage is unavailable. `#project-<id>` links open their card; a created / imported category opens its card.
* New `lib/wordpress/category-cards-view.ts`; `components/wordpress/categories-manager.tsx` updated. Guide (WordPress Publishing) and `docs/UI_UX.md` updated.
* No database, API or AI change. Tests: new offline spec `tests/renderer/wordpress-categories-cards.spec.ts` (9 cases); new gated browser spec `tests/playwright/wordpress-categories-cards.spec.ts` (needs `PLAYWRIGHT_STORAGE_STATE`).

## Docs: Guide — Connecting WordPress with an Application Password (2026-09-27)

* `/guide`: new section "Connecting WordPress" (`lib/guide/content.ts`, id `wordpress-connection`, before "WordPress Publishing"): create a dedicated Application Password under Users → Profile → Application Passwords; WP Username = the real WordPress account username (usually the administrator); Application Password field = the generated password, never the normal login password; the Application Password's name (e.g. "MyOmniflow-app") is only a label, not the username; never share it; Site URL = main HTTPS URL without `/wp-admin`.
* Troubleshooting: "username/Application Password combination rejected" → check the username is the real one, not the application name; in PowerShell use `curl.exe` instead of `curl` (alias of `Invoke-WebRequest`).
* "WordPress Publishing" first point now refers to the new section. `docs/UI_UX.md` updated.
* No code change to the connection flow, no API / migration change. New offline spec `tests/renderer/guide-wordpress-connection.spec.ts` (5 cases).

## Feature: Pinterest History — source WordPress article badge (TASK-044 follow-up, 2026-09-27)

* `/history`: Pinterest generations created from a WordPress article (`generations.source_wordpress_generation_id`, migration 040) show a "From WordPress · <title>" link badge to `/wordpress/[id]`; "WordPress article unavailable" (no link) when the source is not readable by the user or has no article row. Keyword generations and older rows without relation are unchanged.
* New `lib/queries/wordpress-source.ts` (`getGenerationsWordPressSource`, `describeWordPressSource`): at most 3 grouped queries per page (generations → owned wordpress_generations → wordpress_articles titles), explicit `user_id` filters + RLS, degrades to no badge on error (040 not applied). New `components/history/wordpress-source-badge.tsx`; `history/page.tsx` and `history-table.tsx` pass the map.
* Unchanged: the "Pins → WordPress article" badge (`WordPressUsageBadge`, `lib/queries/wordpress-usage.ts`), pins, articles, CSV exporter. No migration, no API change.
* Tests: new offline spec `tests/renderer/pinterest-history-wordpress-source.spec.ts` (15 cases).

## Feature: Social Content Studio — phase 2, Pinterest page pre-filled from a WordPress article (TASK-044, 2026-09-27)

* "Generate Pinterest content" on `/wordpress/[id]` now links to the new `/pinterest/create?source=wordpress&articleId=<id>` instead of generating on the article page. No AI call until "Generate Pins".
* The page reuses the Pinterest Generator form (`PinForm` `articleSource` prop) and `POST /api/pinterest/generate`: same prompt (`pinterest-pins-v10`), angles, parser, strategy safeguards, generation modes and options, same `generations` / `pins` persistence. Pre-filled: H1 / content / keyword / meta / SEO keywords / language / featured image / Brand Profile (source card). Project fixed, language selectable in every mode, Pins default 5 (existing options, max 30), boards = the project's real boards only, filtered by an optional Content Stream; no match → a board name is suggested, never created.
* `generatePinsSchema`: optional `wordpressArticleId`; `websiteUrl` / `pinterestUrl` / `analysisId` rejected alongside it. The route checks article + project ownership, completion and same project, passes the article through the existing `analysisContext` (no URL: excerpt and fields stripped of links / bare URLs / domains, "never write a URL" instruction), removes any URL the model writes from title / description / keywords, enforces distinct angles below 5 Pins, matches boards without creating any (`findOrCreateBoardIds(..., { create: false })`), and records the source article best-effort.
* **No destination URL, ever**: no field, no permalink sent to the AI, no link in the Pin text, `pins.link_url` / `generations.website_url` stay empty. CSV exporter unchanged (the Link column stays as stored — empty here, filled manually by the user).
* Result cards (`components/social/article-pin-results.tsx`): readable angle, title, description, keywords, board, image prompt, "Saved" status, no-link notice; Copy title / description / keywords / full Pin, Edit, Regenerate this Pin, Generate image, "Generate all images" behind a credits + Storage confirmation. "not saved — copy what you need" removed.
* New `PATCH /api/pinterest/pins/[id]` (manual text edit) and `POST /api/pinterest/pins/[id]/regenerate` (one Pin, same angle, same prompt and article context, rate limit `pinterest/regenerate-pin` 30/h + trial cap after the checks) — `lib/pinterest/pin-text.ts`. Board, link, image and schedule never touched.
* Migration `040_add_generations_source_wordpress.sql`: nullable `generations.source_wordpress_generation_id` (FK `wordpress_generations`, ON DELETE SET NULL) + partial index. Apply by hand in the Supabase SQL Editor — applied (verified 2026-10-11); generation works before it (warning logged).
* Removed the phase 1 parallel generator: `POST /api/wordpress/[id]/social` and `lib/validations/social.ts`. Facebook / Instagram / Reels / TikTok / Medium unchanged (disabled, no request). WordPress article never modified; nothing published to Pinterest.
* Tests: `tests/renderer/social-content-studio.spec.ts` rewritten (45 cases, stubbed AI + recording in-memory Supabase); gated browser spec updated. No real AI call.

## Fix: WordPress SEO — featured image alt text and verified outbound links (TASK-FIX-057, 2026-09-27)

* Root cause of missing outbound links: the link step rejected real sources (bare Node `fetch` without User-Agent → 403 on WAF-protected sites; exact character-for-character anchor match; a single search whose model-typed URL was never checked against real results) and never used the manual URL, research-note URLs or the URL-method source itself.
* `addExternalLink()`: existing link to a provided URL kept (no duplicate) → manual URL(s) → research-note URLs / source URL → web search → one fallback search. Internal (connected site), image, tracking and shortener URLs refused; real GET check with redirects; model URL must be one of the search's `url_citation` results; tolerant anchor, then a relevant phrase already in the article. No source → article unchanged.
* Quality Gate: new `outbound_link` check ("Outbound link") — warning with a suggested fix when no verified external link, internal links not counted, never blocking.
* Publish: `alt_text` sent with every `/wp/v2/media` upload (featured: H1 + keyword once, article language; internal: stored alt text), with a follow-up update when WordPress ignores it; warning if not saved. No AI call, stored article unchanged.
* Generation routes pass the project's WordPress `site_url`. OpenRouter wrapper exposes web-search citations. No migration, prompt-model or credit change.
* New offline spec `tests/renderer/wordpress-seo-alt-outbound.spec.ts` (22); 4 existing specs adjusted.

## Fix: WordPress blog-post — "expected string, received array" + required fields (TASK-FIX-056, 2026-09-27)

* Root cause: `manualExternalUrls` — the form sent the Zod-transformed `string[]`, the route re-validated it as a string, so every keyword generation failed with "Invalid input: expected string, received array" (since TASK-FIX-037, even with the field empty).
* `manualExternalUrls` now accepts a comma-separated string or a `string[]` (`normalizeManualExternalUrls()`), same limits, same stored value and prompt.
* `POST /api/wordpress/generate` and `/generate-from-url` return a readable message for the first invalid field (`formatArticleValidationError()`), never the raw Zod text.
* Form: `*` on required fields (Project, Language, Primary keyword; URL / Pasted Text + confirmation for External Source) with a legend, inline errors under each invalid field, no request on invalid input, focus on the first invalid field (Advanced Options opens when needed), errors kept until fixed. "Keyword" label renamed "Primary keyword".
* "Let AI complete missing fields" documented as a Backlog item, not implemented.
* New offline spec `tests/renderer/wordpress-article-form-validation.spec.ts` (29); 3 new gated browser cases. No migration, prompt, model or credit change. Real generation not yet run.

## Feature: Social Content Studio — phase 1, Pinterest from a WordPress article (TASK-044, 2026-09-27)

* `/wordpress/[id]` shows a "Social Content Studio" section for completed articles, with one card per platform from the new central config `lib/social/platforms.ts`: **Pinterest available**; **Facebook coming soon**; **Instagram, Reels, TikTok, Medium planned** (disabled buttons, no handler, accessible explanation — no API/AI call, no database write).
* New `POST /api/wordpress/[id]/social` (`{ platform: "pinterest" }` — other platforms rejected by Zod): auth, UUID, ownership of the article and its project, article completed (409 otherwise), then rate limit `wordpress/social` + trial cap. `lib/social/pinterest-from-article.ts` reuses the existing Pinterest generator unchanged (`buildPinterestPinsPrompt` pinterest-pins-v10, 5 Pins, photo-only, `parsePinterestGenerationPlan`, `validatePinterestStrategyBatch` with the article as evidence); the article (H1, meta title/description, resolved keyword, SEO keywords, language, featured image, content excerpt) goes through the prompt's existing `analysisContext`; Brand Profile and niche from the project. Role `FAST`, no model change.
* Content only: no history, no `generations` / `pins` / board row, no Pinterest publication, article tables and storage only read. No migration, no credits, no other platform generator or integration.
* Tests: new offline `tests/renderer/social-content-studio.spec.ts` (23 cases, stubbed AI + in-memory Supabase recording every operation) and gated browser `tests/playwright/wordpress-social-content.spec.ts` (needs `PLAYWRIGHT_STORAGE_STATE` + `PLAYWRIGHT_WP_ARTICLE_ID`, AI route mocked).

## Feature: WordPress — structured FAQ and FAQPage schema (TASK-FIX-055, 2026-09-26)

* Migration `039_add_wordpress_article_faq.sql`: nullable `wordpress_articles.faq jsonb` (`[{ question, answer }]`). No backfill, no RLS change. Apply by hand in the Supabase SQL Editor — applied (verified 2026-10-11).
* `applyFaqSection()` (`lib/wordpress/faq-section.ts`) renders the FAQ as before and returns the items it rendered; the three generate routes save them with `saveArticleFaq()` (`lib/wordpress/faq-data.ts`, Zod-validated, best-effort after the insert). Older articles keep NULL and fall back to a read-only parse of their H3 FAQ section.
* Publish: new `lib/wordpress/faq-schema.ts` decides and builds one FAQPage JSON-LD (saved Q/A only, plain text, `<` `>` `&` escaped, no URL but `@context`), appended after the body once internal links are inserted. Skipped when FAQ is disabled / empty / invalid / not visible, or when the HTML already carries a Rank Math / Yoast FAQ block or FAQPage. `sendArticleToWordPress()` checks the saved `content.raw` and re-sends the post without the script if WordPress filtered it (warning + log with no content). The response gains `faqSchema`: `added` / `not_added` / `removed`.
* Rank Math strategy: Rank Math only outputs FAQPage for its own FAQ block or a hand-added schema, which OmniFlow never sends — so OmniFlow provides the only FAQPage. Rank Math meta, tags, focus keyword, slug and internal links unchanged; a Rank Math failure still never blocks the publish.
* Visible FAQ, Copy Markdown / Copy HTML (no JSON-LD), Quality Gate and generation prompts unchanged; no AI call.
* Tests: new offline `tests/renderer/wordpress-faq-schema.spec.ts` (23 cases).

## Fix: Publishing coverage — manual external activity blocked (TASK-FIX-054, 2026-09-26)

* Root cause: migration 038 (`content_stream_publishing_activity.status`) was not applied; every save (today included) failed with a generic 500 and the dashboard read no manual activity. Apply `038_add_publishing_activity_status.sql` in the Supabase SQL Editor.
* The API now answers `503 schema_outdated` with an actionable message when that column is missing; the modal shows the API's message (and network errors) instead of failing silently.
* "Today" of Publishing coverage, This week and the activity API is the Europe/Madrid calendar day, whatever the server zone; dates are compared as `YYYY-MM-DD`, never via UTC `toISOString()`. Past / today = Published externally, future = Expected externally.
* Tests: new offline `tests/renderer/publishing-activity-madrid.spec.ts` (17 cases).

## Feature: Publishing coverage — expected external activity on future days (TASK-FIX-053, 2026-09-26)

* Every cell of the 14-day Publishing coverage grid is now clickable. A future cell opens "Expected publishing" (Pins expected, Scheduled with, Note, Save as expected): the entry is `expected` — hollow dashed marker, "Expected externally: N (not confirmed)" — and is never shown or counted as published.
* Once the day has come, today's cell opens "Confirm external publishing": Confirm as published, Keep as expected, or Delete. Every existing entry can be edited or deleted from its cell. Today / past entries keep the "Published externally" behavior.
* Counters kept apart: "Confirmed externally" (today) and "Expected externally" (next 14 days, not confirmed). Expected Pins improve their own day's forecast (level, days covered, This week to-create, buffer credit capped at the day's gap) but never change the Created / Planned counts, `plannedPins` or any Pin.
* Migration `038_add_publishing_activity_status.sql`: `status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'expected'))`. Existing rows stay `published`; RLS, grants and `UNIQUE (user_id, content_stream_id, activity_date)` unchanged. Apply by hand in the Supabase SQL Editor — applied (verified 2026-10-11).
* API: `PUT /api/content-streams/[id]/publishing-activity` takes an optional `status` (omitted → future = expected, today or earlier = published; `published` on a future day → `400 future_date`). New `DELETE /api/content-streams/[id]/publishing-activity?activityDate=YYYY-MM-DD` (auth, UUID, date, ownership, 404 when nothing to delete).
* Tests: new offline `tests/renderer/publishing-coverage-expected.spec.ts` (26 cases), `stream-planned-and-activity.spec.ts` updated to the new future-day rule, a gated browser case for the future cell in `tests/playwright/dashboard.spec.ts`; `wordpress-quality-report.spec.ts` no longer requires 037 to be the last migration.

## Feature: WordPress export — internal links in Copy Markdown / Copy HTML (TASK-FIX-052, 2026-09-26)

* New "Include internal links" option (on by default, available when the project has a WordPress site) under Copy Markdown / Copy HTML / Download .md on `/wordpress/[id]`. The copy buttons are now shown even when a WordPress site is connected, next to the Publish control.
* Copying with the option on calls the new read-only `POST /api/wordpress/[id]/export` (`lib/wordpress/export-with-links.ts`), which loads the published posts and inserts links with the same selection as publishing (shared `buildInternalLinkContext()` + `linkContent()`): HTML `<a href>` links or Markdown `[anchor](url)` links (never HTML in Markdown). Tags are only looked up, never created. Links are computed only on click, never while rendering the page, and the stored article is never modified.
* `lib/wordpress/internal-links.ts`: the placement engine is shared by an HTML analyzer and a new Markdown analyzer (`insertInternalLinksInMarkdown()`); scoring, limits, anchors and URL rules unchanged. New `findExistingTagId()` in `rest-client.ts`.
* UX: "Preparing export with internal links…" loading state, "HTML copied with 3 internal links." / "Markdown copied without internal links." toasts, informative message when the blog has no (relevant) published article, non-blocking warning "Internal links could not be loaded. The original export was copied." on failure. Download .md unchanged.
* No migration, prompt, model, Rank Math, tag, image, Quality Gate, Pinterest or Social Content Studio change; no AI call.
* Tests: new offline `tests/renderer/wordpress-export-internal-links.spec.ts` (28 cases).

## Feature: WordPress publish — automatic internal links (TASK-FIX-051, 2026-09-26)

* New `lib/wordpress/internal-links.ts`: before a Save as Draft / Publish Now / Schedule, loads the site's published posts (`fetchPublishedPostsPage()` in `rest-client.ts` — summary `_fields` only, paginated, max 500 posts, 15 s budget), keeps only allowed same-site canonical `link`s and never the post being updated, scores them deterministically (primary keyword, SEO keywords, title and H2/H3 words, categories, tags — no AI call) and inserts up to 3 (short article) / 5 (medium, long) links into body paragraphs through an HTML tokenizer that only edits text nodes.
* Never in headings, FAQ, images, existing links, code, quotes or tables; one link per paragraph, per post and per URL; natural anchors taken from the text, generic ones ("click here"…) refused.
* `sendArticleToWordPress()` gains opt-in `insertInternalLinks` (on in the publish route) and returns `internalLinks`; the route returns `internalLinks: { status, insertedCount, links, warnings }`; the Publish control shows an info toast with the count and warning toasts. Never blocking — a WordPress error publishes without new links.
* The stored article, reading view and Copy Markdown / Copy HTML exports are unchanged. No migration, prompt, model, Rank Math, tag, image, Quality Gate, Pinterest or Social Content Studio change.
* Tests: new offline `tests/renderer/wordpress-internal-links.spec.ts` (43 cases).

## Fix: WordPress publish — focus keyword and tags per generation method (TASK-FIX-050, 2026-09-26)

* Focus keyword resolved per method (`resolveFocusKeyword()` in `lib/wordpress/tags.ts`): Keyword → the user keyword; URL → the AI-resolved keyword only once the generation is completed (never a URL or the `Pasted content` placeholder); Pins → the keyword of the source Pinterest generation (`pins.generation_id` → `generations.keyword`, new `getPinsSeoSource()` in `lib/queries/wordpress.ts`), never the "Pin title + Pin title" label. No reliable value → Rank Math focus keyword left empty + warning.
* Tags now come from `seo_keywords`, then the selected Pins' keywords, then the resolved focus keyword (max 8, deduplicated, placeholders and the pin-title label excluded). No tag → post sent without tags + warning; tags that WordPress can't find or create → warning.
* `sendArticleToWordPress()` takes the Pins source and returns `focusKeyword` (value + source). No migration, prompt, model, image, Quality Gate, Pinterest or Social Content Studio change.
* Tests: `tests/renderer/wordpress-publish-seo.spec.ts` updated and extended (36 cases).

## Feature: WordPress publish — slug, excerpt, tags and Rank Math SEO meta (TASK-FIX-049, 2026-09-26)

* Post payload: `title` is now the H1 (`article.title`) instead of `meta_title`; `slug` (OmniFlow's validated slug) and `excerpt` (`meta_description`) are sent explicitly. Content, images, categories, featured image, status/date and the update-or-create (404 fallback) behavior are unchanged.
* Tags: new `lib/wordpress/tags.ts` builds up to 8 tags from `wordpress_generations.keyword` + `seo_keywords` (no AI call, no minimum, deduplicated, empty/over-long values dropped; the Pins method's synthesized pin-title label is skipped). `findOrCreateTag()` in `rest-client.ts` reuses an existing WP tag or creates it; refused creations are skipped.
* Rank Math: new adapter `lib/wordpress/seo/rank-math.ts` — detects `POST /wp-json/rankmath/v1/updateMeta` from the namespace index, then writes `rank_math_title` (meta title), `rank_math_description`, `rank_math_focus_keyword` (`generation.keyword`, never the title) on the created post. Route and args verified on the connected site (Rank Math 1.0.279 + PRO). Never blocking: absent → "Rank Math was not detected.", failure → "Rank Math metadata could not be saved." (warning toasts, `warnings` + `rankMath` in the response); logs carry only step, ids, HTTP code and message.
* New `lib/wordpress/publish-post.ts` orchestrates tags → post → Rank Math; the publish route delegates to it. No migration, prompt, model, image, Quality Gate, Pinterest or Social Content Studio change.
* Tests: new offline `tests/renderer/wordpress-publish-seo.spec.ts` (22 cases, stubbed WordPress site).

## Improve: collapsible Quality report + External URL for WordPress method A (TASK-FIX-048, 2026-09-26)

* `/wordpress/[id]` Quality report card is collapsible (`components/wordpress/quality-report-disclosure.tsx`): toggle button with `aria-expanded`, open by default for warnings / issues / no report, collapsed when every check passed, choice remembered per generation in localStorage. Report content, export, copy, category save and publish unchanged and always available.
* Method A (Pins → article): optional "External URL (optional)" field on `PinsSourceArticleForm` — one http(s) URL, validated client- and server-side (`externalUrl` on `generateArticleFromPinsSchema`), stored in the existing `wordpress_generations.manual_external_urls`, linked only if relevant and at most once, added to the Quality Gate allowed URLs. Duplicate links to an authorized URL are unlinked, and the automatic verified source is skipped when it repeats a URL already linked. Empty field = unchanged behavior (automatic web-search-verified source, best-effort).
* Method B keeps its own Manual URLs field. No migration, model, Quality Gate rule, CSV or Pinterest change.
* Tests: 12 new offline cases in `wordpress-quality-report.spec.ts` and `wordpress-pins-coherence.spec.ts`; fixed a pre-existing assertion that contained a backspace character instead of `\b`.

## Improve: WordPress method A — Pins context and editorial promise (TASK-FIX-047, 2026-09-26)

* New `lib/wordpress/pins-context.ts`: `buildPinSummaries()` maps each selected Pin to its title, description, keywords, `overlay_text`, an `image_analysis` style summary (null when absent/malformed), board, board section, Content Stream (non-archived stream linked to its board) and a validated http(s) `link_url`.
* `generate-from-pins` route: builds that context (Content Stream via `listBoardOccupants()`); `generations.keyword` stays the primary keyword, `deriveThemeKeyword()` the fallback.
* Pins outline prompt `wordpress-from-pins-outline-v3`: Pins in one delimited `<pins_context>` data block (sanitized, never instructions), board/section/stream as theme only, alt text grounded in the Pin's text and style notes (no claimed analysis when absent), new required `promise` field.
* Article prompt: optional pins-only `pinsContext` (promise, Pins block, Pin URLs) — deliver on the promise, develop the Pins' ideas beyond their teaser, invent nothing, keep title/outline/images/content consistent; Pin `link_url` is the only Pin URL allowed, never inserted by code, and is added to the Quality Gate `allowedUrls`. Keyword and URL methods (method B) unchanged.
* No model, migration, Quality Gate rule, CSV, Social Content Studio or Pinterest image change; Pinterest images are still reused by URL.
* Tests: `tests/renderer/wordpress-pins-coherence.spec.ts` (18 offline cases); `promise` added to the existing pins outline fixtures.

## Add: WordPress Quality Report V1 on the review page (TASK-FIX-046, 2026-09-26)

* Migration `037_add_wordpress_quality_report.sql`: nullable `wordpress_generations.quality_report jsonb` (additive, no backfill, no RLS change). **Apply by hand in the Supabase SQL Editor — applied (verified 2026-10-11).**
* The three generation routes save the Quality Gate V1 report best-effort after marking the generation completed (`saveQualityReport()`, `lib/wordpress/quality-report.ts`) — a missing column or failed write is logged, never fails the generation.
* `getWordPressArticleByGenerationId()` returns `qualityReport`, validated with Zod (`articleQualityReportSchema`), `null` for older or malformed rows.
* `/wordpress/[id]` shows a read-only Quality report card (status badge, summary, issues, warnings, collapsible list of all checks); older articles show "No quality report for this article". Informational only — export and publishing unchanged.
* Quality Gate checks and thresholds, prompts, models, Pinterest, CSV and Social Content Studio unchanged.
* Tests: `tests/renderer/wordpress-quality-report.spec.ts` (12 offline cases).

## Add: WordPress Article Quality Gate V1 (TASK-FIX-045, 2026-09-26)

* New `lib/wordpress/quality-check.ts` (`runArticleQualityCheck()`): 17 deterministic checks run after every WordPress generation (keyword, pins, URL) — word count vs chosen size, single H1 title, planned H2 sections, H3 only with `includeH3 = true`, FAQ presence/absence (one section), no unreplaced `{{…}}` marker, first sentence ≠ title, no unauthorized URL, meta title / meta description length, slug validity, truncation (`finish_reason = "length"`), obvious generic phrasing, verbatim repetition, placed image markers, disabled blocks absent, language consistency.
* Result: `{ status: "passed" | "warning" | "failed", qualityIssues, warnings, checks[] }`. Informational only — it never blocks or alters the article. Logged server-side (`[wordpress] quality gate: …`, check keys only) and returned as `data.quality` by `POST /api/wordpress/generate`, `generate-from-pins` and `generate-from-url`. Not persisted (no migration).
* `generateText()` / `chatCompletion()` accept an optional `onFinish` callback exposing `finish_reason` — no change to requests, models or return values.
* Prompts, models, Pinterest, CSV, migrations and the Social Content Studio unchanged.
* Tests: `tests/renderer/wordpress-quality-check.spec.ts` (21 offline cases).

## Fix: WordPress pipeline P0 quality — context, anti-fabrication, visible FAQ (TASK-FIX-044, 2026-09-26)

* The article prompt (keyword, URL and pins methods) now receives the real primary keyword (no longer the outline title), the Brand Profile, the research notes / source summary, the article type and size, plus the existing tone, POV, country, SEO keywords and validated outline.
* Pins method: the primary keyword is the source Pinterest generation's `generations.keyword`; `deriveThemeKeyword()` is only the fallback. Pinterest images are reused exactly as before.
* `seo-guidelines.ts` is parameterized (outline vs article stage, size, toggles): no more web-searched-link instruction, only provided URLs may be used and none may be invented, length rules follow the chosen size, disabled blocks (FAQ, Key Takeaways, Conclusion, table) are no longer requested, H3 only on `includeH3 = true`, meta title/description/slug rules stay in the outline.
* New factual-integrity and editorial-quality rules in the keyword outline, pins outline and article prompts (no invented statistics, studies, quotes, prices, dates or results; no generic intro, repetition, empty sentences or long paragraphs). Prompt ids: `wordpress-outline-v3`, `wordpress-from-pins-outline-v2`, `wordpress-article-v3`.
* The generated FAQ is now visible: the article writes a `{{FAQ}}` line and `lib/wordpress/faq-section.ts` renders the structured `faq` there as one localized section (appended at the end if the marker is missing, never duplicated, questions as H3 unless `includeH3 = false`). `includeFaq = false` still produces no FAQ. No migration; Zod schemas unchanged.
* `lib/ai/services/external-link.ts`: the model no longer echoes/rewrites the article — it returns an anchor phrase + source; the link is inserted server-side on that exact phrase after the URL check (article unchanged otherwise, or when the phrase is not found). Output budget 9000 → 1500 tokens.
* Tests: `tests/renderer/wordpress-pipeline-quality.spec.ts` (25 offline cases).

## Add: optional `AI_OUTLINE_MODEL` for the WordPress outline (2026-09-26)

* New optional `AI_OUTLINE_PROVIDER` / `AI_OUTLINE_MODEL` (`lib/ai/config.ts` `getOutlineConfig()`, text role `OUTLINE` in `lib/ai/services/text.ts`), used only by the outline step of the three WordPress generators (keyword, pins, URL).
* Unset or empty `AI_OUTLINE_MODEL` → the whole FAST config, exactly the previous behavior. The full article, external link, source summary, keyword suggestions and Pinterest stay on `AI_FAST_MODEL`.
* Server logs now record the provider/model of the outline and article steps (`[wordpress] outline model: …`), never a key.
* Same prompts, JSON format, token budgets and Zod validations. Image pipeline, Pinterest and migrations unchanged. `.env.example` documents both variables.
* Tests: `tests/renderer/wordpress-outline-model.spec.ts` (10 offline cases).

## Docs: WordPress pipeline & AI model audit, TASK-044 planned (2026-09-26)

* Added `docs/tasks/AUDIT-WORDPRESS-PIPELINE-AND-MODELS-2026-09-26.md`: both WordPress generation methods (keyword, existing Pins), every AI call and its real model, OpenRouter catalog check and a model recommendation awaiting approval. No code, model or `.env` change.
* Added TASK-044 (PLANNED): Social Content Studio from WordPress Article — `docs/tasks/TASK-044-SOCIAL-CONTENT-STUDIO-FROM-WORDPRESS-ARTICLE.md` and its `docs/TASKS.md` entry.

---

# [3.0.0] - 2026-09-26

## TASK-FIX-043: Manual publishing activity and Planned content streams

### Added

* Publishing coverage: click today's cell of a stream to record Pins published outside OmniFlow ("Publishing activity" modal: Pins published today, **Mark target met** — fills in the stream's Pins/day target —, published with another tool or by hand, note). Saving again the same day updates the entry.
* Today's cell counts planned + externally published Pins, so external activity can reach "Target met". A green dot and "Published externally: 5" (with the note behind an info icon) keep external Pins visibly separate; a fifth count, *Published externally* (today), sits next to Created / Planned / Planned date passed / Unscheduled.
* `content_stream_publishing_activity` table (migration 035: one row per user + stream + day, `published_count >= 0`, `source` manual / external, RLS with stream ownership check) and `PUT /api/content-streams/[id]/publishing-activity`.
* `Planned` content stream status (migration 036) in Add / Edit Content Stream: a stream prepared for later and not started yet. Listed under "Planned" in the dashboard's Content streams, with a Planned badge on the dashboard and project pages. Switch it to Warming or Active when you start.

### Changed

* Planned streams never count as active projects, never raise an urgent alert, are never recommended or used as Today's focus, and get no coverage row or weekly target.
* External activity fills only today's gap in a stream's buffer. It never changes `pins.publish_date`, any Pin, the Created or Planned counters, or Pinterest statistics; future days are still measured on OmniFlow's planned Pins.

## TASK-FIX-042: Operational Command Center

### Added

* Today's workspace: one recommended focus for today — the content stream whose planned Pins run out first — with days covered, Pins to create or schedule, and one button. When every buffer is covered it says so and names the first date coverage ends.
* Content streams table: board, targets, planned Pins, last planned date, days covered and status (On track, Needs content, Create now, Warming, Paused, Needs setup). Cards on mobile.
* Publishing coverage: Created, Planned, Planned date passed and Unscheduled Pins counted separately, and a 14-day coverage grid per stream with a one-line verdict ("No urgent work for Bathroom Ideas. You are covered through October 5.").
* Recommended next actions ranked by urgency: Create Pins, Schedule Pins, Review stream, Review buffer, Start Sunday analytics review. "Add to priorities" lets you edit the title first.
* Sunday analytics review routine with a checklist. It stays Overdue until completed.
* This week: Monday to Sunday with Pins planned, to schedule, to create, and tasks due.
* `tasks` and `task_occurrences` tables (migrations 033, 034) and `GET/POST /api/tasks`, `PATCH /api/tasks/[id]`, `POST /api/tasks/weekly-review`.

### Changed

* Today's Priorities are saved (max 3 open; "Replace a priority" asks which one to swap; "Remove from today" keeps the task).
* Tasks Completed, weekly Articles Published and weekly Pins Created show real numbers. Monthly Revenue, Digital Products, Products Launched and Revenue show "Not tracked yet" instead of sample values.
* The header shows today's priorities and active projects counts.

### Removed

* Sample (mock) Command Center data and the sample "Active Projects" cards — the Content streams table replaces them.

### Not changed

* Pinterest generation, AI providers, CSV export, generation routes and the renderer. No `pinterest_accounts` table.

### Requires

* Apply `supabase/migrations/033_add_tasks.sql` then `034_add_task_occurrences.sql` in the Supabase SQL Editor.

## UI: Final UI Polish — Batch 2

### Changed

* Research, WordPress categories, and articles with wide tables no longer scroll sideways on phones.
* Closing a dialog returns focus to the button that opened it, including "Add content stream" and "New Category".
* Pinterest, WordPress, board, and project detail pages share one header style with a larger back button. The generator pages share one centred header.
* Pin image actions and research history actions are larger and stay visible on touch screens and when reached by keyboard. Enter on a pin's own buttons no longer opens the pin.
* The article preview keeps a single page title for screen readers.
* Project cards show their niche as a standard badge, their action menu is easier to tap, and the article text areas use a readable size on phones.

### Not changed

* No request, API, stored article, or database change.

## UI: Final UI Polish — Batch 1

### Changed

* Form and dialog errors use one inline alert style, announced to screen readers. Warnings and hints use the same component.
* Buttons keep their size and label while working: a spinner replaces the icon, so nothing jumps. The article generators say "Generation can take up to a minute." next to the button.
* Small 9–11 px texts are now at least 12 px, and faded metadata is easier to read.
* Tags such as "Recommended", "Legacy", "Active", and board names use the standard badge.
* Form fields have the standard height, and cards no longer lift on hover.

### Not changed

* No validation rule, request, API, or database change.

## UI: Product States v1 — empty, error, unavailable, loading

### Changed

* One page-state pattern (`PageState`) for empty, no-results, error, and "Coming soon" states: compact, 18 px title, 14 px description, and only the actions that already existed. `EmptyState` is now a wrapper around it.
* `/credits` and `/settings` show a calm "Coming soon" state. The error page shows a readable title and its "Try again" button.
* Loading screens are marked busy and announce one short message ("Loading projects"). The skeletons of the Dashboard, Projects, Pinterest, and article generator now match their pages. Skeletons stop pulsing when reduced motion is requested.
* Upcoming WordPress generators show a readable "Soon" badge instead of faded, low-contrast tiles.

### Not changed

* No filter, empty-state condition, action, toast, API, or database change.

## UI: Actions & Status v1 — Bulk actions and Workflow statuses

### Changed

* One bulk-selection bar (`BulkActions`) on History, WordPress History, Boards, and Pinterest generations: named region, "N selected" count, 36 px buttons (44 px on mobile), labelled "Clear". The count is announced to screen readers, and after "Clear" keyboard focus returns to the list.
* Workflow statuses show readable, sentence-case labels ("Completed", "Failed", "Published", "On track", "Sent as draft") from one shared mapping, instead of raw lowercase values. Unknown values show a readable neutral label.
* Statuses are no longer shown by color alone: Recent activity links include the status text for screen readers, and content-stream badges in the WordPress form show the status next to the name.

### Not changed

* No selection, deletion, confirmation, status value, API, or database change.

## Docs: Charts v1 audit — implementation deferred

### Changed

* Charts UI audit completed: no chart or chart library exists yet, and Analytics is outside the current MVP, so chart implementation is deferred (`docs/UI-ROADMAP.md`).
* `docs/DESIGN.md` records the checked contrast of the reserved `--chart-1…5` palette. Green and orange series need a non-color cue when used together. The other chart rules are marked as future direction.

### Not changed

* No application code, dependency, API, database, or product behavior change. No chart was added.

## UI: Data Metrics v1 — KPI cards and Progress

### Changed

* Dashboard KPI cards use the shared `MetricCard`: `Card` surface, 13 px label, 30 px tabular value, "Preview" as a `Badge`, no hover translation.
* KPI grids (`MetricGrid`) fill their last row instead of leaving empty slots: 2 / 3 / 4 columns by available width.
* One `Progress` primitive (6 px, `progressbar` semantics, named) replaces the four hand-drawn bars: KPI cards, Weekly Progress, Active Projects, and the trial banner.
* Weekly Progress is a `Card` with label · value · bar rows (no more 12 px uppercase labels). It no longer breaks "240 € / 1000 €" at 768 px.
* Project detail stat cards use `MetricCard` with a 16 px icon instead of a 36 px tile.

### Not changed

* No metric, value, order, number format, link, query, API, or database change. Charts are untouched.

## UI: Data UI v1 — Table, Filters, Pagination

### Changed

* `Table` primitive: quiet 40 px header, 44 px rows, horizontal separators, `selected` rows (API unchanged).
* History and WordPress History render as one separated list (`DataList`): title first, badges trailing, `Checkbox` selection, always-visible named row actions, 12 px metadata. Board cards use the same checkbox.
* Filters use the shared `FilterBar` (named group, named search and selects, 2-column grid on phones, no local height overrides).
* Pagination is one shared, labelled component. The three existing components are wrappers.
* WordPress History no longer scrolls horizontally at 390 px.

### Not changed

* No query, URL param, selection, delete, export, API, or database change.

## UI: Application Shell v1 (sidebar, topbar, page container, mobile navigation)

### Changed

* Sidebar 240 px, 40 px items, 12 px section labels, `--selected` active state with `aria-current="page"`, "Soon" as `Badge`.
* Only the most specific nav link is active (on `/wordpress/history`, "History" only, no longer "Generate" too).
* Topbar 56/64 px on the sidebar surface (no blur), page-aligned gutters, and the brand next to the menu button on small screens.
* The desktop sidebar now shows from 1024 px; below that, navigation uses the mobile sheet (288 px, with a close button, and it closes only when a link is chosen).
* `PageContainer` tablet gutter is 24 px.

### Not changed

* No navigation item, route, API, database, or page content change.

## Add: App version in the sidebar footer

### Added

* The sidebar (desktop and mobile menu) now ends with the running app version (`v0.1.0`), read from `package.json` `version` via `NEXT_PUBLIC_APP_VERSION` in `next.config.ts`.

### Not changed

* No navigation item, route, API, or database change.

## Add: `None` importance for AI Integrated Headline, Subtitle and CTA

### Added

* `PINTEREST_TEXT_IMPORTANCE` gains `none` (`types/pinterest.ts`); the three importance selects in **AI Integrated settings** offer `None`, with the help line "None = do not generate this text element."
* `None` disables the element everywhere: omitted from the planning prompt, dropped from the resolved text (persisted as `null`, so `_pinterestAiIntegrated.text.headline` is now nullable — older pins with a string still parse), and excluded from the image prompt (explicit "Do NOT render …" line, no placeholder). `Maximum text lines` counts enabled elements only.
* Server rejects exact text on a `None` element and a request with every element disabled (400 `invalid_request`). The form empties/locks the exact text and mode when importance is set to `None`.
* Single rule `isIntegratedTextEnabled()` (`lib/validations/pinterest.ts`). `integratedText.headline` is optional in the plan schema.

* Inline alert (exact message above, `role="alert"`, no native dialog) in AI Integrated settings when Headline, Subtitle and CTA importance are all `None`; derived state, so it clears as soon as one is re-enabled. The form does not submit (no call to `/api/pinterest/generate`) and keeps the values. The server 400 `invalid_request` stays as the second line of defense.

### Not changed

* Legacy Composite, Photo Only, the SVG/Sharp renderer, references, scheduling, providers and the database (no migration). Behavior with the three elements enabled, and the defaults (high/medium/low), are identical.

## Add: Board Section display in the Pin table and Board detail page

### Added

* `components/pinterest/pin-table.tsx`: the board badge now appends `/ <section>` when `pin.board_section` is set — display only, no data change.
* `components/boards/board-pin-grid.tsx` (new): a small client-side filter (chips: All / each distinct section / No section) above the Board detail page's pin grid, replacing the previous static grid. Read-only — filters what's already fetched, no new query, no URL param.
* `app/(dashboard)/boards/[id]/page.tsx` renders `BoardPinGrid` instead of a plain grid.

### Not covered

* No edit capability — see TASK-043 (PLANNED) for letting users add/change `board_section` on an existing pin.

## Add: optional Board Section for Pinterest CSV export

### Added

* `board_section` optional field in `/pinterest`, placed immediately after Board — label "Board section (optional)", empty by default, requires Board to be filled (`Select a board before entering a board section.` otherwise).
* Migration 032: nullable `pins.board_section text`, additive only, no backfill, no DB CHECK (length/forbidden-character rules validated at the Zod layer, same convention as migrations 018/025/026/027).
* `lib/validations/pinterest.ts`: `boardSection` trimmed, max 100 chars, empty string becomes `undefined` (stored as `null`), rejects `/`, `\`, line breaks and control characters (`/` is Pinterest's own Board/Section separator), rejects a section without a `board` via a cross-field `superRefine` on the request union.
* `app/api/pinterest/generate/route.ts`: the same `board_section` is persisted on every pin of the batch, same convention as `board` (never AI-suggested per pin).
* `lib/csv/pinterest.ts`: `formatPinterestBoardCell()` exports `board/board_section` (or `board` alone) in the existing `Pinterest board` column — never a separate `Board_Section` column, never `/Section` with no board. Pins without a section, including every pin generated before this change, export exactly as before.
* Tests: `tests/renderer/pinterest-csv.spec.ts` (CSV formatting) and `tests/renderer/pinterest-board-section.spec.ts` (Zod contract + batch route propagation with stubbed Supabase/AI engine).

### Not covered

* No Board/Section is ever created in Supabase or sent to Pinterest by OmniFlow — Pinterest creates it at CSV import time, per its own rule.
* No change to Pin editing (no such UI exists for `board` either), image generation, providers, or scheduling.

## Fix: embedded metadata (C2PA, EXIF, XMP) kept on AI Integrated and Photo Only images

### Cause

TASK-FIX-033 strips image metadata inside the OpenAI adapter, and the legacy SVG/Sharp compositing re-encoded every image as a side effect. The AI Integrated and Photo Only path skips the compositing, and TASK-041 also bypassed the adapter's re-encode (`preserveOriginal`), so the provider's bytes were stored as returned. The configured `openai/gpt-image-2.5-flare` output carries a C2PA manifest (`caBX` chunk, ~22 KB) that therefore reached Supabase Storage and the exported Pins.

### Fixed

* `sanitizeFinalPinterestImage()` (`lib/pinterest/ai-integrated.ts`) re-encodes the provider file with Sharp before storage: no EXIF, XMP or C2PA remains; PNG stays pixel-identical, JPEG/WebP are re-encoded at quality 95 with EXIF orientation applied. It then validates the result (readable, 2:3, allowed format). Nothing is drawn.
* `POST /api/pinterest/generate-images` uses it for `ai-integrated` and `photo-only`; Legacy Composite is unchanged.
* Removed the unused `preserveOriginal` option of the OpenAI adapter.
* `tests/renderer/pinterest-image-metadata.spec.ts`: 6 offline cases, including the real route with a provider image carrying a C2PA chunk.

### Not covered

* Images already stored keep their metadata. The legacy raw "source companion" file kept for recomposition is not stripped (pre-existing).

## Fix: `POST /api/pinterest/generate` — "The AI returned a response that wasn't valid JSON"

### Cause

The route called `JSON.parse` directly on the planning model's text. In production an AI Integrated request (7 pins, German) failed with `SyntaxError: Unterminated string in JSON at position 11038`: the response was cut off inside a string. It matches the output-token ceiling — `estimateMaxTokens(7)` was 2550 (350 per pin) and 11038 characters is about 4.3 characters per token — while AI Integrated adds an `integratedText` object to every pin and the provider's `finish_reason: length` was ignored. The malformed text reached the generic error handler as a 500.

### Fixed

* `lib/pinterest/generation-plan.ts` — `parsePinterestGenerationPlan()`: accepts a complete JSON value, optionally inside a Markdown code fence or plain text; rejects truncated, empty, non-JSON, ambiguous or Zod-invalid responses with a controlled `PinterestPlanError`. It never repairs, closes or completes JSON and never invents pins. Validation uses the existing Zod schema.
* `POST /api/pinterest/generate` now answers **422** `invalid_pin_plan` ("The AI could not create a complete Pin plan. No images were generated. Please try again.") and stops before any board, pin or image work. Server logs keep bounded diagnostics only (kind, length, short redacted preview).
* Planning prompt (`pinterest-pins-v10`): demands one strictly valid JSON object, no Markdown, no text around it, escaped quotes, every pin completed. The data contract and generated copy are unchanged.
* `estimateMaxTokens()` gives AI Integrated extra headroom for `integratedText` (150 tokens per pin); Legacy Composite and Photo Only keep their exact budget.
* OpenRouter provider logs a warning when a response stops because of `max_tokens` (diagnostic only, behavior unchanged).
* `tests/renderer/pinterest-generation-plan.spec.ts`: 15 offline cases, including the real route with stubbed dependencies.

## TASK-041 Phase 2: Pinterest generation modes (AI Integrated / Photo Only / Legacy Composite)

### Added

* Generation mode selector in `/pinterest`; `AI Integrated` is the recommended default for new generations, `Legacy Composite` keeps the SVG/Sharp renderer for compatibility.
* AI Integrated settings: Creative format, Pinterest strategy (+ manual Angle), Headline/Subtitle/CTA text modes, Maximum text lines, importance, and an inherited read-only Effective language.
* `lib/pinterest/ai-integrated.ts`: contract resolution, private `_pinterestAiIntegrated` metadata, the image prompt (approved text only, no extra text/logo/watermark) and Sharp metadata stripping plus technical validation.
* `pins.visual_format` accepts `ai-integrated` and `photo-only` (no migration — unconstrained text column).
* `tests/renderer/pinterest-ai-integrated.spec.ts`: 29 offline cases, including exact provider payloads with a stubbed `fetch`, metadata compatibility and mode-label coverage.

### Changed

* `generatePinsSchema` is a discriminated union on `generationMode` (default `legacy-composite`); the OpenRouter/OpenAI adapters accept optional `quality` / `aspect_ratio`, used only by `ai-integrated`.
* `POST /api/pinterest/generate-images` dispatches on the stored mode before any composition step; the new paths store the provider file re-encoded without embedded metadata (see the metadata fix above).
* In-app Guide (`lib/guide/content.ts`) and API/DATABASE/UI_UX/PROJECT/TESTING docs updated.
* Pin cards/details/review now label AI Integrated, Photo Only and Legacy Composite explicitly. New modes no longer show irrelevant legacy template/position/Quality Gate badges; batch layout diagnostics are limited to legacy Pins.

### Fixed (2026-09-21)

* AI Integrated no longer offers the TASK-013 reference upload: the image was never sent to the image model (only a Vision text analysis ran), which suggested an influence that did not exist. The form shows "Reference images for AI Integrated are coming soon. A reference is not yet sent to the image model." and `POST /api/pinterest/generate` rejects any `referenceImageUrl` for `ai-integrated` and `photo-only` (HTTP 400, before Vision or a provider). Legacy Composite keeps the existing reference mechanism unchanged. Real reference support remains TASK-042.

### UI (2026-09-21)

* Reorganized the `/pinterest` form into five compact, labelled sections following the real workflow: Project context (Project, Language / read-only Effective language, Pins) → Board → Keyword → Generation mode → AI Integrated settings, each with at most one help sentence. The AI Integrated reference "coming soon" note moved to the end of the AI Integrated settings. Legacy Composite's Reference Image and "Text in Images" controls moved under Generation mode, unchanged. Selected mode cards gain a check icon and keep their Recommended/Legacy badge inside the card (wrapping header with a non-shrinking badge, so it never overlaps a neighbouring card), the read-only language is a real read-only input, and fields stack full-width on mobile. No field, default, validation, Zod schema, payload, route, export or provider change.

### Unchanged

* Legacy `photo` / `text-overlay` rendering, Quality Gate, recomposition, credits, database schema, `.env.local`, and provider/model selection (server-owned only).

## TASK-FIX-040: WordPress Generator (`/wordpress/blog-post`) reorg

### Added

* Reorganized `/wordpress/blog-post` into 6 stacked blocks: Project Context (Project, WordPress connection status, Language, Category, matching Content Stream(s)) → Article Source (Keyword/External Source) → Article Settings (Article Type/Size/Tone of Voice) → Advanced Options (Point of View, Target Country, Hook Brief, Structure, SEO Keywords, External Linking — collapsed by default) → Generation Summary (read-only recap) → submit.
* Two new read-only, informational elements in Project Context: a WordPress connection status row (`Badge` "Connected"/"Not connected" + the site URL shown separately, or a "Connect WordPress" link to `/projects/[id]/edit`) and the matching Content Stream(s) for the selected category (derived from the existing `content_streams.wordpress_category_id` column, Phase 2a — no new relation, several matches all shown, never one picked arbitrarily).
* `lib/wordpress/project-context.ts` (`findSiteForProject`, `findContentStreamsForCategory` — pure lookups) and `lib/wordpress/article-form-labels.ts` (centralized label maps).
* `article-form.tsx` split into `components/wordpress/article-form-{project-context,source,settings,advanced,summary}.tsx` — state and submit/suggest-keywords handlers stay in `article-form.tsx`, unchanged.
* `tests/renderer/wordpress-project-context.spec.ts`: 9 new offline tests. `tests/playwright/wordpress-blog-post.spec.ts`: gated browser tests (section order, project switch, not-connected warning, stream badge, Advanced Options default-collapsed/openable + `aria-expanded`/keyboard focus, both source modes, validation/submit unchanged, mobile overflow + full-width submit button).

### Visual finish (same task)

* Replaced the single giant `bg-card` wrapper around the whole form — which made every section blend into the form and into each other — with one real card per section: new `components/wordpress/article-form-section-card.tsx` (`ArticleFormSectionCard` + shared `SectionHeading`), giving each of the 5 blocks a step number ("01"–"05"), a `bg-primary/10` violet icon square, a visible title, a description, and content separated from the header by a `border-t`.
* Project Context and Generation Summary get a `border-primary/30` + `ring-primary/10` accent to read as "active context"/"recap" — the app's one existing accent color, never a different tint per section.
* Advanced Options' `Collapsible` trigger reuses the same header inside a real `<button>` (visible hover/focus-visible ring, `aria-expanded`, rotating chevron); its Structure/SEO Keywords/External Linking sub-boxes moved from `bg-card/60` (invisible once nested in a `bg-card` parent) to `bg-muted/30`.
* Error box gained a `border-l-4 border-l-destructive` accent bar; submit button is full-width on mobile (`w-full sm:w-auto`), no sticky footer; hero vertical padding trimmed (`pt-8 sm:pt-16` → `pt-6 sm:pt-10`).
* Generation Summary restyled as a label/value grid; a value that hasn't been set yet is shown in neutral `text-muted-foreground`, never destructive/warning colors.
* Only existing Tailwind/shadcn semantic tokens used (`bg-background`, `bg-card`, `bg-muted`, `border-border`, `primary`, `destructive`) — no hex codes, no new dependency.

### Accessibility pass (same task, guided by the `ui-ux-pro-max` skill)

* Step numbers and Generation Summary's label captions bumped from `text-muted-foreground/50`/`/70` to full `text-muted-foreground` — low-opacity small text was a contrast risk the skill's Accessibility checklist flags directly.
* All purely decorative icons introduced by this task (section icons, chevron, spinner, tag-remove `X`) marked `aria-hidden="true"` — each already has an adjacent visible label or an `aria-label` on its own button, so the icon would otherwise be redundant/confusing to screen readers.
* Advanced Options' chevron rotation gained `motion-reduce:transition-none` to respect `prefers-reduced-motion` (High-severity item in the skill's Animation checklist) — scoped to the one transform-animation this task introduced, not a global change.
* "Connect WordPress" link gained an explicit `focus-visible:ring-2 ring-primary/50` to match the app's existing ring-based focus style instead of relying only on the generic browser outline.
* Verified already-compliant (no change needed): `SelectTrigger`'s existing `disabled:opacity-50 disabled:cursor-not-allowed` + `focus-visible:ring-3` styling, the WordPress/Content Stream status conveyed via badge text (never color alone), and heading order (`h1` hero → `h2` per section, no skipped level).
* Two skill recommendations deliberately **not** applied here, to respect this task's "no functional/architecture change" boundary: migrating the form to shadcn's `Form`/`react-hook-form`/`FormField` pattern (the stack guide's own suggestion — would replace the existing `useState` + Zod `safeParse` architecture), and adding `cursor-pointer` to the `Collapsible` trigger button (would make it the only button in the app with a pointer cursor, since no `Button`/`globals.css` rule sets this app-wide today).

### Surface hierarchy pass (same task) — four distinct levels

The visual finish above still left the page background, the form area, and each card too close in value (`bg-background` 0.985L vs `bg-card` 1.0L in light mode — numerically almost identical). This pass adds a fourth, intermediate surface plus stronger field-level fill, without touching those two shared tokens:

* **Workspace** (`components/wordpress/article-form.tsx`): the five steps are now wrapped in one `bg-muted/60 rounded-2xl p-4 sm:p-6` panel. `bg-muted` in this app's tokens is already a very slightly violet-hued neutral (`oklch(0.97 0.003 293)` light / `oklch(0.20 0.008 293)` dark) — reused as-is rather than inventing a new tint. It reads as a recessed panel, not another white card. Hero spacing trimmed once more (`mb-8` → `mb-6`) to tighten the gap into the now-visible panel.
* **Cards** (`article-form-section-card.tsx`): border bumped `border-border/60` → `border-border` (and the accent ring `ring-primary/10` → `ring-primary/15`) for a more visible edge against the new tinted workspace; the header row gained its own `bg-primary/5` fill (previously transparent, inheriting `bg-card`) so it reads as a distinct zone before the `border-t` divider, which was also bumped to full `border-border`. Icon square `bg-primary/10` → `bg-primary/15` to stay legible against the now-tinted header.
* **Fields** (`article-form-project-context.tsx`, `article-form-source.tsx`, `article-form-settings.tsx`, `category-select.tsx`): new `FIELD_SURFACE_CLASS`/`SELECT_SURFACE_CLASS` exports from `article-form-section-card.tsx` (`bg-muted/70 dark:bg-muted/40[ dark:hover:bg-muted/50]`) applied via each `Input`/`Textarea`/`SelectTrigger`'s existing `className` prop — a per-usage override, not an edit to those shared components, so no other page is affected. `CategorySelect` gained one optional `triggerClassName` prop (default `undefined`, every other caller unaffected) so Project Context can apply the same tint to it. The WordPress connection-status row's own tint bumped `border-border/50 bg-muted/40` → `border-border/70 bg-muted/70` to read as more contrasted against the card body, per the design brief.
* **Advanced Options** (`article-form-advanced.tsx`): closed-state trigger now shares the same `bg-primary/5` header fill as the static cards (`hover:bg-primary/10`, up from `hover:bg-muted/40`, for a clearer interactive hint); its three sub-boxes bumped `border-border/60 bg-muted/30` → `border-border bg-muted/40`; the open panel's content wrapper gained an explicit `bg-card` (the "white body" once opened).
* **Generation Summary** (`article-form-summary.tsx`): each of the 5 values (Source, Project, Language, Category, Article Settings) is now its own tile — `rounded-lg border border-border/70` + `FIELD_SURFACE_CLASS` — inside the existing `grid-cols-1 sm:grid-cols-2` grid (1 column mobile, 2 desktop/tablet, unchanged breakpoint). `dt`/`dd` stay valid inside `dl` (HTML5 explicitly allows a wrapping `div` around a `dt`+`dd` pair).
* Still exclusively existing semantic tokens (`bg-muted`, `bg-primary`, `border-border`, `bg-card`) at higher opacities/strengths — no hex, no new color, no gradient/glassmorphism/decorative effect, dark mode covered by explicit `dark:` overrides where a shared component's own default would otherwise have won.

### Preserved

* No field, label, default value, or validation rule changed, no Zod schema/API payload/prompt/rate-limit/generation/saving/publishing change, no migration, no new article↔Content Stream relation, no new dependency. The WordPress site and Content Stream lists are fetched once server-side for every owned project (already RLS-scoped) — switching Project client-side never triggers a new fetch.

### Validation

* TypeScript OK, ESLint OK (0 issues), offline renderer suite 138/138 (129 previous + 9 new), production build OK (no new API route; `/wordpress/blog-post` unchanged in the route list), new gated Playwright suite correctly skips without `PLAYWRIGHT_STORAGE_STATE`, not bypassed. Which project has a connected site or a stream-mapped category depends on the test account's real data — those 3 browser tests self-skip when the account doesn't currently have that state. See `docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md` §14d for the full record.

---

## TASK-FIX-039 (Phase 2a.1): Content Streams management UI

### Added

* A "Content Streams" section on each project's own page (`/projects/[id]`), between "WordPress Connection" and the usage-stats grid: compact cards (name, status badge, WordPress category, Pinterest board, the three raw targets), an empty state ("No content streams yet" + "Add content stream"), and a compact Create/Edit `Dialog` reused for both — Name, WordPress Category select, Pinterest Board select, Status select, and three optional non-negative-integer targets.
* `app/api/content-streams/route.ts` (create, with an optional board link in the same request), `app/api/content-streams/[id]/route.ts` (edit, including changing the linked board), `app/api/content-streams/[id]/archive/route.ts` (archive — a soft status change, never a physical delete).
* `components/projects/content-streams-section.tsx`, `content-stream-card.tsx`, `content-stream-form-dialog.tsx`, `archive-content-stream-dialog.tsx` — the archive dialog mirrors `delete-project-dialog.tsx`'s exact confirmation shape.
* `lib/queries/content-streams.ts`: `listBoardOccupants()` and the pure `findBoardOccupant()` — the single shared decision both the picker (client, disables an option) and the API routes (server, `409 board_taken`) use for the "one board per active stream" experiment rule, so the two can't drift apart. `lib/utils/status.ts`: `contentStreamStatusToBadgeVariant()`.
* `tests/renderer/content-streams.spec.ts`: +12 offline tests. `tests/playwright/content-streams.spec.ts`: new gated browser tests (empty state, open/close, empty-name rejection, negative/decimal target rejection, full create→edit→archive flow).

### Preserved

* No new migration, no `tasks` table, no automatic recommendation, no Next Best Action, no Pinterest/WordPress logic change, no seed data, no new dependency. `content_stream_boards` stays N:N in the schema — the "one board per active stream" rule is application-layer only, exactly as already decided in `docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md` §11 §8.
* No client-sent `project_id`/`board_id`/`wordpress_category_id` is ever trusted — every route re-verifies the session and re-checks ownership server-side (`isOwnedProject`/`isCategoryInProject`/`isBoardInProject`, unchanged from Phase 2a), and no `service_role` key is used anywhere in this UI — RLS remains the final boundary.

### Validation

* TypeScript OK, ESLint OK (one `react-hooks/set-state-in-effect` warning and one unescaped apostrophe found and fixed during development), offline renderer suite 129/129 (117 previous + 12 new), full Playwright suite 129 passed / 52 skipped (new gated cases correctly skip without `PLAYWRIGHT_STORAGE_STATE`, not bypassed), production build OK (`/api/content-streams` + 2 sub-routes appear as new routes). Cross-project rejection scenarios (category/board from another project, board already claimed by an active stream) are not exercised by the browser suite — no way to seed the needed cross-project fixtures without violating this phase's own "no seed data" constraint — but are covered as offline tests of the exact functions the API routes call. See `docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md` §14c for the full record.

---

## TASK-FIX-039 (Phase 2a Correction): Harden live RLS via migration 031

### Fixed

* **Migration `030_add_content_streams.sql` had already been applied to the linked Supabase project manually, via the SQL Editor — with the original, pre-hardening policies (`with_check = null`).** The RLS hardening below documented as part of the "before first apply" pass never actually reached the live database, because 030 wasn't unapplied after all. Confirmed root cause: `supabase_migrations.schema_migrations` does not exist on this project, meaning no migration (030 included) has ever gone through the tracked Supabase migration mechanism — every migration so far has only ever been pasted into the SQL Editor by hand.
* Added `supabase/migrations/031_harden_content_streams_rls.sql` — a corrective, **additive** migration. `030` is not modified (it must now be treated as already shipped/immutable) and neither table is recreated. For each of `content_streams` and `content_stream_boards`: `DROP POLICY IF EXISTS` on the exact existing policy name, then `CREATE POLICY` with the same name, the same `USING (user_id = auth.uid())`, and the same hardened `WITH CHECK` text already present in the local copy of 030 (byte-for-byte identical — diffed to confirm). Idempotent: safe to run against the current live database (today's weak policies) and equally safe on a future environment where 030 already shipped with the hardened text (031 would just replace an identical policy).

### Preserved

* No table recreation, no UI, no `tasks` table, no Pinterest/WordPress change, no new dependency.

### Validation

* TypeScript OK, ESLint OK (scoped), offline renderer suite 117/117 (unaffected — SQL-only change), `git diff --check` OK. **Migration 031 was not executed against the live database in this session** — no Supabase CLI project link, no access token, no direct Postgres credential in this environment. The exact SQL to paste into the Supabase SQL Editor is the contents of `031_harden_content_streams_rls.sql` itself. See docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md §14b for the full record.

---

## TASK-FIX-039 (Phase 2a): Content Streams schema

### Added

* Migration `030_add_content_streams.sql`: new tables `content_streams` (project-scoped topic pillar, optional WordPress category link, `target_pins_per_day`/`target_articles_per_week`/`target_buffer_days` with non-negative CHECK constraints, `status` CHECK'd to `active|warming|paused|archived`, unique `(project_id, name)`) and `content_stream_boards` (many-to-many join to `boards`, composite primary key). RLS enabled on both.
* `types/content-streams.ts`, `lib/validations/content-streams.ts` (Zod), `lib/queries/content-streams.ts` (list/create/update/archive a content stream, link/unlink a board, plus the pure `isOwnedProject`/`isCategoryInProject`/`isBoardInProject` ownership checks reused from the existing boards API-route pattern).
* `tests/renderer/content-streams.spec.ts`: 25 offline tests for the validation schemas and the ownership-check functions (19 from the initial Phase 2a pass, 6 added in the security-hardening pass below).

### Decided while implementing

* No `pinterest_accounts` table (per the founder's decision, TASK-COMMAND-CENTER-PHASE-2.md §1.3a/§11). No `tasks`/`task_occurrences` table — those remain design-only.
* "One board per active content stream" stays an application-layer rule for the future UI, not a database constraint — a cross-table condition on `content_streams.status` can't be expressed as a clean index/CHECK on the join table without a trigger, which this phase didn't need.

### Security (2026-09-16, before first apply)

* **RLS hardened on both tables before migration 030 was ever applied anywhere.** The original single `USING (user_id = auth.uid())` policy on each table only checked self-ownership of the row being written, never that a *referenced* row (`project_id`, `wordpress_category_id`, `board_id`, `content_stream_id`) belongs to the same caller/project — a direct Supabase/PostgREST call bypassing `lib/queries/content-streams.ts` could otherwise have attached a stream or a board link to another user's data.
* Both policies now add an explicit `WITH CHECK` (kept alongside the unchanged `USING`, in the same `FOR ALL` policy — no new policy count, no new pattern): `content_streams` verifies via `EXISTS` that `project_id` belongs to the caller and, when set, that `wordpress_category_id` belongs to the caller **and** to that same project; `content_stream_boards` verifies via `EXISTS` that `content_stream_id` belongs to the caller and that `board_id` belongs to the caller **and** to that stream's own project — which also transitively forces all three `user_id`s involved to match.
* No `SECURITY DEFINER` function was introduced — direct `EXISTS` against `projects`/`wordpress_categories`/`boards`/`content_streams` was sufficient and carries no recursion risk (none of those tables' own RLS policies reference `content_streams`/`content_stream_boards`).
* Migration `030` was edited in place at the time, on the understanding that it had not been applied to any shared/deployed environment. **That understanding turned out to be wrong — see the correction entry above.**
* `isOwnedProject`/`isCategoryInProject`/`isBoardInProject` are unchanged and still run before every write, now explicitly documented as defense-in-depth/error-message quality rather than the security boundary.

### Preserved

* No API route, no UI component, no Pinterest/WordPress logic change, no OAuth, no credential storage, no seed/mock data inserted, and the Command Center dashboard is not yet reconnected to this table.

### Validation

* TypeScript OK, ESLint OK (scoped), offline renderer suite 112/112 (86 pre-existing + 19 from Phase 2a + 6 from this hardening pass), full Playwright suite 112 passed / 36 skipped (pre-existing, auth-gated), production build OK with no new route. **Not run against a real Supabase instance** — no local Supabase CLI or Docker in this environment; RLS isolation (including the new `WITH CHECK` cross-table guarantees), unique/CHECK constraint enforcement and cascade-delete behavior are statically reviewed against the already-proven `boards`(007)/`wordpress_categories`(016) migrations rather than executed. An exact SQL checklist to run against a real Supabase test project is provided in docs/tasks/TASK-COMMAND-CENTER-PHASE-2.md §14a. See §14/§14a for the full record.

---

## TASK-FIX-038 (Phase 1.1 Hotfix): Command Center Visual Fixes

### Fixed

* Real KPI cards (Pins Created, Articles Generated, Projects) are now actually clickable — they were missing their `href` entirely. Pins Created → `/history` (existing Pinterest History page), Articles Generated → `/wordpress/history` (existing WordPress History page). Generations intentionally stays non-clickable — no combined history route exists yet, and none was invented.
* The "+ Add priority" button in Today's Priorities now actually appears and works — it was gated behind a condition that was always false (3 mock priorities already equaled the display cap on first render).
* "Next action" on project cards is now an always-visible two-line block (label, then value), rendered unconditionally regardless of whether the card links to a real project.
* Removed the fabricated "POD" card from Active Projects — no real POD project exists. Active Projects now shows CrochetSal and Home Decor DE only, with no auto-added replacement.

### Added

* `tests/renderer/dashboard-command-center.spec.ts`: offline data-contract tests for KPI hrefs and Active Project matching behavior.

### Validation

* TypeScript OK, ESLint OK (scoped), production build OK, offline Pinterest renderer suite 87/87. New Playwright browser assertions correctly skip without `PLAYWRIGHT_STORAGE_STATE` — not verified live. See docs/TASKS.md TASK-FIX-038 (Phase 1.1 Hotfix).

---

## TASK-FIX-038 (Phase 1.1): Command Center UI Consolidation

### Changed

* Consolidated `/dashboard` into one hierarchy: Header → trial banner → Command Center (KPIs → Today's Priorities + Active Projects → Weekly Progress) → Quick Actions → Recent Activity.
* KPI cards now mix real Supabase data (Pins Created, Articles Generated, Projects, Generations — tagged `source: 'real'`) with the remaining mock goals (Monthly Revenue, Tasks Completed, Digital Products — tagged `source: 'mock'`, shown with a small "Preview" label). Dropped the mocked "Content Published" KPI, which duplicated what the real metrics now show precisely.
* Retired the old 5-stat Metrics strip (Generations, Pins Created, Articles Generated, Projects, Credits) — every underlying Supabase query was kept, only the duplicated render was removed. Credits now displays only in the header, as a badge.
* Moved the "Generate Pinterest Pins" / "Generate WordPress Article" buttons out of the header and into two new Quick Action cards, for 5 total — each action now appears exactly once on the page.
* Today's Priorities is now a Client Component: clicking a priority toggles a local "done" state, and a discreet "+ Add priority" button (under 3 items) adds a local-only item — neither is persisted, and a caption says so explicitly.
* Active Projects cards link to a real project (`/projects/[id]`) only when its name matches a real project for the logged-in user (case-insensitive); otherwise the card renders without a link. Added an "Active Projects" section header with "View all projects".
* Fixed the low-contrast "Next action" text on project cards (was muted throughout; now a labeled prefix + full-contrast value) and prevented long actions from clipping.
* Weekly Progress now shows a target and a compact progress bar per metric (Articles Published 3/4, Pins Created 21/49, Products Launched 0/1, Revenue 240 €/1 000 €).

### Added

* `lib/dashboard/build-command-center.ts` (mock/real KPI and Active Project merge logic) and `lib/dashboard/format-metric.ts` (shared currency/count formatter).

### Preserved

* No Supabase migration or schema change. No Pinterest/WordPress business logic touched. No new dependency added. Every real metric's underlying query is unchanged — only where/how it renders moved.

### Validation

* TypeScript OK, ESLint OK (scoped to every changed file — an unrelated pre-existing untracked file fails whole-repo lint, not touched by this task), production build OK, offline Pinterest renderer suite unaffected (81/81). Not verified against a live authenticated session — left to the user (see docs/TASKS.md TASK-FIX-038 Phase 1.1).

---

## TASK-FIX-038: Command Center MVP (Dashboard Prototype)

### Added

* A first visual prototype of a "Command Center" section on `/dashboard`: 4 KPI cards (Monthly Revenue, Tasks Completed, Content Published, Digital Products), a "Today's Priorities" list, an "Active Projects" grid (status, progress bar, main KPI, next action), and a compact "Weekly Progress" row.
* The dashboard hero now shows today's date and a short day summary alongside the existing greeting, via a new `DashboardHeader` component.
* All data is mocked in a single new file, `lib/dashboard/command-center-mock.ts`, typed in `types/dashboard.ts` — no Supabase table exists for this yet.

### Preserved

* Every pre-existing dashboard section (trial usage banner, Quick Actions, Metrics, Recent Activity) and every existing route/component is unchanged. No Pinterest or WordPress business logic, credits logic, or Supabase schema was touched.

### Validation

* TypeScript OK, ESLint OK (project-wide), production build OK, full offline Pinterest renderer suite unaffected (81/81). Not verified against a live authenticated session — no Supabase credentials in this environment; left to the user (see docs/TASKS.md TASK-FIX-038).

---

## TASK-FIX-037: WordPress External Linking Block — Manual URLs (Refonte Phase 4)

### Added

* An "External Linking" block on the "1-Click Blog Post" generator (Keyword mode only, below SEO Keywords): a plain comma-separated "Manual URLs" text field, each entry validated as a well-formed URL (up to 10).
* `wordpress_generations` gains one nullable column (migration 029): `manual_external_urls` (text, comma-separated, same convention as `seo_keywords`).

### Changed

* When the list isn't empty, the article prompt (`wordpress-article-prompt.ts`) instructs the model to insert each URL as a Markdown link wherever contextually relevant.

### Preserved

* The existing, unconditional `addExternalLink()` (`lib/ai/services/external-link.ts`, OpenRouter web-search-verified link, Options 1/3/4) is completely untouched — no line changed, no new condition added. This new field is purely additive on top of it, never a replacement.
* Core Settings (TASK-FIX-034), Structure (TASK-FIX-035), SEO Keywords (TASK-FIX-036), Option 3 (External Source), Option 4 (Selected Pins), TASK-035 (WordPress publishing), and the IMAGE role are all unchanged.
* Generating via "1-Click Blog Post" with an empty Manual URLs field reproduces the exact pre-existing article prompt and `addExternalLink()` behavior (verified by inspection — see Validation).
* Automatic Firecrawl-based external link discovery is explicitly deferred — see docs/TASKS.md Backlog note. This task is manual URLs only.

### Validation

* TypeScript OK, ESLint OK on every changed file, production build OK. Not tested against a real generation (no live Supabase/OpenRouter credentials in this environment) — manual validation left to the user.

## TASK-FIX-036: WordPress SEO Keywords Block (Refonte Phase 3)

### Added

* A "SEO Keywords" block on the "1-Click Blog Post" generator (Keyword mode only, below Structure): a tag input ("Keywords to include in the text", up to 15 entries, 60 chars each) plus a "Générer avec l'IA" button.
* `POST /api/wordpress/suggest-keywords` — a FAST-role AI call that suggests keywords/phrases related to the Main Keyword (and Target Country when set from Core Settings), presented honestly as an AI brainstorm, not a real NLP/SERP tool.
* `wordpress_generations` gains one nullable column (migration 028): `seo_keywords` (text, comma-separated, same convention as `pins.keywords` — not a Postgres array).

### Changed

* When the keyword list isn't empty, the article prompt (`wordpress-article-prompt.ts`) instructs the model to naturally weave each keyword/phrase in at least once, without stuffing or a dedicated list of them in the visible text.

### Preserved

* Core Settings (TASK-FIX-034), Structure (TASK-FIX-035), Option 3 (External Source), Option 4 (Selected Pins), TASK-035 (WordPress publishing), and the IMAGE role are all unchanged.
* Generating via "1-Click Blog Post" with an empty SEO Keywords list reproduces the exact pre-existing article prompt (verified by inspection — see Validation).
* Schema convention unchanged from Phase 1/2: a flat nullable column, not a consolidated `settings jsonb` — see DECISIONS.md 2026-09-13 (5).

### Validation

* TypeScript OK, ESLint OK on every changed file, production build OK. Not tested against a real generation or a real AI suggestion call (no live Supabase/OpenRouter credentials in this environment) — manual validation left to the user (submit with an empty list first to confirm zero regression, then with manually-added keywords, then via the suggestion button).

## Phase 9: Pinterest Creative Diagnostics & Batch Review

### Added

* Compact angle, template, position, Quality Gate and warning indicators on Pinterest Results cards.
* Local filters for `PASS`, `WARN`, `RECOMPOSE`/`FAIL`, angle and template.
* A responsive Batch Review dialog with thumbnails, diversity summaries and direct access to `Change layout`.
* Durable Quality Gate metadata in the existing `image_analysis` JSON text value.

### Preserved

* No database migration, Vision API, marketing score, provider, credit, image-generation, versioning or preview-route behavior change.
* Historical Pins without diagnostics remain visible with explicit unavailable/not-evaluated labels.

## TASK-FIX-035: WordPress Structure Block (Refonte Phase 2)

### Added

* A "Structure" block on the "1-Click Blog Post" generator (Keyword mode only, below Core Settings): an Introductory Hook Brief textarea (500-char cap) with 5 one-click presets (Question, Statistical or Fact, Quotation, Anecdotal or Story, Personal or Emotional), still freely editable after picking one.
* 9 three-state toggles (Non défini / Oui / Non): Conclusion, Tables, H3, Lists, Italics, Quotes, Key Takeaways, FAQ, Bold.
* `wordpress_generations` gains 10 nullable columns (migration 027): `hook_brief` (text) and 9 `boolean` `include_*` columns.

### Changed

* Hook Brief overrides the article's generic opening-angle instruction with the user's specific text (still never restating the H1).
* Tables ("Oui"/"Non") overrides the outline's own topic-driven judgment on whether to include a Comparison Table, in either direction, including banning ad-hoc tables elsewhere in the body when set to "Non".
* H3, Lists, Italics, Quotes, Bold add explicit formatting directives to the article prompt — "Non" is always phrased as a ban naming the literal Markdown syntax, not a soft "not required".
* Key Takeaways and FAQ ("Non") shrink the outline's `keyTakeawaysThemes`/`faqQuestions` arrays to a hard, Zod-enforced 0 length instead of the pre-existing 4-6 — a genuine schema guarantee of absence, not just a prompt request. Both also drop from the article's fixed-structure block list and its "N-block AEO structure" description.
* Every field defaults to "Non défini"/empty and is a no-op in that state.

### Preserved

* Core Settings (TASK-FIX-034), Option 3 (External Source), Option 4 (Selected Pins), TASK-035 (WordPress publishing), and the IMAGE role are all unchanged — the 10 new columns are only ever populated by Option 1.
* Generating via "1-Click Blog Post" with every Structure field left on "Non défini" reproduces the exact pre-existing outline/article prompts (verified by inspection, not a live regeneration — see Validation).
* Schema convention unchanged from Phase 1: flat nullable columns, not a consolidated `settings jsonb` — see DECISIONS.md 2026-09-13 (3).

### Validation

* TypeScript OK, ESLint OK on every changed file, production build OK. Not tested against a real generation (no live Supabase/OpenRouter credentials in this environment) — the brief's request to generate real test articles before wording the "Non" instructions could not be carried out; see DECISIONS.md 2026-09-13 (4). Manual validation left to the user.

## TASK-FIX-034: WordPress Homepage + Core Settings (Refonte Phase 1)

### Added

* A new WordPress home page (`/wordpress`) — a grid of 4 generator cards. Only "1-Click Blog Post" is active (→ `/wordpress/blog-post`); "Bulk Article Generation", "Super Page", and "Rewriter Tool" are disabled placeholders for future phases, styled like the sidebar's disabled Facebook/LinkedIn/Medium entries.
* A "Core Settings" block on the "1-Click Blog Post" generator (Keyword mode only): Article Type, Article Size, Tone of Voice, Point of View, Target Country — all optional, all defaulting to "None".
* `wordpress_generations` gains 5 nullable columns (migration 026): `article_type`, `article_size`, `tone_of_voice`, `point_of_view`, `target_country`.

### Changed

* The pre-existing combined Option 1 (Keyword) + Option 3 (External Source) form moved from `/wordpress` to `/wordpress/blog-post`, unchanged in behavior — see DECISIONS.md 2026-09-13 (2). The `?pinIds=` Option 4 entry point stays at `/wordpress`, checked before the new grid renders.
* Article Type and Article Size now shape the outline's Main Content section count/structure and the article's target word count when chosen; Tone of Voice, Point of View, and Target Country add sentence-level voice/localization instructions to the article prompt, layered on top of the Brand Profile. All five are no-ops when left on "None".
* A few "create an article now" shortcuts (dashboard button, WordPress History empty state, article page back-link and not-found fallback) now point directly at `/wordpress/blog-post` instead of the new hub, preserving their one-click behavior.

### Preserved

* Option 3 (External Source) and Option 4 (Selected Pins) generation, TASK-035 (WordPress publishing), and the IMAGE role are all unchanged — the 5 new columns are only ever populated by Option 1.
* Generating via "1-Click Blog Post" with every Core Settings field left on "None" reproduces the exact pre-existing outline/article prompts (verified by inspection, not a live regeneration — see Validation).
* AI model/provider choice remains role-based only (Rule #11) — not exposed to users in this phase. See TASKS.md "Backlog" note under FASE 4 — WordPress.

### Validation

* TypeScript OK, ESLint OK, production build OK. Not tested against a real generation (no live Supabase/OpenRouter credentials in this environment) — manual validation left to the user.

## Phase 8: Pinterest Live Recomposition Preview

### Added

* A debounced, cancellable live preview whenever template or position changes.
* Visible Quality Gate status and issue explanations for `PASS`, `WARN`, `RECOMPOSE`, and `FAIL`.
* A read-only preview endpoint returning the rendered PNG in memory without Storage or database writes.

### Changed

* `Apply` is enabled only for the current completed `PASS`/`WARN` preview; stale, loading, `RECOMPOSE`, and `FAIL` states are blocked.
* Phase 7 remains the only persistence path and still creates a new version while preserving history and the raw companion.

## Phase 7: Pinterest Manual Recomposition

### Added

* A `Change layout` action and recomposition dialog with Auto/Minimal/Editorial/Split/Magazine and Auto/Top/Bottom preferences.
* A local-only recomposition endpoint that reuses typography, contrast, safe areas, template selection and the Quality Gate, accepting only `PASS` or `WARN`.
* Versioned raw-photo companion files in the existing `generated-images` bucket, with no schema migration.

### Preserved

* Manual recomposition never calls an image provider or consumes generation credits.
* Every accepted result becomes a new active `pin_images` version; prior rows and files remain available.
* Legacy versions without a raw companion fail explicitly instead of layering new text over an already composed image.

## TASK-FIX-033: Strip C2PA Metadata

### Fixed

* Images generated via `gpt-image-1` carried an embedded C2PA content-credentials manifest through to the final uploaded file, along with any EXIF/XMP metadata.

### Changed

* `lib/ai/providers/openai.ts` `generateImage()`: the buffer received from OpenAI (`b64_json` or downloaded from `url`) is now re-encoded through `sharp(...).png().toBuffer()` before being returned. Sharp drops all metadata by default (only kept with an explicit `.withMetadata()` call), so this strips the C2PA manifest and any other embedded metadata.

### Compatibility

* Same PNG output format already used across the pipeline (`lib/pinterest/compositing.ts`, Supabase upload `contentType: 'image/png'`) — no format change. `sharp` was already a project dependency. Scoped to `lib/ai/providers/openai.ts` only — no schema, API, or route-contract change, and no change to `lib/ai/providers/openrouter.ts`, `lib/ai/services/image.ts`, or the generate-images route.

### Validation

* TypeScript OK, ESLint OK, production build OK.

---

## TASK-FIX-032: Board Badge Reflects Live State

### Fixed

* The pin Board badge (Results page grid, `pin-table.tsx`) showed `pins.board` — the AI-generated text frozen at generation time — so deleting or renaming a board left the stale name on screen (confirmed: a deleted board, "Beginner Crochet Tips", still showing on its old pins).

### Added

* `lib/queries/generations.ts` `getGenerationWithPins()`: the pins query now embeds `boards(name)` and returns a new `boardNames: Record<string, string | null>` map, keyed by pin id and resolved live via `board_id` — same sibling-map pattern already used for `imageVersionCounts`/`activeImageModels`.

### Changed

* `components/pinterest/pin-table.tsx`: the Board badge now renders `boardNames[pin.id] ?? 'No board assigned'` instead of `pin.board`. `boardNames` threaded through `EditorialWorkspace` and the Results page (`app/(dashboard)/pinterest/[id]/page.tsx`).

### Compatibility

* `pins.board` (the AI-generated text) and CSV export (`lib/csv/pinterest.ts`) are untouched — CSV keeps exporting the original text unchanged. `findOrCreateBoardIds()` unchanged. No DB migration, route, or schema change — `board_id` (nullable, `ON DELETE SET NULL`) already existed.
* Board Detail page (`components/boards/board-pin-card.tsx`) never rendered a Board badge — every pin there already belongs to the one board named in the page header — so it is unaffected.

### Validation

* TypeScript OK, ESLint OK, production build OK.

---

## TASK-FIX-031: Boards Filters & Pagination

### Fixed

* `/boards` listed every board across all projects on a single unpaginated page with no way to filter — each card already showed its project name but there was no way to filter on it, unlike History (TASK-FIX-002) which already solved the identical problem.

### Added

* `components/boards/board-filters.tsx`: Project select ("All Projects" default) + debounced name search input, mirroring `history-filters.tsx`; updates query params and resets to page 1 on any change.
* `components/boards/board-pagination.tsx`: Previous/Next controls preserving all current query params, hidden when there is only one page — adapted from `history-pagination.tsx`.

### Changed

* `app/(dashboard)/boards/page.tsx`: reads `project`/`search`/`page` search params, applies `project_id` and `name ILIKE '%search%'` filters before `.range()` pagination (20 per page, `{ count: 'exact' }`), same server-side pattern as `app/(dashboard)/history/page.tsx`. An out-of-range page redirects to the last valid page. Empty states split into "No matching results" (filtered, with Clear filters) vs. the original "No boards yet" (truly empty).

### Compatibility

* No DB migration, no new API route — `GET /api/boards` remains NOT IMPLEMENTED. Zero regression on TASK-025: "New Board" and per-card Edit/Delete (`board-actions.tsx`) unchanged.

### Validation

* TypeScript OK, ESLint OK, production build OK. Manually verified by the user: Project filter isolates that project's boards, name search is case-insensitive, pagination no longer dumps all boards on one page.

---

## Phase 6: Pinterest Quality Gate Before Export

### Added

* `PinQualityGate` classifies final Headline renders as `PASS`, `WARN`, `RECOMPOSE`, or `FAIL` from measured fit, contrast, safe areas, local complexity, angle/template compatibility, image/text balance, and batch repetition.
* Local recomposition tries an alternate position and compatible templates against the same generated bitmap; the existing Phase 2 overlay remains the final local contrast reinforcement.
* Eleven offline renderer tests cover all statuses, contrast, overflow, safe areas, repetition, complexity, image/text balance, and recomposition without another AI image call.

### Compatibility

* No migration, Supabase field, Vision API, provider, credit, Storage path, image version, public route, or response-contract change.
* `PASS` and `WARN` remain exportable. `RECOMPOSE` retries locally; `FAIL` or exhausted alternatives stop the Pin before upload through the existing batch failure path.

---

## Phase 5: Pinterest Auto Template Selection + Variation Engine

### Added

* `lib/pinterest/template-selection.ts`: deterministic Headline candidate scoring across angle compatibility, measured font headroom, text density, local contrast, local complexity, overlay need, and batch repetition.
* A quality guardrail limits variation to candidates close to the best raw visual score, so diversity cannot promote an unsuitable or unreadable layout.
* Ordered batch history penalizes repeated templates, repeated angle/template pairs, and exact angle/template/position combinations.
* Nine focused renderer tests cover all five angle mappings, measured text-fit and compatibility fallbacks, 5/10-pin diversity, non-cloned combinations, determinism, metadata compatibility, and renderer position handoff.

### Changed

* Image generation now performs the final Headline selection after the image and CTA exist, reusing Phase 1 text measurement and Phase 2 local contrast/safe-area metrics.
* Provider calls remain concurrent, while only the local selection turn is ordered by Pin creation order so results do not depend on provider latency.
* The selected template is written back to the existing `title_banner_template` column. The structured angle is carried in the existing `image_analysis` JSON text value alongside unchanged reference-style fields.
* `PinBannerTemplate` now reflects all legacy and v2 values already accepted by the database column.

### Validation

* TypeScript OK, ESLint OK, focused Auto Template Selection 9/9, full renderer 53/53, production build OK, and `git diff --check` OK.

### Compatibility

* No migration, Vision API, prompt, provider, credit, storage-path, CTA-selection, or public request/response contract change.
* Older Pins without angle metadata retain their persisted template and the existing renderer behavior.

---

## TASK-FIX-028: Pinterest Strategy Engine

### Added

* Structured `angle` output with five canonical values: `curiosity`, `problem-solution`, `listicle`, `discovery`, and `article-promise`.
* `lib/pinterest/strategy.ts`: batch coverage, title-similarity, paired-variant diversity, source-grounding, and deterministic angle→Headline-template selection.
* Runtime guards require one pin per angle for complete 5-pin batches and two genuinely different variants per angle for complete 10-pin batches.
* Source-grounding rejects invented numbers and unconfirmed free or beginner/easy claims across English, French, Spanish, and German terms.
* Ten focused Strategy Engine tests.

### Changed

* Pinterest prompt `v8` → `v9`: explicit angle field, exact 5/10 distribution, safer non-fabricated examples, structural title diversity, and natural main-keyword distribution across title, description, and keywords.
* Headline template selection is now deterministic from the structured angle. CTA template selection and niche clamping keep their existing behavior.

### Validation

* TypeScript OK, ESLint OK, 10/10 focused Strategy Engine tests, full renderer 44/44, production build OK, and `git diff --check` OK.

### Compatibility

* Angle is consumed during generation and is not persisted. Existing `title_banner_template` stores the mapped template, so no DB migration, renderer, route contract, provider, credits, storage, history, or old-Pin change is required.

---

## TASK-FIX-030: Remove silent Gemini fallback on `AI_IMAGE_MODEL_TEXT`

### Changed

* `lib/ai/services/image.ts`: `resolveImageModel('text-overlay')` no longer falls back to a hardcoded `google/gemini-3.1-flash-image` when `AI_IMAGE_MODEL_TEXT` is unset. It now requires the env var explicitly (trimmed, non-empty) and throws a clear error naming `AI_IMAGE_MODEL_TEXT` otherwise.
* `.env.example`: `AI_IMAGE_MODEL_TEXT` no longer ships an active default value; a commented example is kept for guidance.
* `photo` routing (`AI_IMAGE_PROVIDER`/`AI_IMAGE_MODEL`), OpenRouter/OpenAI providers, Supabase persistence, and the credits flow are unchanged.

### Added

* `tests/renderer/ai-image-model.spec.ts`: `AI_IMAGE_MODEL_TEXT` set → configured model used; unset/empty/whitespace → throws naming the variable; `photo` → behavior unchanged (existing `AI_IMAGE_PROVIDER`/`AI_IMAGE_MODEL` resolution, unaffected by `AI_IMAGE_MODEL_TEXT`).

### Breaking

* Deployments generating `text-overlay` pins must now set `AI_IMAGE_MODEL_TEXT` explicitly — leaving it unset previously produced Gemini silently, now it fails fast at generation time instead.

### Validation

* TypeScript OK, ESLint OK, targeted Playwright renderer tests passed, production build OK, `git diff --check` OK.

---

## TASK-FIX-027: Pinterest Templates v2

### Added

* Four premium visual families: `editorial`, `minimal`, `split`, and `magazine`.
* Separate static SVG assets and measured geometry for each family's Headline and CTA variants (eight assets total).
* Five renderer tests covering the v2 registry, role variants, multilingual text fit, 1024×1536 and 1000×1500 outputs, safe areas, Headline/CTA separation, preserved PNG dimensions, and a deterministic 2×2 visual contact sheet.

### Changed

* The banner registry is role-aware: a template family can now use a large, expressive Headline composition and a smaller CTA treatment without changing the existing `title_banner_template` / `cta_banner_template` storage contract.
* Static templates can use the adaptive `{{TEXT_COLOR}}` token for accessible decorative rules and keylines alongside the existing accent-color fill.
* The existing prompt can choose the four new values through the same validated template enum. Finance remains restricted to sober legacy/v2 families; other niche fallback behavior is unchanged.

### Scope

* Curiosity and Lite are intentionally represented by `minimal`; editorial list-style content is represented by `magazine`. Deterministic angle mapping, a dedicated numeric-token treatment, and Template Auto belong to later strategy work, not this phase.
* No Strategy Engine, semantic vision, network call, route-contract change, database/schema migration, provider, credits, storage, CSV, history, or existing-image rerender change.

### Validation

* TypeScript OK, ESLint OK, renderer 27/27, global Playwright 27 passed / 18 intentionally skipped, production build OK, `git diff --check` OK, and the visual contact sheet reviewed locally.

---

## TASK-FIX-026: Pinterest Local Contrast + Simple Safe Areas

### Added

* `lib/pinterest/local-contrast.ts`: local top/bottom region analysis from the generated image pixels with mean luminance, 10th/90th-percentile local contrast, luminance variance, edge density, and a bounded visual-complexity score.
* Proportional safe areas: 5% horizontal and 4% vertical at both 1024×1536 and 1000×1500.
* Candidate diagnostics for position, bounding box, brightness, local contrast, variance, edge density, visual complexity, light/dark text contrast, optional overlay, safe-area score, text-fit score, and final score.
* Eight deterministic SVG fixtures: `light-top`, `dark-top`, `light-bottom`, `dark-bottom`, `busy-top`, `busy-bottom`, `split-light-dark`, and `split-busy-calm`.
* Twelve Phase 2 renderer tests, bringing the offline renderer suite to 22 tests, plus Phase 1/Phase 2 visual comparisons and an isolated performance benchmark.

### Changed

* Headline placement now evaluates top and bottom, with the bottom candidate reserved above the fixed CTA. The CTA stays in its existing bottom role.
* Text color is selected from the actual effective local background using `#FFFFFF` and `#141414`, targeting at least 4.5:1 for 90% of sampled pixels.
* Both candidate zones are tried without reinforcement first. Only if neither is readable, a local darkening/lightening support layer is tested at bounded opacities from 0.12 to 0.36.
* Top and bottom banner placement now uses proportional safe margins. The `corner-tag` text box was inset to keep its left-aligned text inside the 5% horizontal safe area.

### Fallbacks

* Preferred safe zone without overlay → alternate safe zone without overlay → both zones with the lightest sufficient local overlay → neutral `clean-band` at controlled opacity → `BannerCompositionError`.

### Performance

* Isolated 1000×1500 benchmark on `split-busy-calm`: Phase 1 average 39.9 ms, Phase 2 average 98.4 ms, approximately +58.5 ms / 2.47× for the local renderer. Automated guards require less than 250 ms added overhead and less than 4× on the test host.

### Validation

* TypeScript OK, ESLint OK, renderer 22/22, global Playwright 22 passed / 18 intentionally skipped, production build OK, and `git diff --check` OK.

### Compatibility

* No semantic vision, network call, route-contract change, database/schema migration, provider, credits, storage, CSV, history, or existing-image rerender change. Phase 2 was manually validated 2026-09-12 and approved for release.

---

# [1.33.0] - 2026-09-12

## TASK-FIX-025: Pinterest Rendering Reliability

### Added

* Declarative text bounding boxes and HEADLINE/CTA constraints for all five existing banner shapes.
* Sharp/Pango text measurement and line rasterization using controlled Inter SemiBold/Bold TTF files from `@expo-google-fonts/inter`.
* Word-boundary wrapping, balanced one-to-three-line headlines, measured overflow checks, and explicit clean-band fallback for compact templates.
* Offline renderer coverage with four static fixtures, before/after artifacts, a five-template matrix, supported languages, special characters, and both 1024×1536 and 1000×1500.
* Authenticated Playwright coverage for complete grid, detail, and versions previews on desktop and mobile.

### Changed

* Banner SVG files now own shape geometry only; `text-layout.ts` owns measured typography in the same proportional pixel coordinate system used for compositing.
* CTA typography is secondary and single-line; headline typography remains dominant and may wrap to two or three lines.
* Pinterest and Board previews use `object-contain` and preserve their 2:3 frame without a conflicting max-height crop.
* Text in Images descriptions now explain that Never disables the headline while the existing always-on Save CTA remains.

### Compatibility

* No API, route, database schema, provider, credits, storage, CSV, history, or existing-image rerender change.

### Validation

* Phase 1 validated with TypeScript, ESLint, 10/10 offline renderer tests, the global Playwright suite (10 passed, 18 skipped), a production build, `git diff --check`, and a real manual rendering check.

### Remaining limitation / next phase

* Phase 1 does not inspect local image brightness or visual complexity. Phase 2 adds local contrast analysis and simple proportional safe areas with Sharp, without semantic vision or a schema change.

---

# [1.32.0] - 2026-09-12

## TASK-FIX-024: Multi-template banner compositing (static SVG shapes, AI-chosen, code-executed)

### Added

* `lib/pinterest/banner-templates/*.svg`: 5 static SVG banner shapes — `clean-band`, `ribbon`, `pill`, `torn-paper`, `corner-tag`. Each file owns its own intrinsic geometry (reference width 1024, height via its own `viewBox`, shape/text position) — no procedural shape generation in code, no per-template positioning logic to maintain.
* `pins.title_banner_template` / `pins.cta_banner_template` (migration 025, nullable text, no DB enum/CHECK) — the top title-hook banner and the bottom CTA banner now each independently pick their own shape.
* `lib/ai/niche-visual-conventions.ts`: `allowedBannerTemplates?: BannerTemplate[]` on `NicheVisualConvention` — `torn-paper` excluded by default, `Personal Finance / Budgeting` restricted to `['clean-band', 'corner-tag']`, `Crochet` allows all 5.

### Changed

* `lib/pinterest/compositing.ts`: `compositeBanner()` now loads the matching template file and substitutes `{{TEXT}}`/`{{ACCENT_COLOR}}`/`{{TEXT_COLOR}}`/`{{FONT_SIZE}}` tokens instead of building its own SVG string. Font-size shrink-to-fit (TASK-FIX-023) is unchanged; banner height is now the template's own aspect ratio rather than derived from the rendered text — a deliberate tradeoff to keep geometry entirely inside the static file.
* `lib/prompts/pinterest-pins.ts` (`pinterest-pins-v7` → `v8`): FAST role now also returns `ctaBannerTemplate` (every pin) and `titleBannerTemplate` (text-overlay pins only), with a short description of each shape and guidance to avoid `pill` for longer text.
* `app/api/pinterest/generate/route.ts`: clamps the AI's chosen template(s) against the project niche's `allowedBannerTemplates` before persisting — defense in depth, same principle as the existing `allowTextOverlay` clamp.

### Docs

* `docs/DECISIONS.md` (2026-09-12), `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.md` updated.

---

# [1.31.0] - 2026-09-02

## TASK-FIX-023: Banner height tightened to actual text + top banner near-zero margin

### Fixed

* `lib/pinterest/compositing.ts`: the top banner could overlap the subject (observed: a rabbit plush's ears) because it sat at a fixed margin from the top, and both banners carried disproportionate dead space around their text.
* Banner height now derives from the final rendered font size (`fontSize × 1.1 + 2 × verticalPadding`) instead of a fixed fraction of the image — measured ~27% thinner on a real 1696×2528 pin (227px → ~166px).
* Top banner margin cut from `0.035×height` to `0.008×height` (near-flush with the top edge) — measured 88px → 20px on the same image. Bottom (CTA) margin unchanged, already validated with no overlap.

### Verified

* Real regeneration (same project/keyword as the bug report, 5 text-overlay pins): thinner, near-flush-top banners with zero subject overlap across all 5, though the exact reported pin (a rabbit) wasn't reproduced — image generation has no seed control.

### Docs

* `docs/DECISIONS.md` (2026-09-02 (6)), `docs/TASKS.md` updated.

---

# [1.30.0] - 2026-09-02

## TASK-FIX-022: Fix two root-cause bugs in extractAccentColor()

### Fixed

* `lib/pinterest/color-extraction.ts`: the scoring algorithm could pick a near-black shadow fragment (measured: `rgb(51,28,8)`, saturation 0.744, only 1.0% of sampled pixels) over a far more representative color (a wood-tone bucket at 7.3% population scored lower, 0.360 vs 0.513) — HSL saturation is unstable near black/white, and the score had no population floor to counteract it.
* `MIN_LIGHTNESS` raised 0.08 → 0.15; saturation now dampened by lightness-confidence before scoring (`s × (1 - |l-0.5|×2)`), so a near-black/white bucket can't structurally dominate even if it clears the floor.
* New hard floor `MIN_POPULATION_RATIO = 0.02` — a bucket under 2% of sampled pixels is excluded from scoring entirely, not just down-weighted.
* Sampling switched from `sharp.resize(64,64)` (blurred small saturated objects into a handful of blended pixels) to direct point-sampling on the full-resolution buffer — a 96×96 grid of real, unblurred pixels.

### Verified

* Re-tested on the exact pin that surfaced the bug ("Quick Crochet Secrets"): new winner `rgb(164,127,95)`, a warm wood-tone at 2.6% population, lightness 0.508 — the old near-black fragment's equivalent bucket now scores 0.234, far from winning.

### Docs

* `docs/DECISIONS.md` (2026-09-02 (5)) has the full bucket-by-bucket before/after numbers. `docs/TASKS.md` updated.

---

# [1.29.0] - 2026-09-02

## TASK-FIX-021: Automatic accent-color extraction + deterministic top title banner

### Changed

* `compositeCtaBanner` generalized to `compositeBanner(imageBuffer, text, position, accentColor, textColor)` — one shared function for both the top title hook and the bottom CTA banner.
* The title hook (`overlayText`) is no longer requested from the image model — composited in code, same as the CTA banner (TASK-FIX-019). `lib/ai/prompt-engine/presets.ts`: `NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` removed as dead code (now identical to `NEGATIVE_CONSTRAINTS`). `IMAGE_PROMPT_ID` → `pinterest-image-v5`.
* `app/api/pinterest/generate-images/route.ts`: one accent-color extraction per image, reused for both banners.

### Added

* `lib/pinterest/color-extraction.ts` — `extractAccentColor(imageBuffer)`: quantize-then-score-by-saturation color extraction built directly on `sharp` (already a dependency), no new library. Text color chosen via WCAG 2.0 contrast ratio, never a guess. Falls back to the existing neutral dark style when extraction fails, no color is saturated enough, or contrast would be poor either way.

### Verified

* **Two real end-to-end tests**: 10 pins in pure photo mode — bottom banner 10/10 with a real extracted color every time, always >9:1 contrast. 5 pins with text-overlay forced — 5/5 with both top and bottom banners, same color reused, all legible.

### Docs

* `docs/DECISIONS.md` (2026-09-02 (4)) has the full library-choice reasoning and test numbers. `docs/TASKS.md` updated.

---

## TASK-FIX-020: Guardrail against illegible incidental text on decor props

### Changed

* `lib/prompts/pinterest-pins.ts` (`PROMPT_ID` → `pinterest-pins-v7`): new rule — any prop that customarily carries writing (notebook, book, label, chart, paper) must be described in a state implying no legible text, never a state implying readable content, even without quoting text.
* `lib/ai/niche-visual-conventions.ts`: "Personal Finance / Budgeting" styleGuidance corrected — "notebook" → closed/blank, "printed charts" → abstract/unlabeled, banknotes removed.

### Verified

* Real test (same generation as TASK-FIX-021): 7/10 images with no incidental text at all, 3/10 with minor residual marks — a clear improvement over the pre-fix baseline, not a full elimination.

### Docs

* `docs/DECISIONS.md` (2026-09-02 (3)), `docs/TASKS.md` updated.

---

# [1.28.0] - 2026-09-02

## TASK-FIX-019: Deterministic code-composited "Save the Pin" CTA banner

### Changed

* The "Save the Pin" banner is no longer requested from the image model — it is composited in code with `sharp` after generation, applied to both `photo` and `text-overlay` pins, replacing the always-on in-prompt mechanism from 2026-08-28.
* `lib/ai/prompt-engine/engine.ts`/`presets.ts`: banner instruction removed from the image prompt; negative constraints reverted to ban all unrequested text. `IMAGE_PROMPT_ID` → `pinterest-image-v4`.
* `app/api/pinterest/generate-images/route.ts`: `compositeCtaBanner()` applied to every generated image before Storage upload.

### Added

* `lib/pinterest/compositing.ts` — `compositeCtaBanner(imageBuffer, text)`: SVG banner composited via `sharp`, position/size derived from the image's real dimensions, with automatic font-size shrinking to prevent text overflow.
* `lib/pinterest/cta-messages.ts` — 4 static, human-translated CTA variants per language (en/de/es/fr), rotated across a generation's pins by batch position (`pickCtaMessage()`).
* `sharp` added to direct dependencies (was only a transitive dependency of `next` until now).

### Removed

* `lib/ai/prompt-engine/save-pin-message.ts` (single fixed AI-prompt message) — superseded by `lib/pinterest/cta-messages.ts`.

### Verified

* **Real regeneration, not a synthetic test**: measured baseline was 1/10 banners legible and correct on 10 real `flux.2-pro` pins (7/10 missing, 2/10 corrupted/truncated — see TASK-FIX-018 below). Regenerated the same 10 pins through the real "Regenerate" flow with this fix: **10/10 banners present, legible, and textually correct**, all 4 CTA variants observed rotating across the batch.

### Docs

* `docs/DECISIONS.md` (2026-09-02 (2)), `docs/TASKS.md` (TASK-FIX-019) updated with the full measured before/after.

---

## TASK-FIX-018: Per-image AI model traceability

### Added

* `pin_images.image_model` (migration 024, nullable text) — the exact AI model that generated that specific image, resolved at call time via new `resolveImageModel()` export (`lib/ai/services/image.ts`), not inferred from current env vars after the fact.
* Displayed in `PinDetailDialog` ("Generated with: {model}") and as a compact label on each card in `pin-table.tsx`.

### Changed

* `lib/queries/generations.ts` returns a new `activeImageModels` map, threaded through `EditorialWorkspace` to the pin components.

### Docs

* `docs/DATABASE.md`, `docs/DECISIONS.md`, `docs/TASKS.md` updated.

---

# [1.27.0] - 2026-09-02

## TASK-FIX-017: Pinterest ICPC framework for title/description (pinterest-pins-v5 → v6)

### Changed

* `lib/prompts/pinterest-pins.ts` (`PROMPT_ID` `pinterest-pins-v5` → `pinterest-pins-v6`): title generation now follows 5 named angles (Curiosity, Problem→Solution, Listicle, Discovery, Article Promise) instead of a free-form "compelling" instruction, with a new rule requiring the angle to vary across a generation's pins (each angle used at most twice before repeating). Description generation now follows the Impression → Curiosité → Promesse → Clic framework: enough information to attract interest, never the specific technique/number/answer, ending on an open loop only the click resolves. New anti-leak guardrail rule requires the model to verify, before finalizing, that title+description never together give away the full answer.
* `lib/guide/content.ts` (Generate/Pinterest section): new bullet describing the title/description click framework for end users.

### Scope

* Explicitly untouched: niche `framingMode`/`styleGuidance`, text-overlay field instructions, image_prompt variation rule, and the entire `keywords` field (spec, no-duplicates rule, language rule, JSON schema) — Pinterest-internal keyword/SEO signal is unaffected by this change.
* Character limits unchanged: title 100, description 500.

### Verified

* **Real generation, not a simulation**: authenticated as a real user via a Playwright-driven browser against the running app, submitted the actual Pinterest Generator form — genuine `POST /api/pinterest/generate` → `generateText({ role: 'FAST' })` → real OpenRouter call to real `gpt-5-mini`, real credits/generation/transaction flow.
* One batch of 10 pins (keyword "modern kitchen ideas", generated in German per the test project's default language). Scraped all 10 rendered pins (not a sample) from the results page.
* Result: **10/10 pins with no spoiler** — no description revealed the specific technique/material/number the article promises; every description ended on an open loop. All 5 title angles represented across the batch (distribution imperfect but no repeated formula). Main keyword concept present naturally in all 10 titles. Keywords field: 10-15 relevant, non-duplicated items per pin, language-correct — confirmed unaffected.
* These 10/10 real-test numbers are the baseline to compare against if `pinterest-pins-v7` is ever considered.

### Docs

* `docs/DECISIONS.md` (2026-09-01): context, decision, and scope guardrail documented.
* `docs/TASKS.md`: TASK-FIX-017 added and marked completed, including the full real-test verification detail.
* `lib/guide/content.ts` updated (see Changed above) — this is a user-visible change in generated content quality, same precedent as TASK-FIX-014 (Save the Pin banner).

---

# [1.26.0] - 2026-08-29

## TASK-FIX-016: Dark mode

### Added

* `components/providers/theme-provider.tsx` — thin `'use client'` wrapper around `next-themes`' `ThemeProvider`, mounted in `app/layout.tsx` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`). The CSS variables (`:root`/`.dark` in `app/globals.css`) and the `next-themes` dependency already existed from earlier setup but were never wired together — no new design tokens, no new dependency, purely a connection task.
* `components/layout/user-menu.tsx`: new "Theme" submenu (`DropdownMenuSub`, between Settings and Sign Out) with a `DropdownMenuRadioGroup` — Light / Dark / System, backed by `useTheme()` from `next-themes`.
* `<html suppressHydrationWarning>` — required by `next-themes` because its inline script (auto-injected by `ThemeProvider`) sets the `class` attribute on `<html>` before React hydrates, which would otherwise be flagged as a hydration mismatch. Confirmed present and running pre-hydration by inspecting the rendered HTML of a production build (`next build && next start`): the script reads `localStorage.theme`, falls back to `matchMedia('(prefers-color-scheme: dark)')` for `"system"`, and applies the class synchronously — no flash of unstyled/wrong-theme content.

### Changed

* `app/layout.tsx`: `Toaster` now imported from `@/components/ui/sonner` (the existing wrapper that already called `useTheme()` but was never actually used) instead of directly from `sonner` — toasts now follow the active theme instead of always rendering light.

### Verified

* `npx tsc --noEmit`, `npx eslint .` (touched files), and `npm run build` (production build) all clean.
* Production build's rendered HTML inspected directly (`curl` against `next start`) to confirm the `next-themes` anti-FOUC script is present and wired to the `theme` `localStorage` key.
* Visual toggle (Light/Dark/System) and readability of toasts/dialogs in both themes left to the user to verify interactively, per their request.

### Docs

* `docs/TASKS.md`: TASK-FIX-016 added and marked completed. No `lib/guide/content.ts` change — same precedent as TASK-FIX-012/TASK-FIX-013 (avatar menu, sidebar groups): interface chrome/preference, not a documented product capability.

---

# [1.25.0] - 2026-08-28

## TASK-FIX-015: Lifetime trial usage cap per account

### Added

* `profiles.total_generations_used` (migration 023, default 0) + `increment_trial_usage()` Postgres function — a lightweight lifetime cap per account, distinct from the future Credits System (TASK-011/012, still PLANNED). See `docs/DECISIONS.md` for the cost-math rationale behind the default and how it differs from `credits_balance`.
* `lib/rate-limit.ts`: `checkRateLimit()` takes a new optional `{ enforceTrialLimit: true }` option (opt-in per call site). When set, checks the lifetime cap in addition to the existing hourly window — configurable via `TRIAL_GENERATION_LIMIT` (default 10). Exceeding it returns `403 trial_limit_reached`, distinct from the existing `429 rate_limited`. Same `ADMIN_EMAIL`/`rate_limit_bypass` bypass as the hourly check (TASK-029) applies first. New `getTrialGenerationLimit()` and `rateLimitErrorResponse()` exports.
* Applied to `POST /api/pinterest/generate`, `/api/pinterest/generate-images`, `/api/wordpress/generate`, `/api/wordpress/generate-from-pins`.
* Dashboard: new banner showing "X / Y free generations used" (or a blocked-state message with the admin contact email once reached), hidden for exempt accounts.

---

# [1.24.0] - 2026-08-28

## TASK-FIX-014: "Save the Pin" call-to-action banner on every generated pin image

### Added

* Every generated pin image now includes a small "Save the Pin!" call-to-action banner near the bottom edge, localized to the pin's language (en/de/es/fr) — `lib/ai/prompt-engine/save-pin-message.ts`. Always on, not configurable per generation.
* `lib/ai/prompt-engine/engine.ts` (`buildImagePrompt()`): the banner instruction is appended unconditionally (regardless of `visual_format`), alongside the pre-existing conditional title-hook overlay.
* `lib/ai/prompt-engine/presets.ts`: `NEGATIVE_CONSTRAINTS` and `NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` loosened to explicitly permit this one additional text element (they previously banned it outright). `IMAGE_PROMPT_ID` bumped to `v3`.
* `lib/guide/content.ts` (Generate/Pinterest section) updated.

---

# [1.23.1] - 2026-08-28

## Niche: Crochet

### Added

* `components/projects/project-form.tsx`: "Crochet" added to `NICHE_SUGGESTIONS` (curated autocomplete suggestions for the Project niche field — free text was already accepted regardless).
* `lib/ai/niche-visual-conventions.ts`: matching `NICHE_VISUAL_CONVENTIONS` entry — `framingMode: 'object'`, `allowTextOverlay: true`, close-up craft photography guidance (finished piece, stitch texture, warm lighting) for Pinterest image generation.

---

# [1.23.0] - 2026-08-28

## TASK-FIX-013: Collapsible Pinterest/WordPress sidebar groups

### Added

* `components/ui/collapsible.tsx`: new reusable `Collapsible`/`CollapsibleTrigger`/`CollapsiblePanel` (wraps `@base-ui/react/collapsible`, same wrapper conventions as `dropdown-menu.tsx`) — no equivalent existed before, checked first per the task's instruction.
* `components/layout/sidebar.tsx`: the Pinterest and WordPress sidebar sections are now independently collapsible (not an accordion — opening one never closes the other). Pinterest contains Generate/Boards/History; WordPress contains Generate/History/Categories (reordered from Generate/Categories/History). Research is pulled out of the Pinterest group and rendered as a standalone top-level link — see `docs/DECISIONS.md` (2026-08-28) for why (anticipates a future "SPY Tools" module). Dashboard/Projects, the disabled Platforms items, and Account remain flat, ungrouped.
* Open/closed state persists to `localStorage` (`omniflow:sidebar-groups`, via `useSyncExternalStore`) and is restored on reload; whichever group contains the active route always renders open on load, independent of its stored/persisted state for the other group.

---

# [1.22.1] - 2026-08-28

## TASK-FIX-012: User avatar dropdown menu — Settings link, Credits display, Sign Out

### Changed

* `components/layout/user-menu.tsx`: the avatar's `DropdownMenu` already existed (TASK-003) and was reused as-is. Added a Credits row (email → Credits → Settings → Sign Out), sourced from the same `creditsBalance` prop the Topbar already had — now also passed down into `UserMenu` (`components/layout/topbar.tsx`). Inline comment marks the Credits value as display-only/non-functional until TASK-011 (Credits System) is implemented.
* "Settings" changed from a `disabled` dead item to `router.push('/settings')` (existing "Coming soon" placeholder page, not built out here).
* Sign Out unchanged — already a real `supabase.auth.signOut()` + redirect to `/login`.
* Playwright MCP not connected in this environment; user opted to verify manually rather than use a local Playwright substitute.

### Fixed

* `components/layout/user-menu.tsx`, `components/history/wordpress-usage-badge.tsx`: `DropdownMenuLabel` used without a parent `DropdownMenuGroup` threw `Base UI: MenuGroupContext is missing` at runtime — `Menu.GroupLabel` requires a `Menu.Group` ancestor. Fixed by wrapping each `DropdownMenuLabel` in a `DropdownMenuGroup`; the `wordpress-usage-badge.tsx` instance was an existing latent bug found by inspection, not a separate report.

---

# [1.22.0] - 2026-08-12

## TASK-028 Option 3: External Source → SEO Article (research context only)

### Added

* Reframed before implementation: `docs/TASKS.md` Option 3 changed from "Blog URL → Rewritten/Optimized Article" to "External Source → Original SEO Article" — the source (scraped URL or pasted text) is now explicitly research context only, never text to rewrite/paraphrase closely. See `docs/DECISIONS.md` 2026-08-12 (same anti-copyright/near-duplicate-content rationale as the TASK-013 Image Analysis guardrail).
* `lib/ai/prompts/source-context-summary.ts`: `buildSourceContextSummaryPrompt()` — extracts a structured `{ theme, topics, angles, keyPoints }` research index from raw source content, explicitly instructed to never reproduce the source's sentences, structure, or phrasing.
* `lib/validations/wordpress.ts`: `sourceContextSummarySchema` — structural anti-reproduction guardrail (same philosophy as `imageStyleAnalysisSchema`, TASK-013): every field is a short-phrase array capped at 150 chars each, no free-text excerpt/summary field a copied sentence could land in. Also `generateArticleFromUrlSchema` (mutually-exclusive `sourceUrl` / `pastedContent`, `MAX_PASTED_CONTENT_LENGTH = 12000`).
* `lib/wordpress/generate-article-from-url.ts`: `generateArticleFromUrl()` — scrapes a URL (reuses `scrapeUrl()`, `lib/research/providers/firecrawl.ts`, unchanged) or uses pasted text as-is, both capped at 12,000 chars; generates the source summary (FAST role); feeds it into the outline prompt as `researchNotes` — the exact same `buildWordPressOutlinePrompt`/`buildWordPressArticlePrompt` pipeline as Option 1, unchanged; generates featured + internal images fresh via `generateImage()`, never reusing source images; runs `addExternalLink()`. The source summary is never persisted, recomputed on every generation.
* `app/api/wordpress/generate-from-url/route.ts` (`POST`, 20/hour rate limit): inserts a `wordpress_generations` row (`source_type: "url"`) with a placeholder `keyword` before generation starts, replaced with the AI-derived keyword (scraped title, or the summary's theme for pasted text) on success — keeps the stored record consistent with what was actually targeted.
* Migration 022: `wordpress_generations.source_url` (text, nullable) — set only when the input was a link, null for pasted text. No new `source_type` enum value — `'url'` (already reserved by migration 012) covers both sub-cases.
* `components/ui/checkbox.tsx` — new reusable Checkbox (wraps `@base-ui/react/checkbox`, same pattern as the existing Select/Input wrappers).
* `components/wordpress/article-form.tsx`: new "Source" select (Keyword / External Source) with an "Input Type" sub-select (Link / Paste text) for External Source mode. A required confirmation checkbox ("I confirm I'm using this content as research inspiration for an original article, not to reproduce it") gates the submit button in that mode. Research Notes stays Keyword-mode only.
* `docs/DATABASE.md`, `docs/API.md`, `docs/UI_UX.md`, `docs/TASKS.md`, `lib/guide/content.ts` updated.

### Changed

* `lib/research/providers/firecrawl.ts`: `CONTENT_CHAR_CAP` exported (was module-private) — reused by the new generator for the pasted-text cap, single source of truth.
* `lib/wordpress/generate-article.ts`: `TEXT_ROLE`, `WORDPRESS_IMAGE_CONFIG`, `OUTLINE_MAX_TOKENS`, `ARTICLE_MAX_TOKENS`, `ARTICLE_GENERATION_TIMEOUT_MS`, and `applyOutlineTextLimits()` exported (were module-private) — reused as-is by Option 3 rather than duplicated, since both must stay tuned identically (same prompts, same schemas). The outline/article generation logic itself is duplicated into the new file, not shared — same "reasonable duplication over premature shared abstraction" convention as Option 4 (`generateArticleFromPins`), see `docs/DECISIONS.md` 2026-07-15.

### Not applied by the agent

* Migration 022 — no DDL access, apply manually — applied (verified 2026-10-11) (same constraint as every prior migration in this project).

---

# [1.21.0] - 2026-08-02

## TASK-013: Image Analysis (reference image style extraction)

### Added

* Reference image upload: `components/pinterest/reference-image-upload.tsx` (drag-drop or click, JPG/PNG/WebP, 5MB max) → `POST /api/pinterest/reference-image` (auth required, 30/hour rate limit, uploads to new `reference-images` Supabase Storage bucket under `${user.id}/{uuid}.{ext}`, returns the public URL). Optional field in `components/pinterest/pin-form.tsx`, under Board — preview thumbnail + remove button.
* `lib/validations/vision.ts`: `imageStyleAnalysisSchema` — exactly 4 abstract fields (`colorPalette`, `materials`, `mood`, `lightingStyle`), no free-text `description`/`scene` field. This is a structural anti-copyright guardrail, not just a prompt instruction: a vision response that describes composition/layout has nowhere valid to go, it fails `.safeParse()` before it can reach the Pinterest prompt. See `docs/DECISIONS.md` 2026-08-02 (4).
* `lib/ai/prompts/vision-style-analysis.ts`: `buildVisionStyleAnalysisPrompt()` — explicit instructions to the VISION role to extract only transferable style attributes, never composition, layout, or "a scene to recreate".
* `lib/vision/context.ts`: `buildImageAnalysisContext()` — same shape as `buildAnalysisContext()` (TASK-024): pure `ImageStyleAnalysis | null → string`.
* `lib/prompts/pinterest-pins.ts`: new optional `referenceStyleGuidance` on `PromptContext`, concatenated right next to the niche's `styleGuidanceInstruction` — additive, never a replacement; both can be present on the same generation.
* Orchestration in `app/api/pinterest/generate/route.ts`, at the same spot `analysisContext` (TASK-024) is already built: when `referenceImageUrl` is present, calls `analyzeImage()` (VISION role), validates against `imageStyleAnalysisSchema`, builds `referenceStyleGuidance`, passes it into the prompt. Best-effort — a VISION failure or invalid response is logged and generation continues without it, never blocks the request.
* Traceability via the columns that already existed for this, unused since migration 001: `generations.reference_image_url` (the uploaded URL) and `pins.image_analysis` (the validated JSON, replicated on every pin of the generation).
* Migration 021 (`reference-images` bucket + storage policies, same shape as `generated-images`/`wordpress-images`) — not applied by the agent (no DDL access), apply manually — applied (verified 2026-10-11).

### Fixed (found during verification)

* `google/gemini-2.5-flash` (VISION role default) spends part of its token budget on internal reasoning before emitting visible JSON — `maxTokens: 400` reliably returned an empty response ("OpenRouter returned empty vision response"), reproduced at 600 and 800 too. Fixed at `maxTokens: 1200`, confirmed reliable across multiple real test images (threshold empirically found at ~1000).

### Verified

* `analyzeImage()` exercised end-to-end against two real existing generated-image URLs via a temporary debug route (removed afterward) — both produced valid, schema-passing JSON with plausible, purely abstract attributes (e.g. `{"colorPalette":["warm beige","soft white","light oak","leafy green"],"materials":["matte plaster","natural wood","smooth ceramic","brushed metal"],"mood":"calm, warm, spa-like minimalism","lightingStyle":"soft, diffused natural daylight"}`).
* Upload route tested end-to-end with a real file POST — correctly failed with a clear "Bucket not found" error since migration 021 isn't applied yet in the live DB (expected, confirms the code path is correct; user applies the migration before testing the full flow).
* `tsc --noEmit` and `eslint` clean on all touched/new files.

### Docs

* `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/TASKS.md` updated.

---

# [1.20.0] - 2026-08-02

## TASK-036: Project Detail Page + clickable Project cards + expandable Brand Profile

### Added

* New `app/(dashboard)/projects/[id]/page.tsx` — read-only detail page for a single Project: header (name, niche, default language, Default badge), Brand Profile (truncated via `ExpandableText`, "Edit Project" button to the existing `/projects/[id]/edit` form), WordPress connection status (connected site URL, or a "Connect WordPress" link to Edit when not connected), quick stats (Pinterest generations, WordPress articles — both scoped to this Project only), and Quick Links to `/history?project=[id]`, `/wordpress/history?project=[id]`, and `/wordpress/categories#project-[id]`.
* Follow-up same day: the header's Niche/Default Language were correctly wired from the first version (`project.niche`/`project.default_language`, both in the `select('*')` fetch) but rendered as 12px muted text directly under the `<h1>` — easy to overlook next to the Edit Project button. Verified with DB values + a Playwright screenshot before concluding it was a display issue, not a data one. Upgraded to a `Badge`-based row: niche keeps the same primary-tinted pill style as the Project list cards (`project-card.tsx`), language and "Default" now use the existing `Badge` component (`outline`/`secondary`) already used elsewhere on the same page for the WordPress connection status. Null niche/language still render nothing, never a placeholder.
* Second follow-up same day: the three badges still weren't self-explanatory at a glance. Added an icon to each — `Tag` on the Niche pill, `Globe` inside the Language badge, `Star` (filled, matching the icon already used for "Set as Default" in `project-actions.tsx`) on Default. Default is also visually pulled out of the Niche/Language group — no pill background, a thin vertical divider (`border`-colored, only rendered when Niche or Language is also present) separating it, since it's a project status flag, not a content attribute of the same kind as the other two. Verified with a before/after Playwright screenshot on the real "Blog_Home_Decor_Germany" project, immediately legible with no hover/click needed.
* New `components/ui/expandable-text.tsx` — reusable truncate-at-N-characters (default 200) text with a "Read more"/"Read less" toggle. Used on the new detail page and, in a second collapsed→editable mode, on the Brand Profile field in `project-form.tsx`.
* New `components/projects/project-card.tsx` (`'use client'`, extracted from `app/(dashboard)/projects/page.tsx`) — the whole card is now a `Link` to `/projects/[id]`. The existing "..." actions menu (Edit/Delete) stops the click from bubbling to the card's own link (`preventDefault`/`stopPropagation` on its wrapper), so it still opens without navigating away.
* `components/projects/project-form.tsx`: in edit mode, an existing Brand Profile starts collapsed as read-only `ExpandableText` instead of a full `Textarea` — clicking into it or its "Read more" link switches to the real, fully editable `Textarea` (auto-focused). Create mode, or an edit with no existing Brand Profile, always shows the editable `Textarea` directly — nothing to collapse.
* `components/wordpress/categories-manager.tsx`: each project's section now has `id="project-{projectId}"` so the new detail page's "Manage Categories" link can deep-link and auto-scroll to the right project on `/wordpress/categories`.

### Fixed (caught during verification, not part of the original request)

* `project-card.tsx` initially shipped without `'use client'` — since it's rendered directly by the Server Component `app/(dashboard)/projects/page.tsx`, its `onClick` (the actions-menu-click guard) crashed the whole `/projects` page at runtime ("Event handlers cannot be passed to Client Component props"). Caught by the Playwright verification pass, not by `tsc`/`eslint` (neither flags this — it's a runtime RSC boundary error).

### Verified

* Local Playwright (Playwright MCP not connected in this environment, same substitute used in TASK-FIX-011), authenticated via the established magic-link + `verifyOtp` + session-cookie-injection technique. Confirmed: clicking a Project card navigates to its detail page; clicking its "..." menu opens Edit/Delete without navigating; the detail page's Brand Profile (3,296-char real profile) renders collapsed with "Read more", expands on click; the edit form's Brand Profile renders collapsed (not a `<textarea>`) on load and swaps to a real, focused `<textarea>` after clicking "Read more".
* `tsc --noEmit` and `eslint` clean on all touched files.

### Docs

* `docs/UI_UX.md`: new "Project Detail" section under Projects; noted cards are now links.
* `lib/guide/content.ts`: "Projects & Brand Profile" section updated with the new detail-page point.
* `docs/TASKS.md`: TASK-036 added and marked completed.

---

# [1.19.6] - 2026-08-02

## TASK-FIX-011: Fix Project/Language overlap on the WordPress Generate form

### Fixed

* `components/wordpress/article-form.tsx`: the Project/Language/Category row (`grid grid-cols-3 gap-4`) let the Project `SelectTrigger` overflow its column and visually cover the Language select whenever the project name was long (e.g. "Blog_Home_Decor_Germany") — `SelectTrigger` defaults to `w-fit` (shrink-to-content) unless overridden, and CSS Grid items default to `min-width: auto`, so neither the trigger nor its grid cell was actually constrained to the track's `1fr` share. Fixed with `min-w-0` on each grid cell plus `w-full min-w-0` on the Project/Language triggers (matching the `w-full` convention already used elsewhere, e.g. `wp-category-mapping.tsx`) and `min-w-0` on the truncating `<span>` inside the Project trigger, which as a flex child needed it to actually engage `truncate` instead of stretching its parent.
* `components/wordpress/category-select.tsx` (shared `CategorySelect`, also used by `pins-source-article-form.tsx`): same `min-w-0` hardening applied for a long category name, for parity — not the reported symptom, but the same class of bug.
* Verified visually with a local Playwright install (Playwright MCP isn't connected in this environment) at 1440×900 and 1366×768, selecting "Blog_Home_Decor_Germany" as the Project: before, the Project trigger rendered ~290px wide inside a 170px track, fully covering the Language trigger; after, both measure exactly 170px with clean ellipsis truncation, zero overlap at either resolution (measured via `getBoundingClientRect()` on the trigger elements, not just eyeballed).
* `playwright` added as a devDependency (kept, per request, for future visual verification — not wired into any test script/CI yet).

---

# [1.19.5] - 2026-08-02

## TASK-FIX-010: Scope the WordPress History Category filter to the selected Project

### Fixed

* `/wordpress/history`'s Category filter listed every project's categories mixed together regardless of the Project filter already selected — picking a Project like "Personal Finance" still offered categories from unrelated projects (e.g. "Badezimmer Ideen"). `app/(dashboard)/wordpress/history/page.tsx` now scopes the `wordpress_categories` query to `params.project` when set, falling back to every project's categories only when Project is "All Projects" (unchanged behavior for that case).
* Category filter is disabled (trigger reads "Select a Project") whenever Project is "All Projects" — the simpler of the two options given, since a category id is only unambiguous within its own project.
* `components/wordpress/wordpress-history-filters.tsx`: changing (or clearing) the Project filter now always drops any selected Category in the same URL update, rather than leaving a Category selection that no longer belongs to the newly selected Project's scope.

---

# [1.19.4] - 2026-08-02

## TASK-FIX-009: Remove the 3-internal-image cap on the pins→article flow

### Changed

* `app/api/wordpress/generate-from-pins/route.ts`: `pinsWithImage` no longer `.slice(0, 3)`s — every selected pin with an active image is now reused as an internal image (was hard-capped at 3 regardless of how many pins were selected). The unrelated `keyword` label (a short "Pin A + Pin B + Pin C" display string, capped separately for readability) keeps its own 3-title cap, now under its own `MAX_KEYWORD_PIN_TITLES` constant instead of incidentally sharing the removed image cap's name.
* `lib/ai/prompts/wordpress-from-pins-prompt.ts`: the outline prompt's image-marker instruction listed literal marker names only up to `"IMAGE_3"` — harmless while the route capped at 3, but would have under-instructed the model for any higher count. Now builds the full `"IMAGE_1", "IMAGE_2", ..., "IMAGE_N"` list dynamically from the actual count.
* `lib/ai/prompts/wordpress-article-prompt.ts` (shared by both Option 1 and the pins flow): added one clarifying rule — when there are more image markers than Main Content sections, more than one marker may land in the same section rather than being skipped or forced into an unrelated spot. Dormant for Option 1 (always ≤3 images against 8-10 sections), only reachable from the pins flow with >8-10 images with active pins.
* Option 1 (keyword flow) untouched — still exactly 1 featured + 2-3 freshly-generated internal images, independent schema (`wordpressOutlineSchema`, fixed `.min(2).max(3)`), independent prompt (`wordpress-outline-prompt.ts`).

---

# [1.19.3] - 2026-08-02

## TASK-FIX-008: Remove duplicate H1 on WordPress-published articles

### Fixed

* Articles published to WordPress showed two stacked titles: the post's `title` field (rendered as H1 by the WP theme) and the `# {title}` line the article-writing prompt always puts first in `content` (rendered again inside the post body). `lib/wordpress/export.ts` gains `stripLeadingH1()` plus `exportToMarkdownForWordPress()`/`exportToHtmlForWordPress()`, used by `POST /api/wordpress/[id]/publish`'s post body and by the "Copy Markdown"/"Copy HTML"/"Download .md" buttons (`CopyExportButtons`, shown when a project has no WordPress connection — flagged as the same risk since they're meant to be pasted into WordPress too, per TASKS.md).
* Checked first, per the task's own instruction: `/wordpress/[id]` (OmniFlow's own reading view) does **not** have the same bug. Its page `<h1>` shows `generation.keyword`, not `article.title`; `article.title` is only ever used as the featured image's `alt` text, never rendered as a second heading. The article body's own H1 (from `content`) is the only title shown in that view, so it was left on the raw (non-stripping) `exportToHtml()` — stripping it there would have deleted the only visible title, a regression, not a fix.
* `content` itself is never modified — `wordpress_articles.content` keeps its H1 exactly as generated (useful for a future export destination with no separate title field). Stripping happens only at export/publish time.
* `exportToMarkdown()` (the old raw passthrough) removed — its only caller was the now-replaced `CopyExportButtons` markdown prop, so it had zero remaining callers after this change.

---

# [1.19.2] - 2026-08-02

## TASK-FIX-007: WordPress send status clarity + post-hoc category assignment

### Added

* Migration 020 — `wordpress_articles.scheduled_at` (nullable timestamptz): the WP-side target datetime for a scheduled post, previously never persisted (`published_at` stays null for `scheduled`, by design). Set by `POST /api/wordpress/[id]/publish` on `mode: "schedule"`, cleared on any other mode.
* New `components/wordpress/wp-send-status-badge.tsx` (`WpSendStatusBadge`) — a shared badge computing one of "Not sent to WordPress" (gray), "Sent as Draft" / "Published" / "Scheduled for [date]" (green), "Failed to send" / "Update failed" (red) from `wp_post_id`/`publish_status`/`scheduled_at`. Shown prominently at the top of `/wordpress/[id]` (with a "View on WordPress" link once `published_at` is set) and compact on every `/wordpress/history` row.
* `components/wordpress/publish-control.tsx`: clicking Save as Draft/Publish Now/Schedule when the article already has a `wp_post_id` now opens a confirmation dialog ("This article was already sent on [date] — this will update the existing WordPress post, not create a duplicate") before submitting — informational, not blocking, since `upsertPost()` already updates cleanly rather than duplicating.
* New `PATCH /api/wordpress/[id]` — reassigns `wordpress_articles.category_id` after generation (previously only settable at generation time). Validates the category belongs to the generation's own project (cross-project assignment rejected), ownership-checked per TASK-018's inline pattern. Purely local: if the article already has a `wp_post_id`, the new category is not pushed to WordPress until the next publish/update.
* New `components/wordpress/article-category-editor.tsx` on `/wordpress/[id]` — the same `CategorySelect` used at generation time, editable after the fact, immediate save on change, with a note when the article was already sent that the change won't reach WordPress until the next publish.
* `lib/validations/wordpress-article.ts`: new `updateArticleCategorySchema`.

### Changed

* `components/wordpress/wordpress-history-table.tsx` / `app/(dashboard)/wordpress/history/page.tsx`: the generations query now also selects `wp_post_id`/`publish_status`/`published_at`/`scheduled_at` to feed the compact send-status badge per row.

---

# [1.19.1] - 2026-08-02

## TASK-FIX-006: Import WordPress categories instead of requiring a manual one first

### Fixed

* `/wordpress/categories` never rendered the "Map to WordPress category" section for a project with zero OmniFlow categories — `components/wordpress/categories-manager.tsx` gated `WpCategoryMapping` behind `projectCategories.length > 0`, so a newly connected site with real WordPress categories (confirmed reachable via `fetchCategories()`, HTTP 200) showed nothing, and articles published without a category ended up "Uncategorized" on WordPress. `WpCategoryMapping` now renders whenever a site is connected, regardless of category count, with an explicit "No categories yet — create one manually or import from WordPress" empty state (`components/wordpress/wp-category-mapping.tsx`) instead of disappearing.

### Added

* "Import from WordPress" button on `/wordpress/categories`, next to "New Category", visible whenever the project has a connected site — opens a dialog listing the site's real WordPress categories (checkboxes, all checked by default), and creates a matching OmniFlow category per one kept checked, `wp_category_id` already filled in (no second manual mapping pass).
* New `components/wordpress/wp-import-categories-dialog.tsx` (`WpImportCategoriesDialog`).
* New `POST /api/wordpress/sites/[id]/categories/import` — re-fetches categories from WordPress server-side (never trusts client-supplied names, only the ids), matches by name (case-insensitive) against the project's existing OmniFlow categories: fills in `wp_category_id` only if it was unset (never overwrites an existing mapping), otherwise creates a new category. Ownership-checked per TASK-018's established inline pattern; not rate-limited — a bounded one-shot action, same precedent as the existing `GET .../categories` endpoint.
* `lib/validations/wordpress-category.ts`: new `importWordPressCategoriesSchema` (`categoryIds: number[]`, min 1).

---

# [1.19.0] - 2026-07-28

## TASK-035: WordPress REST API Publishing

### Added

* Direct WordPress publishing via the REST API — one WordPress connection per Project (Application Password, encrypted at rest), with Draft / Publish Now / Schedule on the article page.
* New `wordpress_sites` table (migration 019, TASK-035) — `site_url`, `wp_username`, `encrypted_application_password` (AES-256-GCM via new `lib/wordpress/crypto.ts`, no external dependency).
* New `lib/wordpress/rest-client.ts` — native `fetch`-based WordPress REST API client: `testConnection()`, `fetchCategories()`, `uploadMedia()` (raw binary upload to the media library), `upsertPost()`.
* New API routes: `POST /api/wordpress/sites/test`, `POST /api/wordpress/sites`, `PATCH`/`DELETE /api/wordpress/sites/[id]`, `GET /api/wordpress/sites/[id]/categories`, `POST /api/wordpress/[id]/publish`.
* "WordPress Connection" section added to the existing Project form (`components/projects/project-form.tsx`) — Site URL / WP Username / Application Password, "Test Connection" before save, "Connected to [site]" state with Disconnect/Change.
* Category mapping UI on `/wordpress/categories` — maps each OmniFlow category to a real WordPress category, auto-suggested by name match, editable.
* Publish control on the article page (`/wordpress/[id]`), replacing the export buttons when a WordPress connection is active; export buttons unchanged when there is none.

### Changed

* `wordpress_categories` gains `wp_category_id` (nullable), `wordpress_articles` gains `wp_post_id` / `publish_status` / `published_at` / `publish_error`.
* Rate limiting extended to `wordpress/sites/test` (30/hour) and `wordpress/publish` (15/hour) — the first non-AI endpoints rate-limited, since both make real external requests to a third-party WordPress host with real side effects.

### Docs

* `docs/DECISIONS.md`: 2026-07-28 entry.
* `docs/DATABASE.md`, `docs/API.md`, `docs/TASKS.md`, `lib/guide/content.ts`, `.env.example` updated.

---

# [1.18.1] - 2026-07-27

## Fixed: `middleware.ts` → `proxy.ts` migration (Next.js 16.2.9 deprecation)

### Fixed

* `middleware.ts` file convention is deprecated as of Next.js 16.2.x and renamed to `proxy.ts` (`middleware` export renamed to `proxy`); the build log showed the deprecation warning and `/dashboard`, `/projects` were 404'ing unexpectedly. Migrated via the official codemod (`npx @next/codemod@latest middleware-to-proxy .`) rather than a manual rename.
* Codemod's own `jscodeshift` runner hung indefinitely under this shell (multi-process worker forking); ran `jscodeshift --run-in-band` directly with the same transform to work around it. Result identical to what the wrapper would have produced: `middleware.ts` deleted, `proxy.ts` created, `middleware` function renamed to `proxy`, `config`/`matcher` untouched.
* `lib/supabase/middleware.ts` (`updateSession()` — the actual Supabase cookie-refresh/session logic `proxy.ts` delegates to) was not touched by the codemod and needed no change: it only uses runtime-agnostic `NextRequest`/`NextResponse` cookie APIs, so the `edge` → `nodejs` runtime change between `middleware` and `proxy` does not affect it. No `runtime: 'edge'` was configured anywhere in this project.
* Verified via `next build` (deprecation warning gone, footer now reports `ƒ Proxy (Middleware)`) and via `next start` + unauthenticated `curl` against `/dashboard` and `/projects`: both now return `307` → `/login` instead of a 404 or an unguarded pass-through, confirming the proxy's auth-gating actually executes.

### Docs

* `docs/DECISIONS.md`: 2026-07-27 (3) entry.

---

# [1.18.0] - 2026-07-27

## TASK-034: Niche Visual Conventions + Text Overlay Routing

### Added

* `lib/ai/niche-visual-conventions.ts` — `getNicheVisualConvention(niche)`, a static table of `{ framingMode, allowTextOverlay, styleGuidance }` keyed by the curated niche labels from `components/projects/project-form.tsx`. Covers Home Organization & Decor (migrated from keyword-based classification), Personal Finance / Budgeting, Food & Recipes, Travel. Unrecognized/empty niche returns `null` — caller decides the conservative default.
* `textOverlayMode` (`auto` / `always` / `never`, default `auto`) on `POST /api/pinterest/generate` (`lib/validations/pinterest.ts`). Each generated pin now stores a resolved `visualFormat`/`overlayText` decided by the AI in the same generation call (no separate outline step).
* `pins.visual_format` and `pins.overlay_text` columns (migration 018).
* `components/pinterest/pin-form.tsx`: "Text in Images" selector, shown only when the selected Project's niche allows text overlay.
* `AI_IMAGE_MODEL_TEXT` env var (default `google/gemini-3.1-flash-image`) — `lib/ai/services/image.ts` routes `visualFormat: 'text-overlay'` pins through OpenRouter to this model instead of the IMAGE role's configured provider/model, reusing the existing `OPENROUTER_IMAGE_API_KEY`. gpt-image-1 is not reliable at legible on-image text.
* `NEGATIVE_CONSTRAINTS_TEXT_OVERLAY` preset (`lib/ai/prompt-engine/presets.ts`) — replaces the blanket "no text" constraint for text-overlay pins, which would otherwise contradict the explicit render-this-text instruction `buildImagePrompt()` now adds.

### Changed

* `lib/prompts/pinterest-pins.ts`: `classifyPinComposition` (keyword heuristic) is now a fallback only, used solely when the project's niche has no entry in `niche-visual-conventions.ts` — preserves existing behavior for Home Decor projects created before `projects.niche` existed. `PROMPT_ID`: `pinterest-pins-v4` → `pinterest-pins-v5`.
* Server clamps `textOverlayMode` to `never` whenever the resolved niche convention doesn't allow text overlay, regardless of the submitted value.

### Docs

* `docs/DECISIONS.md`: 2026-07-27 (2) entry.
* `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/UI_UX.md`, `.env.example`, `lib/guide/content.ts` updated.

---

# [1.17.1] - 2026-07-27

## Pinterest `image_prompt` aligned to FLUX.2 official prompting framework

### Fixed

* `lib/prompts/pinterest-pins.ts`: the prompt used to explicitly ban style keywords and quality modifiers from `image_prompt`, contradicting Black Forest Labs' documented FLUX.2 prompting framework (Subject + Action + Style + Context), which treats Style as one of the four required components. Now instructs 2-4 concrete style keywords (photography genre, realism level, quality modifier) appended as the prompt's closing clause, never at the start.
* Same file, `space` composition mode (see 2026-07-26 (2) decision): the opening clause of the prompt could still be led by a specific object/detail from the pin's title rather than the room itself. Now forces the whole room as the grammatical subject of the first clause (e.g. "A modern kitchen featuring..."); title/description details are listed afterward, never as the opening subject.
* `PROMPT_ID`: `pinterest-pins-v3` → `pinterest-pins-v4`.

### Docs

* `docs/DECISIONS.md`: 2026-07-27 entry with FLUX.2 framework rationale.
* `docs/ARCHITECTURE.md`: stale `pinterest-pins-v2` reference corrected to `pinterest-pins-v4`.

---

# [1.17.0] - 2026-07-26

## Projects: Brand Profile truncation fix, Niche field, Default Language

### Fixed

* Brand Profile (`projects.description`) was silently capped at 500 characters by a Zod `.max(500)` and a matching `<Textarea maxLength={500}>` — the DB column itself (`text`) had no limit. Both raised to 10,000.

### Added

* `projects.niche` (nullable text, migration 017) — free text, no DB constraint. New `components/ui/combobox.tsx` (wraps `@base-ui/react/combobox`, no new dependency) offers a curated 20-item suggestion list in the Project form, but any typed value is accepted and stored as-is. Storage only for now — no prompt logic reads it yet.
* `projects.default_language` (nullable text, migration 017) — one of en/de/es/fr. Set via a Select in the Project form; pre-fills (never forces) the Language field on both the Pinterest and WordPress generation forms when that project is selected.

### Docs

* `docs/DATABASE.md`: `projects` table columns updated.
* `docs/TASKS.md`: TASK-033 added and marked completed.

---

# [1.16.0] - 2026-07-26

## WordPress Categories (manual, project-scoped)

### Added

* `wordpress_categories` table (migration 016), scoped by `project_id`, RLS via `user_id = auth.uid()` — same pattern as `boards`.
* `wordpress_articles.category_id` (nullable, `ON DELETE SET NULL`) — deleting a category never deletes its articles.
* `components/wordpress/category-select.tsx`: manual category picker with inline "+ New Category" creation and a Manage dialog (rename/delete) — no AI suggestion anywhere.
* Both generation flows (`article-form.tsx` keyword, `pins-source-article-form.tsx` pins) now have a Category field, optional, defaulting to "Uncategorized".
* `app/api/wordpress/categories/route.ts` and `.../categories/[id]/route.ts`: create/rename/delete, ownership-checked per TASK-018's established inline pattern.
* WordPress History: category badge on each card, and a Category filter alongside Project/Language/Status.
* New `/wordpress/categories` page and sidebar entry (WordPress → Categories) — manage all categories per project, mirroring the existing Pinterest Boards page.

### Docs

* `docs/DATABASE.md`: new `wordpress_categories` section, `category_id` added to `wordpress_articles`.
* `docs/DECISIONS.md`: 2026-07-26 entry — manual-only assignment rationale.
* `docs/TASKS.md`: TASK-032 added and marked completed.
* `docs/UI_UX.md`: Sidebar diagram corrected (WordPress was stale, still listed under "Platforms — disabled"), new "WordPress Categories" section added.

---

# [1.15.5] - 2026-07-20

## Dashboard restructured to reflect Pinterest + WordPress

### Changed

* `app/(dashboard)/dashboard/page.tsx`: "Generate Content" is now a dropdown button (Pinterest Pins / WordPress Article) instead of a single link to `/pinterest`; new `components/dashboard/generate-content-menu.tsx`.
* Quick Actions: "View History" split into separate "Pinterest History" and "WordPress History" cards (grid now 3 cards); "New Project" unchanged.
* Stats: new "Articles Generated" card (`wordpress_articles` count); "Projects" card is now a link to `/projects`.
* Recent Activity now merges Pinterest and WordPress generations, sorted together by date, with a per-row platform icon and type-correct link.

### Docs

* `docs/UI_UX.md`: Dashboard section rewritten for the two-platform structure.
* `docs/TASKS.md`: TASK-031 added and marked completed.

---

# [1.15.4] - 2026-07-19

## Dashboard scroll structure fixed; Pinterest Generator header spacing tightened

### Fixed

* `app/(dashboard)/layout.tsx`: the sidebar and top bar used to scroll away with the page — a wheel event starting outside `<main>` (over the sidebar or top bar) bubbled up and scrolled the whole document. Root cause: viewport scrollability is governed by `<body>`'s own `overflow` value (CSS overflow-propagation rule), not a descendant div's `overflow-hidden`. Verified visually with a Playwright-driven browser before and after (real wheel events, not just programmatic `scrollTop`) at 1440×900, 1366×768, and 768px width.
* `components/layout/scroll-lock.tsx` (new): `<ScrollLock />` client component, mounted in the dashboard layout, locks `overflow: hidden` on `html`/`body` for as long as the dashboard is mounted and restores the previous value on unmount, so `/login` and other routes outside `(dashboard)` keep normal document scroll.
* `components/pinterest/pin-form.tsx`: Pinterest Generator hero (icon + title + description) was tall enough that the full form (Keyword, Board, Project/Language/Pins) didn't reliably fit above the fold on smaller viewports. Tightened top padding, icon size, and margins (~215px → ~140px); form now fits without scrolling at 1440×900 and 1366×768.

### Docs

* `docs/UI_UX.md`: new "Scroll Containment" section under Layout Structure explaining the fixed dashboard shell and why `ScrollLock` is needed.

---

# [1.15.3] - 2026-07-18

## Pin cards: full title/description/keywords/image prompt no longer hidden behind `line-clamp` truncation with no way to view them

### Added

* `components/pinterest/pin-detail-dialog.tsx` — shared, read-only `PinDetailDialog`: full-size image, untruncated title/description, keywords as tags, and the image prompt in a monospace block (scrollable independently via `overscroll-contain`, labeled "Internal use, not exported") with a Copy-to-clipboard button
* `components/boards/board-pin-card.tsx` — client wrapper extracted from the previously inline pin card markup in `app/(dashboard)/boards/[id]/page.tsx`, so the Board Detail page (a Server Component) can open `PinDetailDialog` on click

### Changed

* `components/pinterest/pin-table.tsx`: pin cards are now clickable (`cursor-pointer`, hover state) and open `PinDetailDialog`; the checkbox, image link, Regenerate button, and Versions button all `stopPropagation()` so their own actions still fire instead of opening the dialog
* `app/(dashboard)/boards/[id]/page.tsx`: inline pin card markup replaced by `<BoardPinCard>` — same click-to-detail behavior as the Results page, no duplicated logic
* `PinDetailDialog`'s `DialogContent` gets `max-h-[90vh] overflow-y-auto` — without it, a pin with a long image prompt made the dialog taller than the viewport with no way to scroll to the cut-off content (the dialog is `position: fixed`, so page scroll can't reveal what's clipped)
* `docs/UI_UX.md`: "Pins Table"/"Pin Card View"/"Character Counters" sections (describing inline-editable fields and per-field copy buttons that were never built) replaced with "Pin Grid" and "Pin Detail Dialog", matching the actual read-only, click-to-expand behavior; `lib/guide/content.ts` "Editorial Review" section gets a point about clicking a card for full details

### Verified

* `lib/csv/pinterest.ts` (`generatePinterestCsv`, the only CSV export path, also used by `history-actions.tsx`) never included `image_prompt` — confirmed by reading the full column list: Title, Media URL, Pinterest board, Description, Link, Publish date, Keywords or tags. Nothing to remove.

### Decisions

* No Dialog/Sheet for pin detail existed to reuse — built new, modeled structurally on `ImageVersionsDialog` (controlled `open`/`onClose` state) but read-only, no duplicated card actions
* No ScrollArea component exists in the project (`components/ui/scroll-area.tsx` absent, not in `docs/COMPONENT_STANDARDS.md`) — the scroll fix uses plain Tailwind `overflow-y-auto`, consistent with the only other scrollable text block in the app (`research-form.tsx`)
* `line-clamp-2`/`line-clamp-3` intentionally kept in both grid views — the fix adds a way to see full content, it doesn't remove the density-oriented truncation in list view

---

# [1.15.2] - 2026-07-18

## TASK-028: fix "Article generation failed" on the WordPress article-writing step — per-call OpenRouter timeout instead of one fixed 60s/90s for every call

### Added

* `lib/ai/providers/openrouter.ts` / `lib/ai/services/text.ts`: `generateText()` now accepts an optional `timeoutMs`, threaded through `chatCompletion()` → `chatCompletionOnce()`, overriding the default 60s (90s with web-search plugins) fetch timeout. Omitted, behavior is unchanged for every existing caller (Pinterest generation, outline generation, `addExternalLink()`)
* `lib/wordpress/generate-article.ts`: `ARTICLE_GENERATION_TIMEOUT_MS = 120000`, passed to the full-article `generateText()` call in both `generateWordPressArticle()` (Option 1) and `generateArticleFromPins()` (Option 4) — measured at ~60-90s in practice for the 8000-max-token, 10-block, 1800-2500-word prompt, vs ~15-20s for the much lighter outline call that keeps the shared default
* Step-timing `console.log`s in `generateArticleFromPins()` (outline/article/featured-image duration in ms) — used to pin down the exact step and elapsed time behind the `AbortError` this fix addresses
* `export const maxDuration = 180` on both `/api/wordpress/generate` and `/api/wordpress/generate-from-pins` — Vercel deployment prep, no effect in local dev

### Decisions

* Per-call timeout override, generous timeout for the article-writing step only, rather than raising the shared default for every text call — see DECISIONS.md 2026-07-18
* Vercel Pro plan required for these two routes once deployed (Hobby's 60s hard cap ignores `maxDuration`) — documented in DEPLOYMENT.md
* The growing synchronous AI pipeline (outline → article → images, soon + external link search) approaching the timeout ceiling is logged as technical debt pointing toward an eventual move to Inngest, not fixed now — see TECHNICAL_DEBT.md

---

# [1.15.1] - 2026-07-18

## TASK-028: fix "AI returned an invalid outline format" — title/metaTitle length is now enforced deterministically, not by the model

### Added

* `lib/utils/text-truncate.ts` — `truncateAtWordBoundary()`, cuts a string to a max length at the last complete word (never mid-word, no "..." appended)
* `meta_title` column on `wordpress_articles` (migration 015, nullable) — separate `<title>`/SERP-facing field from the on-page `title` (H1)
* `getMetaTitle()` (`lib/wordpress/export.ts`) — falls back to a truncated `title` for articles generated before migration 015 (`meta_title` is null)
* Article page (`/wordpress/[id]`) now displays the meta title above the meta description

### Changed

* `lib/validations/wordpress.ts`: `wordpressOutlineSchema.title` limit raised `max(70)` → `max(100)` (now just a backstop); new `metaTitle` field, `max(70)`; `slug` gains an explicit `max(100)` it never had
* `lib/wordpress/generate-article.ts`: both `generateWordPressArticle()` (Option 1) and `generateArticleFromPins()` (Option 4) now run `applyOutlineTextLimits()` — truncates `title`, `metaTitle`, `slug`, `metaDescription` on the model's raw outline JSON before Zod validation, so `safeParse` can no longer reject for length overflow, only for genuine structural errors
* `lib/ai/prompts/wordpress-outline-prompt.ts` / `wordpress-from-pins-prompt.ts`: length instructions reworded from a hard "max N characters" to "aim for ~N, the system trims automatically" — the model no longer needs to sacrifice writing quality to hit an exact character count it can't reliably measure across languages

### Decisions

* Separate H1/meta title + deterministic word-boundary truncation instead of a retry-on-overflow loop — see DECISIONS.md 2026-07-18

---

# [1.15.0] - 2026-07-17

## TASK-028 (Option 4): WordPress Article Generator — Selected Pins → Unified Article

### Added

* `source_pin_ids uuid[]` on `wordpress_generations` (migration 014) — provenance for pins-based generations, no FK on array elements (ownership validated in the API route)
* `lib/ai/prompts/wordpress-from-pins-prompt.ts` — `buildWordPressFromPinsPrompt()`, synthesizes one unified article outline from multiple pins' title/description/keywords (not a concatenation); reuses the same fixed 10-block structure as Option 1. A frequency-based heuristic (`deriveThemeKeyword()`) picks a seed phrase across the pins' keywords to anchor `buildSeoGuidelines()`'s single-primary-keyword rule — the actual title/angle synthesis is still the model's own
* `lib/validations/wordpress.ts` — `buildWordpressPinsOutlineSchema(imageCount)`, same shape as Option 1's outline schema except `images` length is pinned to however many internal images are actually available (0-3) instead of a fixed 2-3; `generateArticleFromPinsSchema` for the new route's request body
* `lib/wordpress/generate-article.ts` — `generateArticleFromPins()`: same outline → article two-step pipeline as Option 1, but only the featured image is generated (`generateImage()`, role IMAGE, from a prompt describing the unified theme); internal images are the selected pins' own active `pin_images` URLs, copied as-is into the `{{IMAGE_N}}` markers — no `generateImage()` call or re-upload for those. No `addExternalLink()` call yet (pending the external-link 404 fix, tracked separately)
* `POST /api/wordpress/generate-from-pins` — separate route from Option 1's `/api/wordpress/generate` (pins-based ownership check instead of project-based, no `keyword`/`language` in the request). Validates all selected pins share one `generation_id` (400 if not), derives `project_id` and `language` server-side from the pins, rate-limited same as Option 1 (20/hour)
* `lib/queries/pin-images.ts` — `getActivePinImageUrls()`, batch lookup of each pin's active `pin_images.url`
* `components/pinterest/generate-wordpress-button.tsx` — "Generate WordPress Article" action in `SelectionActionBar` (Pinterest Editorial Workflow), active from 1 pin selected; warns via dialog before navigating when fewer than 3 pins are selected
* `/wordpress?pinIds=...` — pins-source mode on the existing WordPress generator page: pin thumbnails/titles preview, optional Research Notes, Project/Language are not selectable (derived from the pins) — new `components/wordpress/pins-source-article-form.tsx`

### Decisions

* Featured image is always newly generated from the article's unified theme (never a reused pin image); internal images are always reused pin images (never freshly generated) — see DECISIONS.md 2026-07-17
* Labeled "Option 4" rather than reusing "Option 3" (already reserved in TASKS.md for a future Blog URL → rewritten article flow) — see DECISIONS.md 2026-07-17

---

# [1.14.0] - 2026-07-15

## TASK-028 (Option 1): WordPress Article Generator

### Added

* `wordpress_generations` / `wordpress_articles` / `wordpress_article_images` tables (migration 012) + `wordpress-images` storage bucket — independent history from Pinterest's `generations`/`pins`, per the TASK-027-deferral decision (duplicate the generator layer, reuse only what's already generic)
* `lib/ai/prompts/seo-guidelines.ts` — generator-agnostic SEO rules (heading structure, keyword placement, meta description length, paragraph length, active voice, target word count), importable by any future long-form generator
* `lib/ai/prompts/wordpress-outline-prompt.ts` + `wordpress-article-prompt.ts` — two-step generation: an outline (title, slug, meta description, H2 sections, 1 featured + 2-3 internal image prompts) is planned and Zod-validated first, then the full Markdown article is written from that outline and Zod-validated
* `lib/wordpress/generate-article.ts` — orchestrates both AI text calls plus parallel image generation (`generateImage()`, role IMAGE, bounded concurrency via the existing `promisePool`); `{{IMAGE_N}}` markers are resolved into `![alt](url)` before the article is persisted. Text role centralized to `FAST` via a single `TEXT_ROLE` constant — the one place to switch to `SMART` if quality requires it
* `POST /api/wordpress/generate` — mirrors `/api/pinterest/generate`'s auth/ownership/rate-limit pattern (20/hour); reuses `buildBrandProfileContext()` unchanged, no Content Analyzer / Editorial Workflow wiring (out of scope for a bare-keyword flow)
* `lib/wordpress/export.ts` — `exportToMarkdown()` (passthrough, content is already the source of truth) and `exportToHtml()` (via `marked`, new dependency — see DECISIONS.md)
* `/wordpress` (form) and `/wordpress/[id]` (article view, Copy Markdown / Copy HTML / Download .md) — sidebar entry unhidden (`disabled` removed), no other nav restructuring
* `lib/guide/content.ts` — new "WordPress Generator" guide section

### Not implemented (explicitly out of scope for Option 1)

* Options 2 (reference image input) and 3 (rewrite from blog URL) — remain PLANNED
* Direct WordPress REST API publishing — export is copy/download only
* Credits enforcement — same gap as Pinterest generation, blocked on TASK-011

## TASK-029: Rate Limit Bypass Admin Panel

### Added

* `rate_limit_bypass` table (migration 011) + `is_rate_limit_bypassed()` Postgres function — self-referential (no email argument, reads the caller's own JWT), safe to expose to all authenticated users via `RPC`. Table itself has RLS enabled with no policies (deny-all direct access)
* `lib/supabase/admin.ts` `createAdminClient()` — first use of the `service_role` key in this codebase, confined to `app/api/admin/bypass-emails/route.ts`, only ever reached after an `ADMIN_EMAIL` session check
* `lib/rate-limit.ts` `checkRateLimit()` now takes `userEmail` and checks, in order: `ADMIN_EMAIL` env match → `rate_limit_bypass` table membership → the existing per-window counter (TASK-018, unchanged)
* `/admin/bypass` — hidden Server Component page (404 via `notFound()` for non-admins, no sidebar link) to add/remove bypass emails, backed by `GET/POST/DELETE /api/admin/bypass-emails` (each independently re-checks `ADMIN_EMAIL`)

No changes to TASK-018's rate limiting counters, ownership checks, `is_default` fix, JSON try/catch, or UUID validation.

---

# [1.12.0] - 2026-07-14

## TASK-018: Security Hardening

### Added

* Application-level rate limiting on AI-cost-incurring endpoints — new `api_rate_limits` table + `increment_rate_limit()` Postgres function (migration 010), `lib/rate-limit.ts` (`checkRateLimit()`). Limits: `pinterest/generate`, `research`, and `analyze` at 60/hour, `pinterest/generate-images` at 20/hour. Returns `429` (`rate_limited`) when exceeded
* Explicit app-level ownership checks (`user_id === auth.uid()`, `403 forbidden`) on every API route that loads a resource by ID — defense-in-depth alongside existing RLS policies (`projects/[id]`, `boards/[id]`, `generations/[id]`, `research/[id]`, `pinterest/pin-images/[id]` and `pinterest/pin-images`, `pinterest/generate`, `pinterest/schedule`, `boards`, `research`, `analyze`)
* `lib/utils/uuid.ts` (`isValidUuid()`) — URL `[id]` params are now format-validated before hitting the database, returns `400 invalid_id`
* `lib/queries/pin-images.ts` `getPinOwnerUserId()` — resolves ownership through the `pin_images → pins → generations` chain, since `pin_images` has no direct `user_id` column

### Fixed

* `is_default` cross-user bug in `PATCH /api/projects/[id]` — the default-project swap now explicitly scopes both updates to `user_id = auth.uid()` instead of relying solely on RLS
* Malformed JSON request bodies no longer crash with an unhandled 500 — all 9 POST/PATCH routes now return `400 invalid_json`

No changes to existing request/response shapes for valid requests, no changes to business logic — new error paths and one new table only.

---

# [1.11.2] - 2026-07-14

## TASK-FIX-004: Design System Consistency Corrections

### Changed

* Fond de page passé d'un tint violet subtil à un gris neutre — le violet est réservé aux boutons/liens/états actifs uniquement
* Les pages de formulaire (Research, Generate, New/Edit Project, New/Edit Board) ne s'étirent plus sur toute la largeur — largeur plafonnée via la nouvelle prop `narrow` de `PageContainer`
* Discipline "un seul bouton primary par écran" appliquée : les boutons secondaires/de navigation (Boards, Projects, Pinterest, Research, History) passent en style outline
* Boutons de soumission (Research, Generate Pins) désormais alignés à droite et dimensionnés au label plutôt qu'en pleine largeur
* Indicateur de nav actif dans la sidebar : fond plein remplacé par une barre gauche + texte foreground sombre

No database migration, no API contract changes — CSS and component-prop changes only.

---

# [1.11.1] - 2026-07-09

## TASK-FIX-003: Research Reliability & Pinterest URL Removal

### Fixed

* Research failures now show a specific, actionable error message (blocked / timeout / rate-limited / unsupported site / no content) instead of one generic string, persisted and displayed on the failed history row, with a Retry action
* Firecrawl scrape calls now use `onlyMainContent`/`waitFor` for more reliable content extraction

### Removed

* "Pinterest URL" removed as a Research source — Firecrawl does not support scraping pinterest.com at all (confirmed via live testing, not fixable with scrape params). Historical Pinterest research results remain visible; new submissions are rejected server-side.

No database migration — the `source_type` CHECK constraint is unchanged, only the app-level validation and UI selector changed.

---

# [1.11.0] - 2026-07-09

## User Guide

### Added

* New in-app Guide (`/guide`), added to the sidebar's Account group — one page, one card per feature (Projects, Research, Analyze, Generate, Editorial Review, AI Images, Boards, Scheduling, Export, History), with an anchor-link chip row for quick navigation
* Content lives in `lib/guide/content.ts` (`guideSections`) — plain data, no markdown parser or CMS added
* New standing rule in `CLAUDE.md` Documentation Discipline: any user-facing feature must update the Guide at the same time it ships, not as a follow-up task

No API or database changes — static content page only.

---

# [1.10.1] - 2026-07-09

## TASK-FIX-002: History Pagination

### Added

* Server-side pagination on the History page (`app/(dashboard)/history/page.tsx`) — 20 generations per page via Supabase `.range()`, Previous/Next controls, applied after all existing filters
* Changing a filter resets to page 1; navigating to an out-of-range page redirects to the last valid page instead of showing an incorrect empty state

No API or database changes.

---

# [1.10.0] - 2026-07-09

## TASK-026: Navigation Refactor

### Changed

* Sidebar reorganized from function-based groups (Generators / Library / Account) to platform-based groups (Workspace / Pinterest / Platforms / Account), per the structure already specified in ARCHITECTURE.md
* New disabled "Platforms" group (WordPress, Facebook, LinkedIn, Medium) — same pattern as the existing disabled Credits/Settings items, preparing the sidebar for TASK-028 and future generators

No route, API, or database changes — sidebar data structure only (`components/layout/sidebar.tsx`).

---

# [1.9.0] - 2026-07-09

## Visual Redesign: AI Purple + Cyan Rebrand

### Changed

* New color palette — violet/purple primary (`#7C3AED`) + cyan brand accent (`#0891B2`) replacing the single blue accent; new `--brand-accent` token added (`app/globals.css`), scoped to AI/analysis-context highlights only (Content Analyzer panel, Pinterest "using content analysis" indicator), distinct from shadcn's structural `--accent`
* New typography pairing — Space Grotesk (headings) + DM Sans (body), replacing Geist; `--font-heading` is now independent of `--font-sans` (previously aliased) and applied globally via a new `h1..h6` base-layer rule
* Sidebar logo mark updated to a two-tone gradient (primary → brand-accent)
* Page background now carries a subtle violet tint; cards/popovers stay achromatic for legibility in dense forms/tables

### Fixed

* Research history: a failed Pinterest-source research result showed a red "Pinterest URL" badge, reading as a miscolored category tag rather than a status indicator. Source-type badge is now always neutral (`outline` variant); a separate "Failed" badge with an icon appears only when `status === 'failed'`.

No schema or API changes — CSS tokens and four component files only.

---

# [1.8.0] - 2026-07-09

## TASK-024: Content Analyzer

### Added

* New `lib/analyzer/` provider-agnostic normalization layer (`analyzeContent()`, SMART AI role) — same philosophy as `lib/research/` and `lib/ai/`
* New `content_analyses` table (migration 009): structured theme/keywords/audience/tone/category/summary per research result, immutable, one row per `research_result_id`
* New `POST /api/analyze` — idempotent (returns the existing analysis on re-click instead of re-running the AI)
* Research page: visible "Analyze" button + result panel after a successful research call, shown before "Continue to Generate"
* `buildAnalysisContext()` (`lib/analyzer/context.ts`) injects the analysis into the AI system prompt, same pattern as Brand Profile — wired into `POST /api/pinterest/generate` via an optional `analysisId`
* Pinterest Generator form shows a visible indicator when generation is using a carried-over analysis
* Closes the `Research → Analyze → Generate` loop: research content now reaches AI generation, deliberately deferred by TASK-023

Fully backward compatible: `analysisId` is optional everywhere — direct-keyword Pinterest generation without Research/Analyze is unchanged.

---

# [1.7.0] - 2026-07-09

## TASK-023: Content Research & Input Sources

### Added

* New `lib/research/` provider-agnostic layer (`runResearch()`, Firecrawl provider) — same philosophy as `lib/ai/`, swappable without touching route code
* New `research_results` table (migration 008): keyword/website/blog/Pinterest URL research, scoped per project, immutable
* New `/research` page: research form, content preview, per-project research history with delete
* `POST /api/research`, `DELETE /api/research/[id]`
* "Continue to Generate" bridges Research → Pinterest Generator (suggested keyword + source URL via query params); `generations.website_url`/`pinterest_url` (previously unused columns) now populated for provenance
* Sidebar: "Research" added to the Generators group

Deliberately out of scope: scraped content is not yet fed into the AI generation prompt (TASK-024, Content Analyzer, will normalize research before generators consume it). Image Upload input source remains deferred to TASK-013.

## Pinterest Generator: manual board selection

### Added

* Optional `board` field on the Pinterest Generator form (combobox — pick an existing board for the selected project or type a new one). When set, it overrides the AI's per-pin board suggestion for the whole batch; when left blank, behavior is unchanged (AI suggests per pin, auto-linked via `findOrCreateBoardIds`).
* `POST /api/pinterest/generate` accepts an optional `board` field.

Follow-up to TASK-025 (Pinterest Boards Management) — no schema change.

## History: Board filter

### Added

* Board filter on the History page, scoped to the selected Project (changing Project clears the Board filter). Filters generations by matching `pins.board_id` for the chosen board, since a board isn't directly linked to a generation.

Follow-up to TASK-025 (Pinterest Boards Management) — no schema change.

---

# [1.6.0] - 2026-07-08

## TASK-025: Pinterest Boards Management

### Added

* `boards` table (migration 007) — real Pinterest board entities, scoped per project
* `pins.board_id` (nullable FK) — links a pin to its board; existing free-text `pins.board` untouched
* Auto-linking at generation time (`findOrCreateBoardIds()`): AI-suggested board names are matched case-insensitively and turned into persistent boards automatically
* `POST /api/boards`, `PATCH /api/boards/[id]`, `DELETE /api/boards/[id]`
* `/boards`, `/boards/new`, `/boards/[id]`, `/boards/[id]/edit` pages — CRUD, per-board pin history, per-board CSV export
* "Boards" nav item in the sidebar Library group

No changes to History, PinTable, or the CSV builder.

---

# [1.5.0] - 2026-07-08

## TASK-022: Brand Profile & AI Context

### Added

* `lib/brand-profile.ts` — `buildBrandProfileContext()`, a Core Platform helper reusable by any future generator
* `projects.description` now flows into Pinterest generation as brand context (tone, audience, style), injected into the FAST role's system prompt — no schema change, no new API fields

### Changed

* `ProjectForm` — "Description" relabeled "Brand Profile" with a helper line explaining it drives AI generation (copy only)

---

# [1.4.0] - 2026-07-08

## TASK-FIX-001: Pinterest Generation Reliability & Error Visibility

### Fixed

* Reasoning-capable FAST models (e.g. `openai/gpt-5-mini`) burned their entire token budget on hidden reasoning, returning empty content and a generic "Generation failed" error. `generateText()` now caps reasoning effort to `minimal` for the FAST role.
* Intermittent "response wasn't valid JSON" failures at higher pin counts: OpenRouter occasionally returns HTTP 200 with `finish_reason: "error"` (an interrupted upstream stream) after emitting partial content. `chatCompletion()` now detects this and retries automatically (up to 3 attempts) instead of trying to parse truncated content.

### Added

* `generations.error_message` column (migration 006) — persists why a generation failed
* `classifyGenerationError()` in `POST /api/pinterest/generate` — maps known AI Engine errors to specific, actionable messages instead of a generic failure string
* `RegenerateGenerationButton` — shown on the results page when a generation produced 0 pins, resubmits the same parameters

No API contract or schema changes beyond the new nullable column.

---

# [1.3.0] - 2026-07-08

## TASK-AI-001: AI Engine Architecture Refactor

### Added

* `lib/ai/` — provider-agnostic AI Engine. Business code now only calls `generateText()`, `analyzeImage()`, `generateImage()` (`lib/ai/engine.ts`)
* Four AI roles (FAST, SMART, VISION, IMAGE) with independent provider/model configuration via `lib/ai/config.ts` and new env vars (`AI_FAST_PROVIDER`/`MODEL`, `AI_SMART_PROVIDER`/`MODEL`, `AI_VISION_PROVIDER`/`MODEL`, `AI_IMAGE_PROVIDER`/`MODEL`)
* `lib/ai/providers/openrouter.ts` — `chatCompletion()` (moved from `lib/openrouter/client.ts`) and new `visionCompletion()` (implemented, not yet wired into any route — ready for TASK-013)
* `lib/ai/providers/openai.ts` — `generateImage()` moved from `lib/openai/image-client.ts`
* `lib/ai/prompt-engine/` — dedicated Prompt Engine that turns the Pinterest Package into the IMAGE prompt (`engine.ts`, `presets.ts`, `templates/photography-styles.ts`), moved from `lib/prompts/image-generator.ts` with byte-identical prompt text
* Reserved (unused) `FAL_API_KEY` / `HIGHFIELD_API_KEY` env vars for future image providers

### Changed

* `POST /api/pinterest/generate` — uses `generateText({role: 'FAST', ...})` instead of calling OpenRouter directly
* `POST /api/pinterest/generate-images` — uses `generateImage()` and `buildImagePrompt()` from the AI Engine instead of calling OpenAI directly
* `lib/prompts/image-generator.ts` — trimmed to `IMAGE_CONFIG` only (batch size, concurrency, output size)

### Removed

* `lib/openrouter/client.ts`, `lib/openai/image-client.ts` — logic moved into `lib/ai/providers/`

No API contract, database schema, prompt content, or product behavior changed.

---

# [1.2.0] - 2026-06-26

## TASK-021: Image Versioning & Regeneration

### Added

* `pin_images` table with versioning support (migration 005)
* Partial unique index: one active image per pin enforced at database level
* GET /api/pinterest/pin-images — list all versions for a pin
* PATCH /api/pinterest/pin-images/[id] — set active image version
* DELETE /api/pinterest/pin-images/[id] — delete a version with safety checks
* ImageVersionsDialog — thumbnail grid for comparing and managing image versions
* Lightbox preview in ImageVersionsDialog — click any thumbnail to view full-size with dark overlay
* Per-pin Regenerate button (hover overlay on image area)
* Per-pin Versions button showing version count (visible when count > 1)
* PinImage and PinImageInsert types in types/database.ts
* lib/queries/pin-images.ts — shared query for fetching pin image versions
* Variation directive in image prompt for version > 1 — regenerated images vary camera angle, composition, lighting, styling, props, and perspective

### Changed

* POST /api/pinterest/generate-images — creates versioned pin_images records instead of overwriting; supports selective regeneration when pinIds provided
* buildImagePrompt() accepts optional version parameter; version > 1 injects explicit variation instructions for meaningfully different results
* Storage path changed from `{user_id}/{pin_id}.png` to `{user_id}/{pin_id}/{version}.png`
* ImageVersionsDialog — active version uses primary badge with checkmark, "Use this" is a primary button, delete action de-emphasized as icon-only ghost button
* GenerateImagesButton — shows "Regenerate (N)" when all selected pins already have images
* PinTable — accepts generationId and imageVersionCounts props for regeneration and version display
* EditorialWorkspace — passes imageVersionCounts to PinTable, computes allPinsHaveImages for button label
* getGenerationWithPins — returns imageVersionCounts alongside generation and pins
* ScheduleDialog — accepts optional selectedPinIds for selective scheduling; button shows "Schedule (N)" when selection active
* PATCH /api/pinterest/schedule — accepts optional pinIds array for selective scheduling and clearing
* EditorialWorkspace — SelectionActionBar now includes Schedule between Regenerate and Export
* DATABASE.md — documented pin_images table, updated storage path pattern
* API.md — documented new pin-images endpoints, updated generate-images documentation

---

# [1.1.0] - 2026-06-26

## TASK-020: Editorial Workflow

### Added

* EditorialSelectionProvider — reusable React Context for item selection state (components/editorial/selection-provider.tsx)
* SelectionToolbar — Select All / Select None / Invert buttons with real-time counter (components/editorial/selection-toolbar.tsx)
* SelectionActionBar — contextual action bar visible only when items are selected (components/editorial/selection-action-bar.tsx)
* EditorialWorkspace — wrapper composing provider + toolbar + action bar + pin grid (components/editorial/editorial-workspace.tsx)
* Per-pin selection checkbox in PinTable with hover-reveal and selected state styling
* Selective image generation: POST /api/pinterest/generate-images now accepts optional pinIds array

### Changed

* PinTable converted to client component with selection context integration
* ExportCsvButton accepts optional selectedPinIds — exports only selected pins when selection exists
* GenerateImagesButton accepts optional selectedPinIds — generates images only for selected pins when selection exists
* Results page refactored to use EditorialWorkspace wrapper — header remains server-rendered, editorial area is client-interactive

---

# [1.0.10] - 2026-06-26

## Documentation: Final Vision Alignment

### Changed

* PROJECT.md: OmniFlow presented as a multi-platform AI content platform; Pinterest identified as first module; WordPress acknowledged as next planned module
* PROJECT.md: problem statement broadened from Pinterest-only to multi-platform content creation
* PROJECT.md: success criteria generalized to platform-agnostic language with Pinterest as first validated module
* PROJECT.md: removed "WordPress Publishing" and "SEO Article Generation" from out-of-scope (now in roadmap)
* PROJECT.md: added Platform Roadmap section referencing TASKS.md
* UI_UX.md: overview rewritten from "Pinterest-First SaaS" to multi-platform content workspace
* UI_UX.md: primary goal broadened to platform-agnostic content generation
* UI_UX.md: future screens split into "Planned (in roadmap)" and "Not MVP" categories
* RULES.md: Rule #25 updated — removed WordPress and SEO Articles from prohibited list; added note about roadmap-gated implementation
* DECISIONS.md: "Pinterest First MVP" decision updated — WordPress and SEO Articles reclassified from "excluded" to "not in MVP, now in roadmap"
* DECISIONS.md: added "Platform Vision Evolution" decision (2026-06-26)

---

# [1.0.9] - 2026-06-26

## Documentation: Architecture Alignment

### Changed

* ARCHITECTURE.md updated to reflect the new long-term product vision
* Product vision: OmniFlow presented as an AI content platform, not a Pinterest generator
* High-level architecture: documented the full pipeline (Research → Analyze → Generate → Review → Images → Schedule → Export) with implemented vs planned status
* Module architecture: added platform-based module diagram (Core, Pinterest, WordPress, Facebook, LinkedIn, Medium)
* Pinterest module: separated current state from roadmap evolution
* Multi-generator strategy: documented Pinterest as validation module, WordPress as first reuse
* Navigation: documented planned platform-based sidebar structure
* Scalability target: added "Múltiples plataformas de contenido"
* Out of scope: removed "SEO Articles" (now covered by TASK-028 WordPress Generator)

### Added

* Product Vision section
* High-Level Architecture pipeline with implementation status
* Module Architecture diagram
* Brand Profile section (planned — TASK-022)
* Research Layer section (planned — TASK-023)
* Content Analyzer section (planned — TASK-024)
* Editorial Workflow section (planned — TASK-020)
* Pinterest Module section with current state and roadmap
* Multi-Generator Strategy section
* Navigation section (planned — TASK-026)
* Future Evolution section with phased progression

---

# [1.0.8] - 2026-06-26

## Documentation: Technical Debt Separation

### Added

* docs/TECHNICAL_DEBT.md — dedicated document for infrastructure improvements and internal refactoring
* TASKS.md: technical debt reference section pointing to TECHNICAL_DEBT.md
* ARCHITECTURE.md: technical debt reference section pointing to TECHNICAL_DEBT.md

### Changed

* ARCHITECTURE.md: updated folder structure — removed deleted files (openrouter/image-client.ts, action-bar, metric-card, relative-date), added new utils (format-date.ts, status.ts)

---

# [1.0.7] - 2026-06-26

## TASK-019: Frontend Production Readiness

### Added

* loading.tsx for dashboard (uses DashboardSkeleton), history (uses TableSkeleton), projects, pinterest, and results pages
* error.tsx boundary for dashboard route group with retry button
* lib/utils/format-date.ts — shared timeAgo() utility
* lib/utils/status.ts — shared statusToVariant() utility
* aria-label on icon-only DropdownMenuTriggers: history-actions, project-actions, user-menu
* aria-label on back navigation link in results page
* next.config.ts: remotePatterns for Supabase Storage (*.supabase.co/storage/**)
* Image sizes attribute on PinTable for responsive image optimization

### Removed

* LogoutButton component (dead code — replaced by UserMenu in TASK-016)
* lib/openrouter/image-client.ts (dead code — replaced by lib/openai/image-client.ts in TASK-014)
* MetricCard component (unused — dashboard uses inline metric grid)
* ActionBar component (unused — trivial flex wrapper)
* RelativeDate component (unused — timeAgo() utility covers the use case without requiring a client component)
* unoptimized flag from PinTable Image component (no longer needed with remotePatterns)

### Changed

* Eliminated 4 duplicate timeAgo() implementations (dashboard, history-table, results, projects)
* Eliminated 2 duplicate statusToVariant() implementations (dashboard, history-table)

---

# [1.0.6] - 2026-06-26

## TASK-017A: Roadmap Reorganization

### Changed

* Roadmap reorganizado según la nueva visión estratégica del producto
* Product Vision added: Research → Analyze → Generate → Review → Images → Schedule → Export
* Pinterest established as first module implementing the complete flow; WordPress reuses the architecture
* Roadmap organized in 4 phases after Security Hardening and Visual Refinement
* FASE 1 — Pinterest Professional Workflow: TASK-020 Editorial Workflow, TASK-021 Image Versioning & Regeneration, TASK-022 Brand Profile & AI Context
* FASE 2 — Intelligent Content Research: TASK-023 Content Research & Input Sources, TASK-024 Content Analyzer, TASK-025 Pinterest Boards Management
* FASE 3 — Platform Architecture: TASK-026 Navigation Refactor, TASK-027 Multi-Generator Architecture
* FASE 4 — WordPress: TASK-028 WordPress Generator
* TASK-011 Credits and TASK-012 Stripe repositioned after platform phases
* TASK-013 Image Analysis remains DEFERRED
* Removed "SEO Articles" from OUT OF MVP (now covered by TASK-028)

---

# [1.0.5] - 2026-06-26

## TASK-IMG-001: Base Image Generation Prompt Enhancement

### Changed

* Image prompt system upgraded from pinterest-image-v1 to pinterest-image-v2
* LLM instructions now require hyper-specific scene descriptions: concrete subjects, materials, textures, named colors, camera angles, 3-5 supporting details per scene — replaces vague "detailed prompt for vertical image"
* Image prompts are now always generated in English regardless of content language for optimal gpt-image-1 results
* System prompt upgraded: LLM now acts as "visual director" in addition to SEO content creator

### Added

* buildImagePrompt() function in lib/prompts/image-generator.ts — wraps LLM-generated scene descriptions with professional photography directives before sending to gpt-image-1
* inferPhotographyStyle() — niche-aware photography style mapping based on board name (18 categories + generic fallback)
* Photography directives: DSLR full-frame, shallow depth of field, bokeh, natural diffused lighting, rule of thirds, vertical 2:3 filling entire frame
* Quality directives: ultra high resolution, visible textures, rich natural colors, aspirational mood
* Strict negative constraints: no text, typography, watermarks, logos, overlays, frames, borders, collages, or graphic elements
* Niche categories: food, interior, travel, fashion, garden, beauty, fitness, DIY, family, business, wedding, pet, art, education, tech, holiday, organization

---

# [1.0.4] - 2026-06-25

## TASK-017: Documentation Consolidation

### Fixed

* TASKS.md: removed completed tasks from NEXT TASKS section, fixed structure
* TASKS.md: TASK-014 goal corrected from "OpenRouter" to "OpenAI (gpt-image-1)"
* TASKS.md: TASK-001 corrected from "Next.js 15" to "Next.js 16"
* TASKS.md: TASK-014 completed entry corrected from OpenRouter to OpenAI reference
* ARCHITECTURE.md: removed "React Query" from Technical Rules (not installed)
* ARCHITECTURE.md: removed Inngest and Credits Validation from generation flow (not implemented)
* ARCHITECTURE.md: added missing layout components (mobile-nav, user-menu) and skeletons folder
* ARCHITECTURE.md: added sheet and custom UI components to component list
* DATABASE.md: pins.image_prompt description corrected from "FAL / Ideogram" to "image generation"
* DATABASE.md: pins.media_url description corrected from "Future" to "Generated image URL"
* DATABASE.md: generated-images bucket corrected from "Reserved for future" to "Active"
* API.md: marked non-implemented endpoints (GET /api/projects, GET /api/pinterest/generations, POST /api/pinterest/export-csv, credits, stripe) as deferred or not implemented
* RULES.md: Rule #11 corrected — OpenRouter for text/vision only, image generation exception documented
* RULES.md: Rule #9 and #13 corrected — replaced FAL references with OpenAI
* RULES.md: Rule #15 updated — Inngest deferred, MVP uses synchronous generation
* DECISIONS.md: fixed malformed "OpenRouter As Unified AI Gateway" entry
* PROJECT.md: Storage section updated to reflect implemented state
* PROJECT.md: Input Methods now distinguish Implemented / Planned / Deferred status

### Changed

* Roadmap reordered: Security → Visual Refinement → Multi-Generator Architecture → WordPress → Credits → Stripe
* TASK-018 (Security Hardening) defined as next priority
* TASK-019 (Visual Refinement) defined
* TASK-020 (Multi-Generator Architecture) defined
* TASK-021 (WordPress Generator) defined
* TASK-011/012 moved later in roadmap (Credits and Stripe after platform expansion)
* MVP Release Checklist updated with current completion status

---

# [1.0.3] - 2026-06-25

## Blueprint Implementation — Visual Refinement

### Changed

* Dashboard: reordered to Control Center layout — primary CTA "Generate Content" in header, Quick Actions promoted above metrics with hero prominence, Pinterest Generator card uses primary tint and Zap icon, metrics reduced to compact text-lg
* Sidebar: navigation restructured for multi-platform scalability — "Content" group split into "Generators" (Pinterest, future platforms) and "Library" (History), brand tagline "AI CONTENT OS" added below logo mark
* Pinterest Generator: elevated to AI Workspace — larger hero icon (h-14 w-14), text-2xl title, taller keyword input (h-12), taller generate button (h-12), increased vertical padding (pt-8 sm:pt-16), wider spacing between hero and form (mb-10)
* Results page: refined header — larger back button (h-7 w-7), dot separators use border color, actions bar with left padding aligned to content, pin count label above grid
* Pin cards: redesigned for AI-generated content feel — image placeholder with Sparkles + "AI Generated" label when no image exists, numbered index as circular badge, increased image max-h to 56 (224px), hover shadow-sm + subtle image scale, gap-4 between cards, 13px title size

---

# [1.0.2] - 2026-06-25

## Frontend Architecture Formalization

### Added

* Adopted DESIGN_SYSTEM.md as official visual identity reference
* Adopted UI_PRINCIPLES.md as official UX principles reference
* Adopted COMPONENT_STANDARDS.md as official component implementation reference
* PROJECT.md: added Frontend Standards section referencing the three documents
* ARCHITECTURE.md: added Frontend Architecture section with four-level hierarchy (Design System → UI Principles → Component Standards → Feature Components)
* RULES.md: added Rules #26–#31 for frontend development (standards required, reuse before create, visual consistency, server components default, no visual libraries without justification, component standards compliance)
* RULES.md: Golden Rule updated to include DESIGN_SYSTEM.md, UI_PRINCIPLES.md, COMPONENT_STANDARDS.md

---

# [1.0.1] - 2026-06-25

## TASK-016B: Premium Visual Redesign

### Changed

* Design tokens: deeper indigo accent (oklch hue 260), softer shadows, reduced border opacity (border/60), warmer backgrounds
* Sidebar: Linear-inspired — branded logo mark, 11px section labels, 13px nav items, 15px icons, primary tint on active state, w-56
* Topbar: minimal — plain text credits, avatar initials with primary/10 tint, removed Badge for credits
* Dashboard: complete home redesign — time-based greeting, 4-stat grid, 3 quick action cards with hover arrows, activity timeline with inline metadata
* Projects: card grid (sm:2 lg:3) replacing table — folder icon, description preview, generation count, relative dates, "Default" as inline text
* Pinterest Generator: hero-style layout — centered icon + heading + description above form, 3-column settings row, h-11 keyword input, removed Card wrapper
* Results: streamlined header — back arrow + keyword as h1, inline metadata row, removed Card summary, pin cards with visual prominence
* PinTable: cards grid (sm:2 lg:3) replacing table — large image thumbnails (aspect 2:3), board as inline pill, #index in corner, line-clamp-3 descriptions
* History: card-based timeline replacing table — status dots, inline metadata, hover-reveal actions, rounded-xl cards
* History filters: compact h-9 controls, search with subtle placeholder, tighter select widths
* Empty states: larger padding (py-20), rounded-2xl icon containers (h-12 w-12), relaxed line-height descriptions, max-w-xs text
* Auth pages: removed Card wrapper, branded logo mark, "Welcome back" / "Create your account" copy, h-10 inputs, error in tinted background
* UserMenu: simplified to plain trigger (no Button wrapper), h-7 w-7 avatar
* PageContainer: max-w-5xl centered, space-y-8 for more breathing room, py-6/py-8 padding
* PageHeader: 13px description, 0.5 spacing between title and description

---

# [1.0.0] - 2026-06-25

## TASK-016: UI/UX Design System & Professional Redesign

### Added

* Design System: brand blue accent (oklch hue 250), success/warning semantic tokens, 4-level shadow scale
* StatusDot component: colored indicator for generation status (success/warning/error/processing)
* MetricCard component: dashboard metric with icon, value, and subtitle
* PageContainer component: standardized page wrapper with responsive padding
* ActionBar component: consistent button bar for page-level actions
* RelativeDate component: "2h ago" / "3d ago" from timestamps
* MobileNav component: slide-in drawer via Sheet for mobile sidebar
* UserMenu component: dropdown with avatar initials, email, settings link, sign out
* DashboardSkeleton and TableSkeleton loading placeholders
* Badge variants: success (green) and warning (amber)
* Dashboard: real metrics from database + recent activity with clickable rows
* Credits badge in topbar showing current balance

### Changed

* Sidebar: platform-agnostic navigation groups (Workspace/Content/Account), active state with left border accent, reduced width to w-60
* Topbar: hamburger menu for mobile, user dropdown replaces plain email+logout, height reduced to h-12
* Dashboard: replaced static hardcoded cards with real Supabase queries (generations count, pins count, credits)
* Projects page: added description column, relative dates, improved table headers
* Pinterest Generator: centered card layout, side-by-side language/pins selects, Sparkles icon on button
* Results screen: metadata summary card with icons, ActionBar for actions, semantic status badges
* History table: status dots instead of text badges, relative dates, responsive column hiding, project name as pill badge
* History filters: responsive stacked layout on mobile
* PinTable: rounded-lg borders, uppercase tracking headers, improved text density
* Empty states: icon prop support, increased padding, contextual messages per screen
* Auth pages: consistent card sizing (max-w-sm), font-semibold titles, 1.5 label spacing
* All page-level action buttons: size="sm" with 3.5px icons for visual consistency
* Color system: replaced grayscale-only palette with cool-toned blues (oklch), added --success and --warning tokens
* Border radius: reduced base from 0.625rem to 0.5rem (8px)
* Body: added antialiased rendering
* Layout: h-screen with overflow-hidden shell, overflow-y-auto on main content
* Toast: limited to 3 visible, text-sm class applied

### Removed

* LogoutButton standalone component (replaced by UserMenu dropdown)

---

# [0.9.1] - 2026-06-24

## TASK-015 Enhancement: Spread by Hours scheduling mode

### Added

* Scheduling Mode selector: "Spread by Days" or "Spread by Hours"
* Hour interval options: 30 minutes, 1 hour, 2 hours, 4 hours
* calculateHourSchedule() for intraday pin distribution
* Zod discriminated union schema for days vs hours modes

### Changed

* Schedule dialog now shows mode selector before frequency/interval
* API route handles both modes via discriminated union validation
* Renamed internal types: Frequency → DayFrequency, added HourInterval

---

# [0.9.0] - 2026-06-24

## TASK-015: Content Scheduling & Pinterest CSV Compliance

### Added

* PATCH /api/pinterest/schedule — apply auto-schedule or clear all dates
* ScheduleDialog component: date picker, time picker, frequency selector, real-time preview
* Frequency options: Daily, Every 2 Days, Every 3 Days, Weekly, Every Weekday (Mon-Fri)
* Schedule preview shows first 5 pins + "N more" count
* Clear Schedule action to remove all publish dates
* formatPinterestPublishDate() in lib/csv/pinterest.ts — ISO 8601 format (YYYY-MM-DDTHH:mm:ss)
* Zod validation for schedule input with past-date rejection
* calculateScheduleDates() with weekday-aware scheduling

### Changed

* PinTable shows "Publish Date" column conditionally when any pin has a date
* CSV export now formats publish_date in ISO 8601 (was raw timestamp)
* Results page includes "Schedule Pins" button when generation is completed

---

# [0.8.1] - 2026-06-24

## TASK-014 Fix: Switch image generation from OpenRouter to OpenAI

### Fixed

* OpenRouter does not have /api/v1/images/generations endpoint (returned 404)
* Replaced OpenRouter image client with OpenAI direct API (api.openai.com/v1/images/generations)

### Added

* lib/openai/image-client.ts — OpenAI Images API client with 120s timeout
* OPENAI_API_KEY and OPENAI_IMAGE_MODEL environment variables

### Changed

* API route now imports from lib/openai/image-client instead of lib/openrouter/image-client
* Model defaults to gpt-image-1 via OPENAI_IMAGE_MODEL env var
* .env.example updated with OpenAI variables (replacing OPENROUTER_IMAGE_MODEL)

---

# [0.8.0] - 2026-06-24

## TASK-014: AI Image Generation

### Added

* OpenAI image client (lib/openai/image-client.ts) — generates images via gpt-image-1 with 120s timeout
* POST /api/pinterest/generate-images — batch image generation for all pins in a generation
* Promise pool utility (lib/utils/promise-pool.ts) — concurrency-limited parallel processing
* Image prompt config (lib/prompts/image-generator.ts) — pinterest-image-v1, 1024x1536 vertical
* GenerateImagesButton component — state-aware (none/processing/completed/partial/failed) with retry support
* PinTable now shows image thumbnails when media_url exists (using next/image with unoptimized for external URLs)
* Migration 004: image_status column on generations + Supabase Storage bucket generated-images + storage policies
* .env.example updated with OPENROUTER_IMAGE_MODEL

### Changed

* Results page includes Generate Images button when generation is completed
* DATABASE.md updated with image_status column
* types/database.ts updated with ImageStatus type

---

# [0.7.2] - 2026-06-24

## TASK-010B: Prompt Architecture & Partial Completion

### Added

* lib/prompts/pinterest-pins.ts — extracted prompt with ID `pinterest-pins-v1`
* lib/prompts/index.ts — prompt barrel export
* Partial completion support: generations with fewer pins than requested are marked `completed`, not `failed`
* Warning logged when pinsGenerated < pinsRequested
* API response now includes `pinsGenerated` count

### Changed

* API route refactored to use lib/prompts instead of inline buildPrompt()
* Results page shows "Generated X of Y pins" badge when partial completion occurs
* DECISIONS.md: registered prompt architecture decision

---

# [0.7.1] - 2026-06-24

## TASK-010A: UX & Technical Refinements

### Fixed

* Pinterest Generator project selector now displays project name instead of UUID
* History filters project selector now displays project name instead of UUID

### Changed

* TASKS.md: added Backlog section with deferred improvements (pagination, bulk delete, date range filter, GIN index)
* DECISIONS.md: registered decision to defer History performance optimizations until data volume justifies them

---

# [0.7.0] - 2026-06-24

## TASK-010: History Module

### Added

* History page with generations table (keyword, project name, language, pins, status, date)
* Keyword search with 300ms debounce (ilike query)
* Filters by project, language, and status via URL searchParams
* Row actions dropdown: View Results, Export CSV, Delete Generation
* Delete generation with confirmation dialog (CASCADE deletes associated pins)
* Export CSV directly from history (fetches pins via API, reuses shared CSV lib)
* GET /api/generations/[id] — returns generation + pins
* DELETE /api/generations/[id] — deletes generation with CASCADE
* Shared query utility: lib/queries/generations.ts
* Shared CSV utility: lib/csv/pinterest.ts
* DeleteGenerationDialog component
* HistoryFilters component
* HistoryTable component
* HistoryActions component

### Changed

* Sidebar: History link enabled in main navigation
* ExportCsvButton refactored to use shared CSV utility
* /pinterest/[id] page refactored to use shared generation query

---

# [0.6.0] - 2026-06-24

## TASK-005 / TASK-006 / TASK-007: Pinterest Generator MVP

### Added

* OpenRouter client (lib/openrouter/client.ts) with fetch wrapper, 60s timeout, JSON mode
* Pinterest generation API route: POST /api/pinterest/generate
* PinForm component: project selector, keyword input, language select, pins count select
* PinTable component: results table showing title, description, board, keywords
* ExportCsvButton: client-side Pinterest-compatible CSV export (UTF-8 BOM)
* Generation results page at /pinterest/[id] with metadata badges
* Pinterest types (types/pinterest.ts): languages, pin options, request/response types
* Zod validation schemas for generation input and OpenRouter response
* Structured prompt engineering for Pinterest SEO content generation
* Cost-optimized max_tokens calculation (350 tokens/pin + 100 overhead)
* .env.example updated with OpenRouter variables

### Changed

* Pinterest page replaced placeholder with functional generation form
* Empty state shown when no projects exist (links to create project)

---

# [0.5.0] - 2026-06-24

## TASK-004: Projects Module

### Added

* POST /api/projects — create project (first project auto-set as default)
* PATCH /api/projects/[id] — update project name, description, or set as default
* DELETE /api/projects/[id] — delete project with confirmation dialog
* Projects list page with table (name, date, actions)
* New project page with form
* Edit project page with pre-filled form
* Zod validation schemas (create + update) in lib/validations/project.ts
* ProjectForm reusable component (create + edit modes)
* ProjectActions dropdown (edit, set default, delete)
* DeleteProjectDialog confirmation modal
* EmptyState reusable component
* Badge for default project indicator
* Toast notifications via Sonner for all CRUD actions

---

# [0.4.0] - 2026-06-24

## TASK-003: Dashboard Layout

### Added

* Sidebar component with active link highlighting and disabled links
* Topbar component with user email and Sign Out button
* PageHeader reusable component (title, description, actions slot)
* Dashboard page with static summary cards (Total Generations, Total Pins, Available Credits)
* Placeholder pages: /projects, /pinterest, /history, /credits, /settings

### Changed

* Dashboard layout refactored from header-only to full AppShell (Sidebar + Topbar + content area)

---

# [0.3.0] - 2026-06-24

## TASK-002: Database Schema & RLS

### Added

* Migration 001_initial_schema.sql
* Table: profiles (extends auth.users with name, credits_balance, plan)
* Table: projects (with is_default flag)
* Table: generations (Pinterest generation requests)
* Table: pins (generated Pinterest content)
* Foreign Keys with ON DELETE CASCADE on all relationships
* RLS policies on all tables
* Trigger: auto-create profile on user signup
* Trigger: auto-update updated_at on all tables
* Indexes on user_id, project_id, generation_id, status, language, created_at
* TypeScript types for all database entities (types/database.ts)
* Insert types with optional defaults

### Deferred

* credit_transactions table (to TASK-011)
* subscriptions table (to TASK-012)

### Changed

* DATABASE.md updated with new columns (profiles.name, projects.is_default)
* Validation strategy: language, model, pins_requested validated in application layer (Zod), not in PostgreSQL

---

# [0.2.0] - 2026-06-23

## TASK-001: Project Foundation Setup

### Added

* Next.js 16 with App Router and TypeScript (strict mode)
* Tailwind CSS v4 + Shadcn UI components (button, input, card, label)
* Supabase Auth integration (login, register, logout)
* Auth middleware for route protection
* Auth callback route for PKCE flow
* Login page with email/password and Zod validation
* Register page with email/password/confirm and Zod validation
* Dashboard placeholder (protected route)
* ApiResponse type definition
* ESLint + Prettier configuration
* .env.example with Supabase variables
* README.md with setup instructions

---

# [0.1.0] - 2026-06-23

## Project Initialization

### Added

* PROJECT.md
* ARCHITECTURE.md
* DATABASE.md
* API.md
* UI_UX.md
* RULES.md
* DECISIONS.md
* TASKS.md
* TESTING.md
* DEPLOYMENT.md
* CHANGELOG.md

### Defined

* Pinterest-First MVP strategy
* CSV Export workflow
* OpenRouter as AI provider
* Supabase as backend platform
* Stripe for credits
* Inngest for background jobs

### Removed

* WordPress MVP scope
* SEO Articles MVP scope
* Pinterest API dependency
* Pinterest OAuth dependency

---

# Versioning Rules

## Major Version

Increment:

```txt id="4vkafm"
1.0.0 → 2.0.0
```

When:

* Major architecture changes
* Major product direction changes

---

## Minor Version

Increment:

```txt id="6g94er"
1.0.0 → 1.1.0
```

When:

* New feature added

Examples:

```txt id="v8h1zw"
CSV Export
History Module
Credits System
```

---

## Patch Version

Increment:

```txt id="jw83si"
1.0.0 → 1.0.1
```

When:

* Bug fixes
* Refactors
* Performance improvements

---

# Changelog Rules

Every completed task must update:

```txt id="hqvyhz"
TASKS.md
CHANGELOG.md
```

before being considered finished.

If a feature is visible to users, it must appear in the changelog.
