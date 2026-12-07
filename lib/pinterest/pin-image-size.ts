import type { PinVisualFormat } from '@/types/database';

/**
 * TASK-105 (follow-up 3): one size policy for every Pinterest image mode.
 * Pure and isomorphic: the confirmation announces with it what the server
 * then checks with it.
 *
 * - Target: 1000×1500 (the pinterest-pin media profile, unchanged).
 * - A model image larger than the target is reduced to it; a smaller one
 *   keeps its own size — never enlarged, never cropped beyond the 1 % 2:3
 *   tolerance the profile already allows. Each side of the stored file is
 *   min(received, target).
 * - Not 2:3: refused, as before.
 * - An OmniFlow layout (composed Pin) is always rendered at 1000×1500 by
 *   OmniFlow; its photos are fitted into their panels (existing composer rule).
 * - "1K" is a provider tier, not a pixel size: a size is only expected when
 *   the request sends one (1024×1536) or when real calls observed it.
 */

export interface PixelSize {
  width: number;
  height: number;
}

/** The pinterest-pin media profile (lib/media/media-profiles.ts). */
export const PIN_TARGET_SIZE: PixelSize = { width: 1000, height: 1500 };
/** The pixel size sent when a request carries one (IMAGE_CONFIG.size). */
export const REQUESTED_PIXEL_SIZE: PixelSize = { width: 1024, height: 1536 };
/** Same tolerance as the pinterest-pin profile's maxAspectDeviation. */
const PIN_ASPECT_TOLERANCE = 0.01;

/** Where the pixels of a Pin's stored image come from. */
export type PinImageOutput =
  /** The model's image is the Pin (classic, AI Integrated, AI-generated design). */
  | 'model-image'
  /** OmniFlow renders a 1000×1500 layout around the model photo(s) (composed Pins). */
  | 'omniflow-layout'
  /** No image call: the article's own photo (numbered Pin, OmniFlow overlay / Photo only). */
  | 'article-photo';

/** What is known of a model's output size — never a key or a URL, safe for the browser. */
export interface ImageOutputInfo {
  /**
   * "size": the request sends 1024×1536, except for AI Integrated images
   * (always sent as 2:3 only). "aspect_ratio": 2:3 and a tier only.
   */
  dimension: 'size' | 'aspect_ratio';
  /** Size returned by real calls with the current request — observed, not guaranteed. */
  observed: (PixelSize & { observedAt: string; calls: number }) | null;
}

export function hasPinAspect(size: PixelSize): boolean {
  const target = PIN_TARGET_SIZE.width / PIN_TARGET_SIZE.height;
  return Math.abs(size.width / size.height - target) / target <= PIN_ASPECT_TOLERANCE;
}

/** The stored size of a received model image, or null when it is not 2:3 (refused). */
export function storedPinSize(received: PixelSize): PixelSize | null {
  if (!hasPinAspect(received)) return null;
  return {
    width: Math.min(received.width, PIN_TARGET_SIZE.width),
    height: Math.min(received.height, PIN_TARGET_SIZE.height),
  };
}

export function isPinTarget(size: PixelSize): boolean {
  return size.width === PIN_TARGET_SIZE.width && size.height === PIN_TARGET_SIZE.height;
}

export type PinSizeExpectation =
  /** 1000×1500 expected: the request sends 1024×1536, an OmniFlow layout, or observed large enough. */
  | { kind: 'target'; basis: 'requested-size' | 'omniflow-layout' | 'observed' }
  /** Real test calls returned a smaller image: that size is likely, never guaranteed for later calls. */
  | { kind: 'below-target'; expected: PixelSize; observed: PixelSize & { observedAt: string; calls: number } }
  /** Nothing tells the size before the call. */
  | { kind: 'not-guaranteed' }
  | { kind: 'no-image-call' };

/** What one Pin needs from its image call(s). */
export interface PinOutputRequirement {
  output: PinImageOutput;
  /** Visual format of the model call(s): AI Integrated calls never send a pixel size. */
  callFormat: PinVisualFormat;
}

