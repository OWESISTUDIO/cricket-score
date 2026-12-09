import { describe, expect, it } from 'vitest';
import { colourDistance, detectBackgroundColor, isCleanedLogoUri, needsLogoCleaning, removeBackground } from '../src/team/logoBg';

/** A small RGBA image from a per-pixel colour function. */
function img(w: number, h: number, at: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = at(x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return data;
}

const alphaAt = (data: Uint8ClampedArray, w: number, x: number, y: number): number => data[(y * w + x) * 4 + 3] ?? 0;

describe('logo background removal', () => {
  it('detects a solid white border and clears it, keeping the logo', () => {
    const w = 12;
    const h = 12;
    const data = img(w, h, (x, y) => (x >= 4 && x < 8 && y >= 4 && y < 8 ? [200, 30, 30, 255] : [255, 255, 255, 255]));
    expect(detectBackgroundColor(data, w, h)).toEqual([255, 255, 255]);
    const out = removeBackground(data, w, h, [255, 255, 255]);
    expect(alphaAt(out, w, 0, 0)).toBe(0);
    expect(alphaAt(out, w, 11, 11)).toBe(0);
    expect(alphaAt(out, w, 5, 5)).toBe(255);
    expect(alphaAt(out, w, 6, 6)).toBe(255);
  });

  it('removes any solid colour, not just white', () => {
    const w = 10;
    const h = 10;
    const data = img(w, h, (x, y) => (x >= 3 && x < 7 && y >= 3 && y < 7 ? [30, 60, 200, 255] : [12, 180, 90, 255]));
    expect(detectBackgroundColor(data, w, h)).toEqual([12, 180, 90]);
    const out = removeBackground(data, w, h, [12, 180, 90]);
    expect(alphaAt(out, w, 0, 5)).toBe(0);
    expect(alphaAt(out, w, 4, 4)).toBe(255);
  });

  it('tolerates a near-background shade (JPEG fringe)', () => {
    const w = 8;
    const h = 8;
    const data = img(w, h, (x, y) => (x >= 3 && x < 5 && y >= 3 && y < 5 ? [200, 30, 30, 255] : [250, 250, 248, 255]));
    const out = removeBackground(data, w, h, [255, 255, 255]);
    expect(alphaAt(out, w, 0, 0)).toBe(0);
    expect(alphaAt(out, w, 3, 3)).toBe(255);
  });

  it('leaves an interior patch alone — only edge-connected background goes', () => {
    const w = 12;
    const h = 12;
    // A red ring around a white centre, on a white background: the centre
    // white is the logo's own, and the flood must not reach it.
    const data = img(w, h, (x, y) => {
      const inRing = x >= 3 && x < 9 && y >= 3 && y < 9;
      const inHole = x >= 5 && x < 7 && y >= 5 && y < 7;
      if (inRing && !inHole) return [200, 30, 30, 255];
      return [255, 255, 255, 255];
    });
    const out = removeBackground(data, w, h, [255, 255, 255]);
    expect(alphaAt(out, w, 0, 0)).toBe(0);
    expect(alphaAt(out, w, 4, 4)).toBe(255);
    expect(alphaAt(out, w, 5, 5)).toBe(255);
  });

  it('refuses a photo-like border — no confident background, no change', () => {
    const w = 10;
    const h = 10;
    // A border that cycles through four colours: no one colour owns it.
    const data = img(w, h, (x, y) => {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (!edge) return [40, 40, 40, 255];
      const pick = (x + y) % 4;
      return pick === 0 ? [200, 30, 30, 255] : pick === 1 ? [30, 120, 30, 255] : pick === 2 ? [30, 60, 200, 255] : [230, 200, 30, 255];
    });
    expect(detectBackgroundColor(data, w, h)).toBeNull();
  });

  it('passes already-transparent pixels through', () => {
    const w = 8;
    const h = 8;
    const data = img(w, h, (x, y) => (x >= 2 && x < 6 && y >= 2 && y < 6 ? [30, 30, 200, 255] : [255, 255, 255, 0]));
    expect(detectBackgroundColor(data, w, h)).toBeNull();
    const out = removeBackground(data, w, h, [255, 255, 255]);
    expect(alphaAt(out, w, 0, 0)).toBe(0);
    expect(alphaAt(out, w, 3, 3)).toBe(255);
  });

  it('colour distance weights green most', () => {
    expect(colourDistance([0, 100, 0], [0, 0, 0])).toBeGreaterThan(colourDistance([100, 0, 0], [0, 0, 0]));
    expect(colourDistance([100, 0, 0], [0, 0, 0])).toBeGreaterThan(colourDistance([0, 0, 100], [0, 0, 0]));
  });

  it('marks cleaned files and skips built-ins', () => {
    expect(isCleanedLogoUri('file:///x/team-logos/logo-1-clean.png')).toBe(true);
    expect(isCleanedLogoUri('file:///x/team-logos/logo-1.jpg')).toBe(false);
    expect(needsLogoCleaning('default:lion')).toBe(false);
    expect(needsLogoCleaning('file:///x/team-logos/logo-1.jpg')).toBe(true);
    expect(needsLogoCleaning('file:///x/team-logos/logo-1-clean.png')).toBe(false);
    expect(needsLogoCleaning(undefined)).toBe(false);
  });
});
