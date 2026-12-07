import type { AITool, ChatMessage } from '../types';

interface OpenRouterUrlCitation {
  type?: string;
  url_citation?: { url?: unknown; title?: unknown };
}

interface OpenRouterChoice {
  finish_reason?: string;
  error?: { message: string; code?: number };
  message: {
    content: string;
    /** Web search plugin results (url_citation) — the URLs the search really returned. */
    annotations?: OpenRouterUrlCitation[];
  };
}

interface OpenRouterResponse {
  choices: OpenRouterChoice[];
}

interface ChatCompletionOptions {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature?: number;
  reasoningEffort?: 'minimal' | 'low' | 'medium' | 'high';
  tools?: AITool[];
  /** Overrides the default 60s/90s(with plugins) fetch timeout for calls known to run long. */
  timeoutMs?: number;
  /**
   * Diagnostic hook: receives the final choice's finish_reason (e.g. "stop",
   * "length") and, for web-search calls, the URLs the search actually returned.
   */
  onFinish?: (info: { finishReason: string | null; citations: WebCitation[] }) => void;
}

export interface WebCitation {
  url: string;
  title: string;
}

// The web plugin reports every page it fed the model as a url_citation
// annotation — the only proof that a URL came from a real search result.
function toWebCitations(annotations: OpenRouterUrlCitation[] | undefined): WebCitation[] {
  if (!Array.isArray(annotations)) return [];
  return annotations.flatMap((annotation) => {
    const citation = annotation?.type === 'url_citation' ? annotation.url_citation : undefined;
    if (!citation || typeof citation.url !== 'string' || !citation.url) return [];
    return [{ url: citation.url, title: typeof citation.title === 'string' ? citation.title : '' }];
  });
}

// Translates the provider-agnostic AITool shape into OpenRouter's actual wire
// format. OpenRouter's web search is not OpenAI-style function calling — it's
// a gateway-side plugin (`plugins: [{ id: "web", max_results }]`, $4/1000
// results, Exa-backed) that augments the model's context before generation,
// so it works independently of whether the underlying model has native tool
// calling. This is the only place that OpenRouter-specific plugin shape exists.
function toOpenRouterPlugins(tools?: AITool[]): { id: string; max_results: number }[] | undefined {
  if (!tools || tools.length === 0) return undefined;

  const plugins = tools
    .filter((tool): tool is Extract<AITool, { type: 'openrouter:web_search' }> => tool.type === 'openrouter:web_search')
    .map((tool) => ({ id: 'web', max_results: tool.parameters.max_results }));

  return plugins.length > 0 ? plugins : undefined;
}

const STREAM_ERROR_RETRY_ATTEMPTS = 3;
const STREAM_ERROR_RETRY_DELAY_MS = 500;

// OpenRouter sometimes returns HTTP 200 with a mid-stream provider failure
// embedded in the choice itself (finish_reason: "error"), after already
// emitting partial content. That partial content is not valid JSON, so it
// must be treated as a failure and retried rather than parsed.
export async function chatCompletion(options: ChatCompletionOptions): Promise<string> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= STREAM_ERROR_RETRY_ATTEMPTS; attempt++) {
    try {
      return await chatCompletionOnce(options);
    } catch (err) {
      lastError = err;
      const isStreamError = err instanceof Error && err.message.startsWith('OpenRouter stream error');
      if (!isStreamError || attempt === STREAM_ERROR_RETRY_ATTEMPTS) {
        throw err;
      }
      console.warn(`OpenRouter stream error, retrying (attempt ${attempt}/${STREAM_ERROR_RETRY_ATTEMPTS})...`);
      await new Promise((resolve) => setTimeout(resolve, STREAM_ERROR_RETRY_DELAY_MS * attempt));
    }
  }

  throw lastError;
}

