import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, test } from 'playwright/test';
import catalogJson from '@/config/image-models.json';
import {
  ImageModelCatalogError,
  ImageModelChoiceError,
  getPublicImageModels,
  imageModelChoiceId,
  parseImageModelCatalog,
  resolveImageModelChoice,
  type ImageModelCatalog,
  type ImageModelEntry,
  type ResolvedImageModelChoice,
} from '@/lib/ai/image-models/catalog';
import {
  DEFAULT_IMAGE_MODEL_ID,
  describeEstimate,
  describePricing,
  estimateImageCost,
  incompatibilityReason,
} from '@/lib/ai/image-models/pricing';
import { generateImage, ImageModelIncompatibleError, ImageReferenceUnsupportedError, type ImageCallTrace } from '@/lib/ai/services/image';
import { resetImageModelCapabilityCache } from '@/lib/ai/providers/openrouter';
import { imageCallCount, pinModelRequirement } from '@/lib/pinterest/image-model-requirements';
import { pinImageCalls } from '@/lib/pinterest/pin-image-generation';
import {
  PIN_TARGET_SIZE,
  REQUESTED_PIXEL_SIZE,
  describePinSizes,
  expectPinSize,
  storedPinSize,
  storedSizeProblem,
  type ImageOutputInfo,
  type PixelSize,
} from '@/lib/pinterest/pin-image-size';
import { getMediaProfile } from '@/lib/media/media-profiles';
import { optimizeImage } from '@/lib/media/optimize-image';
import { IMAGE_CONFIG } from '@/lib/prompts/image-generator';
import { COMPOSER_METADATA_KEY } from '@/lib/social/pin-display';

// TASK-105: image model choice for Pinterest images. Everything is offline:
// `fetch` is a fake that records each request, keys are placeholders, and
// Supabase, the rate limit and the media storage are replaced in the route
// tests. No request can leave this file.

const TEST_KEY = 'sk-or-test-placeholder-key-105-DO-NOT-LEAK';
const ENV_KEYS = ['OPENROUTER_IMAGE_API_KEY', 'OPENAI_API_KEY', 'AI_IMAGE_PROVIDER', 'AI_IMAGE_MODEL', 'AI_IMAGE_MODEL_TEXT'] as const;
const PHOTO_MODEL = 'openai/gpt-image-2.6-flare';
const TEXT_MODEL = 'openai/gpt-image-2.6-sunburst';

