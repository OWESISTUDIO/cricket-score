import { describe, expect, it } from 'vitest';
import { DESIGNS, readableOn, TEAM_COLOURS } from '../src/design/themes';

const lum = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('score bar colours read on video', () => {
  it('text on every team colour is readable', () => {
    const weak = TEAM_COLOURS.filter((c) => ratio(readableOn(c), c) < 4.5).map((c) => `${c}: ${ratio(readableOn(c), c).toFixed(2)}`);
    expect(weak).toEqual([]);
  });

  it.each(DESIGNS.map((d) => [d.id, d] as const))('%s design', (_id, d) => {
    const p = d.palette;
    const weak: string[] = [];
    const need = (fg: string, bg: string, min: number, what: string) => {
      if (/^#[0-9a-f]{6}$/i.test(fg) && /^#[0-9a-f]{6}$/i.test(bg) && ratio(fg, bg) < min) weak.push(`${what}: ${ratio(fg, bg).toFixed(2)}`);
    };
    need(p.text, p.bg, 4.5, 'text on bg');
    need(p.text, p.panel, 4.5, 'text on panel');
    need(p.muted, p.bg, 3, 'muted on bg');
    for (const k of ['four', 'six', 'wicket', 'accent'] as const) need(readableOn(p[k]), p[k], 4.5, `label on ${k}`);
    expect(weak).toEqual([]);
  });
});
