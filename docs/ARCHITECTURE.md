# ARCHITECTURE.md

# Architecture Overview

OmniFlow es una plataforma de generación de contenido mediante IA construida como un monolito modular con Next.js y Supabase.

Pinterest fue el primer módulo implementado. WordPress (Option 1) es el segundo. La arquitectura reutiliza lo que ya es genérico (Brand Profile, Navigation, AI Engine) y acepta duplicación razonable en la parte específica de cada generador — ver "Multi-Generator Strategy" más abajo.

El MVP actual cubre generación de contenido Pinterest, generación de imágenes, programación y exportación CSV.

---

# Product Vision

OmniFlow es un espacio de trabajo inteligente de contenido.

No es un generador de pines. Es una plataforma donde cada módulo sigue el mismo pipeline:

```txt
Research → Analyze → Generate → Review → Images → Schedule → Export
```

Pinterest implementa este flujo. WordPress (Option 1) implementa una variante propia (outline → article → images), no una reutilización directa — ver "Multi-Generator Strategy".

---

# High-Level Architecture

El pipeline completo del producto:

```txt
Project (Brand Profile)
↓
Research                  (Implemented — TASK-023)
↓
Content Analyzer          (Implemented — TASK-024)
↓
Generator                 (Implemented — Pinterest)
↓
Editorial Review          (Implemented — TASK-020)
↓
Image Generation          (Implemented)
↓
Scheduling                (Implemented)
↓
Export                     (Implemented)
↓
History                   (Implemented)
```

No todas las fases están implementadas. Cada una se desarrollará siguiendo el roadmap definido en TASKS.md.

---

# Module Architecture

```txt
OmniFlow
│
├── Core Platform
│   ├── Brand Profile
│   ├── Content Analyzer
│   ├── Editorial Workflow
│   ├── Image Generation
│   ├── Scheduling
│   ├── Export
│   └── History
│
├── Pinterest              (Implemented)
│
├── WordPress              (Implemented — TASK-028 Option 1; Options 2/3 Planned)
│
├── Facebook               (Future)
│
├── LinkedIn               (Future)
│
└── Medium                 (Future)
```

Todos los módulos reutilizarán la misma arquitectura base: Brand Profile, Content Analyzer, Editorial Workflow, Navigation, Scheduling y Export.

---

# Technology Stack

| Layer            | Technology              |
| ---------------- | ----------------------- |
| Frontend         | Next.js 16 (App Router) |
| Backend          | Next.js Route Handlers  |
| Database         | Supabase PostgreSQL     |
| Storage          | Supabase Storage        |
| Authentication   | Supabase Auth           |
| AI Engine        | lib/ai (provider-agnostic) |
| Text & Vision AI | OpenRouter (via AI Engine) |
| Image Generation | OpenAI gpt-image-1 (via AI Engine) |
| Payments         | Stripe                  |
| Async Jobs       | Inngest (deferred, MVP is synchronous) |
| Hosting          | Vercel                  |

---

# AI Architecture

## AI Engine

El código de negocio nunca llama a un proveedor de IA directamente (ni OpenRouter, ni OpenAI, ni ningún futuro proveedor). Toda IA pasa por el AI Engine (`lib/ai/`), que centraliza configuración, selecciona provider/modelo, y expone una interfaz única al resto del proyecto:

```txt
generateText()
analyzeImage()
generateImage()
```

Ninguna otra parte del proyecto debe importar un SDK de proveedor. Flujo obligatorio:

```txt
UI
↓
API Route
↓
Business Logic
↓
AI Engine (lib/ai/engine.ts)
↓
Service (role resolution)
↓
Provider Adapter
```

### AI Roles

El AI Engine expone cuatro roles. Un rol representa una capacidad de negocio, nunca un proveedor concreto:

| Role   | Responsabilidad                                              | Provider actual | Modelo actual           |
| ------ | -------------------------------------------------------------- | ---------------- | ------------------------ |
| FAST   | Generación de contenido (mayoría de las llamadas IA). Produce el Pinterest Package. | openrouter | google/gemini-2.5-flash |
| SMART  | Reservado para funcionalidades futuras: SEO Articles, AI Agents, Content Research, razonamiento complejo. Sin uso en el MVP Pinterest. | openrouter | google/gemini-2.5-flash |
| VISION | Análisis de una imagen de referencia cuando el usuario la proporciona (TASK-013). No se usa para generar imágenes. Invocado desde `app/api/pinterest/generate/route.ts` cuando `referenceImageUrl` está presente. | openrouter | google/gemini-2.5-flash |
| IMAGE  | Generación de imágenes Pinterest. Nunca recibe un keyword directamente, solo el prompt ya construido por el Prompt Engine. | openai | gpt-image-1 |

Cada rol se configura de forma independiente vía variables de entorno (`AI_<ROLE>_PROVIDER`, `AI_<ROLE>_MODEL`), con valores por defecto en `lib/ai/config.ts`. Cambiar de proveedor o modelo es un cambio de configuración, no de código.

**Outline WordPress (`AI_OUTLINE_MODEL`, 2026-09-26)**: el paso outline de los tres generadores WordPress (keyword, pins, URL) usa el rol de texto `OUTLINE` (`lib/ai/services/text.ts`), resuelto por `getOutlineConfig()` (`lib/ai/config.ts`) desde `AI_OUTLINE_PROVIDER` / `AI_OUTLINE_MODEL`. No es un quinto `AIRole`: sin `AI_OUTLINE_MODEL` (o vacío) se usa la configuración FAST completa, idéntica al comportamiento anterior. Mismo `reasoning.effort = minimal` que FAST. El artículo completo, el enlace externo, el resumen de fuente, las sugerencias de keywords y Pinterest siguen en FAST. Cada generación registra en los logs del servidor el provider/modelo del outline y del artículo (`logWordPressTextModel()`), nunca una clave.

