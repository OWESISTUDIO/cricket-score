import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({}));
vi.mock('expo-linear-gradient', () => ({}));
vi.mock('@expo/vector-icons', () => ({}));

describe('team colour picker maths', () => {
  it('hex → hsl → hex comes back the same', async () => {
    const { hexToHsl, hslToHex } = await import('../src/ui/ColorPicker');
    for (const hex of ['#D62828', '#118AB2', '#FCBF49', '#3A0CA3', '#38B000', '#808080']) {
      const hsl = hexToHsl(hex);
      expect(hsl).not.toBeNull();
      const [h, s, l] = hsl ?? [0, 0, 0];
      expect(hslToHex(h, s, l)).toBe(hex);
    }
    expect(hexToHsl('red')).toBeNull();
  });
});

describe('broadcast shade derivation', () => {
  it('deepens and lifts a team colour in lightness only', async () => {
    const { shadeHex } = await import('../src/design/themes');
    const { hexToHsl } = await import('../src/ui/ColorPicker');
    const base = hexToHsl('#2E7D32')!;
    const deep = hexToHsl(shadeHex('#2E7D32', -0.15))!;
    const lift = hexToHsl(shadeHex('#2E7D32', 0.13))!;
    expect(Math.abs(deep[0] - base[0])).toBeLessThan(2); // hue holds, up to 8-bit hex rounding
    expect(deep[2]).toBeLessThan(base[2]);
    expect(lift[2]).toBeGreaterThan(base[2]);
    expect(deep[2]).toBeGreaterThanOrEqual(0.08 - 0.01);
  });

  it('clamps at the ends and passes a non-hex colour through', async () => {
    const { shadeHex } = await import('../src/design/themes');
    const { hexToHsl } = await import('../src/ui/ColorPicker');
    expect(hexToHsl(shadeHex('#073B4C', -0.5))![2]).toBeCloseTo(0.08, 1);
    expect(hexToHsl(shadeHex('#FCBF49', 0.9))![2]).toBeCloseTo(0.92, 1);
    expect(shadeHex('navy', -0.1)).toBe('navy');
  });
});

describe('broadcastColour (the PSL bar render colour)', () => {
  it('saturates a pale team colour into the broadcast band and keeps its hue', async () => {
    const { broadcastColour } = await import('../src/design/themes');
    const { hexToHsl } = await import('../src/ui/ColorPicker');
    const pale = hexToHsl('#BDD7EE')!;
    const bold = hexToHsl(broadcastColour('#BDD7EE'))!;
    expect(Math.abs(bold[0] - pale[0])).toBeLessThan(2); // hue holds, up to 8-bit hex rounding
    expect(bold[1]).toBeGreaterThanOrEqual(0.52 - 0.01); // saturation raised
    expect(bold[2]).toBeGreaterThanOrEqual(0.4 - 0.01);
    expect(bold[2]).toBeLessThanOrEqual(0.56 + 0.01); // lightness inside the band
  });

  it('lifts a very dark team colour into the band and leaves the PSL lime alone', async () => {
    const { broadcastColour } = await import('../src/design/themes');
    const { hexToHsl } = await import('../src/ui/ColorPicker');
    expect(hexToHsl(broadcastColour('#0B1B3F'))![2]).toBeCloseTo(0.4, 1);
    const lime = broadcastColour('#B7C619');
    expect(hexToHsl(lime)![2]).toBeCloseTo(hexToHsl('#B7C619')![2], 1);
    expect(hexToHsl(lime)![1]).toBeCloseTo(hexToHsl('#B7C619')![1], 1);
  });

  it('leaves a true grey grey and passes a non-hex colour through', async () => {
    const { broadcastColour } = await import('../src/design/themes');
    const { hexToHsl } = await import('../src/ui/ColorPicker');
    expect(hexToHsl(broadcastColour('#808080'))![1]).toBe(0);
    expect(broadcastColour('navy')).toBe('navy');
  });
});