let savedEnv: Record<string, string | undefined>;
test.beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.OPENROUTER_IMAGE_API_KEY = TEST_KEY;
  delete process.env.OPENAI_API_KEY;
  process.env.AI_IMAGE_PROVIDER = 'openrouter';
  process.env.AI_IMAGE_MODEL = PHOTO_MODEL;
  process.env.AI_IMAGE_MODEL_TEXT = TEXT_MODEL;
  resetImageModelCapabilityCache();
});
test.afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const shipped = () => parseImageModelCatalog(clone(catalogJson));
const entry = (id: string): ImageModelEntry => {
  const found = shipped().models.find((model) => model.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const choiceOf = (id: string): ResolvedImageModelChoice => resolveImageModelChoice(id, { env: { OPENROUTER_IMAGE_API_KEY: 'x' } });

function catalogWith(mutate: (catalog: { models: Array<Record<string, unknown>> } & Record<string, unknown>) => void): unknown {
  const value = clone(catalogJson) as unknown as { models: Array<Record<string, unknown>> } & Record<string, unknown>;
  mutate(value);
  return value;
}

// --- Catalog ---------------------------------------------------------------------

test.describe('TASK-105 — image model catalog', () => {
  test('the shipped catalog is valid: 10 OpenRouter models, 2:3, key by variable name only, verified prices', () => {
    const catalog = shipped();
    expect(catalog.models.map((model) => model.providerModelId)).toEqual([
      'openai/gpt-image-2.6-flare',
      'openai/gpt-image-2.6-sunburst',
      'google/gemini-nano-banana-2.1',
      'black-forest-labs/flux-3-image',
      'bytedance-seed/seedream-5-5',
      'black-forest-labs/flux-3-1-image',
      'recraft/recraft-v2',
      'microsoft/mai-image-2.7-flash',
      'qwen/qwen-image-2.1-turbo',
      'qwen/qwen-image-2.1-pro',
    ]);
    // Each provider model appears once: Seedream and Nano Banana are not duplicated.
    expect(new Set(catalog.models.map((model) => model.providerModelId)).size).toBe(catalog.models.length);
    expect(catalog.catalogVersion).toBe('2026-12-07.2');
    for (const model of catalog.models) {
      expect(model.capabilities.aspectRatios).toContain('2:3');
      expect(model.apiKeyEnv).toBe('OPENROUTER_IMAGE_API_KEY');
      expect(model.pricing.type === 'unknown' || model.pricing.verifiedAt === '2026-12-07').toBe(true);
    }
    // The current models stay the default: the default routing does not read the catalog.
    expect(resolveImageModelChoice(undefined)).toEqual({ kind: 'default' });
  });

  const invalid: Array<[string, (catalog: { models: Array<Record<string, unknown>> } & Record<string, unknown>) => void, RegExp]> = [
    ['duplicate id', (c) => c.models.push(clone(c.models[0])), /duplicate id/],
    ['reserved "default" id', (c) => (c.models[0].id = 'default'), /reserved/],
    ['unknown provider (needs an adapter)', (c) => (c.models[0].provider = 'fal'), /provider/],
    ['a key variable the provider may not read', (c) => (c.models[0].apiKeyEnv = 'SUPABASE_SERVICE_ROLE_KEY'), /apiKeyEnv/],
    ['an API URL field', (c) => (c.models[0].apiUrl = 'https://evil.example/v1'), /apiUrl|Unrecognized/],
    ['a key value in the catalog', (c) => (c.models[0].apiKey = 'sk-live'), /apiKey|Unrecognized/],
    ['no 2:3 aspect ratio', (c) => ((c.models[0].capabilities as Record<string, unknown>).aspectRatios = ['1:1']), /2:3/],
    ['a resolution the model does not allow', (c) => ((c.models[3].request as Record<string, unknown>).resolution = '8K'), /resolution/],
    ['a quality the model does not allow', (c) => ((c.models[2].request as Record<string, unknown>).quality = 'high'), /quality/],
    ['a price without verification date', (c) => delete (c.models[3].pricing as Record<string, unknown>).verifiedAt, /verifiedAt/],
    ['a non-https price source', (c) => ((c.models[3].pricing as Record<string, unknown>).source = 'http://x.test'), /source/],
    ['a negative price', (c) => ((c.models[3].pricing as Record<string, unknown>).perImageUsd = -1), /perImageUsd/],
    ['a bad provider model id', (c) => (c.models[0].providerModelId = 'no-slash'), /providerModelId/],
    ['a schema version from the future', (c) => (c.schemaVersion = 2), /schemaVersion/],
    ['a "to confirm" price without its note', (c) => delete (c.models[4].pricing as Record<string, unknown>).note, /note/],
    ['a "to confirm" price carrying a figure', (c) => ((c.models[4].pricing as Record<string, unknown>).perImageUsd = 0.02), /perImageUsd|Unrecognized/],
    ['an output size observed with another tier', (c) => ((c.models[3].observedOutput as Record<string, unknown>).resolution = '2K'), /observedOutput/],
    ['an observed output without its number of calls', (c) => delete (c.models[3].observedOutput as Record<string, unknown>).calls, /calls/],
  ];
  for (const [name, mutate, message] of invalid) {
    test(`an invalid catalog is refused: ${name}`, () => {
      expect(() => parseImageModelCatalog(catalogWith(mutate))).toThrow(ImageModelCatalogError);
      expect(() => parseImageModelCatalog(catalogWith(mutate))).toThrow(message);
    });
  }

  test('model choice: unknown, disabled, key missing and broken catalog are refused with a code; default always works', () => {
    const disabled = parseImageModelCatalog(catalogWith((c) => (c.models[3].enabled = false)));
    const env = { OPENROUTER_IMAGE_API_KEY: 'x' };
    const codeOf = (fn: () => unknown) => {
      try {
        fn();
      } catch (error) {
        return error instanceof ImageModelChoiceError ? `${error.code}:${error.status}` : 'other';
      }
      return 'none';
    };
    expect(codeOf(() => resolveImageModelChoice('dall-e-9', { env }))).toBe('image_model_unknown:400');
    expect(codeOf(() => resolveImageModelChoice('flux-3-image', { env, catalog: () => disabled }))).toBe('image_model_disabled:400');
    expect(codeOf(() => resolveImageModelChoice('flux-3-image', { env: {} }))).toBe('image_model_unavailable:400');
    expect(codeOf(() => resolveImageModelChoice('flux-3-image', { env: { OPENROUTER_IMAGE_API_KEY: '   ' } }))).toBe('image_model_unavailable:400');
    const broken = () => {
      throw new ImageModelCatalogError('broken');
    };
    const originalError = console.error;
    console.error = () => undefined;
    try {
      expect(codeOf(() => resolveImageModelChoice('flux-3-image', { env, catalog: broken }))).toBe('image_model_catalog_invalid:500');
      expect(resolveImageModelChoice('default', { env, catalog: broken })).toEqual({ kind: 'default' });
      expect(getPublicImageModels({ env, catalog: broken })).toMatchObject({ catalogError: true, models: [{ id: 'default' }] });
    } finally {
      console.error = originalError;
    }
    const flux = resolveImageModelChoice('flux-3-image', { env });
    expect(flux.kind === 'catalog' && flux.entry.providerModelId).toBe('black-forest-labs/flux-3-image');
    expect(imageModelChoiceId(flux)).toBe('flux-3-image');
  });

  test('the browser receives public metadata only: no key, no key variable, no endpoint; unavailable models say why', () => {
    const withKey = getPublicImageModels({ env: { OPENROUTER_IMAGE_API_KEY: TEST_KEY }, defaultModels: [PHOTO_MODEL, TEXT_MODEL] });
    const serialized = JSON.stringify(withKey);
    expect(serialized).not.toContain(TEST_KEY);
    expect(serialized).not.toContain('apiKeyEnv');
    expect(serialized).not.toContain('OPENROUTER_IMAGE_API_KEY');
    expect(serialized).not.toMatch(/https:\/\/openrouter\.ai\/api\/v1\/images"/);
    expect(withKey.models[0]).toMatchObject({ id: 'default', available: true, modelSummary: `${PHOTO_MODEL} / ${TEXT_MODEL}` });
    // flare + sunburst are billed per token → the default is variable, never fixed or free.
    expect(withKey.models[0].pricing.type).toBe('token');
    expect(withKey.models.filter((model) => model.available)).toHaveLength(11);

    const withoutKey = getPublicImageModels({ env: {} });
    expect(withoutKey.models.slice(1).every((model) => !model.available && /No API key configured/.test(model.unavailableReason ?? ''))).toBe(true);
    expect(JSON.stringify(withoutKey)).not.toContain('OPENROUTER_IMAGE_API_KEY');
  });
});

// --- Estimates -------------------------------------------------------------------

test.describe('TASK-105 — cost estimates', () => {
  test('per-image prices multiply by images and references; token prices stay variable; unknown stays unknown', () => {
    expect(estimateImageCost(entry('flux-3-image').pricing, { imageCalls: 3, referenceImages: 0 })).toEqual({ kind: 'fixed', totalUsd: 0.144 });
    expect(estimateImageCost({ type: 'per_image', currency: 'USD', perImageUsd: 0.02, perReferenceImageUsd: 0.008, verifiedAt: '2026-12-07', source: 'https://x.test' }, { imageCalls: 2, referenceImages: 1 })).toEqual({ kind: 'fixed', totalUsd: 0.048 });
    expect(estimateImageCost(entry('gpt-image-2.6-flare').pricing, { imageCalls: 4, referenceImages: 0 })).toEqual({ kind: 'variable' });
    expect(estimateImageCost(entry('nano-banana-2.1').pricing, { imageCalls: 1, referenceImages: 0 })).toEqual({ kind: 'variable' });
    expect(estimateImageCost({ type: 'unknown', verifiedAt: null, source: null }, { imageCalls: 1, referenceImages: 0 })).toEqual({ kind: 'unknown' });
    expect(estimateImageCost(entry('flux-3-image').pricing, { imageCalls: 0, referenceImages: 0 })).toEqual({ kind: 'fixed', totalUsd: 0 });
  });

  test('labels never present a variable or unknown price as fixed or free', () => {
    expect(describeEstimate({ kind: 'variable' })).toMatch(/^Variable/);
    expect(describeEstimate({ kind: 'unknown' })).toMatch(/^Unknown/);
    expect(describeEstimate({ kind: 'fixed', totalUsd: 0.144 })).toBe('~$0.144 (estimate)');
    expect(describePricing(entry('gpt-image-2.6-flare').pricing)).toBe('Variable (token-based, $30/M output tokens)');
    expect(describePricing({ type: 'per_image', currency: 'USD', perImageUsd: 0.02, perReferenceImageUsd: 0.008, verifiedAt: '2026-12-07', source: 'https://x.test' })).toBe('~$0.020/image + $0.008/reference');
    expect(describePricing({ type: 'unknown', verifiedAt: null, source: null })).toBe('Price unknown');
    for (const label of [describeEstimate({ kind: 'variable' }), describeEstimate({ kind: 'unknown' })]) {
      expect(label).not.toMatch(/free|\$0\b/i);
    }
  });

  test('models added 2026-12-07.1: OpenRouter prices of the requested tier, references as published', () => {
    const expected: Array<[string, number | 'variable', number]> = [
      ['flux-3.1-image', 0.015, 10], // high_1k
      ['recraft-v2', 0.022, 0],
      ['mai-image-2.7-flash', 'variable', 5],
      ['qwen-image-2.1-turbo', 0.0184, 10],
      ['qwen-image-2.1-pro', 0.046, 10],
    ];
    for (const [id, price, references] of expected) {
      const model = entry(id);
      expect(model.capabilities.maxReferenceImages).toBe(references);
      expect(model.pricing.verifiedAt).toBe('2026-12-07');
      expect(model.pricing.source).toBe(`https://openrouter.ai/api/v1/images/models/${model.providerModelId}/endpoints`);
      const estimate = estimateImageCost(model.pricing, { imageCalls: 2, referenceImages: 1 });
      expect(estimate).toEqual(price === 'variable' ? { kind: 'variable' } : { kind: 'fixed', totalUsd: Math.round(price * 2 * 10_000) / 10_000 });
    }
    expect(describePricing(entry('qwen-image-2.1-turbo').pricing)).toBe('~$0.018/image');
    expect(describePricing(entry('mai-image-2.7-flash').pricing)).toBe('Variable (token-based, $10/M output tokens)');
  });

  test('Recraft V2 takes no reference image: disabled with the reason for an AI-generated design, available otherwise', () => {
    const models = getPublicImageModels({ env: { OPENROUTER_IMAGE_API_KEY: 'x' } }).models;
    const recraft = models.find((model) => model.id === 'recraft-v2');
    if (!recraft) throw new Error('recraft-v2 missing');
    expect(recraft.available).toBe(true);
    expect(incompatibilityReason(recraft, [{ needsReference: true }])).toMatch(/reference image/);
    expect(incompatibilityReason(recraft, [{ needsReference: false }])).toBeNull();
    for (const id of ['flux-3.1-image', 'mai-image-2.7-flash', 'qwen-image-2.1-turbo', 'qwen-image-2.1-pro']) {
      const model = models.find((candidate) => candidate.id === id);
      expect(model && incompatibilityReason(model, [{ needsReference: true }])).toBeNull();
    }
  });

  test('Seedream: the applicable price tier is not confirmed, so it shows "Variable / to be confirmed" and no figure', () => {
    const pricing = entry('seedream-5.5').pricing;
    expect(pricing.type).toBe('to_confirm');
    expect(estimateImageCost(pricing, { imageCalls: 3, referenceImages: 2 })).toEqual({ kind: 'to_confirm' });
    expect(describePricing(pricing)).toBe('Variable / to be confirmed');
    const label = describeEstimate(estimateImageCost(pricing, { imageCalls: 1, referenceImages: 0 }));
    expect(label).toMatch(/^Variable \/ to be confirmed/);
    for (const text of [describePricing(pricing), label]) expect(text).not.toMatch(/\$|free/i);
    // The public model carries the same label; the maintainer note stays as written, never as an estimate.
    const publicSeedream = getPublicImageModels({ env: { OPENROUTER_IMAGE_API_KEY: 'x' } }).models.find((model) => model.id === 'seedream-5.5');
    expect(publicSeedream?.pricing.type).toBe('to_confirm');
  });

  test('Pin requirements: an AI-generated design needs a reference image; models without one are incompatible', () => {
    const aiDesign = { image_analysis: JSON.stringify({ _pinterestComposer: { templateType: 'listicle_article_image', textTreatment: 'ai-design' } }) };
    const overlay = { image_analysis: JSON.stringify({ _pinterestComposer: { templateType: 'listicle_article_image', textTreatment: 'omniflow-overlay' } }) };
    const classic = { image_analysis: null };
    expect(imageCallCount([aiDesign, overlay, classic])).toEqual({ imageCalls: 2, referenceImages: 1 });
    const requirements = [aiDesign, classic].map(pinModelRequirement);
    expect(incompatibilityReason({ id: 'x', maxReferenceImages: 0 }, requirements)).toMatch(/reference image/);
    expect(incompatibilityReason({ id: 'x', maxReferenceImages: 10 }, requirements)).toBeNull();
    expect(incompatibilityReason({ id: 'default', maxReferenceImages: 0 }, requirements)).toBeNull();
  });
});

// --- Shared wrapper (fake fetch) ------------------------------------------------

interface Recorded {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
  authorization: string | null;
}

async function portraitPng(size: { width: number; height: number } = { width: 1024, height: 1536 }): Promise<Buffer> {
  return sharp({ create: { ...size, channels: 3, background: '#c8a27a' } }).png().toBuffer();
}

const CATALOG_RESPONSE = {
  data: shipped().models.map((model) => ({
    id: model.providerModelId,
    supported_parameters: { aspect_ratio: { type: 'enum', values: ['1:1', '2:3'] }, input_references: { type: 'range', min: 0, max: 10 } },
  })),
};

async function withFetch<T>(
  options: { cost?: number | null; fail?: number; usage?: unknown; imageSize?: { width: number; height: number } },
  run: (requests: Recorded[], logs: string[]) => Promise<T>
): Promise<T> {
  const requests: Recorded[] = [];
  const logs: string[] = [];
  const originals = { fetch: globalThis.fetch, error: console.error, warn: console.warn, log: console.log };
  const capture = (...args: unknown[]) => logs.push(args.map(String).join(' '));
  console.error = capture;
  console.warn = capture;
  console.log = capture;
  const imageB64 = (await portraitPng(options.imageSize)).toString('base64');
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    requests.push({
      url,
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null,
      authorization: headers.get('authorization'),
    });
    if (url.endsWith('/images/models')) return new Response(JSON.stringify(CATALOG_RESPONSE), { status: 200 });
    if (options.fail) return new Response(JSON.stringify({ error: { message: 'provider down' } }), { status: options.fail });
    // `usage` (when given) is sent as is — `undefined` omits it; else `cost` builds it.
    const usage =
      'usage' in options
        ? options.usage === undefined ? {} : { usage: options.usage }
        : options.cost === undefined ? {} : { usage: { cost: options.cost } };
    return new Response(JSON.stringify({ data: [{ b64_json: imageB64 }], ...usage }), { status: 200 });
  }) as typeof fetch;
  try {
    return await run(requests, logs);
  } finally {
    globalThis.fetch = originals.fetch;
    console.error = originals.error;
    console.warn = originals.warn;
    console.log = originals.log;
  }
}

const posts = (requests: Recorded[]) => requests.filter((request) => request.method === 'POST');

test.describe('TASK-105 — shared image wrapper', () => {
  test('a catalog model goes to its adapter with its own model id and catalog parameters; the real cost is traced', async () => {
    await withFetch({ cost: 0.048 }, async (requests) => {
      const trace: ImageCallTrace[] = [];
      await generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'photo-only', modelChoice: choiceOf('flux-3-image'), trace });
      const [call] = posts(requests);
      expect(call.url).toBe('https://openrouter.ai/api/v1/images');
      expect(call.body).toEqual({ model: 'black-forest-labs/flux-3-image', prompt: 'P', aspect_ratio: '2:3', resolution: '1K' });
      expect(call.authorization).toBe(`Bearer ${TEST_KEY}`);
      expect(trace).toEqual([
        {
          choice: 'flux-3-image',
          provider: 'openrouter',
          model: 'black-forest-labs/flux-3-image',
          params: { aspectRatio: '2:3', resolution: '1K', referenceImages: 0 },
          costUsd: 0.048,
        },
      ]);
    });
  });

  test('each added model reaches OpenRouter with its own id and only the parameters it publishes', async () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ['flux-3.1-image', { model: 'black-forest-labs/flux-3-1-image', prompt: 'P', aspect_ratio: '2:3', resolution: '1K', quality: 'high' }],
      ['recraft-v2', { model: 'recraft/recraft-v2', prompt: 'P', aspect_ratio: '2:3' }],
      ['mai-image-2.7-flash', { model: 'microsoft/mai-image-2.7-flash', prompt: 'P', aspect_ratio: '2:3' }],
      ['qwen-image-2.1-turbo', { model: 'qwen/qwen-image-2.1-turbo', prompt: 'P', aspect_ratio: '2:3', resolution: '1K' }],
      ['qwen-image-2.1-pro', { model: 'qwen/qwen-image-2.1-pro', prompt: 'P', aspect_ratio: '2:3', resolution: '1K' }],
    ];
    for (const [id, body] of cases) {
      await withFetch({ cost: 0.02 }, async (requests) => {
        const trace: ImageCallTrace[] = [];
        await generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'photo-only', modelChoice: choiceOf(id), trace });
        expect(posts(requests).map((request) => request.body)).toEqual([body]);
        expect(trace[0]).toMatchObject({ choice: id, provider: 'openrouter', model: body.model, costUsd: 0.02 });
      });
    }
    // Recraft cannot take the reference of an AI-generated design: refused before any request.
    await withFetch({}, async (requests) => {
      const reference = { buffer: Buffer.from('ref'), mimeType: 'image/png' as const };
      await expect(
        generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'ai-integrated', reference, modelChoice: choiceOf('recraft-v2') })
      ).rejects.toThrow(ImageReferenceUnsupportedError);
      expect(requests).toHaveLength(0);
    });
  });

  test('no choice / default: the provider payload is exactly the pre-existing one', async () => {
    await withFetch({}, async (requests) => {
      const trace: ImageCallTrace[] = [];
      await generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'photo' });
      await generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'ai-integrated', trace });
      const [photo, integrated] = posts(requests);
      expect(photo.body).toEqual({ model: PHOTO_MODEL, prompt: 'P', size: '1024x1536' });
      expect(integrated.body).toEqual({ model: TEXT_MODEL, prompt: 'P', aspect_ratio: '2:3', quality: 'high' });
      // No usage.cost in the response → the real cost stays unknown, never guessed.
      expect(trace).toEqual([
        { choice: 'default', provider: 'openrouter', model: TEXT_MODEL, params: { aspectRatio: '2:3', quality: 'high', referenceImages: 0 }, costUsd: null },
      ]);
    });
  });

  test('real cost: only a number stated by the provider is kept; absent or malformed stays null, never 0 nor the estimate', async () => {
    const cases: Array<[unknown, number | null]> = [
      [undefined, null],
      [{}, null],
      [{ cost: null }, null],
      [{ cost: '0.048' }, null],
      [{ cost: -1 }, null],
      [{ cost: Number.NaN }, null],
      [{ cost: 0 }, 0],
      [{ cost: 0.0213 }, 0.0213],
    ];
    for (const [usage, expected] of cases) {
      await withFetch({ usage }, async () => {
        const trace: ImageCallTrace[] = [];
        await generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'photo-only', modelChoice: choiceOf('flux-3-image'), trace });
        expect(trace[0].costUsd).toBe(expected);
      });
    }
  });

  test('a Pin with several calls records a real cost only when every call stated one; the estimate stays apart', async () => {
    const images = pinImageCalls(choiceOf('flux-3-image'));
    const request = { prompt: 'P', size: '1024x1536', visualFormat: 'photo-only' as const };
    await withFetch({ cost: 0.048 }, () => images.call(request));
    await withFetch({ usage: undefined }, () => images.call(request));
    expect(images.traceRecord('unused')).toMatchObject({
      image_cost_estimate_usd: 0.096,
      image_cost_usd: null,
      image_generation_params: { imageCalls: 2, estimateKind: 'fixed' },
    });

    const failed = pinImageCalls(choiceOf('flux-3-image'));
    await withFetch({ fail: 502 }, () => failed.call(request).catch(() => null));
    // An incomplete trace (a call without result) records no estimate and no cost.
    expect(failed.traceRecord('fallback/model')).toMatchObject({
      image_model: 'fallback/model',
      image_cost_estimate_usd: null,
      image_cost_usd: null,
      image_generation_params: { imageCalls: 1, calls: null, estimateKind: 'unknown' },
    });
  });

  test('flare chosen explicitly keeps its size request; a reference is checked live before the paid call', async () => {
    await withFetch({ cost: 0.05 }, async (requests) => {
      const trace: ImageCallTrace[] = [];
      await generateImage({
        prompt: 'P',
        size: '1024x1536',
        visualFormat: 'ai-integrated',
        reference: { buffer: Buffer.from('ref'), mimeType: 'image/jpeg' },
        modelChoice: choiceOf('seedream-5.5'),
        trace,
      });
      expect(requests.map((request) => request.method)).toEqual(['GET', 'POST']);
      expect(posts(requests)[0].body).toMatchObject({ model: 'bytedance-seed/seedream-5-5', aspect_ratio: '2:3', resolution: '1K' });
      expect(trace[0].params.referenceImages).toBe(1);
      await generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'photo', modelChoice: choiceOf('gpt-image-2.6-flare') });
      expect(posts(requests)[1].body).toEqual({ model: PHOTO_MODEL, prompt: 'P', size: '1024x1536' });
    });
  });

  test('incompatible model or reference: refused before any request; a provider error is never retried or rerouted', async () => {
    const noReference: ResolvedImageModelChoice = {
      kind: 'catalog',
      catalogVersion: 't',
      entry: { ...entry('flux-3-image'), capabilities: { ...entry('flux-3-image').capabilities, maxReferenceImages: 0 } },
    };
    const photosOnly: ResolvedImageModelChoice = {
      kind: 'catalog',
      catalogVersion: 't',
      entry: { ...entry('flux-3-image'), capabilities: { ...entry('flux-3-image').capabilities, compatibleFormats: ['photo'] } },
    };
    await withFetch({}, async (requests) => {
      await expect(
        generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'ai-integrated', reference: { buffer: Buffer.from('r'), mimeType: 'image/png' }, modelChoice: noReference })
      ).rejects.toThrow(ImageReferenceUnsupportedError);
      await expect(generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'ai-integrated', modelChoice: photosOnly })).rejects.toThrow(ImageModelIncompatibleError);
      expect(requests).toHaveLength(0);
    });
    await withFetch({ fail: 502 }, async (requests, logs) => {
      await expect(generateImage({ prompt: 'P', size: '1024x1536', visualFormat: 'photo', modelChoice: choiceOf('seedream-5.5') })).rejects.toThrow(
        /bytedance-seed\/seedream-5-5, HTTP 502/
      );
      expect(posts(requests)).toHaveLength(1);
      expect(logs.join('\n')).not.toContain(TEST_KEY);
    });
  });
});