**Excepción IMAGE (TASK-034)**: cuando un pin tiene `visual_format = 'text-overlay'`, `lib/ai/services/image.ts` ignora `AI_IMAGE_PROVIDER`/`AI_IMAGE_MODEL` y fuerza el provider `openrouter` con el modelo `AI_IMAGE_MODEL_TEXT` (por defecto `google/gemini-3.1-flash-image`), reutilizando `OPENROUTER_IMAGE_API_KEY` — gpt-image-1 (OpenAI) no es fiable para texto legible en la imagen. Sigue siendo la única puerta de entrada IA (Rule #10): la decisión de routing vive dentro de `lib/ai/services/image.ts`, ninguna ruta ni componente la conoce.

### Provider Abstraction

```txt
lib/ai/
  types.ts            AIRole, AIProvider, AIRoleConfig, ChatMessage
  config.ts            getRoleConfig(role) — resuelve provider/modelo por rol
  engine.ts             facade: generateText, analyzeImage, generateImage
  niche-visual-conventions.ts   getNicheVisualConvention(niche) — framingMode/allowTextOverlay/styleGuidance por niche (TASK-034), alias/case-tolerant (Niche Profiles Phase 1)
  prompts/
    vision-style-analysis.ts   buildVisionStyleAnalysisPrompt() — instrucciones VISION para TASK-013 (solo estilo, nunca composición)
    wordpress-*.ts       prompts del generador WordPress (TASK-035+)
  providers/
    openrouter.ts       chatCompletion(), visionCompletion()
    openai.ts           generateImage()
  services/
    text.ts             generateText({role, messages, maxTokens, temperature})
    vision.ts           analyzeImage({imageUrl, instructions, maxTokens})
    image.ts             generateImage({prompt, size})
  prompt-engine/
    engine.ts           buildImagePrompt(pinterestPackage, version)
    presets.ts           directivas de calidad, constraints negativos, variation directive
    templates/
      photography-styles.ts   estilo fotográfico inferido por categoría/nicho

lib/vision/
  context.ts             buildImageAnalysisContext(analysis) — mismo shape que lib/analyzer/context.ts::buildAnalysisContext() (TASK-024)
```

Providers no usados hoy (FAL, Highfield, Anthropic, Gemini, Ollama) pueden añadirse implementando un nuevo archivo en `providers/` y registrándolo en el `switch` del service correspondiente — sin tocar rutas ni componentes.

### Pinterest Package

El Pinterest Package es la salida estructurada del rol FAST para cada pin: `title`, `description`, `keywords`, `board`, `image_prompt`, `visual_format` (`photo` / `text-overlay`, TASK-034), `overlay_text` (nullable, solo cuando `visual_format = text-overlay`), `title_banner_template`/`cta_banner_template` (TASK-FIX-024, ver más abajo). Es el mismo shape que ya devuelve `lib/prompts/pinterest-pins.ts`. El Prompt Engine transforma el Pinterest Package en un prompt optimizado para el rol IMAGE; nunca conoce al proveedor final.

**Nota (TASK-FIX-024)**: ningún texto en imagen se pide ya al modelo IMAGE — ni el hook de título ni el bandeau CTA. Ambos se componen de forma determinista en código después de la generación (`lib/pinterest/compositing.ts`), así que `buildImagePrompt`/`presets.ts` no tienen ninguna rama según `visual_format` (ver TASK-FIX-018/019/020 más abajo).

### Banner Templates (TASK-FIX-024 / TASK-FIX-025)

Cada bandeau on-image (hook de titre en haut, CTA "save this pin" en bas) conserve une forme SVG statique dans `lib/pinterest/banner-templates/*.svg` — `clean-band`, `ribbon`, `pill`, `torn-paper`, `corner-tag` — chargée par un chemin littéral afin que Next.js l'inclue dans le build serverless. La sélection initiale du template reste faite par FAST, puis restreinte par la niche côté serveur.

TASK-FIX-025 remplace la partie typographique de ce mécanisme sans changer le choix initial des formes. Les SVG statiques ne contiennent plus le texte final : `banner-templates/index.ts` déclare, dans le même repère de référence 1024, la zone de texte, les paddings, l'alignement et les limites HEADLINE/CTA propres à chaque forme. `lib/pinterest/text-layout.ts` mesure et rasterise le texte avec Sharp/Pango et deux TTF Inter versionnés (`@expo-google-fonts/inter`, SemiBold pour CTA et Bold pour headline), effectue le wrapping aux limites de mots et vérifie les limites avant composition. `pill` et `corner-tag` retombent explicitement sur `clean-band` si leur zone est insuffisante ; l'échec du fallback produit une `BannerCompositionError`, jamais une troncature silencieuse. Forme et texte sont mis à l'échelle une seule fois dans le repère pixel de l'image, pour 1024×1536 comme pour 1000×1500.

Le chemin principal reste explicitement : **AI image generation → SVG/Sharp deterministic text rendering**. Cette séparation garantit le texte exact, la reproductibilité, le contrôle typographique et du layout, la prise en charge multilingue et un coût inférieur à une régénération IA pour corriger uniquement du texte. Le texte intégré directement par un modèle IMAGE n'est pas supprimé comme possibilité future : il reste une option expérimentale éventuelle, mais n'est pas le chemin de production principal.

### Local Contrast + Simple Safe Areas (TASK-FIX-026 / Phase 2)

`lib/pinterest/local-contrast.ts` analyse directement le buffer généré, sans réseau. Pour chaque zone candidate, une grille locale calcule la luminance moyenne, le contraste entre percentiles 10/90, la variance de luminance et l'edge density. `visualComplexity` combine uniquement variance et densité d'arêtes ; ce terme ne signifie pas et ne doit jamais être présenté comme une détection de sujet.

Le headline possède deux candidats : haut, puis bas dans une bande réservée au-dessus du CTA. Le CTA conserve un unique candidat bas. Les safe areas sont proportionnelles (5% horizontal, 4% vertical) et les bounding boxes globales du texte doivent y rester entièrement contenues. Le scoring est volontairement hiérarchique : text fit, safe area, contraste effectif plafonné à la cible 4.5:1, puis calme visuel ; la préférence historique pour le haut ne sert que de dernier départage.

Le contraste est calculé sur le fond effectif simulé pixel par pixel après mélange de la photo avec le remplissage SVG à 0.62, et utilise le 10e percentile des ratios obtenus : au moins 90% de la région échantillonnée doit atteindre la valeur retenue. Le moteur teste `#FFFFFF` et `#141414`. Il évalue d'abord tous les candidats sans renforcement ; si aucun n'atteint 4.5:1, il teste un support local sombre/clair semi-transparent limité à 0.12–0.36. Si cela reste insuffisant, un `clean-band` neutre contrôlé est tenté avant `BannerCompositionError`.

`compositeBannerWithDiagnostics()` expose les métriques aux tests, tandis que `compositeBanner()` conserve sa signature et son retour `Buffer` pour la route existante. Aucun log de production, prompt, donnée utilisateur ou URL privée n'est ajouté.

### Templates v2 (TASK-FIX-027 / Phase 3)

Le registre de templates représente désormais une famille par valeur persistée, avec deux variantes internes : `headline` et `cta`. Les cinq valeurs historiques réutilisent leur SVG et leur géométrie d'origine pour les deux rôles. Les familles v2 — `editorial`, `minimal`, `split` et `magazine` — chargent chacune un SVG et une `BannerTemplateSpec` propres à chaque rôle. Une grande composition Headline peut ainsi coexister avec un CTA compact sans ajouter de colonne ni modifier la route.

Les SVG v2 restent statiques, traçables par Next.js et rendus par Sharp. `{{ACCENT_COLOR}}` conserve le fond adaptatif de Phase 2 ; le nouveau token `{{TEXT_COLOR}}` applique la même couleur accessible aux filets, points et keylines décoratifs. Inter 600/700, la mesure Pango, les bounding boxes, les safe areas, le contraste local et les fallbacks restent les sources de vérité.

Cette phase étend seulement le langage visuel. Elle n'ajoute ni Strategy Engine, ni mapping déterministe angle→template, ni Template Auto scoré. Curiosity et Lite sont fusionnés dans `minimal`; l'expression éditoriale/list-style est couverte par `magazine` sans prétendre isoler ou agrandir automatiquement un chiffre. Une hiérarchie numérique dédiée attend une information d'angle fiable dans une phase ultérieure.

### Pinterest Strategy Engine (TASK-FIX-028 / Phase 4)

La réponse FAST expose maintenant un `angle` canonique parmi `curiosity`, `problem-solution`, `listicle`, `discovery` et `article-promise`. Ce champ est transitoire : `openRouterPinsResponseSchema` le valide, `validatePinterestStrategyBatch()` contrôle le lot, puis `selectHeadlineTemplateForAngle()` produit la valeur `title_banner_template` déjà persistée. `angle` n'entre pas dans l'objet Supabase et ne nécessite donc aucune migration.

Pour un lot complet de 5, chaque angle doit apparaître exactement une fois ; pour 10, exactement deux fois. Les deux variantes d'un même angle doivent conserver des titres structurellement distincts ainsi que des promesses et scènes non dupliquées. La similarité est calculée localement sur des tokens Unicode normalisés, sans appel réseau supplémentaire.

Les claims sensibles sont contrôlés avant insertion. Un nombre présent dans le titre ou la description doit exister dans le mot-clé ou le contexte d'analyse source. Les familles multilingues `free` et `beginner/easy` doivent également être confirmées par cette source. En cas d'échec de couverture, diversité ou grounding, la génération passe à `failed` avec un message récupérable ; aucun Pin partiel invalide n'est inséré.

Le mapping Headline est déterministe : Curiosity → `minimal`/`editorial`, Problem→Solution → `editorial`/`split`, Listicle → `magazine`, Discovery → `minimal`/`editorial`, Article Promise → `editorial`/`split`. Le CTA conserve le choix IA et le clamp de niche existants. Le renderer n'est pas modifié.

### Pinterest Auto Template Selection + Variation Engine (Phase 5)

Phase 5 déplace le choix final du Headline au seul moment où tous les signaux fiables sont disponibles : après génération de l'image et composition du CTA. `lib/pinterest/template-selection.ts` intersecte d'abord le mapping d'angle avec les templates autorisés par la niche, mesure chaque texte avec le moteur Pango de Phase 1, puis évalue les zones `top`/`bottom` avec le contraste local, la complexité et les safe areas de Phase 2. Aucun appel Vision ou réseau supplémentaire n'est ajouté.

Chaque candidat lisible reçoit un score de qualité : compatibilité d'angle, marge de taille de police, densité de lignes/surface, marge de contraste, calme local et absence d'overlay. Les candidats à plus de 12 points du meilleur score brut sont exclus avant la pénalité de répétition. Cette barrière permet de varier template et position uniquement entre solutions visuellement raisonnables.

La génération d'images reste concurrente. Une courte barrière ordonne seulement les décisions de template selon `created_at`, afin que l'historique du lot et ses pénalités ne dépendent jamais de la latence du provider. Le choix final est transmis au renderer comme template et position préférée, puis sauvegardé dans `title_banner_template`.

Le pipeline texte conserve l'angle dans une clé privée `_pinterestStrategy` du JSON texte `pins.image_analysis`, aux côtés des éventuels champs de style de référence. Cela évite une migration et permet aux régénérations Phase 5 de retrouver l'angle. Les anciens Pins sans cette métadonnée conservent leur template déjà persisté.

### Pinterest Quality Gate avant export (Phase 6)

`lib/pinterest/quality-gate.ts` évalue les diagnostics exacts du rendu final et produit `PASS`, `WARN`, `RECOMPOSE` ou `FAIL`. Seuls `PASS` et `WARN` poursuivent vers Storage. Une recomposition réutilise le bitmap IA : position opposée, autre template compatible, puis overlay local Phase 2. Aucun endpoint, provider, crédit, version ou schéma ne change.

### Pinterest Manual Recomposition (Phase 7)

`POST /api/pinterest/pin-images/recompose` reconstruit le CTA et le Headline à partir de la photo provider déjà produite. Le moteur local appelle successivement extraction de couleur, compositeur CTA, sélecteur Phase 5 et Quality Gate Phase 6. Un choix manuel sert de préférence initiale; le Quality Gate garde le droit de choisir une position ou un template sûr. Seuls `PASS` et `WARN` sont persistés.

Pour chaque Pin text-overlay structuré, la photo brute est stockée dans le bucket public existant à côté du rendu, avec un chemin dérivé (`{version}.source.png` pour `{version}.png`). Chaque nouvelle version manuelle reçoit une copie de cette source et un nouveau row `pin_images`; les versions précédentes et leurs fichiers ne sont ni remplacés ni supprimés. Cette convention évite une colonne et une migration. Les versions créées avant Phase 7, dépourvues de fichier compagnon, répondent `source_unavailable` et nécessitent une nouvelle génération une seule fois.

Le chemin de recomposition n'importe aucun provider IA et ne touche ni aux crédits ni au statut de génération. La suppression d'une version retire désormais son rendu et son éventuel fichier source compagnon.

### Pinterest Live Recomposition Preview (Phase 8)

`POST /api/pinterest/pin-images/recompose/preview` charge en lecture seule la même source compagnon et appelle exactement `recomposeExistingPin()`. Un résultat `PASS`/`WARN` est renvoyé directement comme PNG en mémoire; statut, issues, template et position réels sont transportés dans les headers. Un `RECOMPOSE`/`FAIL` est une réponse JSON structurée sans création de fichier.

La modale attend 300 ms après un changement de template ou position, annule la requête précédente via `AbortController`, remplace son URL Blob et libère l'ancienne. `Apply` reste désactivé tant que le preview courant n'est pas terminé ou que son statut n'est pas `PASS`/`WARN`. La route de preview n'insère ni ne met à jour aucune ligne, n'upload aucun fichier, n'appelle aucun provider et ne consomme aucun crédit; la route Phase 7 reste seule responsable du versioning permanent.

### Pinterest Creative Diagnostics & Batch Review (Phase 9)

`lib/pinterest/creative-diagnostics.ts` normalise les données de contrôle déjà produites par les Phases 4–8. L'angle reste lu depuis `_pinterestStrategy`, le template depuis `title_banner_template`, et le dernier résultat Quality Gate est conservé dans la clé privée `_pinterestCreativeDiagnostics` du JSON texte `image_analysis` avec sa position et ses codes d'issue. Les générations et recompositions acceptées mettent à jour cette métadonnée au même moment que `media_url`; aucun champ ou contrat public n'est ajouté.

`PinTable` expose des indicateurs et filtres locaux par qualité, angle et template. `PinBatchReviewDialog` synthétise le lot avec quatre mesures descriptives seulement : templates distincts, combinaisons template/position, couverture des cinq angles et Pins déjà signalés `excessive-repetition`. Il n'ajoute aucun score marketing. Les Pins historiques sans métadonnée affichent explicitement `Not evaluated` et restent consultables.

### Niche Visual Conventions (TASK-034)

`lib/ai/niche-visual-conventions.ts` — `getNicheVisualConvention(niche)` mapea el `projects.niche` (texto libre, TASK-033) a una convención de cadrage por niche: `framingMode` (`space` | `object`), `allowTextOverlay` (boolean), `styleGuidance` (texto libre de dirección artística). Niches sin entrada devuelven `null`; el llamador decide el fallback. Resolución: label exacto primero, luego label sin mayúsculas/acentos/puntuación, luego alias de perfil de niche (`lib/niche/profiles.ts`: "Home Decor" → `Home Organization & Decor`, "Recipes" → `Food & Recipes`, "Clay" → `Clay Crafts & DIY`). Ver "Niche Profiles".

`lib/prompts/pinterest-pins.ts` (`buildPinterestPinsPrompt`) es el único consumidor: prioriza la convención del niche cuando existe; si no, cae en `classifyPinComposition(keyword)` (heurística mot-clé, ver decisión 2026-07-26 (2)/(3)) solo para `framingMode` — `allowTextOverlay` sin convención de niche es siempre `false`. Esto evita romper proyectos Home Decor existentes creados antes de que `niche` existiera o que lo dejaron vacío.

`allowTextOverlay` también controla `textOverlayMode` (`auto` / `always` / `never`, `lib/validations/pinterest.ts`): un niche con `allowTextOverlay: false` fuerza `textOverlayMode` a `never` server-side, incluso si el cliente envía otro valor (defensa en profundidad — la UI ya oculta el selector en este caso, `components/pinterest/pin-form.tsx`).

### Reference Image Style Analysis (TASK-013)

Flujo: `components/pinterest/reference-image-upload.tsx` sube el archivo a `POST /api/pinterest/reference-image` (bucket `reference-images`, path `${user.id}/{uuid}.{ext}`) → la URL pública se envía como `referenceImageUrl` en `generatePinsSchema` → `app/api/pinterest/generate/route.ts` llama `analyzeImage()` (rol VISION) con las instrucciones de `lib/ai/prompts/vision-style-analysis.ts` → la respuesta se valida contra `imageStyleAnalysisSchema` (`lib/validations/vision.ts`, exactamente 4 campos: `colorPalette`, `materials`, `mood`, `lightingStyle` — sin campo libre "description"/"scene", ver decisión 2026-08-02) → `buildImageAnalysisContext()` (`lib/vision/context.ts`, mismo shape que `buildAnalysisContext` de TASK-024) transforma el JSON validado en una frase de contexto → se pasa como `referenceStyleGuidance` a `buildPinterestPinsPrompt()`, concatenado *junto a* `styleGuidanceInstruction` (la convención de niche), nunca en su lugar — ambos coexisten.

Best-effort: si `analyzeImage()` falla o la respuesta no valida contra el schema, se loguea el error y la generación continúa sin `referenceStyleGuidance` — una imagen de referencia es una mejora de estilo opcional, nunca un requisito bloqueante.

Trazabilidad: `generations.reference_image_url` (URL subida) y `pins.image_analysis` (JSON validado, replicado en cada pin de la generación) — columnas ya existentes desde la migración inicial (001), nunca usadas hasta esta tarea.

### Prompt Engine

Responsable únicamente de construir el prompt de imagen a partir del Pinterest Package. Independiente de providers. Diseñado para incorporar en el futuro, sin romper su interfaz actual:

* Brand Profile / Project Memory
* Camera, Lighting, Composition
* Negative Prompt
* SEO Intent
* Platform Rules
* Style Presets

El prompt de texto que produce el Pinterest Package (system/user prompt del rol FAST) sigue viviendo en `lib/prompts/pinterest-pins.ts` — es contenido de negocio Pinterest, no plumbing de proveedor.

---

## Image model catalog (TASK-105)

Pinterest image requests may name a model from `config/image-models.json` (versioned, validated by `lib/ai/image-models/catalog.ts`; pure pricing / public shape in `lib/ai/image-models/pricing.ts`). The role routing of Rule #11 stays the default (`"default"` = `resolveImageModel()` per format). Flow:

```txt
Page (Server Component) → getPublicImageModels() → browser (public fields only)
UI selector → POST /api/pinterest/generate-images { imageModel: id }
→ resolveImageModelChoice(id)   (catalog, enabled, key present — before quota)
→ generatePinImage(context.imageModelChoice)   (one frozen object per request)
→ generateImage({ modelChoice, trace })   (lib/ai — provider adapter by entry.provider)
→ pin_images: model, provider, params, estimate, real cost (migration 055)
```

**Add a model of a supported provider (configuration only).** Add an entry to `config/image-models.json`: `id` (lowercase, unique, not `default`), `displayName`, `provider` (`openrouter` or `openai`), `providerLabel`, `providerModelId` (exact id on the provider), `enabled`, `apiKeyEnv` (the **name** of the variable — allowed: `OPENROUTER_IMAGE_API_KEY` for openrouter, `OPENAI_API_KEY` for openai), `capabilities` (`aspectRatios` must include `2:3`, `maxReferenceImages`, `compatibleFormats`), `allowedParameters` (resolutions / qualities the provider documents), `request` (`dimension` `size` or `aspect_ratio`, `resolution`, `quality`, `textFormatQuality` — each within `allowedParameters`), `pricing` (`per_image` with `perImageUsd` / `perReferenceImageUsd`, `token` with `tokenRatesUsdPerMillion`, `to_confirm` with a `note` when the provider publishes several tiers and none is confirmed for this request (shown "Variable / to be confirmed", never a figure), or `unknown`; always `verifiedAt` + https `source`). Bump `catalogVersion`. Run `npx playwright test tests/renderer/image-model-choice.spec.ts --project=renderer` (the shipped catalog must parse) and update the model list in that spec. No code change when the provider's API contract is the one the adapter already speaks (OpenRouter `POST /api/v1/images` with `aspect_ratio` / `resolution` / `quality` / `input_references`).

**Verify a price.** Read the official endpoint record (OpenRouter: `GET https://openrouter.ai/api/v1/images/models/{author}/{slug}/endpoints`, public, free — the `pricing` array: `unit` `image` → `per_image` with the variant matching `request.resolution`; `unit` `token` → `token`; several variants and none stated for `request.resolution` → `to_confirm` (Seedream 5.5, 2026-12-07); anything unclear → `unknown`). An observed `usage.cost` is evidence, not a source: switch `to_confirm` → `per_image` only when an official record states the tier. Never copy a price from a third-party page; never mark a token price as per image. Write the date in `verifiedAt` and the URL in `source`.

**A new provider** (FAL, Replicate, direct Google…) is not configuration: it needs an adapter in `lib/ai/providers/`, a branch in `generateImage()` (`lib/ai/services/image.ts`), an entry in `SUPPORTED_PROVIDERS` (catalog.ts: allowed key variable + model id format), tests, and the founder's choice first.

**Guarantees.** The catalog has no URL or key field (strict schema); the browser never receives `apiKeyEnv` or a key; the server never accepts a key, URL or price from the client; no fallback to another model or provider; one call per image, never retried after an uncertain result; Facebook and WordPress images keep calling `generateImage()` without a choice (default routing).

## Image Generation Flow (Implemented)

```txt
Pinterest Package (FAST)
↓
Prompt Engine (lib/ai/prompt-engine)
↓
AI Engine → IMAGE role → OpenAI gpt-image-1
↓
Generated Image
↓
Metadata Stripped (TASK-FIX-033 — `lib/ai/providers/openai.ts` re-encodes the buffer through sharp before returning it, removing gpt-image-1's embedded C2PA content-credentials manifest and any EXIF/XMP; same PNG format, no other pipeline change). AI Integrated and Photo Only images skip the legacy compositing that also re-encoded them, so `sanitizeFinalPinterestImage()` (`lib/pinterest/ai-integrated.ts`, called from `POST /api/pinterest/generate-images`) strips the same metadata for those two modes (TASK-041)
↓
Supabase Storage (generated-images bucket)
↓
Public URL attached to Pin
↓
CSV Auto Population (Media URL column)
```

El generador de imagen nunca recibe el keyword directamente, solo el prompt ya construido por el Prompt Engine.

---

# Brand Profile (Implemented — TASK-022)

El Brand Profile es el contexto permanente del proyecto utilizado por toda la IA. En el MVP, es directamente el campo `projects.description` (ya existente, sin cambios de esquema) formateado por `lib/brand-profile.ts` (`buildBrandProfileContext()`) e inyectado en el system prompt del rol FAST (`lib/prompts/pinterest-pins.ts`).

Es un concepto de Core Platform, no específico de Pinterest — cualquier generador futuro reutiliza la misma función.

Reutilizado hoy por:

* Pinterest content generation (title, description, keywords, board)
* Pinterest image generation — de forma transitiva: `image_prompt` lo genera el rol FAST bajo el mismo system prompt brand-aware, antes de que el Prompt Engine añada las directivas fotográficas
* WordPress content generation (TASK-028) — `buildBrandProfileContext()` reutilizado sin cambios en el outline prompt

Reutilizable en el futuro por:

* Facebook, LinkedIn, Medium (futuro)

Evolución prevista:

```txt
Project Description (TASK-022, actual)
↓
Project Memory / Knowledge Base (futuro)
```

---

# Niche Profiles (Implemented — Phase 1, 2026-09-28)

Architecture: **Shared Core + Niche-Specific Configuration** (DECISIONS.md 2026-09-28). The core stays common (generation, validation, Quality Gate, FAQ, links, images, publishing, history, credits, errors); a niche only supplies configuration.

```txt
lib/niche/
  types.ts           NicheProfile { shared, wordpress, pinterest, visual, aliases, subNiches }, ResolvedNicheContext
  profiles.ts        NICHE_PROFILES (Crochet, Clay Crafts & DIY, Home Organization & Decor, Food & Recipes) + GENERIC_NICHE_SECTIONS
  resolve.ts         normalizeNicheKey, findNicheProfile, findSubNiche, resolveNicheContext
  prompt-blocks.ts   <niche_context> + <wordpress_rules> | <pinterest_rules> + <visual_rules> + usage/priority rules
  settings.ts        Phase 2: niche_settings Zod schema, parse/normalize, Recommended/Custom/Disabled resolution, editing helpers
lib/queries/niche-context.ts   Content Stream names for a WordPress category or a board (read-only, best-effort)
lib/queries/niche-settings.ts  Phase 2: read (best-effort, migration-independent) / save projects.niche_settings
```

Flow:

```txt
projects.niche (free text) + Content Stream names (category / board / Pins) + projects.niche_settings
↓ resolveNicheContext()   generic → niche profile → sub-niche → project settings; null when none exists
↓ buildWordPressNicheBlocks() / buildPinterestNicheBlocks()
WordPress outline (keyword, URL, Pins) · WordPress article (all methods) · Pinterest pins (normal, from article, Pin regeneration)
```

* Context priority (stated in every block): safety / anti-invention / language / length / link / format rules → explicit user options → source facts → project niche settings → Content Stream → niche → Brand Profile → generic.
* WordPress receives `<wordpress_rules>` only; Pinterest `<pinterest_rules>` only. `<visual_rules>` go where image prompts are written (WordPress outlines, Pinterest `image_prompt`); Pin images get them through `image_prompt`, WordPress images through the outline's prompts.
* Unknown / free-text niche → generic profile + its label. No niche and no stream → no block (legacy prompts unchanged).
* Phase 2 (TASK-045): per-project customization of seven fields in `projects.niche_settings` (migration 041, customizations only), edited in the "Niche settings" section of `/projects/[id]` (`components/projects/niche-settings-section.tsx`) and saved through `PUT /api/projects/[id]/niche-settings`. Generations read the column best-effort, so they keep working before the migration is applied.

---

# Research Layer (Implemented — TASK-023)

`lib/research/` — provider-agnostic content-acquisition layer, mirrors the structure of `lib/ai/`:

```txt
lib/research/
  types.ts                    ResearchSourceType, ResearchOutput
  engine.ts                   runResearch() — the only entry point routes call
  providers/
    firecrawl.ts               scrapeUrl(), searchWeb() — raw fetch, no SDK dependency
```

Research supports three source types, stored in `research_results` (see DATABASE.md):

* Keyword Research — `searchWeb()`, aggregates top 3 Firecrawl `/search` result snippets
* Website Research — `scrapeUrl()`, main-content markdown via Firecrawl `/scrape` (`onlyMainContent: true`, `waitFor: 3000`)
* Blog URL Research — same as Website Research (mechanically identical, distinguished only by label for the user)

Pinterest URL Research was removed from the selectable sources (TASK-FIX-003) — Firecrawl does not support scraping pinterest.com at all (403, "we do not support this site"), confirmed via live testing; no scrape parameters fix this. `research_results.source_type` still permits `pinterest` at the database level for historical rows, but `createResearchSchema` (`lib/validations/research.ts`) no longer accepts it for new submissions, and the Research Form no longer offers it.

`runResearch()` is the only entry point the `/api/research` route calls — Firecrawl can be swapped or supplemented by other providers later without touching route code, matching the AI Engine's provider-swappable philosophy. Failures are classified (`classifyResearchError()` in `app/api/research/route.ts`) into specific, actionable messages instead of one generic string, and persisted to `research_results.error_message` — mirroring `classifyGenerationError()` in the Pinterest generate route.

Research content reaches generation through the Content Analyzer (see below): the Research page's "Analyze" step normalizes it into structured context, which "Continue to Generate" then carries forward alongside the suggested keyword and source URL via query params.

Future input sources (not MVP):

```txt
PDF, Markdown, RSS, YouTube
Product URL, Shopify, Amazon
```

---

# Content Analyzer (Implemented — TASK-024)

`lib/analyzer/` — provider-agnostic normalization layer, mirrors the structure of `lib/research/` and `lib/ai/`:

```txt
lib/analyzer/
  types.ts                    AnalysisOutput
  engine.ts                   analyzeContent() — the only entry point routes call
  context.ts                  buildAnalysisContext() — pure fn, prompt-injectable string (mirrors lib/brand-profile.ts)
```

`analyzeContent()` calls the AI Engine's SMART role (`generateText()`) to extract, from a `research_results` row's title/content:

* Theme
* Keywords
* Audience
* Tone
* Category
* Structured Summary

Results are stored in `content_analyses` (see DATABASE.md), one row per research result (`POST /api/analyze` is idempotent — re-analyzing returns the existing row). The Research page surfaces this as a visible "Analyze" step: the structured breakdown is shown to the user before they continue to a generator, rather than run silently.

Reusable by any generator, independent of the target platform: `buildAnalysisContext()` takes an `AnalysisOutput` (or `null`) and returns a prompt-injectable string, the same pattern as `buildBrandProfileContext()`. Currently wired only into `POST /api/pinterest/generate` via an optional `analysisId`. WordPress TASK-028 Option 1 does not wire it in — its flow starts from a bare keyword, not a Research result — but the helper is ready for Options 2/3 or a future Research-first WordPress flow without any change to `lib/analyzer/`.

---

# Editorial Workflow (Planned — TASK-020)

El flujo editorial previsto para revisar y refinar contenido generado:

```txt
Generate
↓
Review
↓
Select
↓
Image Generation
↓
Schedule
↓
Export
```

Este flujo será reutilizable por todos los generadores. Permitirá seleccionar pins específicos, generar imágenes selectivamente, y exportar únicamente el contenido revisado.

---

# Pinterest Module (Implemented)

## Current State

Pinterest es el primer módulo funcional. Cubre:

* Content generation (titles, descriptions, keywords, boards, image prompts)
* AI image generation (gpt-image-1)
* Boards Management (real `boards` entities, auto-linked at generation time — TASK-025)
* Scheduling (spread by days / spread by hours)
* CSV export (Pinterest Bulk Upload format)
* History with filters

## Pinterest Generation Flow

```txt
User Input (Keyword, Language, Pins, Project)
↓
API Route (POST /api/pinterest/generate)
↓
Zod Validation
↓
AI Engine → FAST role (google/gemini-2.5-flash via OpenRouter)
↓
Generate Pinterest Package (Titles, Descriptions, Keywords, Boards, Image Prompts)
↓
Store Result (generations + pins tables)
↓
Return Response
```

Note: Credits validation is planned (TASK-011) but not yet implemented. Generation is synchronous (Inngest deferred).

## Pinterest Roadmap

El módulo Pinterest evolucionará para implementar el pipeline completo:

```txt
Research             (Implemented — TASK-023)
↓
Generate             (Implemented)
↓
Editorial Review     (Implemented — TASK-020)
↓
Image Generation     (Implemented)
↓
Image Versioning     (Implemented — TASK-021)
↓
Boards Management    (Implemented — TASK-025)
↓
Scheduling           (Implemented)
↓
Export                (Implemented)
↓
History              (Implemented)
```

---

# Multi-Generator Strategy

Pinterest es el módulo de validación. TASK-027 (extraer una arquitectura de generador genérica) fue DEFERRED el 2026-07-15: con un solo caso concreto (Pinterest), diseñar una abstracción común habría sido adivinar el patrón sin un segundo ejemplo real para validarlo (ver DECISIONS.md).

WordPress (TASK-028, Option 1) se construyó directamente sobre las piezas ya genéricas, sin pasar por TASK-027:

* Brand Profile (TASK-022) — `buildBrandProfileContext()` reutilizado tal cual
* Navigation (TASK-026) — misma estructura `navGroups`, solo se quitó `disabled`
* AI Engine (`generateText`, `generateImage`) — cero código nuevo de proveedor

Y duplicó pragmáticamente la parte específica del generador en lugar de generalizarla: prompts propios (`lib/ai/prompts/wordpress-*`), esquemas Zod propios, tablas propias (`wordpress_generations`/`wordpress_articles`/`wordpress_article_images`, independientes de `generations`/`pins`), y ruta API propia. Content Analyzer (TASK-024) y Editorial Workflow (TASK-020) quedan disponibles pero no conectados a Option 1 — la generación por keyword no pasa por Research/Analyze, y un solo artículo no tiene nada que multi-seleccionar.

Los siguientes generadores (Facebook, LinkedIn, Medium, y las Options 2/3 de WordPress) evaluarán caso por caso qué piezas reutilizar directamente y qué merece duplicarse, en vez de asumir una plantilla común — TASK-027 se reconsiderará solo cuando existan patrones reales repetidos entre dos o más generadores.

---

# WordPress Direct Publishing (Implemented — TASK-035)

Publishes an already-generated `wordpress_articles` row to the Project's connected WordPress site via the standard WordPress REST API — no plugin, no OAuth (WordPress has no first-party OAuth), no custom endpoint on the WordPress side.

## Connection & Credentials

One connection per Project (`wordpress_sites`, migration 019), authenticated with a WordPress **Application Password** (core-native since WP 5.6, generated by the site owner under Users → Profile → Application Passwords). `lib/wordpress/crypto.ts` encrypts it at rest with AES-256-GCM (`encryptSecret`/`decryptSecret`): a random 12-byte IV and the cipher's 16-byte auth tag are concatenated with the ciphertext into one base64 string (`iv || authTag || ciphertext`) that fits a single text column. The key comes from `WORDPRESS_ENCRYPTION_KEY` (32 raw bytes, i.e. 64 hex characters) — a decrypt failure (wrong key, tampered/corrupted value) throws a generic error that never echoes the ciphertext or any derived plaintext. The plaintext password is never returned in any API response (`WordPressSitePublic` shape, see API.md) and never shown again after saving.

## REST Client (`lib/wordpress/rest-client.ts`)

A deliberately "dumb transport layer" — it calls the WordPress REST API and reports success/failure, but makes no policy decisions itself (those live in the calling route):

```txt
testConnection()   GET  /wp-json/wp/v2/users/me        — credential check (also reused by the publish route as a live re-validation is NOT re-run there; only at connect/edit time)
fetchCategories()  GET  /wp-json/wp/v2/categories?per_page=100
uploadMedia()      POST /wp-json/wp/v2/media           — raw file bytes as the body (NOT multipart/form-data), Content-Type = the file's real mime, Content-Disposition carries the filename
upsertPost()       POST /wp-json/wp/v2/posts (create) or /wp-json/wp/v2/posts/{id} (update, when an existingWpPostId is passed)
```

All calls use HTTP Basic Auth (`Authorization: Basic base64(username:applicationPassword)`) — no session cookies, no nonces. `upsertPost()` surfaces a 404 on the update path (the WP post no longer exists) as a typed `WordPressApiError` with `status: 404` instead of silently falling back — the caller (`POST /api/wordpress/[id]/publish`) decides whether to then create a fresh post; the client itself never guesses.

## Publish Flow (`POST /api/wordpress/[id]/publish`)

```txt
1. Upload featured image → WP media library        (fatal on failure — no URL fallback on the WP side)
2. Upload internal/body images, rewrite their URLs
   in the post content on success                  (non-fatal per image — falls back to the original
                                                      public Supabase Storage URL already in the content)
3. Resolve the article's mapped wp_category_id       (unmapped → omitted, WordPress defaults to "Uncategorized")
4. upsertPost() — create, or update via wp_post_id   (404 on update → falls back to create)
5. Persist wp_post_id / publish_status / published_at /
   scheduled_at, or publish_status: 'failed' + publish_error
```

The post body is `exportToHtmlForWordPress()` (`lib/wordpress/export.ts`), not the plain `exportToHtml()` used for OmniFlow's own reading view — both strip the leading `# {title}` Markdown line (`stripLeadingH1()`) before conversion, since the WordPress post's own `title` field (rendered as an H1 by the WP theme) already carries it; sending both would stack two H1s on the published page (TASK-FIX-008).

## Storage (`wordpress-images` bucket)

Separate from Pinterest's `generated-images` bucket. Stores the featured image and up to 3 internal images generated for a `wordpress_generations` row, one folder per generation (`{user_id}/{generation_id}/FEATURED.png`, `IMAGE_1.png`, ...). `DELETE /api/wordpress/[id]` lists and removes this entire folder before deleting the DB row (best-effort, never blocks the delete).

## Option 4 Image Design (Selected Pins → Unified Article)

A deliberate split, not a limitation (see `docs/DECISIONS.md` 2026-07-17): the **featured image is always freshly generated** via `generateImage()` (role IMAGE) from a prompt describing the article's unified theme — never a specific pin, since no single pin represents a multi-pin article. **Internal images are always reused as-is** from the selected pins' already-generated active `pin_images` — copied by their existing public Supabase Storage URL, with no new `generateImage()` call and no re-upload. This keeps Option 4 cheap (at most one new image call per article, regardless of how many pins are selected) and visually grounds the article in the pins the user actually picked.

---

# Navigation (Implemented — TASK-026)

La navegación está organizada por plataforma en `components/layout/sidebar.tsx` (`navGroups`), consumida tanto por el sidebar de escritorio como por `mobile-nav.tsx` (reutiliza `SidebarContent`, no hay una segunda fuente de verdad):

```txt
Workspace
  Dashboard
  Projects
Pinterest
  Research
  Generate
  Boards
  History
Platforms
  WordPress            (Implemented — TASK-028 Option 1)
  Facebook             (disabled placeholder)
  LinkedIn             (disabled placeholder)
  Medium               (disabled placeholder)
Account
  Credits
  Settings
```

Ninguna ruta cambió — `/research`, `/pinterest`, `/boards`, `/history` siguen siendo las mismas; solo se reagruparon visualmente bajo "Pinterest" en vez de "Generators"/"Library". Facebook/LinkedIn/Medium siguen usando el patrón `disabled` ya existente (como Credits/Settings) — placeholders sin ruta funcional. WordPress (TASK-028) fue el primero en salir de ese estado: solo se quitó `disabled` de su entrada, sin crear un grupo dedicado con sub-secciones (no había necesidad — una sola página de formulario y una de resultado, como Pinterest antes de Boards/History).

---

# CSV Export Flow

```txt
Generated Pins
↓
CSV Builder
↓
Platform Format (Pinterest Bulk Upload)
↓
UTF-8 BOM
↓
Download CSV
```

Supported Columns:

* Title
* Media URL
* Pinterest board
* Description
* Link
* Publish date
* Keywords or tags

---

# Image Analysis (TASK-013)

Implemented — see "Reference Image Style Analysis (TASK-013)" under AI Roles above for the full flow and schema. Summary:

Reference Image → Upload (Supabase Storage, `reference-images` bucket) → AI Engine (VISION role) → Image Style Analysis (JSON, 4 abstract fields only) → referenceStyleGuidance → FAST role → Pinterest Package → Prompt Engine → IMAGE role

---

# Storage Strategy

Supabase Storage será utilizado para:

- Uploaded Reference Images
- Generated Images
- CSV Exports

Todas las imágenes generadas deberán almacenarse en Supabase Storage y disponer de una URL pública reutilizable para exportaciones, historial y futuras automatizaciones.

---

# Folder Structure

/app

/(auth)

```
/login
/register
```

/(dashboard)

```
/dashboard
/projects
/research
/pinterest
/boards
/history
/credits
/settings
```

/api

```
/projects
  route.ts
/projects/[id]
  route.ts
/boards
  route.ts
/boards/[id]
  route.ts
/research
  route.ts
/research/[id]
  route.ts
/pinterest/generate
  route.ts
/pinterest/generate-images
  route.ts
/pinterest/schedule
  route.ts
/generations/[id]
  route.ts
/credits/check
  route.ts (deferred)
/webhooks/stripe
  route.ts (deferred)
```

/lib

brand-profile.ts — buildBrandProfileContext(), Core Platform helper for AI context (TASK-022)
rate-limit.ts — checkRateLimit(userId, endpoint, limit, windowSeconds), fixed-window rate limiting (TASK-018)

/ai

```
types.ts                        — AIRole, AIProvider, AIRoleConfig, ChatMessage
config.ts                       — getRoleConfig(role): provider/model resolution
engine.ts                       — facade: generateText, analyzeImage, generateImage
providers/openrouter.ts         — chatCompletion(), visionCompletion()
providers/openai.ts             — generateImage()
services/text.ts                — FAST/SMART role resolution
services/vision.ts              — VISION role resolution
services/image.ts               — IMAGE role resolution
prompt-engine/engine.ts         — buildImagePrompt(pinterestPackage, version)
prompt-engine/presets.ts        — quality directives, negative constraints, variation directive
prompt-engine/templates/photography-styles.ts — style inference by category
```

/research

```
types.ts                        — ResearchSourceType, ResearchOutput
engine.ts                       — facade: runResearch()
providers/firecrawl.ts          — scrapeUrl(), searchWeb()
```

/prompts

```
pinterest-pins.ts  — pinterest-pins-v5 prompt (Pinterest Package / FAST role)
image-generator.ts — IMAGE_CONFIG (batch size, concurrency, output size)
index.ts           — barrel export
```

/supabase

```
client.ts          — browser client
server.ts          — server client
middleware.ts      — auth middleware
```

/validations

```
project.ts
pinterest.ts
schedule.ts
board.ts
```

/queries

```
generations.ts     — shared generation queries
boards.ts          — getBoardWithPins(), findOrCreateBoardIds()
pin-images.ts      — getPinImageVersions(), getPinOwnerUserId() (TASK-018)
```

/csv

```
pinterest.ts       — CSV builder + date formatter
```

/utils

```
promise-pool.ts    — concurrency-limited parallel processing
format-date.ts     — shared timeAgo() utility
status.ts          — shared statusToVariant() utility
uuid.ts            — isValidUuid(), URL param validation (TASK-018)
```

/stripe (deferred)

```
checkout.ts
```

/components

/ui (Shadcn + Custom)

```
button, input, card, label, separator, table,
dropdown-menu, badge, sonner, textarea, dialog,
select, skeleton, sheet
page-container, status-dot
```

/layout

```
topbar.tsx
sidebar.tsx
page-header.tsx
mobile-nav.tsx
user-menu.tsx
```

/pinterest

```
pin-form.tsx
pin-table.tsx
generate-images-button.tsx
export-csv-button.tsx
schedule-dialog.tsx
```

/boards

```
board-form.tsx
board-actions.tsx
delete-board-dialog.tsx
```

/history

```
history-table.tsx
history-filters.tsx
history-actions.tsx
delete-generation-dialog.tsx
```

/projects

```
project-form.tsx
project-actions.tsx
delete-project-dialog.tsx
```

empty-state.tsx

/skeletons

```
dashboard-skeleton.tsx
table-skeleton.tsx
```

/types

database.ts
api.ts
pinterest.ts

---

# API Route Rules

Todas las API Routes deben seguir este flujo:

1. Verificar usuario autenticado.
2. Verificar ownership del recurso.
3. Verificar créditos disponibles.
4. Ejecutar lógica.
5. Registrar consumo de créditos.
6. Registrar evento de auditoría.
7. Devolver respuesta tipada.

---

# Frontend Architecture

La arquitectura Frontend se organiza en cuatro niveles jerárquicos:

```txt
Design System
↓
UI Principles
↓
Component Standards
↓
Feature Components
```

## Design System (DESIGN_SYSTEM.md)

Define la identidad visual del producto: paleta de colores, tipografía, espaciado, radios, sombras, iconografía y las reglas de diseño para cada tipo de componente (botones, cards, tablas, badges, inputs, dialogs, etc.).

Todos los componentes deben utilizar los tokens definidos aquí. Nunca hardcodear valores visuales.

## UI Principles (UI_PRINCIPLES.md)

Define cómo el usuario experimenta el producto: jerarquía visual, flujos de trabajo AI, progressive disclosure, empty states, loading states, error messages y reglas de interacción.

Todo nuevo flujo o pantalla debe respetar estos principios antes de la implementación.

## Component Standards (COMPONENT_STANDARDS.md)

Define cómo se diseñan, implementan y mantienen los componentes React: responsabilidad única, composición, Server vs Client Components, file naming, folder organization, props, variantes, separación de lógica y accesibilidad.

Todo componente nuevo debe verificarse contra estos estándares.

## Feature Components

Son los componentes específicos de cada funcionalidad (Pinterest, Projects, History, etc.). Se construyen componiendo componentes base del Design System y respetando los UI Principles y Component Standards.

La relación entre niveles es estricta: cada nivel inferior debe cumplir con las reglas de todos los niveles superiores.

---

# Technical Rules

* Monolito modular.
* App Router únicamente.
* TypeScript estricto.
* No any.
* Server Components por defecto.
* Client Components solo cuando exista interactividad.
* useState para estado local simple.
* fetch para mutaciones desde Client Components.
* Supabase RLS obligatorio.
* AI Engine (`lib/ai`) como única puerta de entrada a IA — texto, visión e imagen.

* Todas las respuestas IA deben devolver JSON estructurado.
* Ningún componente ni ruta puede llamar directamente a un SDK de proveedor (OpenRouter, OpenAI, o futuros).

Flujo obligatorio:

```txt
UI
↓
API Route
↓
Business Logic
↓
AI Engine
↓
Response
```

---

# Scalability Target

Arquitectura diseñada para soportar:

* 10.000 usuarios
* 100.000+ generaciones mensuales
* Múltiples proveedores IA
* Múltiples plataformas de contenido
* Múltiples idiomas

sin migrar a microservicios.

---

# Future Evolution

```txt
Pinterest Module (Implemented)
↓
Pinterest Professional Workflow (Fase 1)
↓
Intelligent Content Research (Fase 2)
↓
Platform Architecture (Fase 3)
↓
WordPress Module (Fase 4) — Option 1 done, Options 2/3 pending
↓
Additional Generators (Future)
↓
Full AI Content Platform
```

Cada fase se construye sobre la anterior. Pinterest valida la arquitectura. WordPress reutiliza lo genérico y duplica lo específico (ver "Multi-Generator Strategy"). Los siguientes generadores decidirán caso por caso.

---

# Technical Debt

Infrastructure improvements and internal refactoring are documented separately:

```txt
docs/TECHNICAL_DEBT.md
```

This keeps the architecture document focused on design decisions and the product roadmap focused on user-facing features.

---

# Out Of Scope (MVP)

No implementar en v1.0:

* Pinterest API
* Pinterest OAuth
* Publicación automática en Pinterest
* Teams
* Analytics Dashboard
* Mobile App
* Multi-tenant Organizations
