import { readPinVisualFormat } from '@/lib/social/pin-display';
import type { ImageCallCount, PinModelRequirement } from '@/lib/ai/image-models/pricing';
import type { PinOutputRequirement } from '@/lib/pinterest/pin-image-size';
import type { PinVisualFormat } from '@/types/database';

/**
 * TASK-105: what a Pin needs from an image model, read from its stored
 * metadata. Pure and isomorphic: the browser disables incompatible models
 * with it, the server refuses them with the same rule.
 */

type PinLike = { image_analysis: string | null; visual_format?: PinVisualFormat | null };

/** Reference need (compatibility) and output kind (size announcement) of one Pin. */
export type PinImageRequirement = PinModelRequirement & PinOutputRequirement;

/**
 * Same branches as generatePinImage: an AI-generated design and a classic Pin
 * store the model's image; other composed Pins are OmniFlow layouts; a numbered
 * Pin on its article photo makes no image call.
 */
function outputOf(pin: PinLike): PinOutputRequirement {
  const format = readPinVisualFormat(pin.image_analysis);
  if (format.textTreatment === 'AI-generated design') return { output: 'model-image', callFormat: 'ai-integrated' };
  if (format.composed) {
    return format.imageCalls === 0
      ? { output: 'article-photo', callFormat: 'photo-only' }
      : { output: 'omniflow-layout', callFormat: 'photo-only' };
  }
  return { output: 'model-image', callFormat: pin.visual_format ?? 'photo' };
}

/** A numbered Pin in "AI-generated design" sends the article photo as a reference image. */
export function pinModelRequirement(pin: PinLike): PinImageRequirement {
  return {
    needsReference: readPinVisualFormat(pin.image_analysis).textTreatment === 'AI-generated design',
    ...outputOf(pin),
  };
}

/** Paid image calls and reference images these Pins will send (same count as the existing confirmation). */
export function imageCallCount(pins: ReadonlyArray<PinLike>): ImageCallCount {
  return pins.reduce<ImageCallCount>(
    (total, pin) => {
      const format = readPinVisualFormat(pin.image_analysis);
      return {
        imageCalls: total.imageCalls + (format.imageCalls ?? 1),
        referenceImages: total.referenceImages + (pinModelRequirement(pin).needsReference ? 1 : 0),
      };
    },
    { imageCalls: 0, referenceImages: 0 }
  );
}