// --- Route (Supabase, rate limit and storage replaced; engine real, fetch fake) ---

type Row = Record<string, unknown>;
interface Db {
  generations: Row[];
  projects: Row[];
  pins: Row[];
  pin_images: Row[];
}

/** Test knobs of the fake database (not tables). */
interface DbControl {
  /** Delay the result of generation reads, taken at query time: two requests then both read the generation before either claims it. */
  generationReadDelayMs: number;
  /** UPDATEs that tried to set image_status = 'processing' (the batch claim). */
  claimAttempts: number;
}
const dbControl = new WeakMap<Db, DbControl>();
const controlOf = (db: Db): DbControl => {
  const existing = dbControl.get(db);
  if (existing) return existing;
  const created = { generationReadDelayMs: 0, claimAttempts: 0 };
  dbControl.set(db, created);
  return created;
};

const GENERATION_ID = '11111111-1111-4111-8111-111111111111';
const PIN_A = '22222222-2222-4222-8222-222222222222';
const PIN_B = '33333333-3333-4333-8333-333333333333';

function pinRow(id: string, overrides: Row = {}): Row {
  return {
    id,
    generation_id: GENERATION_ID,
    language: 'en',
    title: `Pin ${id.slice(0, 4)}`,
    description: 'd',
    keywords: 'k',
    board: 'b',
    board_id: null,
    image_prompt: 'A bright kitchen shelf, photorealistic.',
    visual_format: 'photo-only',
    overlay_text: null,
    title_banner_template: null,
    cta_banner_template: null,
    media_url: null,
    publish_date: null,
    link_url: null,
    image_analysis: null,
    created_at: `2026-12-07T00:00:0${id === PIN_A ? 1 : 2}Z`,
    ...overrides,
  };
}

