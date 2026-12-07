# UI_UX.md

# UI / UX Overview

OmniFlow es una plataforma de generación de contenido mediante IA. Pinterest es el primer módulo implementado. La interfaz debe soportar múltiples generadores de contenido con el mismo flujo de trabajo.

La interfaz debe priorizar:

* Simplicidad
* Velocidad
* Claridad
* Flujo de trabajo repetitivo
* Mínimos clics para generar contenido

El usuario principal es un creador que genera múltiples piezas de contenido cada día.

---

# Design Principles

## Primary Goal

Permitir generar contenido optimizado en menos de 60 segundos. El primer módulo validado es Pinterest.

---

## UI Priorities

1. Simplicidad
2. Rapidez
3. Legibilidad
4. Mobile Friendly
5. Acciones visibles

---

## Avoid

* Wizards complejos
* Modales innecesarios
* Navegación profunda
* Más de 2 niveles de navegación

---

# Layout Structure

## Sidebar

Organizado por plataforma (TASK-026):

```txt
Workspace
  Dashboard
  Projects

Pinterest
  Research
  Generate
  Accounts   (/pinterest-accounts — TASK-091)
  Boards
  History

WordPress
  Generate
  Categories (TASK-032)
  History

Platforms
  Facebook   (/facebook — Page connection, posts and publication, TASK-068)
  LinkedIn   (disabled — coming soon)
  Medium     (/medium — history of saved Medium summaries, TASK-063)

Account
  Guide
  Credits
  Settings
```

The sidebar ends with a small footer showing the running app version (`v3.0.0`, Geist Mono, `text-xs`, muted). The value comes from `package.json` `version`, exposed as `NEXT_PUBLIC_APP_VERSION` in `next.config.ts` and inlined at build time. Because the mobile navigation sheet reuses `SidebarContent`, the version also shows at the bottom of the mobile menu. To change the displayed version, bump `version` in `package.json`.

The desktop sidebar (240 px) shows from 1024 px (`lg`). Below that, the top bar shows an "Open menu" button and the brand, and the same navigation opens in a left sheet that closes when a link is chosen. Visual rules: `docs/DESIGN.md` (Sidebar, Top navigation).

---

## Top Bar

Mostrar:

```txt
Project Selector

Credits Remaining

User Menu
```

---

## Scroll Containment

The dashboard shell (`app/(dashboard)/layout.tsx`) is a fixed `h-dvh` frame — it never scrolls itself. Only the main content pane (`<main className="flex-1 overflow-y-auto">`) scrolls; the sidebar and top bar stay put regardless of how long the page content is.

A nested `overflow-hidden` alone isn't enough to guarantee this: per the CSS overflow-propagation rule, the browser viewport's scrollability is governed by `<body>`'s own `overflow` value, not a descendant div's. A wheel event starting outside `<main>` (e.g. over the sidebar or top bar) would otherwise bubble up and scroll the whole document, taking the sidebar with it. `components/layout/scroll-lock.tsx` (`<ScrollLock />`, mounted in the dashboard layout) sets `overflow: hidden` on `html`/`body` for as long as the dashboard is mounted, and restores the previous value on unmount — so routes outside `(dashboard)` (e.g. `/login`) keep normal document scroll.

---

# Pages

## Login Page

Route:

```txt
/login
```

Elements:

* Logo
* Email
* Password
* Login Button
* Register Link

---

## Register Page

Route:

```txt
/register
```

Elements:

* Email
* Password
* Confirm Password
* Create Account Button

---

## Dashboard

Route:

```txt
/dashboard
```

Purpose:

Resumen rápido del uso, reflejando ambas plataformas (Pinterest + WordPress), no solo Pinterest.

Primary Action:

* "Generate Content ▾" — único botón sólido de la pantalla, con menú desplegable: "Pinterest Pins" (→ `/pinterest`) y "WordPress Article" (→ `/wordpress/blog-post`)

Quick Actions (3 cards):

* New Project (→ `/projects/new`, transversal a ambas plataformas)
* Pinterest History (→ `/history`)
* WordPress History (→ `/wordpress/history`)

Stats (5 cards):

* Generations (Pinterest)
* Pins Created
* Articles Generated (WordPress, cuenta `wordpress_articles` scopeada al usuario vía RLS)
* Projects — clicable, enlaza a `/projects`
* Credits

Recent Activity:

* Combina generaciones Pinterest y WordPress, ordenadas juntas por fecha descendente (top 5)
* Cada fila muestra un icono de plataforma (Pinterest vs WordPress) junto al status dot, y enlaza a `/pinterest/[id]` o `/wordpress/[id]` según su tipo

### Command Center (TASK-FIX-042 — operational Command Center)

Replaces the Phase 1.1 layout (TASK-FIX-038). Every value is read from Supabase or explicitly shown as "—" / "Not tracked yet"; `lib/dashboard/command-center-mock.ts` no longer exists. Pure calculations live in `lib/dashboard/build-*.ts`, reads in `lib/queries/command-center.ts`. Days are computed with `lib/dashboard/local-date.ts`, never by slicing `toISOString()`. Since TASK-048 `pins.publish_date` is the real UTC instant, so Pins are bucketed on their calendar day in `PROJECT_TIME_ZONE` (Europe/Madrid), the same calendar as "today" of the coverage grid (TASK-FIX-054); the planned-Pins query starts one day before the runtime's week start so early-Monday Pins are not missed.

Order of `/dashboard`:

1. `DashboardHeader` — greeting, today's date, a real summary sentence, **open priorities today** (count), **active projects** (projects with ≥ 1 `active`/`warming` content stream), and the **Credits** badge (still the only place credits are shown). No period filter.
2. Trial usage banner (unchanged).
3. **Today's workspace** (`today-workspace.tsx`, 2/3 width) — "Recommended focus today": the most urgent *Create Pins* / *Schedule Pins* recommendation (board, project · stream, days covered, quantity, reason, one primary button). When no stream is short of its buffer: "No urgent Pin work today" + the earliest coverage end date. No stream yet: a link to `/projects`.
   **Today's Priorities** (1/3 width) — now real `tasks` rows (`pinned_to_today`), max 3 open. Add / edit title / change project / mark done / "Remove from today" (unpin, never deletes). At the limit, "Replace a priority" asks which one to unpin. A priority completed today stays ticked until tomorrow.
4. **Command Center KPIs** (grid of 7, unchanged labels/order): Monthly Revenue (untracked), Tasks Completed (**real**: tasks + routine occurrences completed this month), Digital Products (untracked), Pins Created, Articles Generated, Projects, Generations (real, same links as before). Untracked cards show "—" with a "Not tracked yet" badge — never a number.
5. **Recommended next actions** (2/3) — up to 6 cards ranked by urgency (Urgent / Soon / When you can): *Create Pins*, *Schedule Pins* (existing Pins without a date are proposed before generating new ones), *Review stream* (no board / no targets / board shared by two active streams), *Review buffer* (warming stream short of its buffer), *Start Sunday analytics review* (due today/tomorrow or overdue). Each card: action, quantity, project · stream, reason, link, and "Add to priorities" — opens a dialog with an **editable** pre-filled title; nothing is pinned without that click. A stream with `missing_pins = 0` never appears, however far away its coverage ends.
   **Sunday analytics review** (1/3, `#sunday-review`) — badge Due Sunday / Due soon / Overdue / Done this week. "Start review" (creates the recurring routine the first time) reveals the checklist (Pinterest impressions, Outbound clicks, Saves, Compare boards, Review traffic, Choose Continue / Scale / Test / Fix / Stop — ticks are a local guide, not saved) and "Mark review complete". An unfinished past Sunday stays **Overdue** until completed; "Reopen" undoes a completion.
6. **Content streams** — every non-archived stream: stream + project, Pinterest board, targets ("5 Pins/day · 5-day buffer"), planned / required, last planned date, days covered, status badge (On track · Needs content · Create now · Warming · Paused · Needs setup) and one action link. Table on desktop (`md+`), stacked cards on mobile. The **Status** header (and a "Status" button above the mobile cards) sorts the list: 1st click most urgent first (Create now → Needs content → Needs setup → Warming → On track → Paused), 2nd click least urgent first, 3rd click original order; same status keeps the original order; arrow icon + `aria-sort` + accessible label; choice remembered per browser in `localStorage` (`omniflow:dashboard-streams-status-sort`), original order when unavailable (`lib/dashboard/stream-status-sort.ts`, client component `components/dashboard/content-streams-table.tsx`). `planned` streams (TASK-FIX-043) are not in the table: they are listed below it in a separate **Planned · not started yet** section (dashed cards: name, project, targets, "Planned" badge, "Start" link to the project page to switch them to Warming or Active).
7. **Publishing coverage** — six separate counts: *Created* (all pins), *Planned* (date still ahead), *Planned date passed* (explicitly "not verified on Pinterest"), *Unscheduled*, *Confirmed externally* (today, entered manually — TASK-FIX-043) and *Expected externally* (next 14 days, not confirmed — TASK-FIX-053). Then a 14-day grid per stream (filled = target met, light = below target, grey = nothing, amber outline = inside the buffer window and needs new Pins, green dot = Pins published externally, hollow dashed dot = Pins expected externally) and one sentence per stream, e.g. "No urgent work for Bathroom Ideas. You are covered through October 5." Paused and planned streams get no row.
   * **Publishing activity modal** (TASK-FIX-043): today's cell is a button (hover ring, keyboard-focusable) that opens a `Dialog` — "Publishing activity", Stream, Date ("September 25, 2026"), *Pins published today* (number), **Mark target met** (fills in the stream's `target_pins_per_day`; disabled without a target), *Published with* (Another publishing tool / Published by hand → `source` external / manual), *Note*, Cancel / Save (+ **Delete** when the day already has an entry).
   * **Every cell is clickable** (TASK-FIX-053). A future cell opens **"Expected publishing"**: *Pins expected*, *Scheduled with*, *Note*, **Save as expected** (+ Delete). It is never saved or shown as published. When today's cell holds an expected entry, the modal becomes **"Confirm external publishing"**: Status "Expected externally — not confirmed", **Confirm as published** (primary), **Keep as expected**, Delete. Cell accessible names end with "Record publishing activity", "Plan external publishing" or "Confirm expected publishing".
   * An expected day's level is measured on planned + expected Pins (a forecast: its tooltip says "Expected externally: 5 (not confirmed)" and "Target met (forecast)"). The row shows "◌ Expected externally: N · planned in another tool, not confirmed yet" under the confirmed line; the two are never added together.
   * Today's level is measured on planned + external Pins, so external activity alone can reach *Target met*. The row then shows "● Published externally: 5 · today, entered manually" with an info icon whose tooltip / accessible name is the note; the note is also in the cell's tooltip and in the modal. Created / Planned counts never include external Pins.
8. **This week** — Mon → Sun (7 columns from `lg`, one row per day below): Planned, To schedule, To create, open tasks due that day; Sunday highlighted with the analytics review.
9. **Weekly Progress** — the same 4 metrics: Articles Published (real, published this week), Pins Created (real, created this week) with targets derived from the streams' own `target_articles_per_week` / `target_pins_per_day × 7` (no target shown if none is set); Products Launched and Revenue "Not tracked yet".
10. Quick Actions (unchanged, 5 cards) and Recent Activity (unchanged).

Status rules (per stream, `lib/dashboard/build-content-coverage.ts`): `paused` → Paused, `planned` → Planned (never urgent, never recommended, not an active project), `warming` → Warming, no board or no pins/day / buffer targets → Needs setup; otherwise `missing_pins = 0` → On track, else ≤ 1 day covered → Create now, else Needs content. "Active Projects" (mocked CrochetSal / Home Decor DE cards) was removed — Content streams shows the same information from real data.

---

## Projects

Route:

```txt
/projects
```

Purpose:

Gestionar proyectos.

Actions:

* Create Project
* Rename Project
* Delete Project

Table:

| Column         |
| -------------- |
| Name           |
| Pins Generated |
| Created Date   |

Each Project card is a link to its detail page. The "..." menu (Edit/Delete) stays on the card and does not trigger this navigation.

---

## Project Detail

Route:

```txt
/projects/[id]
```

Purpose:

**One-page project workspace (TASK-092, mockup validated 2026-11-02).** TASK-095 look: Pinterest block account panels with a border and a muted header, streams in bordered muted blocks, outlined Edit / Archive icons with tooltips and a red Delete on archived streams, status badges with dot, destinations as bordered rows (primary row tinted blue and bold), "no category" / "No Pinterest destination yet" in amber, free boards as dashed blue buttons, the legacy group framed in amber with a "Legacy" warning badge. Everything about a project on one page (`PageContainer` full width):

