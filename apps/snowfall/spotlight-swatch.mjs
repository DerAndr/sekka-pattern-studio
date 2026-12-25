import { composePatternSvg } from '../../packages/pattern-composer/index.js';
import { createReceipt, encodeRemix } from '../pattern-studio/creative.mjs';
import { artworkForStyle, collectionAttribution, referenceForStyle } from '../pattern-studio/collection.mjs?v=20261230c';

// The same receipt drives both the inline surface and the Studio import.
export function spotlightReceipt(motif, release, style = 'historical') {
  const ref = referenceForStyle(motif, style);
  const receipt = createReceipt([ref], { bg: '#f0e9d8', ink: '#183b5a', accent: '#183b5a' }, collectionAttribution([artworkForStyle(motif, style)]));
  receipt.collection_release = release;
  receipt.canvas = { width: 720, height: 480 };
  receipt.pattern.layout = 'halfdrop';
  receipt.pattern.scale = 1.15;
  return receipt;
}

export function spotlightPatternUrl(base, receipt) {
  const url = new URL('../../pattern-studio/', base);
  url.hash = 'recipe=' + encodeRemix(receipt);
  return url.href;
}

export function spotlightSurface(receipt, asset) {
  return composePatternSvg(receipt, [asset], { mode: 'surface', idPrefix: 'spotlight' }).svg;
}

// A monotonic clock lets visibility and rotation pauses preserve the remaining time.
export class AdvanceClock {
  constructor(duration = 40000) {
    this.duration = duration;
    this.remaining = duration;
    this.started = null;
  }
  pause(now) {
    if (this.started !== null) {
      this.remaining = Math.max(0, this.remaining - (now - this.started));
      this.started = null;
    }
  }
  resume(now) {
    if (this.started === null) this.started = now;
    return Math.max(0, this.remaining - (now - this.started));
  }
  reset() {
    this.remaining = this.duration;
    this.started = null;
  }
}