function makeDb(generation: Row = {}, pins: Row[] = [pinRow(PIN_A)]): Db {
  return {
    generations: [{ id: GENERATION_ID, image_status: 'none', status: 'completed', user_id: 'user-1', project_id: 'project-1', image_model_choice: null, ...generation }],
    projects: [{ id: 'project-1', niche: null }],
    pins,
    pin_images: [],
  };
}

function fakeSupabase(db: Db) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', email: 'user@example.test' } } }) },
    from(table: keyof Db) {
      const filters: Array<(row: Row) => boolean> = [];
      let operation: 'select' | 'update' | 'insert' | 'delete' = 'select';
      let payload: Row | null = null;
      let returning = false;
      const matching = () => db[table].filter((row) => filters.every((filter) => filter(row)));
      const readDelay = async () => {
        const delay = controlOf(db).generationReadDelayMs;
        if (table === 'generations' && operation === 'select' && delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      };
      const execute = () => {
        if (operation === 'insert' && payload) {
          const row = { id: `${table}-${db[table].length + 1}`, ...payload };
          db[table].push(row);
          return { data: returning ? row : null, error: null };
        }
        if (operation === 'update' && payload) {
          if (table === 'generations' && payload.image_status === 'processing') controlOf(db).claimAttempts += 1;
          const rows = matching();
          for (const row of rows) Object.assign(row, payload);
          return { data: returning ? rows.map((row) => ({ id: row.id })) : null, error: null };
        }
        if (operation === 'delete') {
          const rows = new Set(matching());
          db[table] = db[table].filter((row) => !rows.has(row));
          return { data: null, error: null };
        }
        // A read returns a snapshot, as the database does — not the live row.
        return { data: matching().map((row) => ({ ...row })), error: null };
      };
      const query = {
        select: () => ((returning = operation !== 'select'), query),
        eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
        in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), query),
        is: (column: string, value: unknown) => (filters.push((row) => (row[column] ?? null) === value), query),
        order: () => query,
        limit: () => query,
        update: (value: Row) => ((operation = 'update'), (payload = value), query),
        insert: (value: Row) => ((operation = 'insert'), (payload = value), query),
        delete: () => ((operation = 'delete'), query),
        single: async () => {
          const result = execute();
          await readDelay();
          const row = Array.isArray(result.data) ? result.data[0] : result.data;
          return { data: row ?? null, error: row ? null : { message: 'not found' } };
        },
        then: (resolve: (value: unknown) => unknown) => {
          const result = execute();
          return readDelay().then(() => resolve(result));
        },
      };
      return query;
    },
    storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) },
  };
}

