import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ View: 'View' }));

describe('QR code', () => {
  it('builds a square grid with the three finder corners dark', async () => {
    const { qrMatrix } = await import('../src/ui/QrCode');
    const m = qrMatrix('https://cricket.example/live/K7PQ2M');
    const n = m.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect(m.every((row) => row.length === n)).toBe(true);
    for (const [r, c] of [[0, 0], [0, n - 1], [n - 1, 0]]) expect(m[r]?.[c]).toBe(true);
  });
});
