/**
 * TASK-105: image model pricing and the public (browser-safe) model shape.
 * Pure and isomorphic — no env access, no catalog loading. The browser uses it
 * to display an estimate; the server uses the same function to record one.
 * An estimate is never authoritative: the real cost is the provider's.
 */

import type { ImageOutputInfo } from '@/lib/pinterest/pin-image-size';

export type ImagePricing =
  | {
      type: 'per_image';
      currency: 'USD';
      perImageUsd: number;
      perReferenceImageUsd: number;
      verifiedAt: string;
      source: string;
    }
  | {
      type: 'token';
      currency: 'USD';
      tokenRatesUsdPerMillion: { textInput?: number; imageInput?: number; imageOutput?: number };
      verifiedAt: string;
      source: string;
    }
  /**
   * The provider publishes prices, but which tier this request falls in is not
   * confirmed by an official source: never computed, never shown as a figure.
   * `note` is for maintainers (why it is unconfirmed), not displayed.
   */
  | { type: 'to_confirm'; currency: 'USD'; note: string; verifiedAt: string; source: string }
  | { type: 'unknown'; verifiedAt: string | null; source: string | null };

export type CostEstimate =
  | { kind: 'fixed'; totalUsd: number }
  /** Billed per token: the cost depends on the output and cannot be computed before the call. */
  | { kind: 'variable' }
  /** A price exists but its applicable tier is not confirmed: no figure is given. */
  | { kind: 'to_confirm' }
  | { kind: 'unknown' };

export interface ImageCallCount {
  /** Paid image calls. */
  imageCalls: number;
  /** Reference images sent across those calls. */
  referenceImages: number;
}

/** Rounded to 1/10 000 of a dollar, the precision stored in pin_images. */
function roundUsd(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function estimateImageCost(pricing: ImagePricing, count: ImageCallCount): CostEstimate {
  const imageCalls = Math.max(0, Math.floor(count.imageCalls));
  const referenceImages = Math.max(0, Math.floor(count.referenceImages));
  // No call, nothing billed — whatever the pricing type.
  if (imageCalls === 0) return { kind: 'fixed', totalUsd: 0 };
  if (pricing.type === 'per_image') {
    return { kind: 'fixed', totalUsd: roundUsd(imageCalls * pricing.perImageUsd + referenceImages * pricing.perReferenceImageUsd) };
  }
  if (pricing.type === 'token') return { kind: 'variable' };
  if (pricing.type === 'to_confirm') return { kind: 'to_confirm' };
  return { kind: 'unknown' };
}

export function formatUsd(value: number): string {
  return `$${value.toFixed(value !== 0 && value < 1 ? 3 : 2)}`;
}

/** Short price label for a model option. Never presents a variable or unknown price as fixed or free. */
export function describePricing(pricing: ImagePricing): string {
  if (pricing.type === 'per_image') {
    const reference = pricing.perReferenceImageUsd > 0 ? ` + ${formatUsd(pricing.perReferenceImageUsd)}/reference` : '';
    return `~${formatUsd(pricing.perImageUsd)}/image${reference}`;
  }
  if (pricing.type === 'token') {
    const output = pricing.tokenRatesUsdPerMillion.imageOutput;
    return output !== undefined ? `Variable (token-based, $${output}/M output tokens)` : 'Variable (token-based)';
  }
  if (pricing.type === 'to_confirm') return 'Variable / to be confirmed';
  return 'Price unknown';
}

export function describeEstimate(estimate: CostEstimate): string {
  if (estimate.kind === 'fixed') return `~${formatUsd(estimate.totalUsd)} (estimate)`;
  if (estimate.kind === 'variable') return 'Variable — billed per token, not known before generation';
  if (estimate.kind === 'to_confirm') return 'Variable / to be confirmed — the price tier that applies is not confirmed yet';
  return 'Unknown — no verified price for this model';
}

/** The choice that keeps the pre-existing env routing (photo model / text model). */
export const DEFAULT_IMAGE_MODEL_ID = 'default';

/** What the browser receives about a model: no key, no key name, no endpoint. */
export interface PublicImageModel {
  id: string;
  displayName: string;
  providerLabel: string;
  /** Provider model id(s), as already shown on every generated image. */
  modelSummary: string;
  available: boolean;
  /** Why the model cannot be chosen (no secret, no value). Null when available. */
  unavailableReason: string | null;
  maxReferenceImages: number;
  /** Request parameters, for display: e.g. "2:3 · 1K". */
  requestSummary: string;
  pricing: ImagePricing;
  /** What is known of the output size (TASK-105 follow-up 3): announced before the call. */
  output: ImageOutputInfo;
}

/** Fallback list when no catalog was passed: the default routing only, price unknown. */
export const DEFAULT_ONLY_IMAGE_MODELS: PublicImageModel[] = [
  {
    id: DEFAULT_IMAGE_MODEL_ID,
    displayName: 'Default (current routing)',
    providerLabel: 'Configured by the server',
    modelSummary: 'Server image routing',
    available: true,
    unavailableReason: null,
    maxReferenceImages: 1,
    requestSummary: 'Same settings as before',
    pricing: { type: 'unknown', verifiedAt: null, source: null },
    output: { dimension: 'size', observed: null },
  },
];

export interface PinModelRequirement {
  /** The Pin's image call sends a reference image (numbered Pin, AI-generated design). */
  needsReference: boolean;
}

/** Null when the model can make every image of these Pins, else the reason. */
export function incompatibilityReason(
  model: Pick<PublicImageModel, 'id' | 'maxReferenceImages'>,
  requirements: ReadonlyArray<PinModelRequirement>
): string | null {
  if (model.id === DEFAULT_IMAGE_MODEL_ID) return null;
  if (model.maxReferenceImages < 1 && requirements.some((pin) => pin.needsReference)) {
    return 'This model cannot receive the reference image an AI-generated design needs';
  }
  return null;
}

/** Quota spent by one image request: one unit of the hourly image budget, whatever the number of images. */
export const IMAGE_REQUEST_QUOTA = { unitsPerRequest: 1, hourlyLimit: 20 } as const;