async function chatCompletionOnce({
  model,
  messages,
  maxTokens,
  temperature = 0.7,
  reasoningEffort,
  tools,
  timeoutMs,
  onFinish,
}: ChatCompletionOptions): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set');
  }

  const plugins = toOpenRouterPlugins(tools);

  const controller = new AbortController();
  // Web-search-augmented calls take longer than a plain completion (the
  // gateway performs the search before the model even starts generating) —
  // give them more room than the default 60s so a slow search doesn't get
  // mistaken for a hung request. An explicit timeoutMs (e.g. the WordPress
  // full-article write, which routinely runs past 60s) always wins over both.
  const effectiveTimeoutMs = timeoutMs ?? (plugins ? 90000 : 60000);
  const timeout = setTimeout(() => controller.abort(), effectiveTimeoutMs);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
        'X-Title': 'OmniFlow',
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature,
        response_format: { type: 'json_object' },
        ...(reasoningEffort && { reasoning: { effort: reasoningEffort } }),
        ...(plugins && { plugins }),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text();
      console.error('OpenRouter HTTP error:', res.status, body);
      throw new Error(`OpenRouter error: ${res.status}`);
    }

    const data = (await res.json()) as OpenRouterResponse;
    const choice = data.choices?.[0];

    if (choice?.finish_reason === 'error') {
      console.error('OpenRouter stream error:', choice.error);
      throw new Error(`OpenRouter stream error: ${choice.error?.message ?? 'unknown'}`);
    }

    const content = choice?.message?.content;

    if (!content) {
      throw new Error('OpenRouter returned empty response');
    }

    // Diagnostic only: a response cut off by max_tokens is returned unchanged
    // (callers that need strict JSON reject it rather than repair it), but the
    // cause should be visible in the server logs.
    if (choice?.finish_reason === 'length') {
      console.warn(
        `OpenRouter response stopped by max_tokens (model=${model}, max_tokens=${maxTokens}, chars=${content.length})`
      );
    }

    onFinish?.({ finishReason: choice?.finish_reason ?? null, citations: toWebCitations(choice?.message?.annotations) });
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

export interface ImageModelCapabilities {
  /** How many reference images the model accepts (`input_references`); 0 = none. */
  referenceLimit: number;
  /** Whether `aspect_ratio: "2:3"` is accepted. */
  portrait2x3: boolean;
}

const capabilityCache = new Map<string, { value: ImageModelCapabilities; at: number }>();
const CAPABILITY_TTL_MS = 60 * 60 * 1000;

/** Tests only: forget the cached catalog answers. */
export function resetImageModelCapabilityCache(): void {
  capabilityCache.clear();
}

function enumAccepts(descriptor: unknown, value: string): boolean {
  if (!descriptor || typeof descriptor !== 'object' || Array.isArray(descriptor)) return descriptor !== undefined;
  const values = (descriptor as { values?: unknown }).values;
  return !Array.isArray(values) || values.length === 0 || values.includes(value);
}

/**
 * TASK-088: what an OpenRouter image model accepts, from OpenRouter's image
 * model catalog (a free GET, cached for an hour). Throws when the catalog
 * cannot be read or the model is absent — callers fail closed.
 */