interface RouteRun {
  responses: Array<{ status: number; body: { data: Row | null; error: { code: string; message: string } | null } }>;
  rateLimitCalls: number;
  requests: Recorded[];
  logs: string[];
  /** Files written to the media storage. */
  uploads: Buffer[];
}

async function runRoute(
  db: Db,
  bodies: Row[],
  options: { cost?: number | null; concurrent?: boolean; fail?: number; usage?: unknown; imageSize?: { width: number; height: number } } = {}
): Promise<RouteRun> {
  const run: RouteRun = { responses: [], rateLimitCalls: 0, requests: [], logs: [], uploads: [] };
  const supabase = fakeSupabase(db);
  const fakes: Record<string, unknown> = {
    '@/lib/supabase/server': { createClient: async () => supabase },
    '@/lib/rate-limit': {
      checkRateLimit: async () => ((run.rateLimitCalls += 1), { allowed: true }),
      rateLimitErrorResponse: () => {
        throw new Error('rate limit response must not be reached');
      },
    },
    '@/lib/storage': {
      createMediaStorage: () => ({
        provider: 'supabase',
        upload: async ({ key, body }: { key: string; body: Buffer }) => (run.uploads.push(body), { key, publicUrl: `https://media.test/${key}` }),
        remove: async () => undefined,
        read: async () => Buffer.alloc(0),
      }),
    },
  };
  const routeKey = require.resolve('@/app/api/pinterest/generate-images/route');
  const pipelineKey = require.resolve('@/lib/pinterest/pin-image-generation');
  const keys = [...Object.keys(fakes).map((specifier) => require.resolve(specifier)), routeKey, pipelineKey];
  const originals = new Map(keys.map((key) => [key, require.cache[key]]));
  try {
    for (const [specifier, exports] of Object.entries(fakes)) {
      const filename = require.resolve(specifier);
      require.cache[filename] = { id: filename, filename, loaded: true, exports, children: [], paths: [], path: '', parent: null, isPreloading: false, require } as unknown as NodeJS.Module;
    }
    delete require.cache[routeKey];
    delete require.cache[pipelineKey];
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const route = require('@/app/api/pinterest/generate-images/route') as { POST: (request: Request) => Promise<Response> };
    const fetchOptions = {
      ...('usage' in options ? { usage: options.usage, fail: options.fail } : { cost: options.cost === undefined ? 0.048 : options.cost, fail: options.fail }),
      imageSize: options.imageSize,
    };
    await withFetch(fetchOptions, async (requests, logs) => {
      const send = async (body: Row) => {
        const response = await route.POST(
          new Request('http://localhost/api/pinterest/generate-images', { method: 'POST', body: JSON.stringify(body) })
        );
        return { status: response.status, body: (await response.json()) as RouteRun['responses'][number]['body'] };
      };
      run.responses = options.concurrent ? await Promise.all(bodies.map(send)) : [];
      if (!options.concurrent) for (const body of bodies) run.responses.push(await send(body));
      run.requests = requests;
      run.logs = logs;
    });
  } finally {
    for (const [key, original] of originals) {
      if (original) require.cache[key] = original;
      else delete require.cache[key];
    }
  }
  return run;
}

const imagePosts = (run: RouteRun) => posts(run.requests);

