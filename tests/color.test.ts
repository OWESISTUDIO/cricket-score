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
