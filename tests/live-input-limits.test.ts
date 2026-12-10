import { describe, expect, it } from 'vitest';
import { fitsPayload, keepNewest } from '../src/live/inputLimits';

describe('public feed resource bounds', () => {
  it('keeps storage bounded, drops duplicate broker copies and evicts the oldest', () => {
    const entries = new Map<string, { updatedAt: number }>();
    for (let i = 1; i <= 1000; i++) keepNewest(entries, String(i), { updatedAt: i }, 60);
    expect(entries.size).toBe(60);
    expect(entries.has('940')).toBe(false);
    expect(entries.has('941')).toBe(true);
    expect(keepNewest(entries, '1000', { updatedAt: 1000 }, 60)).toBe(false);
    expect(keepNewest(entries, 'old', { updatedAt: 1 }, 60)).toBe(false);
    expect(keepNewest(entries, '941', { updatedAt: 1001 }, 60)).toBe(true);
    expect(entries.size).toBe(60);
  });
  it('limits bytes as well as JS string length for multilingual payloads', () => {
    expect(fitsPayload('م'.repeat(60), 100)).toBe(false);
    expect(fitsPayload('م'.repeat(50), 100)).toBe(true);
  });
});