test.describe('TASK-105 — POST /api/pinterest/generate-images with a model choice', () => {
  test('batch: the chosen model is validated, frozen, sent to its adapter and recorded per image', async () => {
    const db = makeDb({}, [pinRow(PIN_A), pinRow(PIN_B)]);
    const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'flux-3-image' }]);
    expect(run.responses[0].status).toBe(200);
    expect(imagePosts(run).map((request) => request.body?.model)).toEqual(['black-forest-labs/flux-3-image', 'black-forest-labs/flux-3-image']);
    expect(db.generations[0]).toMatchObject({ image_status: 'completed', image_model_choice: 'flux-3-image' });
    expect(db.pin_images).toHaveLength(2);
    for (const image of db.pin_images) {
      expect(image).toMatchObject({
        image_model: 'black-forest-labs/flux-3-image',
        image_provider: 'openrouter',
        image_model_choice: 'flux-3-image',
        image_cost_estimate_usd: 0.048,
        image_cost_usd: 0.048,
        image_generation_params: {
          catalogVersion: '2026-12-07.2',
          imageCalls: 1,
          estimateKind: 'fixed',
          calls: [{ provider: 'openrouter', model: 'black-forest-labs/flux-3-image', params: { aspectRatio: '2:3', resolution: '1K', referenceImages: 0 } }],
        },
      });
    }
    expect(JSON.stringify(run.responses)).not.toContain(TEST_KEY);
    expect(run.logs.join('\n')).not.toContain(TEST_KEY);
  });

  test('no model sent: default routing, recorded as "default" with a variable estimate and no invented cost', async () => {
    const db = makeDb();
    const run = await runRoute(db, [{ generationId: GENERATION_ID }], { cost: null });
    expect(run.responses[0].status).toBe(200);
    expect(imagePosts(run)[0].body).toEqual({ model: PHOTO_MODEL, prompt: expect.any(String), size: '1024x1536' });
    expect(db.generations[0].image_model_choice).toBe('default');
    expect(db.pin_images[0]).toMatchObject({
      image_model: PHOTO_MODEL,
      image_model_choice: 'default',
      image_cost_estimate_usd: null,
      image_cost_usd: null,
      image_generation_params: { estimateKind: 'variable' },
    });
  });

  for (const [name, body, env, code] of [
    ['unknown model', { imageModel: 'made-up-model' }, {}, 'image_model_unknown'],
    ['key not configured', { imageModel: 'seedream-5.5' }, { OPENROUTER_IMAGE_API_KEY: '' }, 'image_model_unavailable'],
    ['a client-sent price or URL', { imageModel: 'seedream-5.5', priceUsd: 0, apiUrl: 'https://evil.test' }, {}, 'invalid_request'],
    ['a client-sent key', { imageModel: 'seedream-5.5', apiKey: 'sk-x' }, {}, 'invalid_request'],
  ] as const) {
    test(`refused before quota and provider: ${name}`, async () => {
      Object.assign(process.env, env);
      const db = makeDb();
      const run = await runRoute(db, [{ generationId: GENERATION_ID, ...body }]);
      expect(run.responses[0].status).toBe(400);
      expect(run.responses[0].body.error?.code).toBe(code);
      expect(run.rateLimitCalls).toBe(0);
      expect(run.requests).toHaveLength(0);
      expect(db.generations[0].image_status).toBe('none');
    });
  }

  test('retry keeps the first model; asking another model for a retry is refused; a selection may change model', async () => {
    const db = makeDb({ image_status: 'partial', image_model_choice: 'flux-3-image' }, [
      pinRow(PIN_A, { media_url: 'https://media.test/a.jpg' }),
      pinRow(PIN_B),
    ]);
    const refused = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'seedream-5.5' }]);
    expect(refused.responses[0]).toMatchObject({ status: 409, body: { error: { code: 'image_model_locked' } } });
    expect(refused.requests).toHaveLength(0);
    expect(refused.rateLimitCalls).toBe(0);

    const retry = await runRoute(db, [{ generationId: GENERATION_ID }]);
    expect(retry.responses[0].status).toBe(200);
    expect(imagePosts(retry).map((request) => request.body?.model)).toEqual(['black-forest-labs/flux-3-image']);
    expect(db.pin_images.at(-1)).toMatchObject({ pin_id: PIN_B, image_model_choice: 'flux-3-image' });

    const regenerate = await runRoute(db, [{ generationId: GENERATION_ID, pinIds: [PIN_A], imageModel: 'seedream-5.5' }]);
    expect(regenerate.responses[0].status).toBe(200);
    expect(imagePosts(regenerate).map((request) => request.body?.model)).toEqual(['bytedance-seed/seedream-5-5']);
    expect(db.pin_images.at(-1)).toMatchObject({ pin_id: PIN_A, image_model_choice: 'seedream-5.5', image_cost_estimate_usd: null, image_cost_usd: 0.048 });
    expect(db.pin_images.at(-1)?.image_generation_params).toMatchObject({ estimateKind: 'to_confirm' });
    // Earlier images keep their own record.
    expect(db.pin_images.find((image) => image.pin_id === PIN_B)).toMatchObject({ image_model_choice: 'flux-3-image' });
  });

  test('an old generation (no stored choice) retries with the default routing', async () => {
    const db = makeDb({ image_status: 'failed', image_model_choice: null });
    const run = await runRoute(db, [{ generationId: GENERATION_ID }]);
    expect(run.responses[0].status).toBe(200);
    expect(imagePosts(run)[0].body?.model).toBe(PHOTO_MODEL);
  });

  test('double click: two simultaneous server requests make one batch of paid calls (atomic claim, not the button)', async () => {
    const db = makeDb();
    // Both requests read the generation as 'none' before either claims it, so
    // only the conditional UPDATE can stop the second one.
    controlOf(db).generationReadDelayMs = 25;
    const run = await runRoute(
      db,
      [
        { generationId: GENERATION_ID, imageModel: 'flux-3-image' },
        { generationId: GENERATION_ID, imageModel: 'flux-3-image' },
      ],
      { concurrent: true }
    );
    expect(run.responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(controlOf(db).claimAttempts).toBe(2);
    expect(run.responses.find((response) => response.status === 409)?.body.error?.code).toBe('conflict');
    expect(imagePosts(run)).toHaveLength(1);
    expect(db.pin_images).toHaveLength(1);
  });

  test('double click on a single-Pin regeneration, even with two different models: one paid call, one model recorded', async () => {
    const db = makeDb({ image_status: 'completed' });
    controlOf(db).generationReadDelayMs = 25;
    const run = await runRoute(
      db,
      [
        { generationId: GENERATION_ID, pinIds: [PIN_A], imageModel: 'flux-3-image' },
        { generationId: GENERATION_ID, pinIds: [PIN_A], imageModel: 'nano-banana-2.1' },
      ],
      { concurrent: true }
    );
    expect(run.responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(controlOf(db).claimAttempts).toBe(2);
    expect(imagePosts(run)).toHaveLength(1);
    expect(db.pin_images).toHaveLength(1);
    // The model recorded on the generation is the one that was really called.
    const called = imagePosts(run)[0].body?.model;
    expect(db.pin_images[0].image_model).toBe(called);
    expect(db.generations[0].image_model_choice).toBe(db.pin_images[0].image_model_choice);
  });

  test('no usage.cost in the response: the real cost stays null while the catalog estimate is kept apart', async () => {
    const db = makeDb();
    const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'flux-3-image' }], { usage: undefined });
    expect(run.responses[0].status).toBe(200);
    expect(db.pin_images[0]).toMatchObject({ image_cost_estimate_usd: 0.048, image_cost_usd: null });
    expect(db.pin_images[0].image_cost_usd).not.toBe(0);
  });

  test('an added model chosen for a batch is the one called and recorded (Qwen Image 2.1 Pro)', async () => {
    const db = makeDb();
    const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'qwen-image-2.1-pro' }], { usage: undefined });
    expect(run.responses[0].status).toBe(200);
    expect(imagePosts(run).map((request) => request.body?.model)).toEqual(['qwen/qwen-image-2.1-pro']);
    expect(db.generations[0].image_model_choice).toBe('qwen-image-2.1-pro');
    expect(db.pin_images[0]).toMatchObject({
      image_model_choice: 'qwen-image-2.1-pro',
      image_model: 'qwen/qwen-image-2.1-pro',
      image_cost_estimate_usd: 0.046,
      image_cost_usd: null,
    });
  });

  test('a token-priced model records a variable estimate, never an invented one', async () => {
    const db = makeDb();
    const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'nano-banana-2.1' }], { cost: null });
    expect(run.responses[0].status).toBe(200);
    expect(db.pin_images[0]).toMatchObject({
      image_model: 'google/gemini-nano-banana-2.1',
      image_cost_estimate_usd: null,
      image_cost_usd: null,
      image_generation_params: { estimateKind: 'variable' },
    });
  });

  test('a provider failure is not retried, not rerouted, and stores nothing', async () => {
    const db = makeDb();
    const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'seedream-5.5' }], { fail: 502 });
    expect(run.responses[0].status).toBe(200);
    expect(run.responses[0].body.data).toMatchObject({ imageStatus: 'failed', imagesGenerated: 0, imagesFailed: 1 });
    expect(imagePosts(run).map((request) => request.body?.model)).toEqual(['bytedance-seed/seedream-5-5']);
    expect(db.pin_images).toHaveLength(0);
    expect(run.logs.join(' ')).not.toContain(TEST_KEY);
  });
});

// --- Output size: one policy for every Pinterest mode (follow-up 3) ---------------

