import { describe, expect, it } from 'vitest';
import {
  LIVE_ADVANCE_PER_EM,
  SUB_ADVANCE_PER_EM,
  TITLE_ADVANCE_PER_EM,
  fitFontSize,
  fittedTextWidth,
  introLiveFontSize,
  introSubFontSize,
  introTitleFontSize,
} from '../src/ui/introTextFit';

// The intro's three strings, measured from the real Poppins TTFs (see
// src/ui/introTextFit.ts): at FAISAL's 360 dp phone they need 206.7 / 141.2 /
// 34.4 dp, yet the screenshot showed them laid out in ~193 / ~117 / ~27 dp
// boxes and truncating to "CRICKE", "with Mo…" and "LI…". These tests pin the
// base sizes the intro now uses, so a too-big size can never be the cause.

describe('launch intro text fit', () => {
  it('title keeps its base size on ordinary phones and fits its row with margin', () => {
    for (const w of [320, 360, 390, 411]) {
      const fs = introTitleFontSize(w);
      expect(fs).toBe(Math.min(50, w * 0.12));
      const text = fittedTextWidth(TITLE_ADVANCE_PER_EM, 3, 7, fs);
      expect(text).toBeLessThanOrEqual(w - 24 - 16); // row minus 8 dp each side
      expect(text).toBeGreaterThan(150); // still the big broadcast title, not shrunk away
    }
  });

  it('title clamps instead of overflowing on an absurdly narrow screen', () => {
    const fs = introTitleFontSize(120);
    expect(fs).toBeLessThanOrEqual(120 * 0.12);
    expect(fittedTextWidth(TITLE_ADVANCE_PER_EM, 3, 7, fs)).toBeLessThanOrEqual(120 - 24 - 16);
    expect(fs).toBeGreaterThanOrEqual(8);
  });

  it('subtitle stays 24 dp on ordinary phones and fits the screen with margin', () => {
    for (const w of [320, 360, 390]) {
      expect(introSubFontSize(w)).toBe(24);
      expect(fittedTextWidth(SUB_ADVANCE_PER_EM, 0, 10, 24)).toBeLessThanOrEqual(w - 32);
    }
  });

  it('LIVE stays 15 dp and fits the space left inside its 96 dp pill', () => {
    const avail = 96 - 28 - 10 - 7; // pill minus padding, dot and gap
    expect(introLiveFontSize(avail)).toBe(15);
    expect(fittedTextWidth(LIVE_ADVANCE_PER_EM, 1, 4, 15)).toBeLessThanOrEqual(avail);
  });

  it('fitFontSize never goes below its floor', () => {
    expect(fitFontSize(4.368, 3, 7, 1, 50)).toBe(8);
    expect(fitFontSize(4.368, 3, 7, 1000, 50)).toBe(50);
  });
});