export async function getImageModelCapabilities(model: string): Promise<ImageModelCapabilities> {
  const cached = capabilityCache.get(model);
  if (cached && Date.now() - cached.at < CAPABILITY_TTL_MS) return cached.value;
  const apiKey = process.env.OPENROUTER_IMAGE_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_IMAGE_API_KEY is not set');
  }
  const res = await fetch('https://openrouter.ai/api/v1/images/models', {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`OpenRouter image model catalog unavailable (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { data?: Array<{ id?: unknown; supported_parameters?: Record<string, unknown> }> };
  const entry = json.data?.find((item) => item.id === model);
  if (!entry) {
    throw new Error(`Image model ${model} is not in the OpenRouter image catalog`);
  }
  const parameters = entry.supported_parameters ?? {};
  const references = parameters.input_references as { max?: unknown } | undefined;
  const value: ImageModelCapabilities = {
    referenceLimit: references === undefined ? 0 : typeof references?.max === 'number' ? Math.max(0, Math.floor(references.max)) : 1,
    portrait2x3: enumAccepts(parameters.aspect_ratio, '2:3'),
  };
  capabilityCache.set(model, { value, at: Date.now() });
  return value;
}

interface ImageGenerationOptions {
  model: string;
  prompt: string;
  size: string;
  quality?: 'auto' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  aspectRatio?: '2:3';
  /** TASK-105: resolution tier of a catalog model (e.g. "1K"). Absent → not sent. */
  resolution?: string;
  /** TASK-105: receives the provider's real charge (`usage.cost`, USD) when the response states it, else null. */
  onCost?: (costUsd: number | null) => void;
  /**
   * TASK-088: reference images as data URLs built by the server from bytes it
   * read itself (never a storage URL). Absent → the request body is unchanged.
   */
  inputReferences?: string[];
}

interface OpenRouterImageResponseData {
  b64_json?: string;
  url?: string;
}

interface OpenRouterImageResponse {
  data: OpenRouterImageResponseData[];
  usage?: { cost?: unknown };
}

/** The real charge stated by OpenRouter, or null — never estimated here. */
function readUsageCost(json: OpenRouterImageResponse): number | null {
  const cost = json.usage?.cost;
  return typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : null;
}

export async function generateImage({
  model,
  prompt,
  size,
  quality,
  aspectRatio,
  resolution,
  onCost,
  inputReferences,
}: ImageGenerationOptions): Promise<Buffer> {
  const apiKey = process.env.OPENROUTER_IMAGE_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_IMAGE_API_KEY is not set');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/images', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        prompt,
        ...(aspectRatio ? { aspect_ratio: aspectRatio } : { size }),
        ...(resolution ? { resolution } : {}),
        ...(quality ? { quality } : {}),
        ...(inputReferences && inputReferences.length > 0
          ? { input_references: inputReferences.map((url) => ({ type: 'image_url', image_url: { url } })) }
          : {}),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text();
      // The provider's error text only (bounded) — never the request, its prompt or a reference image.
      console.error('OpenRouter Image API error:', res.status, body.slice(0, 500));
      let message = body;
      try {
        const parsed = JSON.parse(body) as { error?: { message?: string } };
        message = parsed.error?.message ?? body;
      } catch {
        // body wasn't JSON; fall back to the raw text above.
      }
      // TASK-FIX-097: name the requested model and the status — the call is never retried or rerouted.
      throw new Error(`OpenRouter image generation failed (model ${model}, HTTP ${res.status}): ${message}`);
    }

    const json = (await res.json()) as OpenRouterImageResponse;
    const imageData = json.data?.[0];
    onCost?.(readUsageCost(json));

    if (imageData?.b64_json) {
      return Buffer.from(imageData.b64_json, 'base64');
    }
    if (imageData?.url) {
      const imageResponse = await fetch(imageData.url);
      if (!imageResponse.ok) {
        throw new Error(`Failed to download OpenRouter image: ${imageResponse.status}`);
      }
      return Buffer.from(await imageResponse.arrayBuffer());
    }
    if (!imageData) {
      throw new Error('No image data in OpenRouter response');
    }
    throw new Error('OpenRouter response contains neither b64_json nor url');
  } finally {
    clearTimeout(timeout);
  }
}

interface VisionCompletionOptions {
  model: string;
  imageUrl: string;
  instructions: string;
  maxTokens?: number;
}

export async function visionCompletion({
  model,
  imageUrl,
  instructions,
  maxTokens = 500,
}: VisionCompletionOptions): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
        'X-Title': 'OmniFlow',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: instructions },
              { type: 'image_url', image_url: { url: imageUrl } },
            ],
          },
        ],
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text();
      console.error('OpenRouter Vision HTTP error:', res.status, body);
      throw new Error(`OpenRouter vision error: ${res.status}`);
    }

    const data = (await res.json()) as OpenRouterResponse;
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('OpenRouter returned empty vision response');
    }

    return content;
  } finally {
    clearTimeout(timeout);
  }
}
