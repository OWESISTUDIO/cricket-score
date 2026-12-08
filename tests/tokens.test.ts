import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ useColorScheme: () => 'light' }));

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

describe('app colours read in sunlight', () => {
  it('has no dark palette — dark mode was removed outright', async () => {
    const { PALETTES } = await import('../src/ui/tokens');
    expect(Object.keys(PALETTES)).toEqual(['light']);
  });

  it.each(['light'] as const)('%s palette', async (name) => {
    const { PALETTES } = await import('../src/ui/tokens');
    const c = PALETTES[name];
    const pairs: [keyof typeof c, keyof typeof c, number][] = [
      ['text', 'bg', 4.5],
      ['text', 'surface', 4.5],
      ['muted', 'bg', 4.5],
      ['muted', 'surface', 4.5],
      ['primary', 'primarySoft', 4.5],
      ['primary', 'surface', 4.5],
      ['danger', 'dangerSoft', 4.5],
      ['danger', 'surface', 4.5],
      ['accent', 'accentSoft', 4.5],
      ['accent', 'surface', 3],
      ['info', 'infoSoft', 4.5],
      ['onPrimary', 'primary', 4.5],
      ['four', 'surface', 4.5],
      ['six', 'surface', 4.5],
    ];
    const weak = pairs.filter(([f, b, min]) => ratio(c[f], c[b]) < min).map(([f, b, min]) => `${f} on ${b}: ${ratio(c[f], c[b]).toFixed(2)} < ${String(min)}`);
    expect(weak).toEqual([]);
  });
});
