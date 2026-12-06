import { afterEach, describe, expect, it, vi } from 'vitest';

import { newLiveCode, randomId } from '../src/live/sync';
import { newUid, randomBase36, randomBytes } from '../src/live/random';

// Same formats as before the #27 change: a 6-char live code from the unambiguous
// alphabet, `prefix-` + 8 base36 chars, and a base36 timestamp + 5 base36 chars.
const LIVE_CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
const CLIENT_ID = /^cwm-[a-z]-[0-9a-z]{8}$/;
const UID = /^[0-9a-z]+[0-9a-z]{5}$/;

function unique(values: string[]): void {
  expect(new Set(values).size).toBe(values.length);
}

describe('random — formats are unchanged (#27)', () => {
  it('newLiveCode is still 6 chars from the unambiguous alphabet', () => {
    for (let i = 0; i < 50; i++) expect(newLiveCode()).toMatch(LIVE_CODE);
  });

  it('randomId is still `<prefix>-<8 base36 chars>`', () => {
    expect(randomId('cwm-d')).toMatch(CLIENT_ID);
    expect(randomId('cwm-s')).toMatch(/^cwm-s-[0-9a-z]{8}$/);
  });

  it('newUid is still a base36 timestamp plus 5 base36 chars', () => {
    const before = Date.now().toString(36);
    expect(newUid()).toMatch(UID);
    expect(newUid().startsWith(before.slice(0, 6))).toBe(true);
  });

  it('randomBytes returns the requested length', () => {
    expect(randomBytes(16).length).toBe(16);
    expect(randomBytes(1).length).toBe(1);
  });
});

describe('random — uniqueness with platform crypto', () => {
  it('generates no duplicate live codes', () => {
    unique(Array.from({ length: 1000 }, () => newLiveCode()));
  });

  it('generates no duplicate client ids', () => {
    unique(Array.from({ length: 2000 }, () => randomId('cwm-d')));
  });

  it('generates no duplicate uids', () => {
    unique(Array.from({ length: 1000 }, () => newUid()));
  });
});

describe('random — last-resort fallback (no crypto at all)', () => {
  // Node has Web Crypto, so hide it; expo-crypto is not loadable under Vitest either
  // (its require throws and is caught), leaving only the Math.random fallback.
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('still produces unique ids when the clock is frozen and Math.random is fixed', () => {
    vi.stubGlobal('crypto', undefined);
    vi.spyOn(Date, 'now').mockReturnValue(1780000000000);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    // Same millisecond, same Math.random: only the per-process counter differs.
    unique(Array.from({ length: 1000 }, () => newUid()));
    unique(Array.from({ length: 1000 }, () => randomId('cwm-v')));
    unique(Array.from({ length: 200 }, () => newLiveCode()));
    expect(newUid()).toMatch(UID);
    expect(newLiveCode()).toMatch(LIVE_CODE);
    expect(randomBase36(8)).toMatch(/^[0-9a-z]{8}$/);
  });
});