export function expectPinSize(model: ImageOutputInfo, pin: PinOutputRequirement): PinSizeExpectation {
  if (pin.output === 'article-photo') return { kind: 'no-image-call' };
  if (pin.output === 'omniflow-layout') return { kind: 'target', basis: 'omniflow-layout' };
  if (model.dimension === 'size' && pin.callFormat !== 'ai-integrated') return { kind: 'target', basis: 'requested-size' };
  if (model.observed) {
    const expected = storedPinSize(model.observed);
    if (expected && isPinTarget(expected)) return { kind: 'target', basis: 'observed' };
    if (expected) return { kind: 'below-target', expected, observed: model.observed };
  }
  return { kind: 'not-guaranteed' };
}

const px = (size: PixelSize) => `${size.width}×${size.height}`;

/**
 * The size lines of the confirmation for these Pins — one per distinct case,
 * so a mixed batch says what each kind of Pin will get.
 */
export function describePinSizes(model: ImageOutputInfo, pins: ReadonlyArray<PinOutputRequirement>): string[] {
  const lines = new Set<string>();
  for (const pin of pins) {
    const expectation = expectPinSize(model, pin);
    switch (expectation.kind) {
      case 'target':
        lines.add(
          expectation.basis === 'omniflow-layout'
            ? `Composed Pins: OmniFlow renders the layout at ${px(PIN_TARGET_SIZE)}; each model photo is fitted into its panel (enlarged if smaller)`
            : expectation.basis === 'requested-size'
              ? `Expected ${px(PIN_TARGET_SIZE)} JPEG: the model is asked for ${px(REQUESTED_PIXEL_SIZE)} (a requested size, not a provider guarantee). Checked on receipt; a smaller image keeps its own size, never enlarged`
              : `Expected ${px(PIN_TARGET_SIZE)} JPEG from the size observed in tests (not guaranteed for later calls). Checked on receipt; a smaller image keeps its own size, never enlarged`
        );
        break;
      case 'below-target':
        lines.add(
          `Size observed in tests: ${px(expectation.observed)} (${expectation.observed.calls} real call${expectation.observed.calls === 1 ? '' : 's'} with these settings, ${expectation.observed.observedAt}), below ${px(PIN_TARGET_SIZE)}. Not guaranteed for later calls; the size received is stored as is when smaller, never enlarged`
        );
        break;
      case 'not-guaranteed':
        lines.add(
          `Final size not guaranteed: ${px(PIN_TARGET_SIZE)} if the model returns at least that, otherwise its own size (never enlarged)`
        );
        break;
      case 'no-image-call':
        break;
    }
  }
  return [...lines];
}

/**
 * Server check of a stored image against the policy, after the processing:
 * a model image must be exactly min(received, target) per side; an OmniFlow
 * layout exactly the target. Returns the reason, or null when it conforms.
 */
export function storedSizeProblem(output: PinImageOutput, received: PixelSize | null, stored: PixelSize): string | null {
  if (output === 'model-image') {
    if (!received) return 'the received image size is unknown';
    const expected = storedPinSize(received);
    if (!expected) return `the image is ${px(received)}, not 2:3`;
    if (stored.width !== expected.width || stored.height !== expected.height) {
      return `the image is ${px(stored)}, expected ${px(expected)} from a ${px(received)} image`;
    }
    return null;
  }
  return isPinTarget(stored) ? null : `the image is ${px(stored)}, expected ${px(PIN_TARGET_SIZE)}`;
}

/** Recorded in pin_images.image_generation_params.dimensions (no migration: jsonb of 055). */
export interface PinImageDimensionsRecord {
  target: PixelSize;
  output: PinImageOutput;
  /** One entry per successful image call, in order; null when the bytes were unreadable. */
  received: Array<PixelSize | null>;
  /** The stored file. */
  stored: PixelSize;
  targetMet: boolean;
}