const sized = (width: number, height: number): PixelSize => ({ width, height });
const composerPin = (value: Record<string, unknown>) => ({ image_analysis: JSON.stringify({ [COMPOSER_METADATA_KEY]: value }), visual_format: 'photo-only' as const });
const PIN_KINDS = {
  classicPhoto: { image_analysis: null, visual_format: 'photo-only' as const },
  aiIntegrated: { image_analysis: null, visual_format: 'ai-integrated' as const },
  aiDesign: composerPin({ templateType: 'listicle_article_image', textTreatment: 'ai-design' }),
  articleOverlay: composerPin({ templateType: 'listicle_article_image' }),
  hero: composerPin({ templateType: 'hero' }),
  stepByStep: composerPin({ templateType: 'step_by_step', panelCount: 3 }),
};
const publicModel = (id: string) => {
  const found = getPublicImageModels({ env: { OPENROUTER_IMAGE_API_KEY: 'x' }, defaultModels: [PHOTO_MODEL, TEXT_MODEL] }).models.find((model) => model.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const dimensionsOf = (row: Row) => (row.image_generation_params as { dimensions?: unknown }).dimensions;

test.describe('TASK-105 — output size policy', () => {
  test('target and requested size are the existing ones: pinterest-pin 1000×1500, request 1024×1536', () => {
    const profile = getMediaProfile('pinterest-pin');
    expect(profile.resize).toMatchObject({ mode: 'exact', width: PIN_TARGET_SIZE.width, height: PIN_TARGET_SIZE.height, maxAspectDeviation: 0.01 });
    expect(IMAGE_CONFIG.size).toBe(`${REQUESTED_PIXEL_SIZE.width}x${REQUESTED_PIXEL_SIZE.height}`);
  });

  test('announced = processed: each side is min(received, target), never enlarged; not 2:3 is refused (real optimizer)', async () => {
    for (const [received, expected] of [
      [sized(832, 1248), sized(832, 1248)],
      [sized(1000, 1500), sized(1000, 1500)],
      [sized(1024, 1536), sized(1000, 1500)],
      [sized(2048, 3072), sized(1000, 1500)],
      [sized(1004, 1496), sized(1000, 1496)],
      [sized(996, 1504), sized(996, 1500)],
    ] as const) {
      expect(storedPinSize(received)).toEqual(expected);
      const optimized = await optimizeImage(await portraitPng(received), 'pinterest-pin');
      expect(sized(optimized.width, optimized.height)).toEqual(expected);
      expect(storedSizeProblem('model-image', received, optimized)).toBeNull();
    }
    for (const wrong of [sized(1024, 1024), sized(1536, 1024), sized(900, 1500)]) {
      expect(storedPinSize(wrong)).toBeNull();
      await expect(optimizeImage(await portraitPng(wrong), 'pinterest-pin')).rejects.toThrow('proportions');
    }
    // An enlarged or a wrongly reduced file is caught after the processing.
    expect(storedSizeProblem('model-image', sized(832, 1248), sized(1000, 1500))).toContain('expected 832×1248');
    expect(storedSizeProblem('model-image', sized(2048, 3072), sized(832, 1248))).toContain('expected 1000×1500');
    expect(storedSizeProblem('omniflow-layout', null, sized(832, 1248))).toContain('expected 1000×1500');
    expect(storedSizeProblem('omniflow-layout', null, sized(1000, 1500))).toBeNull();
  });

  test('Pin kinds: model image, OmniFlow layout or no image call — and the format of the call', () => {
    expect(pinModelRequirement(PIN_KINDS.classicPhoto)).toEqual({ needsReference: false, output: 'model-image', callFormat: 'photo-only' });
    expect(pinModelRequirement(PIN_KINDS.aiIntegrated)).toEqual({ needsReference: false, output: 'model-image', callFormat: 'ai-integrated' });
    expect(pinModelRequirement(PIN_KINDS.aiDesign)).toEqual({ needsReference: true, output: 'model-image', callFormat: 'ai-integrated' });
    expect(pinModelRequirement(PIN_KINDS.articleOverlay)).toEqual({ needsReference: false, output: 'article-photo', callFormat: 'photo-only' });
    expect(pinModelRequirement(PIN_KINDS.hero)).toEqual({ needsReference: false, output: 'omniflow-layout', callFormat: 'photo-only' });
    expect(pinModelRequirement(PIN_KINDS.stepByStep)).toEqual({ needsReference: false, output: 'omniflow-layout', callFormat: 'photo-only' });
    expect(pinModelRequirement({ image_analysis: null })).toMatchObject({ output: 'model-image', callFormat: 'photo' });
  });

  test('what each model is announced to give, per mode: "1K" is never read as a pixel size', () => {
    const expectFor = (id: string, kind: keyof typeof PIN_KINDS) => expectPinSize(publicModel(id).output, pinModelRequirement(PIN_KINDS[kind]));
    // FLUX 3 at 1K: 832×1248 seen in the founder's two real calls → announced below target, in every model-image mode.
    expect(publicModel('flux-3-image').output).toEqual({ dimension: 'aspect_ratio', observed: { width: 832, height: 1248, observedAt: '2026-12-07', calls: 2 } });
    for (const kind of ['classicPhoto', 'aiIntegrated', 'aiDesign'] as const) {
      expect(expectFor('flux-3-image', kind)).toEqual({ kind: 'below-target', expected: sized(832, 1248), observed: { width: 832, height: 1248, observedAt: '2026-12-07', calls: 2 } });
    }
    // A tier without observation: not guaranteed (Nano Banana, FLUX 3.1, Seedream, Qwen at "1K"; Recraft and MAI without tier).
    for (const id of ['nano-banana-2.1', 'flux-3.1-image', 'seedream-5.5', 'qwen-image-2.1-turbo', 'qwen-image-2.1-pro', 'recraft-v2', 'mai-image-2.7-flash']) {
      expect(publicModel(id).output.observed).toBeNull();
      expect(expectFor(id, 'classicPhoto')).toEqual({ kind: 'not-guaranteed' });
    }
    // 1024×1536 requested (GPT entries and the default routing) — except AI Integrated calls, sent as 2:3 only.
    for (const id of ['gpt-image-2.6-flare', 'gpt-image-2.6-sunburst', DEFAULT_IMAGE_MODEL_ID]) {
      expect(expectFor(id, 'classicPhoto')).toEqual({ kind: 'target', basis: 'requested-size' });
      expect(expectFor(id, 'aiDesign')).toEqual({ kind: 'not-guaranteed' });
      expect(expectFor(id, 'aiIntegrated')).toEqual({ kind: 'not-guaranteed' });
    }
    // Layouts are always 1000×1500; an article photo makes no call.
    for (const id of ['flux-3-image', 'nano-banana-2.1', DEFAULT_IMAGE_MODEL_ID]) {
      expect(expectFor(id, 'hero')).toEqual({ kind: 'target', basis: 'omniflow-layout' });
      expect(expectFor(id, 'stepByStep')).toEqual({ kind: 'target', basis: 'omniflow-layout' });
      expect(expectFor(id, 'articleOverlay')).toEqual({ kind: 'no-image-call' });
    }
    // An observation of at least the target is announced as 1000×1500.
    const large: ImageOutputInfo = { dimension: 'aspect_ratio', observed: { width: 2048, height: 3072, observedAt: '2026-12-07', calls: 1 } };
    expect(expectPinSize(large, pinModelRequirement(PIN_KINDS.classicPhoto))).toEqual({ kind: 'target', basis: 'observed' });
  });

  test('the confirmation says it plainly, one line per kind of Pin in a mixed batch', () => {
    const flux = publicModel('flux-3-image').output;
    const lines = describePinSizes(flux, [PIN_KINDS.classicPhoto, PIN_KINDS.aiDesign, PIN_KINDS.stepByStep, PIN_KINDS.articleOverlay].map(pinModelRequirement));
    expect(lines).toEqual([
      'Size observed in tests: 832×1248 (2 real calls with these settings, 2026-12-07), below 1000×1500. Not guaranteed for later calls; the size received is stored as is when smaller, never enlarged',
      'Composed Pins: OmniFlow renders the layout at 1000×1500; each model photo is fitted into its panel (enlarged if smaller)',
    ]);
    expect(describePinSizes(publicModel('nano-banana-2.1').output, [pinModelRequirement(PIN_KINDS.classicPhoto)])).toEqual([
      'Final size not guaranteed: 1000×1500 if the model returns at least that, otherwise its own size (never enlarged)',
    ]);
    expect(describePinSizes(publicModel(DEFAULT_IMAGE_MODEL_ID).output, [pinModelRequirement(PIN_KINDS.classicPhoto)])).toEqual([
      'Expected 1000×1500 JPEG: the model is asked for 1024×1536 (a requested size, not a provider guarantee). Checked on receipt; a smaller image keeps its own size, never enlarged',
    ]);
    const observedLarge: ImageOutputInfo = { dimension: 'aspect_ratio', observed: { width: 2048, height: 3072, observedAt: '2026-12-07', calls: 1 } };
    expect(describePinSizes(observedLarge, [pinModelRequirement(PIN_KINDS.classicPhoto)])).toEqual([
      'Expected 1000×1500 JPEG from the size observed in tests (not guaranteed for later calls). Checked on receipt; a smaller image keeps its own size, never enlarged',
    ]);
    // Neither an observed nor a requested size is presented as guaranteed.
    for (const model of [flux, observedLarge, publicModel(DEFAULT_IMAGE_MODEL_ID).output]) {
      for (const line of describePinSizes(model, Object.values(PIN_KINDS).map(pinModelRequirement))) {
        expect(line).not.toMatch(/^Stored|will be stored|returned 832/);
      }
    }
    // The estimate does not move: no tier was changed (FLUX 3 stays 1K at $0.048).
    expect(entry('flux-3-image').request.resolution).toBe('1K');
    expect(describeEstimate(estimateImageCost(publicModel('flux-3-image').pricing, { imageCalls: 1, referenceImages: 0 }))).toBe('~$0.048 (estimate)');
  });
});

test.describe('TASK-105 — model-image Pins through the route: requested, received and stored sizes', () => {
  for (const [label, received, stored] of [
    ['832×1248 (FLUX 3 at 1K): stored at its own size, as announced', sized(832, 1248), sized(832, 1248)],
    ['exactly 1000×1500: stored as is', sized(1000, 1500), sized(1000, 1500)],
    ['2048×3072: reduced to 1000×1500', sized(2048, 3072), sized(1000, 1500)],
  ] as const) {
    test(label, async () => {
      const db = makeDb();
      const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'flux-3-image' }], { imageSize: received });
      expect(run.responses[0].body.data).toMatchObject({ imageStatus: 'completed', imagesGenerated: 1, imagesFailed: 0 });
      expect(imagePosts(run)).toHaveLength(1);
      // Requested: 2:3 at the 1K tier — no pixel size is sent.
      expect(imagePosts(run)[0].body).toMatchObject({ aspect_ratio: '2:3', resolution: '1K' });
      expect(imagePosts(run)[0].body).not.toHaveProperty('size');
      expect(run.uploads).toHaveLength(1);
      expect(await sharp(run.uploads[0]).metadata()).toMatchObject({ format: 'jpeg', ...stored });
      expect(db.pin_images[0].image_generation_params).toMatchObject({ calls: [{ params: { aspectRatio: '2:3', resolution: '1K' } }] });
      expect(dimensionsOf(db.pin_images[0])).toEqual({
        target: PIN_TARGET_SIZE,
        output: 'model-image',
        received: [received],
        stored,
        targetMet: stored.width === 1000 && stored.height === 1500,
      });
      // The confirmation, fed with the size really received, announces what was stored.
      const announced = expectPinSize({ dimension: 'aspect_ratio', observed: { ...received, observedAt: '2026-12-07', calls: 1 } }, pinModelRequirement(PIN_KINDS.classicPhoto));
      expect(announced.kind === 'below-target' ? announced.expected : PIN_TARGET_SIZE).toEqual(stored);
    });
  }

  test('wrong ratio: refused after the one paid call, nothing stored, not retried; the paid call is logged', async () => {
    const db = makeDb();
    const run = await runRoute(db, [{ generationId: GENERATION_ID, imageModel: 'flux-3-image' }], { imageSize: sized(1024, 1024) });
    expect(run.responses[0].body.data).toMatchObject({ imageStatus: 'failed', imagesGenerated: 0, imagesFailed: 1 });
    expect(imagePosts(run)).toHaveLength(1);
    expect(run.uploads).toEqual([]);
    expect(db.pin_images).toEqual([]);
    expect(run.logs.join('\n')).toContain(
      `pin ${PIN_A} failed: 1 paid image call succeeded (received 1024x1024; provider cost $0.0480); nothing stored, not retried automatically`
    );
  });

  test('default routing keeps 1024×1536 → 1000×1500 and records it', async () => {
    const db = makeDb();
    await runRoute(db, [{ generationId: GENERATION_ID }]);
    expect(dimensionsOf(db.pin_images[0])).toEqual({ target: PIN_TARGET_SIZE, output: 'model-image', received: [sized(1024, 1536)], stored: PIN_TARGET_SIZE, targetMet: true });
  });
});