1. **Header** (`ResourceHeader`): name, niche / language / Default badges; actions **Generate Pins** (`/pinterest?projectId=`), **Generate article** (`/wordpress/blog-post`), **Edit Project**.
2. **Health strip** (`data-testid="project-health"`, 5 cards, 1 column on phone, 2 on tablet, 5 on desktop), each an anchor link: Brand Profile (Set / Not set), WordPress (Connected / Not connected, categories · articles), Niche settings (Customized / Recommended), Pinterest (accounts, streams · boards · sections), Needs attention (count). Amber when something needs action.
3. **In-page navigation** ("Project sections"): Brand Profile · WordPress · Niche settings · Facebook · Pinterest · Quick links.
4. Main column — collapsible blocks (`components/projects/collapsible-section.tsx`: `<h2>` holding a toggle button with `aria-expanded`, actions always visible, `scroll-mt` for the anchors), in this order:
   * **Brand Profile** (open) — the expandable text, "Edit" → the project form.
   * **WordPress** (open) — Connection card (site link, WordPress user; "Connect WordPress" when none), OmniFlow articles (total, published or scheduled), Pinterest generations; table **Category → Content Stream → Pinterest account → Articles** (`data-testid="wordpress-category-table"`, scrolls horizontally on phone; "No stream" in amber). "Manage categories" → `/wordpress/categories`.
   * **Niche settings** (folded by default; `data-testid="niche-settings"`) — the existing editor (`NicheSettingsSection embedded`, no own card / title).
   * **Facebook Pages** (TASK-102; `#facebook`, `data-testid="project-facebook-pages"`, open when the project has 2+ Pages) — `components/projects/facebook-page-categories-section.tsx`: "Connected Pages: …" (or "No Facebook Page connected to this project." + **Connect a Facebook Page**); with 2+ Pages, the help "Suggested Page per WordPress category. On a post, the suggested Page is pre-selected — you can always choose another one. Changing a suggestion never moves a post that is already published or scheduled." and one row per WordPress category with a native select **No suggestion / <Page names>** (saved on change → `PUT /api/projects/[id]/facebook-page-categories`, spinner, toast "Suggested Page saved." / "Suggestion removed.", value restored + error toast on failure); a mapping to a Page no longer connected shows "The suggested Page is not connected any more: nothing is suggested."; with one Page: "With a single Page, it is always pre-selected on new posts…"; warning without migration 053; **Manage Facebook Pages** → `/facebook`.
   * **Pinterest** (open, last because it is the longest) — header actions "+ Pinterest account" and "Add content stream". One card per non-archived account (`data-testid="workspace-account"`): name, username · type · keyword · language / market, counts, status, **+ Stream** (dialog prefilled: the account, every free active board of it — not used by another live stream — first one primary, weight 1, and the WordPress category whose name appears in the account's name / keyword), **+ Board**. Inside, each stream (`data-testid="workspace-stream"`): name, Pins / day, WordPress category ("no category" in amber), status, Edit / Archive icons (`Edit "<name>"`, `Archive "<name>"`), destinations (★ primary, "Board / Section", struck through when inactive, ×weight) and **"Free boards of the account"** buttons that add a board in one click (the whole destination list is re-sent to `PATCH /api/content-streams/[id]`). Then "Content Streams without account — Legacy", archived streams folded in a `<details>` (each with a **Delete** trash icon — TASK-094: only archived streams can be deleted; dialog lists that its destinations and publishing activity are deleted, boards / sections / Pins kept, type SUPPRIMER), and a link to Pinterest Accounts for sections and account details. Empty project: "No content streams yet" with "+ Pinterest account" and "Add content stream".
5. Side column (below the blocks on phone):
   * **Needs attention** (`#needs-attention`) — never fixed automatically, one action each: *Board without account* (→ account buttons, `PATCH /api/boards/[id]`), *Stream without account* (→ account buttons; its legacy boards are attached first, then the stream — refused with the API message if a board belongs to another account), *Stream without WordPress category* (category select + "Link"), *Category without stream* ("Create a stream for it": the stream dialog named after the category and linked to it). No account yet → "Add a Pinterest account first". Empty → "Everything is linked."
   * **Quick links** — Pinterest History, WordPress History (pre-filtered), Pinterest Accounts, Manage Categories, Boards & CSV export, Command Center.

Dialogs are shared by the Pinterest block and Needs attention (`components/projects/project-dialogs.tsx`) and remount fresh on each opening. The page itself writes nothing; every change goes through the existing routes.

### Content Stream dialog (TASK-FIX-039 Phase 2a.1, TASK-091, TASK-092)

* Opened from the Pinterest block ("Add content stream", "+ Stream" with its prefill, a stream's Edit) and from Needs attention.
* The dialog (wider, scrolls within 90 dvh on mobile): Name (required), WordPress Category select ("No WordPress category" + this Project's real categories, by id), **Pinterest account** select ("No account (legacy)" + this Project's non-archived accounts), **Pinterest destinations** editor (TASK-091, `data-testid="stream-destinations"`): "Add board" adds a row; each row has a Board select (a linked stream only lists boards of its account; a legacy stream lists every board of the project), a Section select ("No section" + the board's active sections), a "Primary" radio (one per stream — the primary is always active), an "Active" checkbox and a Weight number (1–100), and a remove button. The same board can be added once per section. Changing the account drops the rows whose board belongs to another account. Client checks mirror the API (duplicate board + section, one primary, weight range). Then the Status select (Active, Planned, Warming, Paused, Archived — `Planned` = prepared for later, not started; switch it to Warming or Active when you start), and three number inputs for the targets (empty = unset, negative/decimal rejected before submit).
* **Board rule**: a board already linked to another non-archived stream is not offered in the destination editor — archiving that other stream frees the board again. This is enforced server-side too (409 `board_taken`), not just in the list.
* A card's Archive icon opens a light confirmation dialog (`Dialog`, not a full-page navigation) before calling the archive action — never a physical delete.
* All of it is `sonner` toast-driven (success, warning for a partial create where the stream saved but the board link failed, error), keyboard-focusable, and dark-mode/responsive via the same tokens as the rest of the page.

### Niche settings (TASK-045)

A card section right below Content Streams (`components/projects/niche-settings-section.tsx`), `data-testid="niche-settings"`. Intro line: "Recommended by OmniFlow for \<profile\>", or general recommendations for an unknown niche / no niche — always editable, a niche is never rejected.

* Seven fields: Tone, Audience, Keywords & topics (WordPress + Pinterest), Pinterest angles, CTA (Pinterest), Visual style (Images), Sub-niches (Content Streams). Each field shows a scope badge and its values pre-filled from the niche profile, one row per value with a badge: **Recommended** (with "Disable"), **Disabled** (struck through, with "Enable"), **Custom** (with a remove ✕ button, `aria-label="Remove custom value …"`).
* Under each list: a labeled input ("Custom \<field\> value", Enter submits) + "Add custom value". Links / domain names are rejected inline (`aria-invalid` + message). "Reset field" appears once a field is customized.
* Sub-niches: the profile's recommended sub-niches (Disable / Enable, "Create stream" when no Content Stream matches yet, "· Content Stream “name”" when one does), the project's other live streams as **Custom**, and "Create new Content Stream" — the existing Content Stream dialog (optionally pre-filled with the sub-niche name). No separate sub-niche storage.
* Footer: "Unsaved changes" hint + "Save niche settings" (disabled until something changed); header: "Reset to defaults" (clears every customization, saved with the button). Toasts on success / error; an error (e.g. migration 041 not applied yet: "Niche settings cannot be saved yet: …") is also shown inline with `role="alert"`. Viewing the page and generating never depend on the migration.

---

## WordPress Connection (New / Edit Project form)

An optional "WordPress Connection" section inside the same form used by `/projects/new` and `/projects/[id]/edit` (`components/projects/project-form.tsx`), TASK-035 — not a separate route.

**Not connected** (or replacing an existing connection):

* Site URL (text input)
* WP Username (text input)
* Application Password (password input) — a note explains it's generated in WordPress under Users → Profile → Application Passwords, is encrypted before storage, and is never shown again after saving
* The step-by-step (real WordPress username vs. the Application Password's label, HTTPS main URL without `/wp-admin`, never the normal login password) and troubleshooting live in the `/guide` section "Connecting WordPress" (`#wordpress-connection`)
* "Test Connection" button — disabled until all three fields are filled; must succeed (`POST /api/wordpress/sites/test`) before the connection can be saved with the project
* "Cancel" — only shown when a connection already exists, discards the in-progress edit and reverts to the connected view

**Connected**: a "Connected to {site_url}" badge, plus:

* "Change connection" — reopens the fields above, pre-cleared, to replace the credentials (always re-tested, full replace only — no partial update)
* "Disconnect" — opens a confirmation dialog warning that this Project's scheduled or published articles will revert to Draft **in OmniFlow only**; nothing changes on the WordPress site itself

---

# Research

Route:

```txt
/research
```

Purpose:

Research a topic from a keyword, website, or blog before generating pins, using Firecrawl. Step 1 of the product pipeline (Research → Analyze → Generate → ...).

Note: Pinterest URL is not offered as a Source — Firecrawl does not support scraping pinterest.com ("we do not support this site", confirmed via live testing), every submission failed. Historical research results with source type "Pinterest URL" may still exist and are displayed correctly (read-only), but the option is not selectable for new research.

---

## Research Form

Fields:

* Project (select)
* Source (select: Keyword, Website URL, Blog URL)
* Input (single text field, label/placeholder changes with Source — keyword text for Keyword, URL for the others)

Action:

* Research button — calls Firecrawl, shows a preview panel below the form (title + content, scrollable)

---

## Research Preview

Shown after a successful Research call:

* Title (page title for scraped sources, the keyword itself for Keyword source)
* Source URL (scraped sources only)
* Content preview (scrollable box)
* "Analyze" button (outline style) — calls the Content Analyzer, replaces itself with a structured result panel (Theme, Category, Audience, Tone, Keywords, Summary) once done
* "Continue to Generate" button — navigates to the Pinterest Generator with a suggested keyword (and, for URL sources, the source URL) pre-filled; if an analysis was run, its id is carried forward too

Analysis is opt-in and visible, not automatic: the user sees exactly what will be injected into AI generation before continuing (TASK-024). Skipping "Analyze" and clicking "Continue to Generate" directly still works — generation proceeds without analysis context, same as before TASK-024.

---

## Research History

List of past research results for the selected project, below the form:

* Source-type badge (neutral/outline — never colored by status)
* Input, title, relative date
* Failed rows: separate red "Failed" badge, the stored error message shown inline below the row, and a Retry action (hover-reveal) that re-populates the form with the same Project/Source/Input — except for historical Pinterest-source rows, which have no Retry (retrying is guaranteed to fail)
* Delete action (hover-reveal)

Empty states:

* No projects yet → prompt to create a project first (research belongs to a project)
* Has projects, no research yet → simple empty message

---

# Pinterest Generator

Route:

```txt
/pinterest
```

Main feature of the application. Can be reached directly, or via "Continue to Generate" from the Research page (pre-fills Keyword, Project, and — for URL sources — a hidden Website/Pinterest URL carried through for provenance on the generation record; no visible field for it).

If a content analysis was carried over from Research, a small indicator ("Using content analysis from Research") is shown above the form — unlike the hidden URL passthrough, this one changes AI output, so it stays visible (TASK-024).

---

## Input Section

The form is grouped into five compact sections that follow the real workflow, top to bottom (2026-09-21 — order and grouping only; no field, default, validation or payload changed):

1. **Project context** — Project, Language (a read-only "Effective language" in AI Integrated) and Pins. Help: "Choose the project this content belongs to. The language is inherited from the project."
2. **Board** — optional. Help: "Choose the Pinterest board for these Pins, or leave it blank to decide later."
3. **Keyword** — the main search phrase. Help: "Use the main search phrase your Pins should target."
4. **Generation mode** — AI Integrated / Photo Only / Legacy Composite. In Legacy Composite the pre-existing Reference Image and "Text in Images" controls appear here, unchanged.
5. **AI Integrated settings** — only when AI Integrated is selected. Help: "Choose how the final Pinterest visual and its text should be created." The Headline / Subtitle / CTA importance selects offer High, Medium, Low and **None**, with the help line "None = do not generate this text element." Choosing None empties and locks that element's exact text and mode (a note replaces them); the server also rejects the contradiction and a request with all three elements disabled. When all three importances are None an inline red alert (role="alert") shows "Headline, subtitle and CTA cannot all be set to None. Select at least one text element, or use Photo Only for an image without text."; it disappears as soon as one element is re-enabled, submission is blocked client-side (no request is sent) and the chosen values are kept. Ends with the discreet reference "coming soon" note.

Each section has a visible heading and at most one help sentence; on mobile every field stacks full-width. No Link, URL or destination field exists in this form. The field descriptions below are unchanged.

Fields:

### Keyword

Type:

```txt
Text Input
```

Required:

```txt
Yes
```

Example:

```txt
badezimmer inspiration schrank
```

---

### Language

Type:

```txt
Select
```

Options:

```txt
English
Deutsch
Español
Français
```

Required:

```txt
Yes
```

---

### Pinterest destination (TASK-091)

When the form receives the project's Pinterest structure (every Pinterest form page does), the Board block becomes dependent lists (`components/pinterest/pinterest-destination-picker.tsx`, `data-testid="pinterest-destination-picker"`):

1. **Pinterest account** — the project's non-archived accounts, plus "Legacy — free board (no account)".
2. **Content Stream** — the streams linked to that account, plus "No stream — choose a board".
3. **Board** — with a stream: "Auto — N active destinations" (each Pin gets one of the stream's active destinations, primary first, by weight) and the stream's active destination boards; without a stream: the account's active boards. A board of another account is never listed.
4. **Section (optional)** — shown once a board is chosen: "No section" + that board's active sections, and a "+" button ("Add a section to …") that opens the Add section dialog and selects the new section.

A line under the lists explains the choice ("Each Pin gets one board of the stream — primary first, then by weight. No Pin is duplicated on several boards." / "Every Pin goes to this board and section…"). Blocking messages: "Choose a Content Stream or a board.", "This account has no active board yet…", "This Content Stream has no active board…". Default: the account of the article's suggested board when it has one, else the project's first account with its first stream; a project without account starts in Legacy. Changing the project resets the choice. Only ids are sent; names come from the server.

**Legacy** shows exactly the former Board and Board Section fields below — for projects and streams not linked to an account yet.

### Board

Type:

```txt
Text Input (combobox — suggests existing boards for the selected project, or type a new name)
```

Legacy mode only when the project has Pinterest accounts (see above).

Required:

```txt
No
```

When left blank, the AI suggests a board per pin (auto-linked as before). When filled, every generated pin is assigned to that one board.

---

### Board Section

Type:

```txt
Text Input (placed immediately after Board)
```

Required:

```txt
No
```

Label:

```txt
Board section (optional)
```

Placeholder:

```txt
e.g. Appetizers — leave blank if this board has no section
```

Help text:

```txt
Optional Pinterest section inside the selected board.
```

Empty by default. Requires Board to be filled — entering a section without a Board shows: `Select a board before entering a board section.` Exported as `Board/Section` in the CSV's existing "Pinterest board" column (never a separate column); a Board with no Section exports as before.

Displayed (read-only) in the Pin table's board badge as `Board / Section`, and as a filter (All / each section / No section) above the pin grid on a Board's detail page (`/boards/[id]`) — client-side only, filtering pins already loaded for that board.

---

### Number Of Pins

Type:

```txt
Select (presets) + "Custom…" number field (TASK-046)
```

Options:

```txt
1, 3, 5, 7, 8, 10, 20, 30, Custom…
```

Default:

```txt
10 (5 on /pinterest/create?source=wordpress)
```

Choosing **Custom…** reveals a number input under the select (`id="pins-custom"`, `min=1`, `max=30`, `step=1`, placeholder "1-30", help "Any whole number from 1 to 30."). On submit the value is checked with the API rule (`validatePinsRequested()`): 0, negatives, decimals, empty and values above 30 show the message under the field in red ("Choose between 1 and 30 Pins." / "The number of Pins must be a whole number."), `aria-invalid` is set, the field is focused and no request is sent. Same field in the keyword flow and the article flow; Regenerate reuses the stored count. With balanced angles, each pin gets its angle from the round-robin plan (all five angles before any repeat); above 5 Pins, Pins sharing an angle must be real variants.

---

### Generation mode (TASK-041 Phase 2)

Type:

```txt
Three toggle cards (aria-pressed): AI Integrated (Recommended, default) / Photo Only / Legacy Composite (Legacy badge)
```

* **AI Integrated** — the server-configured image model creates photo, typography and CTA together. No model or provider control is ever shown. Progressive-disclosure panel: Creative format (Hero Pin / Pattern Guide / Editorial Story / AI chooses), Pinterest strategy (AI recommends / Balanced angles / Manual, with an Angle select only for Manual), Headline (Generate with AI / Use exact text), Subtitle and CTA (Generate with AI / Use exact text / None), Maximum text lines (2-6) and per-field importance (High / Medium / Low). Exact-text fields are required and capped at 120 characters.
* **Photo Only** — clean photograph, no text or graphic layer, no extra settings.
* **Legacy Composite** — the pre-existing SVG/Sharp headline + CTA workflow, unchanged, including the "Text in Images" selector below.
* Reference Image: the TASK-013 upload (style analysis only) is shown in Legacy Composite only. In AI Integrated a discreet note at the end of the AI Integrated settings says "Reference images for AI Integrated are coming soon. A reference is not yet sent to the image model."; Photo Only shows nothing. Real reference support is planned in TASK-042.
* In AI Integrated the Language field becomes a read-only "Effective language" showing the language inherited from the selected Project; the server derives it again and does not trust the client value.
* Pin cards and the detail dialog identify the resulting mode. AI Integrated and Photo Only show a visual-review reminder, not legacy template/position/Quality Gate placeholders. Batch Review only calculates layout-template diagnostics for Legacy Composite Pins; mixed batches disclose this scope.

### Text in Images

Type:

```txt
Select (Auto / Always / Never)
```

Shown only in Legacy Composite mode (and only for text-overlay-capable Niches).

Required:

```txt
No — default Auto
```

Visible only when the selected Project's Niche has a text-overlay-capable visual convention (`lib/ai/niche-visual-conventions.ts`, TASK-034 — currently Personal Finance / Budgeting). Hidden entirely for any other Niche, including no Niche set. Auto lets the AI decide per pin whether to add a headline; Always forces a headline on every pin; Never disables the headline. The deterministic bottom "Save" CTA remains present in all three modes, so the selector descriptions state this explicitly instead of promising a completely text-free image.

Pinterest image previews in the generation grid, Pin detail dialog, Boards cards, and image versions dialog preserve the complete 2:3 image with `object-contain`. No max-height constraint is allowed to collapse the preview frame and crop the top headline or bottom CTA.

Phase 1 garantit la géométrie et la lisibilité interne des bandeaux, mais ne choisit pas encore leur emplacement selon le contenu réel de la photo. Phase 2 ajoute uniquement un contraste local et des safe areas géométriques simples ; elle ne prétend pas détecter les visages, objets ou sujets.

Phase 2 sélectionne désormais automatiquement le headline entre une zone haute et une zone basse sûre, cette dernière restant au-dessus du CTA fixe. Le texte passe automatiquement en clair ou sombre selon le fond effectif local. Un support semi-transparent limité à la zone du texte n'apparaît que si les deux positions échouent sans lui. Les marges sûres sont proportionnelles, donc identiques visuellement pour les sorties 1024×1536 et 1000×1500. Aucun contrôle utilisateur ni nouveau CTA n'est ajouté.

Phase 3 ajoute quatre familles visuelles premium sans exposer de nouveaux réglages : `editorial` privilégie une hiérarchie forte et cadrée, `minimal` la respiration et la discrétion, `split` une composition asymétrique qui préserve davantage la photo, et `magazine` une carte éditoriale avec keyline. Chaque famille possède un Headline expressif et un CTA compact cohérents, utilise la couleur de texte adaptative de Phase 2 et conserve Inter pour une sortie déterministe et multilingue. Le choix reste automatique via le mécanisme existant ; aucun sélecteur Template ni panneau avancé n'est ajouté à l'interface dans cette phase.

Phase 4 améliore la diversité visible sans ajouter de contrôle au formulaire : un lot de 5 vise les cinq angles une fois, et un lot de 10 deux variantes distinctes par angle. Le Headline reçoit automatiquement une famille cohérente avec son angle, tandis que le CTA reste inchangé. Les titres quasi identiques et les promesses non sourcées sont bloqués avant création, avec le message d'échec de génération existant et la possibilité de réessayer.

Phase 5 rend ce choix réellement contextuel sans exposer un réglage supplémentaire : sur chaque image `text-overlay`, le Headline utilise le template et la zone qui offrent le meilleur compromis mesuré entre compatibilité d'angle, taille de texte, densité, contraste et calme local. Le lot pénalise les répétitions visuelles, mais uniquement parmi les alternatives proches du meilleur niveau de lisibilité. Les safe areas, le contraste minimum et le fallback neutre restent prioritaires ; le CTA conserve son comportement existant.

Phase 6 ajoute un contrôle invisible avant export : un Headline valide passe directement, une faiblesse non bloquante reste exportable avec un statut interne `WARN`, et un problème récupérable déclenche une recomposition locale sur la même photo. Aucun réglage ni appel IA supplémentaire n'apparaît dans l'interface. Un overflow ou l'absence persistante de composition sûre bloque l'image au lieu d'exporter un Pin visuellement défectueux.

---

### Website URL

Type:

```txt
URL Input
```

Required:

```txt
No
```

---

### Pinterest URL

Type:

```txt
URL Input
```

Required:

```txt
No
```

---

### Reference Image

Type:

```txt
File Upload
```

Formats:

```txt
PNG
JPG
WEBP
```

Required:

```txt
No
```

---

### Generate Button

Primary Action

Text:

```txt
Generate Pins
```

---

## Strategy-safeguard errors (TASK-066)

When `POST /api/pinterest/generate` returns 422 `strategy_safeguard_failed` (see API.md), the generator form (`PinForm` — keyword, OmniFlow article and existing WordPress post flows) shows `StrategySafeguardAlert` (`components/pinterest/strategy-safeguard-alert.tsx`) instead of the plain inline alert: danger `Alert` with the general message ("The AI's Pins were rejected by N quality checks. Nothing was saved."), the count ("N problems found"), then one line per issue — location in bold ("Pin 2 · Title", or the field alone for a batch-wide problem such as "Angle"), the explanation, and the recommended action in small text; "…and N more." when the list is capped. A secondary **Try again** button (outline, `RefreshCw`) appears only when `retryable` is true; it resubmits the same form (`requestSubmit`), never automatically. Any other error keeps the existing plain alert and toast. A toast with the general message is still shown.

Single-Pin regeneration (`ArticlePinResults` "Regenerate this Pin") and the history "Regenerate" button use `toastApiError()`: error toast with the general message, the first problem + its action as description ("(+N more)"), and a "Try again" toast action only when retryable. Field labels: Angle, Title, Description, Image description, Article section. No prompt, secret or raw model text is ever displayed.

---

## Pinterest from an article (`/pinterest/create`, TASK-044 phase 2)

`app/(dashboard)/pinterest/create/page.tsx` — reached from the Social Content Studio of `/wordpress/[id]` with `?source=wordpress&articleId=<wordpress_generations.id>`. Without `source=wordpress` or with an invalid id it redirects to `/pinterest`. The article is loaded server-side with ownership (article + project) and completion checks; another user's, unknown or unfinished article shows an error state ("This article can't be used" + the reason + "Back to WordPress"). No AI call happens on load.

The page reuses the Pinterest Generator form (`PinForm` with an `articleSource` prop), with these differences only:

* Header "Pinterest from article"; a "Source article" card (`components/social/article-source-summary.tsx`): featured image thumbnail, H1, meta title + description, language, keyword, up to 5 SEO keywords, Brand Profile used / not used, a note that the article is only read (never modified) and that a destination URL can be typed below, and "Back to article".
* Project fixed to the article's project (select disabled). Language: a select, pre-filled with the article's language, in every mode (AI Integrated does not inherit the project language here). Pins: the existing options, default **5**. Keyword pre-filled with the resolved primary keyword (else the H1), editable.
* Board: the Pinterest destination lists above (TASK-091); in Legacy mode, `components/social/article-board-picker.tsx`: a "Content Stream (optional)" select (project streams, archived excluded) that filters a "Board" select listing only the project's real boards, plus "No board — AI suggests a name (not created)". No free text, so no board is created. A real board sharing words with the article is pre-selected; otherwise the page shows "No existing board matches this article. Suggested board name: "…". It is not created automatically…". The Content Stream is a filter only (not saved). Board section works as in the normal form.
* Generation mode and all its options (AI Integrated settings, Photo Only, Legacy Composite, text overlay, reference image) are unchanged. The only URL field is the optional **Destination URL** (TASK-071, see "Destination URL" below); `websiteUrl`, `pinterestUrl` and `analysisId` are never sent.
* **Visual style** (TASK-078, inside the Generation mode section, article sources only — "Pinterest from article" and "From existing WordPress article"): two toggle cards, **Classic** (default, selected on load — the former behavior) and **Auto variety** ("Each Pin gets a different layout (step-by-step, materials, collage, close-up…) only when the article supports it. The article stays the source."). Sent as `visualStyle`; never shown nor sent on the keyword / Research form. The chosen archetype of each Pin appears as a badge (e.g. "Step-by-step tutorial") on the article result cards next to the source section, on the Pin grid of `/pinterest/[id]` under the diagnostics, and in Pin Details next to the generation mode. Classic Pins and older Pins show no badge.
* **Visual format** (TASK-079 — the "Visual style" group renamed, same place, article sources only): four toggle cards in a responsive grid (1 column on phones, 2 on small screens, 3 on large): Classic (default), Auto variety ("Each Pin gets a different layout — including Hero and Materials & tools — only when the article supports it. The article stays the source."), **Hero** ("The project photo with the article title added by OmniFlow (a CTA only with a Destination URL).") and **Materials & tools** ("A photo plus the article's own Materials / Ingredients list. Needs a list of at least 3 items."). The former Step-by-step card was withdrawn on 2026-10-29 (replaced by the planned TASK-080 Pinterest Detailed Tutorial Infographic). Choosing one of the last two disables the Generation mode cards, hides the AI Integrated settings and the Legacy Composite options, sends `generationMode: "photo-only"`, and shows the note "This format uses a photo without text: OmniFlow adds the title and lists from the article, so it replaces the generation mode above. If the article does not have what this format needs, nothing is generated and no credit is used." An ineligible article returns the 422 message in the existing error alert.
* Composed Pin images (1000×1500): **Hero** — full-bleed photo, an opaque cream panel (rounded, inset 60 px) on the calmer of the top / bottom thirds with the title (Inter Bold 76→44 px), optional subtitle (the section subject) and a rust pill CTA; **Materials & tools** — photo on the top 800 px, a rust rule, then on cream the article title, the list heading in rust and the items with rust bullets (one line per item while the size stays ≥ 28 px; a Tools column at 58 / 42 % when the article has one); **Step-by-step** (older Pins only, format withdrawn on 2026-10-29 (replaced by the planned TASK-080 Pinterest Detailed Tutorial Infographic)) — photo on the top 640 px, the title, then 3–5 white cards with a rust pill (the article's own label: "Step 1", "Runde 2", "1"…) of equal width and the step title. **Older Step-by-step v2 Pins** (no longer created) keep their three layouts — vertical progression, editorial grid, alternating — with one photo per step panel, numbered badges and niche palettes when regenerated. Text is wrapped (word, then character for long compounds) and shrunk to fit; it never touches the 60 / 64 px margins; contrast ≥ 4.5:1 is checked on every render (ink `#1E2427`, cream `#FAF6F0`, rust `#8A3A1C`).
* **Numbered Pins on an article photo** (TASK-083, automatic — no new option): when the article states an exact count (H1 or a reliable numbered list), at least half of the Pins have a Listicle / Article Promise title with that number — in a project gallery (`project_listicle`) about 30 % of the Pins, rounded up, at least one (12 Pins → 4 numbered, 8 not; TASK-FIX-098) — and, in a project gallery, each of them is composed on one of the article's own photos (section photo, else the featured image; a photo used twice gets another crop): full-bleed photo cropped to 1000×1500, an opaque cream panel (rounded, inset 60 px; bottom or top depending on the crop variant) with the Pin title in Inter Bold 72→40 px, the number in rust (a leading number on its own line, about 1.9× larger), and the rust pill CTA only with a Destination URL. Badge / details label: "Numbered list (article photo)"; warning "Section photo unavailable: the article's featured image was used" when the fallback was used.
* **Article image text treatment** (v3.3.0 — TASK-088 reworked; article sources whose kind is Project ideas, or not detected; hidden for Tips & tricks and Article): one recommended card **AI-generated design** (badge "Recommended", selected by default: "The article photo is sent to the image model as a reference: it keeps the subject and designs the Pin with its title, number and CTA. One paid image generation per Pin."), then a collapsed `<details>` "Advanced: OmniFlow overlay or Photo only (no image generation)" with **OmniFlow overlay** (the TASK-087 panel) and **Photo only** in a 2-column grid (1 column on phones); it opens by itself when one of them is selected. The note reads "For numbered Pins made from the article's own photo, when the article lists an exact number of projects (for example "12 ideas"). The other Pins use AI Integrated. Every AI image is one paid image generation, made only when you generate the Pin's image." With AI-generated design a warning reads "AI-generated design uses one paid image generation per numbered Pin. Text inside the image may contain spelling or number variations." Pin details: "Text: OmniFlow overlay / AI-generated design · 1 paid image generation / Photo only"; an AI design shows the status "Designed by AI" and the unverified-text warning (unchanged). **Paid-image confirmation** (v3.3.0): "Generate all images (N)" on the article result cards and "Generate Images (N)" / "Retry" / "Regenerate" on `/pinterest/[id]` (all Pins without an image, or the selection) open a dialog "This action will generate N paid images. Continue?" where N counts each Pin's own mode (overlay / Photo only numbered Pins = 0, Step-by-step = 1 + panels, others = 1); with N = 0 the action runs directly. When a Pin's image fails, the toast names the Pin and the reason and says its previous image is kept.
* **Article kind** (TASK-FIX-089, automatic, article sources only): the source card shows a primary badge before the language — **Project ideas**, **Tips & tricks** or **Article** — and, for a tips article, counts "N tips in the article" instead of subjects. For **Tips & tricks**, the "Article image text treatment" group is hidden (it only applies to project galleries, and to sources without a detected kind), AI Integrated stays selected (the default mode, still changeable with every advanced setting), and a note under Visual format reads "Tips & tricks article: each Pin shows one tip, with an image created by AI Integrated. Article-photo options do not apply." with, when more than one Pin is requested and no composed format is chosen, a warning line "N Pins = N paid image generations (one per Pin), used when you generate their images."
* **Numbered Pins, v2** (TASK-087, automatic): the photo dominates and the text is a short visual summary — a compact cream panel (≤ 30 % of the height, about 17–18 % in practice; rounded, inset 60 px) with the article's number in a small rust badge, the Pin's own idea (its section subject, e.g. "Leaf-Imprint Trinket Dish") in Inter Bold 60→38 px on 2 lines at most, and the small rust CTA pill only with a Destination URL. The full Pin title is unchanged for Pinterest, the CSV and SEO; it is no longer drawn on the image. A landscape article photo (e.g. 800×600) is shown whole above the panel (or below it for the alternate variant) on a blurred copy of itself; a photo close to 2:3 fills the Pin from the centre with the panel on its calmer edge. Pins made before stay as they are and keep their layout when regenerated.
* Visual format display: a purple badge with the format name ("Hero", "Materials & tools", "Step-by-step", "Numbered list (article photo)"; tooltip with the sources and warnings) on composed Pins only — article result cards next to the source section, Pin grid of `/pinterest/[id]` under the diagnostics. Pin Details and article result cards also show a details line: "Visual format: <name>" with a status badge ("Composed by OmniFlow" / "Composition pending"), "Source: …" / "Sources: …, … and …" (article headings) and warnings (e.g. "Shows the first 5 of 7 steps"; Step-by-step v2: "Shows 3 of the article's 7 steps (first, middle and last)"). An older Step-by-step v2 Pin adds "Layout: Editorial grid · 3 step panels · 4 image generations" (`pin-visual-format-layout`), also in the badge tooltip. Classic, keyword and older Pins read "Visual format: Classic". There is no "Change visual format" action yet: "Regenerate image" keeps the format.
* After "Generate Pins" the page navigates to the same URL plus `&generationId=<id>` and shows the saved Pins below the form (a new generation each time — earlier ones stay in the history).

Result cards (`components/social/article-pin-results.tsx`): header "N Pins saved — Saved in your Pinterest generations." followed by the Pins' destination URL, or "No destination URL — add one with "Edit destination URL" on the generation page, or in the CSV." when there is none (each card shows its own link the same way), "Generate all images (N)" and "Open in Pinterest workspace (CSV)" (→ `/pinterest/[id]`, CSV export and scheduling unchanged). One card per Pin: number, readable angle badge (Curiosity, Problem → Solution, Listicle, Discovery, Article Promise), "Saved" badge, image thumbnail when generated, title, description, keyword chips, board (with section, or "(suggested — no board created)"), collapsible "Image prompt", the no-link notice, and the actions Copy title / Copy description / Copy keywords / Copy full Pin (title, description, keywords, board — never a link), Edit (inline title / description / keywords → `PATCH /api/pinterest/pins/[id]`), Regenerate this Pin (`POST /api/pinterest/pins/[id]/regenerate`, same angle; an existing image is kept), Regenerate text (TASK-076, `POST /api/pinterest/pins/[id]/regenerate-text` — title / description / keywords only, disabled while another card action runs) and Generate image / New image version (`POST /api/pinterest/generate-images` for that Pin). "Generate all images" opens a confirmation dialog ("This consumes AI image credits and Storage space… The article's featured image is never changed.") before calling the same endpoint for every Pin without an image. No image is generated automatically.

Article-grounded Pins (TASK-051): the "Source article" card also lists the subjects detected in the article ("N subjects in the article — each Pin shows one of them: …"), and each result card shows the Pin's source section as a badge next to its angle.

## Pinterest from an existing WordPress post (`/pinterest/from-wordpress`, TASK-051)

Entry points:

* **Pin source chooser** (`components/pinterest/pinterest-source-chooser.tsx`, `nav` "Pin source") under the header of `/pinterest` ("From keyword" current), `/pinterest/create` ("From OmniFlow WordPress article" current) and `/pinterest/from-wordpress` ("From existing WordPress article" current): three cards — From keyword → `/pinterest`, From OmniFlow WordPress article → `/wordpress/history` (open an article, then "Generate Pinterest content"), From existing WordPress article → `/pinterest/from-wordpress`. The current one has `aria-current="page"`. Without any connected WordPress site the third card is disabled (dashed, `aria-disabled`, no link) with "No WordPress site connected yet. Connect one in a project to turn your existing articles into Pins." and a "Connect a WordPress site" link to `/projects`. Links only: no request, no AI call.
* **Dashboard quick action** "Generate from existing WordPress article" (`/dashboard`, quick actions now 3 per row on large screens) → `/pinterest/from-wordpress`; disabled with the same message and "Connect a WordPress site" when no site is connected.
* History badges "From WordPress post" link back here. `app/(dashboard)/pinterest/from-wordpress/page.tsx`:

* No connected site → empty state "No WordPress site connected" + "Go to WordPress".
* Without `siteId` + `postId` → title "Pinterest from a WordPress post" and the picker (`components/social/wordpress-post-picker.tsx`): WordPress site select (project name — domain), "Title or keyword" input, Status select (Published / Drafts), Search. Results list: featured image thumbnail (or a file icon), title, date, status badge, up to two category badges, "Select". "Load more" pages by 10. Error messages from WordPress are shown inline (`role="alert"`); "No post matches this search." when empty. Note: "Posts are only read from WordPress — never modified. Drafts are listed only when the connected account can edit posts."
* With `siteId` + `postId` → the post is read (GET) and the same form as "Pinterest from an article" is shown: summary card titled "Existing WordPress post" (featured image, title, excerpt, language, keyword = the post title by default, status, date, categories, detected subjects, the verified **Destination URL** (the post's permalink, "used for every Pin unless you enter another one below") or an amber notice when none was found, "Choose another post"), project fixed to the site's project, language / Pins (default 5) / Content Stream + real boards only / generation mode and options unchanged, optional Destination URL field (blank = the post's link). Nothing is generated before "Generate Pins"; then the saved Pins appear below (`&generationId=`), with the same result cards (Regenerate this Pin re-reads the post).
* A post that cannot be used (not found, credentials rejected, not allowed, timeout, empty or password-protected) → "This post can't be used" + the reason + "Choose another post".
* Below the form (and the saved Pins), a **"Medium summary"** card (TASK-062): "A short summary of this post for Medium, ending with a link to it. Nothing is saved or published, and the post is never modified." + the Medium summary panel for the selected post (`{ wordpressPost: { siteId, postId } }`). Independent of the Pin generation.

# Loading State

While generating:

Display:

```txt
Generating Pins...
```

Show:

* Spinner
* Progress Message

Disable Form

---

# Results Page

Displayed after generation.

**Generate Medium summary** (TASK-064, `components/pinterest/generate-medium-button.tsx`) — outline button in the default action bar (after Export CSV) and in the selection bar (after "Generate WordPress Article"). It summarizes the **WordPress article the Pins were made from** (OmniFlow article or existing post) — the selection does not change the summary. Click → `POST /api/social/medium-summary` with `{ pinterestGenerationId }`, loading toast, spinner and "Generating Medium summary…" (disabled while running); saved → toast "Medium summary saved." and `/medium/<id>`; generated but not saved → warning toast and a dialog "Medium summary" with the result view (copy / download / regenerate); error → error toast with the server message. Pins created from a keyword: the button is disabled, with the tooltip and screen-reader text "These Pins were created from a keyword, not from a WordPress article: there is no article to summarize for Medium." Nothing is published.

---

## Generation Summary

Show:

```txt
Keyword

Language

Pins Generated

Credits Used

Model Used
```

---

## Pin Grid

Grid of cards, one per generated pin (responsive: 1/2/3 columns). Used on the Results page (`pin-table.tsx`) and on the Board Detail page (`board-pin-card.tsx`) — same visual pattern in both places.

Each card displays, read-only:

* Image (or "AI Generated" placeholder while no image exists yet)
* Title, truncated to 2 lines (`line-clamp-2`)
* Description, truncated to 3 lines (`line-clamp-3`)
* Board badge — shows the linked board's **current** name, joined live via `pins.board_id` (TASK-FIX-032), not the frozen `pins.board` text captured at generation time. Renamed boards update the badge without regenerating; a deleted board (`board_id` set to `null`, see `DELETE /api/boards/[id]`) shows "No board assigned" instead of the stale name. CSV export is unaffected — it still reads `pins.board`, the original AI-generated text, unchanged.
* Publish date (if scheduled)
* "Regenerate text + prompt" (TASK-076, TASK-099) — labeled outline button, always visible (desktop and mobile), on **every** card, with or without an image, whatever the source; same behavior as the overlay icon below (mode "text + image prompts": new title, description, keywords and image prompt, no image generated). Failure toast (TASK-082): the error names the field and ends with "The Pin was not modified.", with a "Try again" action when retryable

Selection bar (TASK-082, TASK-099, `components/pinterest/bulk-regenerate-text-dialog.tsx`): "Regenerate N Pins" (disabled with no selection) → dialog "Choose what to regenerate. Links, UTM, boards, sections and dates never change." with two explicit options (radio group, nothing runs before the confirm button):
* **Regenerate text + image prompts** (selected by default) — "New titles, descriptions, keywords and image prompts. No image is generated." Confirmation line: "One text AI generation per Pin (N): new titles, descriptions, keywords and image prompts. No image is generated — the current images are kept." Button "Continue".
* **Regenerate complete Pins** — "New texts and image prompts, then one new image per Pin (paid)." Confirmation line with the **exact** count: "This will generate exactly N paid images for M Pins, after one text AI generation per Pin. A Pin whose image fails keeps its previous text and image." (`planCompleteRegeneration()`: 1 per classic / AI Integrated / AI-generated design Pin, 0 for a numbered Pin on the article photo). Step-by-step Pins are listed in red as excluded ("N Step-by-step Pins are excluded (several images each): … Use "Regenerate text + image prompts" for them.") and are not sent. Button "Generate N paid images" (disabled when no Pin is eligible). No monetary estimate is shown: the product has no image price table.
Then "Regenerating text and image prompts… 2 of 5" / "Regenerating Pins… 2 of 5" with a progress bar, dialog not closable while running → summary (Regenerated / Failed / Not modified, each failed Pin with its reason — a failed image names its Pin —, the stop reason when a rate or trial limit ended the batch) with "Try again for N not regenerated" (complete mode: back to the confirmation with the new paid count) and Close. Pins run one at a time through the one-Pin route.

Results page only, hover-revealed:

* Selection checkbox (top-left)
* Regenerate image button
* Regenerate text icon (TASK-076, TASK-099, `components/pinterest/regenerate-text-button.tsx`, icon "T", accessible name "Regenerate text + image prompt for: <title>", tooltip "Regenerate text + image prompt (no image generated)"; Pins with an image only, like Regenerate image — the labeled button in the card body covers every Pin) — right after Regenerate image, disabled while that Pin's image regenerates. Calls `POST /api/pinterest/pins/[id]/regenerate-text` with `{ mode: "text-and-image-prompt" }`: spinner + disabled while running, a second click is ignored (ref guard); success → toast "Text and image prompt regenerated — image, link, board and schedule kept" and refresh; failure → `toastApiError()` with "Regeneration failed — the Pin was not modified" (safeguard problem + action, "Try again" when retryable). The title, description, keywords and image prompt change; the image does not.
* View image versions button (only shown when more than 1 version exists)

Fields are not editable inline — no character counters, no per-field inputs. Clicking the card anywhere outside the checkbox/image/action buttons opens the **Pin Detail Dialog** below (`cursor-pointer` + hover state signal this). Clicks on the checkbox, the image, or an image action button are stopped from bubbling up, so they trigger their own action instead of opening the dialog.

---

## Pin Detail Dialog

`components/pinterest/pin-detail-dialog.tsx` — shared between the Results page and the Board Detail page. Opened by clicking a pin card; read-only, does not duplicate card actions (Regenerate, selection). Exception (TASK-076): a small "Regenerate text" button sits next to the title (same component and behavior as on the card); on success the dialog shows the new title, description and keywords in place — the image, link, board and schedule shown are unchanged.

Shows the full, untruncated pin content:

* Full-size image
* Full title
* Full description
* Keywords, as tags
* Image Prompt — monospace block, scrollable independently of the dialog, labeled "Internal use, not exported" so it's unambiguous this field never appears in CSV export. A Copy button copies it to the clipboard.

The dialog itself scrolls (`max-h-[90vh] overflow-y-auto`) if its content is taller than the viewport.

---

## Destination URL (TASK-071)

**Destination URL** = the clean page a Pin links to, stored in `pins.link_url`. **UTM parameters** = tracking added to that URL only inside the exported CSV ("Add UTM tracking", TASK-070) — never stored, never shown as the Pin's URL.

* **Before generation** — `PinForm`, after "Board section": "Destination URL (optional)" (`#destination-url`, `type="url"`, placeholder `https://example.com/article/`), on every source (keyword, Research, OmniFlow article, existing WordPress post). Help: "The page every generated Pin links to. Saved as typed and never sent to the AI; UTM tracking is added only to the CSV export." (existing post with a permalink: "Leave blank to use the post's link shown above."). An invalid value shows "Enter a full destination URL starting with http:// or https:// (e.g. https://example.com/article/)." under the field and blocks the submit. Blank = no link, as before.
* **Existing WordPress post** — the summary card shows the verified permalink as "Destination URL: … — used for every Pin unless you enter another one below", or an amber notice "No public link was found for this post (not published yet, or its link could not be verified). The Pins will be saved without a destination URL unless you enter one below." After a generation without link, a warning toast repeats it. The post is only read (GET).
* **Generation page** (`/pinterest/[id]`, opened from History) — selection bar: **Add destination URL** (outline button, `components/pinterest/destination-url-dialog.tsx`) → dialog "Add destination URL — Applied to N selected Pins. Any existing URL is replaced; titles, descriptions, keywords and images are not changed.", one field, Cancel / Apply; one PATCH per Pin, success toast "Destination URL added to N Pins", partial failure "X of N Pins could not be updated. Try again.", page refreshed. Pin detail dialog: "Destination URL" block — the link (opens in a new tab) or "No destination URL — this Pin is exported without a link."; **Edit destination URL** → field + Save / Remove URL (when one exists) / Cancel, saved immediately.
* No AI call, no regeneration, WordPress never written.

## CSV Export

Button:

```txt
Export CSV
```

Downloads Pinterest-compatible CSV.

**Add UTM tracking** (TASK-070) — a checkbox, **checked by default**, next to every `ExportCsvButton` (generation page default bar, selection bar, board page) and a checkbox item under "Export CSV" in the History row menu (`HistoryActions`, the menu stays open when toggled). Checked: each non-empty "Link" cell gets `utm_source=pinterest&utm_medium=organic&utm_content=pin-XX`, XX = the Pin's 1-based row in that CSV (`pin-01`, `pin-02`…, `pin-100`). Built by `lib/analytics/utm.ts` `addPinterestUtm()` (standard `URL` API): earlier `utm_source` / `utm_medium` / `utm_content` replaced, other parameters kept with their original encoding, `#fragment` kept; empty, relative, invalid or non-http(s) links left as is (no URL invented). Unchecked: links exported exactly as stored. CSV only — `pins.link_url`, the database, WordPress and every other feature are untouched. The state is per button, not saved.

---

# WordPress Home (TASK-FIX-034)

Route:

```txt
/wordpress
```

Landing hub for the WordPress module — a 2×2 grid of generator cards, same visual language as the sidebar's disabled "Platforms" entries (Facebook / LinkedIn — Medium is active since TASK-063): grayed icon and text, a small "Soon" tag, `cursor-not-allowed`, no route. Only one card is active today:

* **1-Click Blog Post** (active) — links to `/wordpress/blog-post` (Options 1 and 3 below).
* **Bulk Article Generation** (disabled — future phase)
* **Super Page** (disabled — future phase)
* **Rewriter Tool** (disabled — future phase)

The sidebar's "WordPress → Generate" link still points at `/wordpress` — it now lands on this hub instead of the form directly, then the user picks a card. `?pinIds=` (Option 4, see below) is handled at this same `/wordpress` route, ahead of the hub, exactly as before — a Pinterest selection never sees the grid.

---

# WordPress Generator — 1-Click Blog Post (TASK-028, Options 1 and 3)

Route:

```txt
/wordpress/blog-post
```

Reorganized (TASK-FIX-040) into 6 stacked blocks, in this order — project context first, then the article's brief, then progressively more advanced/optional settings, ending with a read-only recap right above the submit button. No field from before this reorg was removed, and no default value or validation rule changed — this section only reorders what was already there and adds two purely-informational, read-only elements (WordPress connection status, matching Content Stream). Selected-pins mode (Option 4) is a separate entry point (reached via "Generate WordPress Article" from a Pinterest generation's selection toolbar, `?pinIds=` query param on `/wordpress`, not `/wordpress/blog-post`), not part of any block below.

## Visual system (TASK-FIX-040 visual finish + surface hierarchy pass)

Four visually distinct surface levels, all built from this app's existing semantic tokens (no hex, no new color):

1. **Page** — the layout's own `bg-background`.
2. **Workspace** — the 5 numbered blocks sit inside one `bg-muted/60 rounded-2xl` panel (`article-form.tsx`). `bg-muted` is already a very slightly violet-hued neutral in this app's tokens, reused as-is rather than inventing a new tint — it reads as a recessed panel, not another white card.
3. **Cards** — each block is its own real card (`rounded-2xl border border-border bg-card shadow-sm` — the same card convention already used elsewhere in the app, e.g. the project detail page). Every card's header uses the same shared layout (`components/wordpress/article-form-section-card.tsx`'s `SectionHeading`) on its own `bg-primary/5` fill: a discreet step number ("01"–"05"), a small Lucide icon inside a `bg-primary/15` violet-tinted square (the same treatment as the page's own hero icon — one accent color reused everywhere, never a different tint per section), a visible title, and a one-line description, separated from the card's content by a `border-t` divider. Project Context and Generation Summary additionally get a slightly stronger, violet-tinted border (`border-primary/30` + a light `ring-primary/15`) to read as "active context" / "recap" — still the one accent color, not a new palette. Advanced Options reuses the identical header/fill inside its `Collapsible` trigger (a real `<button>`, hover/focus-visible states, `aria-expanded`), with a chevron that rotates on open; its own sub-sections (Structure/SEO Keywords/External Linking) use `bg-muted/40` boxes so they read as distinct from the `bg-card` panel that appears once it's open.
4. **Fields & tiles** — every `Input`/`Textarea`/`SelectTrigger` in Project Context, Article Source, and Article Settings, plus each Generation Summary tile, gets a secondary fill via `FIELD_SURFACE_CLASS`/`SELECT_SURFACE_CLASS` (exported from `article-form-section-card.tsx`) passed through each field's own `className` prop — a per-usage override, not an edit to the shared `Input`/`Textarea`/`Select` components, so no other page in the app is affected.

## 1. Project Context

Always visible, first block. Groups everything about *where* the article will live:

* **Project** (select) — unchanged. Defaults to the user's default project, or the first one.
* **WordPress connection status** (read-only) — a small labeled row (`border-border/70 bg-muted/70`, tinted a bit stronger than a regular field so it reads as a distinct status strip against the card body): "WordPress" + a `Badge` reading "Connected" (success) or "Not connected" (secondary). When connected, the site URL is shown separately, in a smaller muted line, so it never dominates the card; when not connected, a "Connect WordPress" link to `/projects/[id]/edit` appears instead. A discrete warning, never a blocker — generation stays available either way, exactly as before this reorg (the generator never checked this before, and still doesn't gate on it).
* **Language** (select) — unchanged, resyncs to the project's `default_language` on project change.
* **Category** (`CategorySelect`, create/manage inline) — unchanged.
* **Content Stream(s) for this category** (read-only, shown only when at least one exists) — every `content_streams` row in the selected project whose `wordpress_category_id` matches the selected category, each as a small status-colored `Badge` (reusing `contentStreamStatusToBadgeVariant`). If several streams reference the same category, all of them are shown — never just one picked arbitrarily. Purely informational: this lookup never creates a new relation (the only underlying link is the pre-existing `content_streams.wordpress_category_id` column, Phase 2a) and has no effect on generation, saving, or publishing.

Both the WordPress site list and the Content Stream list are fetched once, server-side, for every project the user owns (`app/(dashboard)/wordpress/blog-post/page.tsx`) — switching Project client-side never triggers a new network request; the status/badges simply re-derive from the already-loaded props via two pure lookups (`lib/wordpress/project-context.ts`).

## 2. Article Source

The existing "Source" select (Keyword / External Source) and each mode's fields, unchanged:

* **Keyword** (Option 1, default): Keyword (text, required), Research Notes (textarea, optional, free-text SEO guidance).
* **External Source** (Option 3): "Input Type" select — **Link** (URL field) or **Paste text** (textarea, 12,000-character cap shown live under the field) — followed by a short explanatory line ("Used only as research context...") and a required confirmation checkbox ("I confirm I'm using this content as research inspiration for an original article, not to reproduce it") that gates the submit button. Research Notes is not shown in this mode.

## 3. Article Settings (Keyword mode only)

The 3 most-used Core Settings fields (TASK-FIX-034), always visible without expanding anything:

* **Article Type** — None, How-to guide, Listicle, Product review, News, Comparison.
* **Article Size** — None (default), Small (~1200-2400 words, 5-8 sections), Medium (~2400-3600 words, 9-12 sections), Large (~3600-5000 words, 13-16 sections).
* **Tone of Voice** — None, Friendly, Professional, Informational, Transactional, Inspirational, Neutral, Witty, Casual.

All default to "None" — leaving them untouched reproduces generation exactly as before TASK-FIX-034.

## 4. Advanced Options (Keyword mode only, collapsed by default)

A single disclosure panel (`Collapsible`, closed on every page load — no state persisted across visits) holding everything else that used to be always-visible:

* **Point of View** and **Target Country** — the other 2 Core Settings fields (TASK-FIX-034).
* **Structure** (TASK-FIX-035) — the Introductory Hook Brief (textarea + 5 presets: Question, Statistical or Fact, Quotation, Anecdotal or Story, Personal or Emotional) and the 9 three-state toggles (Non défini / Oui / Non): Conclusion, Tables, H3, Lists, Italics, Quotes, Key Takeaways, FAQ, Bold.
* **SEO Keywords** (TASK-FIX-036) — the tag input (up to 15 keywords, 60 characters each) and the "Générer avec l'IA" AI-suggestion button.
* **External Linking** (TASK-FIX-037) — the comma-separated Manual URLs field (up to 10 URLs).

None of these fields' defaults, validation, or effect on the AI prompt changed — only their default visibility did. Opening the panel never resends a request; the same client-side Zod validation and the same API payload apply whether it was opened or not.

None of the Core Settings/Structure fields are exposed as an AI-model choice (see `docs/DECISIONS.md` — model/provider selection stays role-based, Rule #11, not user-facing in this phase).

## Required fields and inline validation (TASK-FIX-056)

Only the fields the backend actually requires are marked: a red `*` after the label plus a screen-reader "(required)", `aria-required="true"` on the control, and a legend at the top of the workspace ("Fields marked * are required."). Keyword mode: **Project**, **Language**, **Primary keyword** (the field formerly labelled "Keyword"). External Source mode: **Project**, **Language**, **URL** or **Pasted Text**, and the confirmation checkbox (which still gates the submit button, unchanged). Article Type / Size / Tone, Research Notes and every Advanced Option stay optional — marking them required would change what the product accepts.

The form uses `noValidate` and its own Zod validation (the same schemas as the API routes). On an invalid submit no request is sent; each invalid field gets an inline error right under it (`<p id="<field>-error">`, linked via `aria-invalid` + `aria-describedby`) — e.g. "Select a project", "Select an article language", "Primary keyword is required", "Source URL is required", "One of the URLs is not a valid URL" — the alert above the button shows "Fix the highlighted fields before generating the article.", and the first invalid field in page order is scrolled into view and focused (Advanced Options opens itself first when that field lives inside it). After that first attempt the errors are recomputed from the current values on every change: they stay visible until the field is actually fixed, then disappear. Server-side validation errors use the same readable messages — Zod's raw "Invalid input: …" text is never shown.

"Let AI complete missing fields" (opt-in AI help filling empty fields) is **not implemented** — documented as a next step in `docs/TASKS.md`.

## 5. Generation Summary

A small read-only recap directly above the submit button, in the same accented card style as Project Context: the current Source (keyword text, or the URL/pasted-text length for External Source), Project name, Language, Category name (or "Uncategorized"), the chosen Article Settings (or "Default"), and — only when at least one is set — a one-line count of how many Advanced Options were customized. Each of the 5 values is its own small tile (`rounded-lg border` + the same secondary fill used by form fields), laid out 2-per-row on tablet/desktop and 1-per-row on mobile; a value that hasn't been set yet (empty keyword, no category, default Article Settings) is styled in a softer, neutral `text-muted-foreground` tone — never destructive/warning colors — so it reads as "not filled in yet," not as an error. Purely derived from state that already exists on the page; nothing here is sent to the API.

## 6. Submit

The error box (if any) uses a left accent bar (`border-l-4 border-l-destructive`) so it stays clearly visible without being alarming. The "Generate Article" button is full-width on mobile and right-aligned at its natural width on larger screens — never a sticky/fixed footer, just a wide, in-flow button.

Submit button reads "Generate Article" and its loading label warns generation can take up to a minute (2-3 AI text calls + up to 4 image calls, synchronous) — an extra summary call for External Source mode. Unchanged from before this reorg.

---

# WordPress Article (Results)

Route:

```txt
/wordpress/[id]
```

Displayed after generation. Header mirrors the Pinterest Results page (back link, keyword, language, word count, status badge). Body:

* Copy Markdown / Copy HTML / Download .md buttons (`components/wordpress/copy-export-buttons.tsx`) — shown whether or not the Project has a WordPress connection (since TASK-FIX-052; before, the Publish control replaced them when a site was connected). Below them, an "Include internal links" checkbox, on by default, enabled only when a WordPress site is connected (otherwise disabled with "Connect a WordPress site to this project to add internal links."). With the option on, Copy Markdown / Copy HTML call `POST /api/wordpress/[id]/export`: both copy buttons are disabled and the clicked one reads "Preparing export with internal links…" with a spinner (plus a loading toast); Download .md and the Publish control stay available. Then the result is copied (ClipboardItem with a pending blob to keep the click's user activation, `writeText` fallback) and the toast becomes "HTML copied with 3 internal links." / "Markdown copied without internal links.". No published post → info toast "No published articles available for internal linking. The export was copied without internal links."; no relevant post → "No relevant published articles found for internal linking. The export was copied without internal links."; WordPress or request failure → the original export is copied and a warning toast "Internal links could not be loaded. The original export was copied.". With the option off, the original export is copied locally with no request. Download .md always downloads the original Markdown. Nothing is computed while the page renders, and the stored article is never modified. Messages live in `lib/wordpress/export-copy-feedback.ts`
* Featured image (if generated)
* Meta description
* Quality report (`components/wordpress/article-quality-report.tsx`, TASK-FIX-046) — read-only card between the export/publish controls and the category editor: a Passed / Warnings / Issues found badge, a "N of M checks passed · X warnings · Y issues" summary with an "informational only" note, the Issues and Warnings lists, and a native `<details>` "All checks (M)" list (label, status icon + screen-reader status, message). No link or action — it never blocks export or publishing. Articles without a stored report show a dashed card "No quality report for this article". Collapsible since TASK-FIX-048 (`components/wordpress/quality-report-disclosure.tsx`, the only client part): the "Quality report" title is a toggle button (`aria-expanded`, `aria-controls`); the badge and summary stay visible, the lists are hidden when collapsed. Default: open for warnings, issues or no report; collapsed when every check passed. The viewer's choice is remembered per `generationId` in localStorage (`omniflow:quality-report-open:<id>`, read through `useSyncExternalStore`, in-memory fallback). Export, copy, category save and publish are separate components above/below the card and always available. Check "Outbound link" (`outbound_link`, TASK-FIX-057): passed with a verified external link, otherwise a warning with a fix — internal links are never counted, it is never an issue. Labels come from `lib/wordpress/quality-report-view.ts`
* Social Content Studio (`components/wordpress/social-content-studio.tsx`, TASK-044) — shown below the Quality report only when the generation and the article are `completed`. Title "Social Content Studio", subtitle "Turn this article into social content. Nothing is published without your confirmation and the article is never modified." A responsive grid (1 / 2 / 3 columns) of six platform cards built from `lib/social/platforms.ts`:
  * **Pinterest — Available**: "Generate Pinterest content" is a link (phase 2) to `/pinterest/create?source=wordpress&articleId=<id>` — see "Pinterest from an article" in the Pinterest Generator section. Nothing is generated or requested from this page.
  * **Medium — Available** (TASK-062): the card spans the full grid width (last row) and holds the Medium summary panel (`components/social/medium-summary-panel.tsx`, the studio's only client part) — see "Medium summary panel" below.
  * **Facebook — Available** (TASK-068): full-width card with the Facebook post panel (`components/social/facebook-post-panel.tsx`) — see "Facebook" below.
  * **Instagram, Reels, TikTok — Coming soon** (since TASK-068; "Planned" before): dashed muted cards with the status badge and a disabled outline button labeled "Coming soon". No click handler (no API call, no AI call, no database write). The card's `title` tooltip and a screen-reader text referenced by the button's `aria-describedby` explain "… content generation is coming soon."
* Medium summary panel (`components/social/medium-summary-panel.tsx`, TASK-062) — used in the Studio's Medium card and on `/pinterest/from-wordpress` (existing post selected). Button "Generate Medium summary" (spinner + "Generating Medium summary…", disabled while running) → `POST /api/social/medium-summary`. Error → red `Alert` with the server message. Result card: "N words" (subtitle + summary) · "CTA link: <exact permalink>" (or "none") · "Image: <exact image URL>" (or "none"), one warning `Alert` (`role="status"`) when there is no permalink ("No public link was found for this article… add the article URL yourself before publishing on Medium."), a second one when no public image of the article could be used, a scrollable preview (title, italic subtitle, the article image, summary with its subheadings, separator, CTA) rendered with `ArticleContent`, then outline buttons **Copy Markdown**, **Copy HTML** (clipboard `writeText` + toast), **Download Markdown** (`medium-summary-<title-slug>.md`), **Regenerate summary** (new request — a new history entry — replaces the result on screen). Since TASK-063 every summary is saved: the closing note reads "Saved to your Medium history. Never published…" with a link to `/medium/<id>`; when the save failed it reads "Not saved and never published: copy it now…" and a warning explains why (save error, or migration 045 not applied) — the content is still shown. Shared view: `components/social/medium-summary-result.tsx`; copy / download / request helpers: `components/social/medium-export.ts`.
* Rewrite article (`components/wordpress/rewrite-article-button.tsx`, TASK-046) — compact card right below the Quality report, shown only when the generation and the article are `completed` (`canRewriteArticle()`): title "Rewrite article", one line "Regenerate the full text with the same brief, settings, outline and images. Creates a new version.", outline button "Rewrite article". The button only opens a `Dialog` "Rewrite this article?" (same brief, project settings, language, tone, keywords, size and outline; images, slug and meta data kept; FAQ regenerated; Quality Gate re-run; one AI generation; current version unchanged; nothing published). Cancel closes it with no request. Confirm calls `POST /api/wordpress/[id]/rewrite` with `{ confirm: true }`: both buttons read "Rewriting…" (spinner on the primary one), a `role="status"` line says "Rewriting the article… this can take up to two minutes. Keep this page open.", and the dialog cannot be closed while it runs. Error → red `Alert` in the dialog + error toast ("… Your current version is unchanged."), the page stays. Success → success toast "New version created. The previous version is kept in your history.", copy warnings as warning toasts, then the new version opens at `/wordpress/<new id>?rewrittenFrom=<previous id>`, where an info `Alert` at the top reads "This is a rewritten version, not yet published to WordPress. The previous version is kept unchanged in your history: open the previous version." (link; the parameter is ignored unless it is a valid UUID different from the page id). Both versions are ordinary entries of WordPress History.
* Category editor (`components/wordpress/article-category-editor.tsx`) — a select reusing the same `CategorySelect` component as the generation forms (own lightweight "+ New Category" quick-create included), saves immediately on change via `PATCH /api/wordpress/[id]`. If the article was already sent to WordPress (`wp_post_id` set), a note explains the change only takes effect on the next publish/update — it never re-publishes automatically
* Publish control (`components/wordpress/publish-control.tsx`, shown only when the Project has a connected WordPress site) — a mode select (Save as Draft / Publish Now / Schedule, the last showing Date/Time fields) plus a submit button labeled after the selected mode. Below it: a send-status badge (`components/wordpress/wp-send-status-badge.tsx` — Not sent to WordPress / Sent as Draft / Published / Scheduled for [date] / Failed to send / Update failed), the last-published timestamp, a "View on WordPress" link when a `wp_post_id` exists, and the stored `publish_error` inline when the status is `failed`
* Rendered article (Markdown → HTML via `marked`, styled with Tailwind child-selector utilities — no typography plugin, see RULES.md Rule #30)

After a successful Save as Draft / Publish Now / Schedule, an info toast "N internal links added to older posts" appears when automatic internal links were inserted (TASK-FIX-051); internal-link problems (posts not loaded, URLs ignored) show as warning toasts like the Rank Math ones — never blocking. The article stored in OmniFlow and the reading view are unchanged: links are added only to the content sent to WordPress (and, since TASK-FIX-052, to the copied export when "Include internal links" is on).

Clicking Save as Draft/Publish Now/Schedule when the article already has a `wp_post_id` (i.e. it was sent before) opens a confirmation dialog first — informational, not blocking: it names when the article was last sent/scheduled and clarifies this action will *update* the existing WordPress post, not create a duplicate. `POST /api/wordpress/[id]/publish` already handles the update-vs-create case correctly regardless; this dialog exists purely so the user isn't surprised.

No Editorial Workflow selection UI here — a single generated article has nothing to multi-select, unlike Pinterest's batch of pins.

---

# Medium (`/medium`, `/medium/[id]`, TASK-063)

Sidebar **Platforms → Medium** (active; Facebook active since TASK-068; LinkedIn stays disabled). Saved Medium summaries of the user (`social_content_generations`, platform `medium`).

* **New Medium summary** (TASK-064, `components/social/new-medium-summary.tsx`) — card at the top of `/medium`, "Choose the article to summarize. It is only read — never modified — and nothing is published to Medium." Three source buttons (`aria-pressed`), same look as the Pin source chooser: **From OmniFlow WordPress article** ("Pick an article written by OmniFlow."), **From existing WordPress article** ("Pick a post already on your WordPress site." — disabled, dashed, with "No WordPress site connected yet…" and a "Connect a WordPress site" link when no site is connected), **From Pinterest Pins** ("Pick Pins made from an article — the summary is written from that article."). Choosing one opens its picker in place: OmniFlow articles → filter box + list of the 50 latest completed articles (title, project, date, Published / Not published badge, Select); existing post → the WordPress post picker (site, search, status, Select — handled in place instead of opening the Pinterest page); Pins → filter box + list of the 50 latest completed Pinterest generations made from an article (keyword, project, Pins count, date, Select; empty text explains that keyword Pins have no article). After Select: "Selected: <title>" + "Change", then the Medium summary panel ("Generate Medium summary" → result view, saved link); each successful generation refreshes the history below. Nothing is generated before the button.
* A "History" heading separates it from the filters and the list (item titles are `h3`).

* **`/medium`** (`app/(dashboard)/medium/page.tsx`) — `PageHeader` "Medium" (pen icon) + "Your saved Medium summaries. Copy or download them and paste them into Medium yourself — nothing is published automatically." Warning `Alert` when the table does not exist yet (migration 045 not applied). Filters (`components/social/medium-history-filters.tsx`, query string, page reset): **Project** (All Projects + the user's projects), **Source** (All sources / OmniFlow article / WordPress post / Pinterest generation), **Date** (Any date / Last 7 / 30 / 90 days), **Status** (All / Completed / Failed). Invalid values are ignored. List, newest first, 20 per page (shared `Pagination`): one card per summary — image thumbnail (≥ `sm`, the saved image URL, lazy), **title** (link to the detail), plain-text **preview** (≈ 220 characters, no Markdown / URL), meta (`components/social/social-content-meta.tsx`: platform badge, status badge, relative date, project, source label + source title linking to the article / post / Pinterest generation, "(source deleted)" when gone, CTA URL or "none", exact image URL or "none"), then the actions. Empty state: "No Medium summaries yet" + "Go to WordPress articles", or "No matching results" + "Clear filters".
* **`/medium/[id]`** — `ResourceHeader` (title, "Back to Medium"), the same meta, the actions, then the full preview (`ArticleContent` of the saved HTML: title, subtitle, image, summary, CTA). Another user's id, an invalid id or a non-Medium row → 404.
* **Actions** (`components/social/social-content-actions.tsx`): **Open** (list only), **Copy Markdown**, **Copy HTML** (clipboard + toast), **Download Markdown** (`medium-summary-<slug>.md`), **Regenerate** (same source through `POST /api/social/medium-summary`; disabled with a tooltip when the source was deleted; success → toast "New version saved to your Medium history." and the new detail page — the previous version stays; unsaved result → shown inline below with its warning; error → red `Alert`), **Delete** → dialog "Delete this Medium summary?" ("… removed from your Medium history. This cannot be undone. The source article, the WordPress post and any Pins are not affected.") with Cancel / Delete (destructive, spinner) → `DELETE /api/social/generations/[id]`, toast, list refreshed (detail → back to `/medium`).
* Nothing on these pages publishes to Medium or writes to WordPress.

---

# Facebook (`/facebook`, `/facebook/[id]`, TASK-068)

Sidebar **Platforms → Facebook** (active). Facebook **Pages** only — never a personal profile or a group. No scheduling (separate task). Nothing is published without the user's confirmation; the WordPress article is never modified.

* **Facebook post panel** (`components/social/facebook-post-panel.tsx`) — in the Studio's Facebook card and in "New Facebook post". Button "Generate Facebook post" (spinner + "Generating Facebook post…") → `POST /api/social/facebook-post`. Error → red `Alert`. Result card: warnings (`role="status"`: no public link → "can only be published without a link"; no public image → text-only post; save failed / migration 046 missing), the post text, the call to action, "Link: First comment / Main post / No link · N words · Not published", and **Review, edit and publish →** (link to `/facebook/<id>`, shown when saved). After a result the button reads "Generate another Facebook post".
* **`/facebook`** (`app/(dashboard)/facebook/page.tsx`) — `PageHeader` "Facebook" (thumbs-up icon) + "Facebook Page posts written from your WordPress articles. Review and edit them, then publish to your connected Page — only when you confirm." Then:
  * **Facebook Pages** card (`components/social/facebook-connections.tsx`): "Connect one or several Facebook Pages per project. Only Pages are supported — never a personal profile or a group. Each post is published on the Page you choose, and OmniFlow never publishes without your confirmation." Warnings when Meta is not configured on the server or migration 046 is missing; a red `Alert` with the fixed message of `?connect=error&reason=` (cancelled, state expired, missing permissions…). One block per project (TASK-102): project name, "No Facebook Page connected." or "N Facebook Page(s) connected", and **Connect a Facebook Page** / **Add another Page** (full-page link to the OAuth start route — never replaces the other Pages); then one bordered row per connected Page (`data-testid="facebook-project-pages"`, `data-page=<Page id>`): status badge (Connected / Connection expired / Access removed / Connection error), the Page name, "Page ID …", "First comments not allowed (permission not granted)" when relevant, "Reconnect this Page to publish on it again." when not active, and **Verify** (toast naming the Page), **Reconnect** (same Facebook Login, then select that Page again — refreshes it, no duplicate), **Disconnect Page** (dialog "Disconnect this Facebook Page?" — the project's other Pages stay connected; posts already published stay on Facebook and in the history; posts scheduled for this Page are not published while it is disconnected, never on another Page; how to remove OmniFlow from Facebook settings).
  * **Page picker** (after Facebook Login, `?connect=select&projectId=`): "Choose a Facebook Page for <project>" — "Only Pages you manage are listed. A new Page is added to the project's other Pages; selecting a Page already connected reconnects it." Loading line, then one row per Page (name, "Page ID …", "Already connected to this project" + button **Reconnect** instead of **Select** for a connected Page, "You cannot create content on this Page" + disabled button without `CREATE_CONTENT`), a warning when the first-comment permission was not granted. No Page → explanation and **Connect again with Business Portfolio access** (adds `business_management`, only on request). Select → toast "Facebook Page added to <project>." / "Facebook Page reconnected for <project>.", back to `/facebook`.
  * **New Facebook post** — the "New Medium summary" chooser (`components/social/new-medium-summary.tsx`, reused through `components/social/new-facebook-post.tsx`): same three sources (OmniFlow article, existing WordPress post, Pinterest Pins made from an article), intro "Choose the article to turn into a Facebook Page post. It is only read — never modified — and nothing is published until you confirm it.", then the Facebook post panel; the history refreshes after a generation.
  * **History**: the Medium filters (`MediumHistoryFilters` with `basePath="/facebook"`), a **Group by article** / **Show as a list** toggle (`?group=article` — groups the current page by article, header "<article title> · N posts"), and one card per post, newest first, 20 per page (each card also shows the angle badge and a line with the Page, the publication or scheduled date and **View on Facebook**): thumbnail, title (link), a **publication status badge** (Not published / Publishing… / Published / Published + comment / Partially published / Publication failed / Result being checked), plain preview, meta (`SocialContentMeta`), **Open**.
* **`/facebook/[id]`** (`FacebookPostWorkspace`, `components/social/facebook-post-workspace.tsx`) — `ResourceHeader` "Back to Facebook", the meta, then:
  * Status badges (publication + "Comment published" / "Comment: failed…") and "View on Facebook" when the post exists.
  * **Edit before publishing** (read-only "Published content" once published): Post text (textarea, "No link here — OmniFlow adds the article link where you choose below."), Call to action, **Article link** radio group — **First comment** ("The post is published without a link, then the Page adds the article link as the first comment. This is an editorial choice: it does not guarantee more reach."), **Main post** ("The article link is added at the end of the post text."), **No link**; options other than No link are disabled without a public permalink ("This article has no public WordPress link, so only "No link" is possible."). First comment text (only with First comment, "The exact article link is added after this text."). **Save changes** (enabled when something changed) → `PATCH /api/social/generations/[id]`; a URL in any field is refused with a clear message.
  * **Preview**: Page name, the exact text that will be posted, the selected image (or "No image: the post is published as text only."), the first comment by the Page (lead-in + exact link), **Copy post text**.
  * **Post image** (TASK-101, `components/social/facebook-image-variants.tsx`, under the preview, separated by a top border). **Layout (2026-11-19 redesign, display only):** header "Post image" + "N images · Choose the image for this post, or start a new post from any image." (locked: "Start a new post from any image.") with the global **Generate images** (outline, `ImagePlus`, spinner while running) on the right — apart from the per-image actions. Cards in a `ul` grid `repeat(auto-fill, minmax(min(100%, 12rem), 1fr))` — follows the real panel width, not the viewport (1 column on a phone, 2 in the 1440 px two-column workspace), never overflowing. Each card: 4:5 image (or icon + "Text only (no image)"), title clamped to 2 lines (full text in `title`), actions pushed to the bottom (`mt-auto`) so they line up across a row: **Use this image** (outline) above **Create new post** (primary blue, `FilePlus2`), both full width, wrapping instead of overflowing, ≥ 44 px tall below `md`; accessible names "Use this image: <label>" / "Create new post with this image: <label>". The card in use has a primary border + 2 px ring **and** a "Selected image" badge with a check on the image (not colour alone). **Use this image** is hidden when the post is locked or on the selected card. Lock line (muted box with a lock icon), by status: scheduled → "This post is scheduled, so its image is locked. To change it, cancel the schedule first."; publishing → "This post is being published, so its image can no longer change."; published / partial → "This post is already on Facebook, so its image can no longer change." — each followed by "You can still generate images and create a new post from any of them." (`publicationStatus` prop from the workspace, display only). Error / result / created alerts carry an icon. The original description: a grid of 4:5 cards — **WordPress image (default)** first (or "Text only (no image)"), then the generated variants (label = angle: Hero shot / Lifestyle scene / Close-up detail). **Generate images** opens a dialog titled "Generate image variants": "How many images?" 1 / 2 / 3 (toggle buttons), the angles, and the cost line "This makes N image generation call(s) (N unit(s) of your generation quota), counted even if an image fails." → **Generate N image(s)**. After the run: an info `Alert` "X of N images generated (N image calls counted). The post image did not change." + the failed positions. **Use this image** hidden (and the locked line shown) when the post is scheduled, publishing, published or partially published; **Generate images** stays available (it never changes the post). Every card with an image also has **Create new post** (always available, even on a published post): dialog "Create a new post with this image?" — a new, separate draft of the same article, its own text / CTA / first comment for that image, "This post stays exactly as it is" (+ "(it is scheduled)" / "(it is being published)" / "(it is already published)"), nothing published or scheduled; cost line "This writes 1 new post from the article: 1 text generation (up to 2 AI text calls…), counted as 1 generation of your hourly and trial limits. No image is generated — the image is reused." → **Write the new post** (disabled while running; one request id per confirmation, so a double click creates one post) → success `Alert` with **Open the new post**. A variant reused from the earlier post is labelled "<angle> (from the earlier post)".
  * **Posts from this article (N)** (TASK-101 extension / TASK-103, `components/social/facebook-article-posts.tsx`, under the workspace when the article has 2+ posts): one row per post — thumbnail (4:5) or "Text only", "This post" / **Open post**, angle badge, status badge, 2-line text preview, "Created …", Page "…", "Published …" or "Scheduled for …", **View on Facebook**. Without migration 050: "Image variants are not available yet (database migration 050 not applied)." The publish / schedule dialogs say "with the selected image" when a variant is used.
  * **Publish to your Facebook Page** (TASK-102): no Page → "No Facebook Page is connected to <project>. Connect a Facebook Page". While nothing holds a Page (no publication, a cancelled schedule or a failure without post): **Facebook Page** radio list (`data-testid="facebook-page-selector"`) — one option per connected Page (name, "(ID …)", status in amber when expired / revoked); pre-selected only when the project has one Page or the article's category is mapped to exactly one connected Page ("Suggested from the article category. You can choose another Page."); several mapped Pages → nothing selected + "This article's categories are linked to several Pages. Choose the Page for this post."; no mapping → nothing selected + "Choose the Page for this post."; an unusable chosen Page → "This Page must be reconnected before publishing. Reconnect"; after a cancelled / failed attempt on another Page: "The last attempt was for the Page "…"; nothing was published there.". Once a publication holds a Page (scheduled, publishing, published, partial, unknown): that Page only, frozen (name, ID, status) — or, if it is no longer connected, an amber line "Page: … (ID …) is no longer connected to <project>. OmniFlow never uses another Page for this post. Reconnect this Page". The preview header shows the target Page ("Choose a Facebook Page" when none). Then alerts for partial publication ("The post is published on Facebook, but the first comment was not. Use "Retry comment": the post will not be published again."), unknown result ("Retry" first checks the Page and never posts twice), failure (plain-language message), missing comment permission. Refusal `409 other_page_publication` (the post already holds another Page — e.g. published from a second tab): the confirmation / schedule dialog closes, the page refreshes and an amber `Alert` (`role="alert"`, `data-testid="facebook-other-page-refusal"`) shows "Nothing was published: this post already has its Page.", the server message (which Page, scheduled or published), "One post goes to one Page, so OmniFlow never sends the same post to a second Page. To publish this article on another Page, create a new post from one of its images, then choose the other Page on that new post." and an outline button **Create new post with this image** (link to `#facebook-post-image`, the "Post image" block). When the post holds its Page and the project has 2+ Pages, a muted note under the Page line: "This post stays on its Page. To publish the article on another Page, use Create new post with this image." (same link). Buttons, only the ones that apply: **Publish to Facebook** (disabled with unsaved changes — "Save your changes first." —, without a chosen Page — "Choose a Facebook Page first." —, without a usable Page or without the comment permission when First comment is chosen) → dialog "Publish to Facebook?" (Page name **and ID**, image or text only, first comment or not, the exact text) → **Publish now**; **Retry** (failed / unknown / interrupted post) and **Retry comment** (partial — the comment only), both enabled only when the publication's own Page is connected and usable (never another Page); **Delete** (dialog — a published post stays on Facebook). Footer: "Nothing is published without this confirmation. Scheduling is not available yet. The WordPress article is never modified."
  * **Schedule** (TASK-100, next to Publish to Facebook, same disabled rules): dialog "Schedule this post?" — Page name + ID, image / text only, first comment "once the post is live"; **Date**, **Time**, **Time zone** (native select of IANA zones, default = browser zone); live line "Publishes on <date time> (<zone>) (<UTC> UTC)" or the refusal (past, < 5 min, > 90 days, clock change); **Schedule post** / Close. Once scheduled: badge "Scheduled" + time, info alert "Scheduled for … on the Page … To edit the text, cancel the schedule first." (danger alert when the Page is no longer connected: "It will not be published (OmniFlow never posts to another Page). Reconnect that Page, or cancel the schedule and choose another Page."; amber alert when the same Page was disconnected then connected again: "It will not be published unless you confirm it: use "Reschedule" to keep it on this Page, or cancel it."), **Reschedule** (same dialog, "Save new time") and **Cancel schedule** (confirmation "Cancel the schedule?" — Keep the schedule / Cancel schedule). Cancelled: badge "Schedule cancelled", text editable, Publish / Schedule again. `/facebook` history shows the scheduled time next to the badge.

---

# WordPress History

Route:

```txt
/wordpress/history
```

Purpose:

Review previous WordPress article generations — the WordPress equivalent of Pinterest's `History` page, independent history (`wordpress_generations`, not `generations`).

## Filters

* Search by keyword (text input)
* Project (select)
* Language (select)
* Status (select — the AI generation status: `completed`/`processing`/`failed`/`pending`, not the WordPress send status)
* Category (select, scoped to the selected Project — disabled with a "Select a Project first" hint until a Project is chosen; changing or clearing the Project filter always drops the Category filter, since a category id is only meaningful within its own project)

## WordPress History List

One row per generation (card list, not a table):

* Selection checkbox
* AI generation status badge (`completed`/`processing`/`failed`/`pending`)
* Category badge ("Uncategorized" if none assigned)
* Send-status badge (`WpSendStatusBadge`, compact — see "WordPress Article (Results)" above for its states)
* Title (the generated article's title, falling back to the raw keyword if generation failed before producing one), linking to `/wordpress/[id]`
* Project name · Language · word count (article only) · relative date

Actions:

* Delete (hover-reveal, per row) — opens the same confirmation dialog as the bulk action below
* Bulk delete — select rows, then a selection action bar exposes "Delete (N)"

## Pagination

Same pattern as Pinterest History (TASK-FIX-002): 20 articles per page, Previous/Next preserving current query params, changing a filter resets to page 1, an out-of-range page redirects to the last valid page, controls hidden when there is only one page.

Empty states:

* No filters, zero generations ever → "No articles yet", links to the WordPress Generator
* Filters applied, zero matches → "No matching results", link to clear filters

---

# WordPress Categories (TASK-032)

Route:

```txt
/wordpress/categories
```

Purpose:

Manage WordPress categories as real entities, scoped per project — same purpose as Boards for Pinterest, but for WordPress articles. Assignment is always manual on both generation flows (keyword and pins); there is no AI suggestion anywhere.

One section per project, each listing that project's categories with inline rename and two-step confirm delete, plus a "New Category" button. Deleting a category never deletes its articles — they fall back to "Uncategorized" (`category_id` is nullable, `ON DELETE SET NULL`).

Compact cards (`components/wordpress/categories-manager.tsx`, `lib/wordpress/category-cards-view.ts`):

* Each project card is **compact by default**: chevron toggle, project name, site domain + "Connected" badge (or "No WordPress site"), category count, and the main actions ("Import from WordPress" when a site is connected, "New Category") — always visible.
* Expanded, the card shows its existing details unchanged: category list (rename / delete) and "Map to WordPress category". The details stay mounted while hidden, so loading and mapping behave as before.
* Toggle: a chevron button with `aria-expanded`, `aria-controls` (the details panel) and an accessible label "Show details for {project}" / "Hide details for {project}"; clicking the name / summary area also toggles (mouse shortcut). The action buttons sit outside that area and never toggle the card.
* "Expand all" / "Collapse all" above the cards (each disabled when already in that state).
* Open/closed state remembered per project in `localStorage` (`omniflow:wp-category-card-open:<projectId>`, `'1'` / `'0'`); new projects start compact. If storage is unavailable or throws, the toggle keeps working for the page view (in-memory copy).
* A `#project-<id>` link (Project detail page → Categories) opens that card. Creating or importing a category opens its card so the result is visible.
* Only the site URL / domain is shown — never a username, password or secret. Mobile: header wraps, no horizontal scroll.

The same category picker (`components/wordpress/category-select.tsx`) is also embedded directly in both generation forms, with its own lightweight "+ New Category" quick-create and a "Manage" shortcut — this page is the fuller standalone view, reachable from the sidebar.

Empty state: no projects yet → prompt to create a project first (a category must belong to a project).

---

# Pinterest Accounts (`/pinterest-accounts`, TASK-091)

**Look (TASK-095, validated mockup):** an `info` Alert "N accounts · Content Streams are linked to an account in the project page." beside "Add account"; account cards white with a visible border, title 18 px bold, status badge with dot + Business / Personal badge, card actions **Edit / Archive / Delete** as outlined buttons with labels (labels screen-reader-only on phones; Delete in `destructive-outline`); details in two columns; **three count tiles** (Content Streams — amber "add one" when an active account has none —, Boards, Sections); each board in its own block (grid icon, name, Active / Inactive badge, outlined icon actions with tooltips, red delete), "SECTIONS · N" then section **chips** (see DESIGN.md, Chips) and a dashed "+ Section" chip; legacy boards: a `warning` Alert plus "Attach to an account" on each board (opens the board dialog).

Sidebar "Pinterest → Accounts". Header "Pinterest Accounts" + "Project → Pinterest Account → Content Stream → Board → Section. Entered by hand — no Pinterest login." With several projects, a row of project buttons (`?project=`, default project first); no project → empty state with "Create Project". Also linked from a project's Quick Links ("Pinterest Accounts").

* Toolbar: "N accounts · Content Streams are linked to an account in the project page." and "Add account".
* One card per account (`data-testid="pinterest-account-card"`): name, status badge (Active / Paused / Archived), Business / Personal, then Username, Profile ("Open" link), Main niche, Website, Language / market, "Streams · Boards · Sections" counts, the account's Content Stream names and the notes. Edit (pencil), Archive / Restore and **Delete** (trash, TASK-094 — also on archived accounts) icons.
* "Boards" list inside the card ("Board" button adds one to this account): each board with an "Inactive" badge when needed, Activate / Deactivate (power icon), Edit (name, account, active), **Delete** (trash → the existing "Delete Board" dialog), and its sections as small buttons (struck through when inactive — click to rename or (de)activate), each with a small × **Delete section**, plus "+ Section".
* "Boards without an account (legacy)" (dashed card): boards never linked; edit one to attach it to an account — never done automatically.
* "Archived accounts" at the bottom, same cards with Restore.
* Dialogs: **Add / Edit Pinterest account** (Name; Username, Profile URL, Main keyword / niche, Website URL, Language, Market, Account type, Status in a 2-column grid on desktop, 1 column on mobile; Notes; "OmniFlow never asks for a Pinterest password, cookie or token."), **Add / Edit board** (exact Pinterest name, account select incl. "No account (legacy)", Active checkbox; TASK-093 — when adding: a "New board" / "Existing board (n)" switch when the project has legacy boards, "Existing board" = a select of this project's boards without account + the account, button "Attach board" (`PATCH /api/boards/[id]`); a typed name already used in the project (case-insensitive) shows an amber notice (`data-testid="board-name-conflict"`): legacy board → "Attach to <account>", board of the same account → said so, board of another account → that account named, "Edit it from that account to move it"; "Create board" disabled while the exact name is taken). The same dialog opens from the project workspace's "+ Board"), **Add / Edit section** (exact name, "No "/"…", Active checkbox when editing). Toasts on success / error; API errors (duplicate name, board used by another account's stream) shown in the dialog. **Delete dialogs** (TASK-094, `DeleteConfirmDialog`): title, "This will permanently delete "<name>". This action cannot be undone.", a list of consequences (`data-testid="delete-consequences"`) — account: its boards and Content Streams stay in the project without account (legacy), sections / destinations / Pins kept; section: destinations on it removed, Pins keep their section name — then the same typed confirmation as boards and projects (type SUPPRIMER), Cancel / Delete (destructive).

---

# Boards

Route:

```txt
/boards
```

Purpose:

Manage Pinterest boards as real entities. Boards are created automatically when a generation's suggested board name doesn't match an existing one, or manually via "New Board".

---

## Filters

* Project (select, "All Projects" default)
* Search by name (text input)

---

## Pagination

Same pattern as History (TASK-FIX-031): 20 boards per page, Previous/Next preserving current query params, changing a filter resets to page 1, an out-of-range page redirects to the last valid page, controls hidden when there is only one page.

---

## Boards List

Card grid, one card per board:

* Name
* Project
* Pin count
* Actions (Edit, Delete)

Empty states:

* No projects yet → prompt to create a project first (a board must belong to a project)
* Has projects, no boards yet → prompt to create a board manually (boards are otherwise created automatically during generation)

---

## Board Detail

Route:

```txt
/boards/[id]
```

Shows:

* Board name, project, pin count
* Export CSV (this board's pins only)
* Edit / Delete actions
* Pin grid (image, title, description) — read-only, no selection or regeneration since pins here may span multiple generations

---

## New / Edit Board

Route:

```txt
/boards/new
/boards/[id]/edit
```

Fields:

* Project (select, create only — fixed after creation)
* Name

---

# History

Route:

```txt
/history
```

Purpose:

Review previous generations.

---

## Filters

* Project
* Board (scoped to the selected project; changing Project clears the Board filter)
* Language
* Date Range

---

## History Table

Columns:

| Column   |
| -------- |
| Keyword  |
| Language |
| Pins     |
| Credits  |
| Date     |
| Status   |

Actions:

* View
* Export CSV Again

## Source WordPress article badge

Only on Pinterest generations created from a WordPress article (`generations.source_wordpress_generation_id`, TASK-044 phase 2) — keyword generations and rows before migration 040 are unchanged. Rendered next to the status badge by `components/history/wordpress-source-badge.tsx`:

* Source readable → a link badge "From WordPress · <article title>" to `/wordpress/[id]` (native link, keyboard focusable, visible focus ring, screen-reader text "source article:"); long titles are truncated visually (`md:max-w-64`, CSS ellipsis) with the full title as tooltip.
* Source id set but the article is not owned / readable or has no article row → plain text "WordPress article unavailable", no link. A deleted article nulls the column (ON DELETE SET NULL), so the row falls back to the keyword display.
* Data: `getGenerationsWordPressSource()` (`lib/queries/wordpress-source.ts`), at most 3 grouped queries per page (never per row), explicit `user_id` filters on top of RLS; any error (e.g. 040 not applied) → no badge.
* The opposite direction ("n/m pins → WordPress", `WordPressUsageBadge` / `lib/queries/wordpress-usage.ts`) is independent and unchanged.

---

# Guide

Route:

```txt
/guide
```

Purpose:

User-facing documentation explaining how each shipped feature works — distinct from `docs/*` (developer-facing). Content lives in `lib/guide/content.ts` (`guideSections`).

Layout:

* Anchor chip row at the top — one per section, jumps to that section's card
* One card per section: icon, title, one-line summary, bullet points
* Static content, no data fetching — Server Component

* "Connecting WordPress" (`#wordpress-connection`, just before "WordPress Publishing") — Application Password setup and troubleshooting ("combination rejected" = wrong username; `curl.exe` instead of `curl` in PowerShell). Never contains a real password or identifier; covered by `tests/renderer/guide-wordpress-connection.spec.ts`

Must be updated whenever a user-facing feature ships (see CLAUDE.md Documentation Discipline).

---

# Credits

Route:

```txt
/credits
```

Purpose:

Monitor credit usage.

---

## Summary Card

Show:

```txt
Current Balance
```

---

## Transactions Table

Columns:

| Column      |
| ----------- |
| Date        |
| Type        |
| Credits     |
| Description |

---

# Billing

Route:

```txt
/settings/billing
```

Purpose:

Manage subscriptions.

Show:

* Current Plan
* Credits Remaining
* Upgrade Plan

Actions:

* Purchase Credits
* Manage Subscription

---

# Settings

Route:

```txt
/settings
```

Purpose:

Application preferences.

---

## General Settings

Fields:

* Default Language
* Default Pins Count

---

## AI Settings

Display only:

```txt
Current AI Provider

Current Model
```

User cannot change provider in MVP.

---

# Components

## Shared Components

### AppShell

Contains:

* Sidebar
* Topbar
* Content Area

---

### PageHeader

Contains:

* Title
* Description
* Actions

---

### DataTable

Reusable table component.

Used in:

* Projects
* History
* Credits

---

### EmptyState

Used when:

* No projects
* No generations
* No credits history

---

### LoadingState

Reusable loading component.

---

### ErrorState

Reusable error component.

---

# Notifications

Use toast notifications.

Success:

```txt
Generation completed.
```

Error:

```txt
Generation failed.
```

Warning:

```txt
Insufficient credits.
```

---

# Image Generation

Available on results page when generation status is "completed".

## Generate Images Button

States:

```txt
none — "Generate Images" enabled
processing — "Generating..." disabled with spinner
completed — "Images Generated" success state
partial — "Retry Failed" warning state
failed — "Retry" error state
```

## Image model selector (TASK-105)

An "Image model" select sits right before the Generate Images / Regenerate (n) / Retry (n) button (same row, wraps on mobile; full-width trigger below `sm`, 18rem (`sm:w-72`) from `sm`, full name as tooltip). Its menu opens below the field (not over it), starts at the field's left edge, is up to 26rem wide (wider than the field when needed) and never wider than the space left in the viewport (`--available-width`, no horizontal scroll at 375 px); each option's name / provider · price / reason wrap on several lines, the check keeps its own right space and is aligned with the first line. Keyboard: Base UI select (Enter / Space opens, arrows move, Escape closes without changing the value). Options: **Default (current routing)** first (pre-selected; names the server's current photo / text models), then each catalog model with its name, provider and price label (`~$0.048/image`, `~$0.020/image + $0.008/reference`, `Variable (token-based, $30/M output tokens)`, `Variable / to be confirmed` (Seedream 5.5: price tier not confirmed) or `Price unknown`). A model without a configured server key, disabled in the catalog, or unable to serve the selected Pins (e.g. no reference image for an AI-generated design) stays listed but disabled, with the reason (never a secret). Changing the select calls nothing.

Retry (status partial / failed, no selection): the select is locked on the model of the first request; to use another model, select the Pins and regenerate them.

Confirmation (before any paid call, existing dialog extended): title "Generate images?" / "Retry images with the same model?", the existing sentence "This action will generate N paid images. Continue?", then a summary — Model (name, provider, model id), Images (paid images, and how many carry a reference image), Format (Pinterest 2:3 JPEG, then one size line per kind of Pin in the request — "Expected 1000×1500 JPEG: the model is asked for 1024×1536 (a requested size, not a provider guarantee). Checked on receipt; a smaller image keeps its own size, never enlarged", "Size observed in tests: 832×1248 (2 real calls with these settings, 2026-12-07), below 1000×1500. Not guaranteed for later calls; the size received is stored as is when smaller, never enlarged", "Expected 1000×1500 JPEG from the size observed in tests (not guaranteed for later calls) …", "Final size not guaranteed: 1000×1500 if the model returns at least that, otherwise its own size (never enlarged)" or "Composed Pins: OmniFlow renders the layout at 1000×1500; each model photo is fitted into its panel (enlarged if smaller)" — then "Request: 2:3 · 1K"; TASK-105 follow-up 3), Quota (1 image request of 20 per hour), Estimated cost (`~$0.144 (estimate)`, or "Variable — billed per token, not known before generation", or "Variable / to be confirmed — the price tier that applies is not confirmed yet", or "Unknown — no verified price for this model"; plus "Prices checked <date>. Estimate only: the provider bills the real cost."). Cancel closes and calls nothing; Continue is disabled while the request starts (one request per click).

Single Pin "Regenerate image" (icon button on the Pin card): opens "Regenerate this image?" with the same select inside the dialog and the same summary; a numbered Pin rendered on the article photo (no paid call) regenerates directly as before.

## Image Thumbnails

PinTable displays image thumbnails when media_url exists.

Thumbnail size:

```txt
64x96px (vertical Pinterest ratio)
```

---

# Scheduling

Available on results page when generation status is "completed".

## Schedule Dialog

Triggered by "Schedule Pins" button.

### Mode Selector

```txt
Spread by Days
Spread by Hours
```

### Fields (Days Mode)

* Start Date (date picker, no past dates)
* Start Time (time picker)
* Frequency: Daily, Every 2 Days, Every 3 Days, Weekly, Every Weekday (Mon-Fri)

### Fields (Hours Mode)

* Start Date (date picker, no past dates)
* Start Time (time picker)
* Interval: 30 minutes, 1 hour, 2 hours, 4 hours

### Preview

Shows first 5 pins with calculated dates + "N more" count, computed and displayed in the browser's IANA zone, with the line "Times in Europe/Madrid" (`data-testid="schedule-time-zone"`, TASK-048). That zone is sent with the request (`timeZone`); the server converts the typed time to UTC once. A time that does not exist in that zone (daylight-saving change) shows no preview and the API refuses it with a message.

### Actions

* Apply Schedule — sets publish_date on all pins
* Clear Schedule — removes all publish_date values
* Cancel — closes dialog

### PinTable Integration

Publish Date column shown conditionally when any pin has a date — the stored UTC instant displayed in the browser's zone (13:00 typed in Madrid → 13:00 shown).

### CSV Integration

publish_date exported as `YYYY-MM-DDTHH:mm:ss` **in UTC** (no suffix), from UTC getters only — never the browser's local hour (TASK-048). Pinterest reads this offset-less value as UTC and shows it in the account's zone: 13:00 Madrid → stored `11:00Z` → CSV `2026-09-22T11:00:00` → 13:00 on Pinterest (to confirm with the manual import test, see TESTING.md).

---

# Legal pages (TASK-069)

Public pages (no session needed, also reachable when signed in): `/terms`, `/privacy`, `/gdpr`, `/cookies`, `/data-deletion`, `/legal-notice`. Route group `app/(legal)/` — a minimal header (OmniFlow mark → `/`), a centered reading column (`max-w-3xl`), and `SiteFooter`. Content lives in `lib/legal/content.ts` (operator details as `[…]` placeholders until the founder fills them), rendered by `components/legal/legal-document.tsx`; the route list (`lib/legal/routes.ts`) feeds the footers and the session proxy.

* `SiteFooter` (`components/layout/site-footer.tsx`): © year + legal links — on the auth pages (below the card) and the legal pages.
* Dashboard: the sidebar footer lists the same links (small, muted), above the app version.
* Register: "By creating an account, you agree to the Terms of Service and acknowledge the Privacy Policy" below the form.

---

# Responsive Rules

Desktop First.

Minimum supported width:

```txt
1024px
```

Mobile support:

* View Results
* View History

Generation workflow optimized for desktop.

---

# Future Screens

## Planned (in roadmap)

* WordPress Generator — Option 2 (TASK-028, Options 1, 3, and 4 implemented)
* Admin Dashboard — Users & Roles (TASK-030)

## Not MVP

Do not implement yet.

* Pinterest Publishing
* Pinterest OAuth
* Team Management
* Analytics Dashboard
* Mobile App