// --- UI (source level, as the other UI specs) -----------------------------------

test.describe('TASK-105 — UI wiring', () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

  test('the selector sits next to Generate Images; changing it or cancelling calls nothing', () => {
    const button = read('components/pinterest/generate-images-button.tsx');
    expect(button.indexOf('<ImageModelSelect')).toBeLessThan(button.indexOf('onClick={() => (paidImages > 0'));
    expect(button).toContain('onValueChange={setChosenModelId}');
    expect(button).toContain("imageModel: modelId");
    // One request per click.
    expect(button).toMatch(/if \(inFlight\.current \|\| blockedReason\) return;\s+inFlight\.current = true;/);
    const dialog = read('components/pinterest/image-generation-confirm-dialog.tsx');
    expect(dialog).toContain('onClick={() => onOpenChange(false)}');
    expect(dialog).not.toMatch(/fetch\(/);
    expect(dialog).toContain('disabled={confirming || blockedReason !== null || !model}');
    for (const label of ['Model', 'Images', 'Format', 'Quota', 'Estimated cost']) expect(dialog).toContain(`>${label}</dt>`);
    // The size line comes from the shared policy, never a fixed "1000×1500" promise.
    expect(dialog).toContain('describePinSizes(model.output, requirements)');
    expect(dialog).not.toContain('stored 1000×1500');
    expect(button).toContain('requirements={requirements}');
    expect(read('components/pinterest/pin-table.tsx')).toContain('requirements={regenerateRequirements}');
    const select = read('components/pinterest/image-model-select.tsx');
    expect(select).not.toMatch(/fetch\(/);
    // Readable labels: wide field on desktop, menu below the field, bounded by the viewport, wrapping labels.
    expect(select).toContain("sm:w-72");
    expect(select).toContain('alignItemWithTrigger={false}');
    expect(select).toContain('max-w-(--available-width)');
    expect(select).toContain('[&>:first-child]:whitespace-normal');
  });

  test('single-Pin "Regenerate image" asks for the model and confirms before the request', () => {
    const table = read('components/pinterest/pin-table.tsx');
    expect(table).toContain('openRegenerate(pin);');
    expect(table).toContain('body: JSON.stringify({ generationId, pinIds: [pinId], imageModel })');
    expect(table).toMatch(/if \(regenerating\.current\) return;/);
  });

  test('client components never import the server catalog', () => {
    for (const path of [
      'components/pinterest/generate-images-button.tsx',
      'components/pinterest/image-model-select.tsx',
      'components/pinterest/image-generation-confirm-dialog.tsx',
      'components/pinterest/pin-table.tsx',
      'components/editorial/editorial-workspace.tsx',
    ]) {
      expect(read(path)).not.toContain('image-models/catalog');
      expect(read(path)).not.toContain('image-models.json');
    }
    expect(read('lib/ai/image-models/pricing.ts')).not.toContain('process.env');
  });

  test('the default model choice is unchanged for callers that send none', () => {
    expect(DEFAULT_IMAGE_MODEL_ID).toBe('default');
    const catalog: ImageModelCatalog = shipped();
    expect(catalog.models.some((model) => model.id === DEFAULT_IMAGE_MODEL_ID)).toBe(false);
  });
});
