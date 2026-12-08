import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory storage with failure switches, same pattern as tests/broadcastAds.test.ts.
// `order` records which store was written first, so the save order itself is under test.
const disk = new Map<string, string>();
const secure = new Map<string, string>();
const order: string[] = [];
let secureSetCalls = 0;
let failSecureSet = false;
let failPlanSet = false;

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
      if (failPlanSet && k === 'cwm:livePlan') return Promise.reject(new Error('disk full'));
      if (k === 'cwm:livePlan') order.push('plan');
      disk.set(k, v);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: (k: string) => Promise.resolve(secure.get(k) ?? null),
  setItemAsync: (k: string, v: string) => {
    secureSetCalls += 1;
    if (failSecureSet) return Promise.reject(new Error('key permanently invalidated'));
    if (k === 'cwm:streamKeys') order.push('keys');
    secure.set(k, v);
    return Promise.resolve();
  },
  deleteItemAsync: (k: string) => {
    secure.delete(k);
    return Promise.resolve();
  },
}));

/* eslint-disable import/first -- the mocks above must be registered before these imports run */
import { hasDestination, loadPlan, planProblem, type LivePlan } from '@/accounts/plan';
import { saveLiveSetup } from '@/accounts/saveSetup';
import { loadStreamKeys, saveStreamKeys } from '@/store/streamKeys';
/* eslint-enable import/first */

const plan = (patch: Partial<LivePlan>): LivePlan => ({ youtube: 'off', facebook: 'off', privacy: 'public', fbTargetId: '', ...patch });

beforeEach(() => {
  disk.clear();
  secure.clear();
  order.length = 0;
  secureSetCalls = 0;
  failSecureSet = false;
  failPlanSet = false;
});

describe('hasDestination — the Go Live gate', () => {
  it('is false only when both routes are off', () => {
    expect(hasDestination(plan({}))).toBe(false);
    expect(hasDestination(plan({ youtube: 'account' }))).toBe(true);
    expect(hasDestination(plan({ facebook: 'key' }))).toBe(true);
    expect(hasDestination(plan({ youtube: 'key', facebook: 'account' }))).toBe(true);
  });
});

describe('planProblem — a saved plan that could never stream', () => {
  it('flags a key route with no key saved, per platform', () => {
    expect(planProblem(plan({ youtube: 'key' }), { youtube: '', facebook: '' })).toMatch(/YouTube/);
    expect(planProblem(plan({ facebook: 'key' }), { youtube: '', facebook: '  ' })).toMatch(/Facebook/);
  });
  it('is null for account routes, off routes, and key routes with a key', () => {
    expect(planProblem(plan({ youtube: 'account' }), { youtube: '', facebook: '' })).toBeNull();
    expect(planProblem(plan({}), { youtube: '', facebook: '' })).toBeNull();
    expect(planProblem(plan({ youtube: 'key' }), { youtube: 'abc', facebook: '' })).toBeNull();
  });
});

describe('saveLiveSetup — the "Go live to" save', () => {
  it('saves the plan before the keys, and both round-trip', async () => {
    const r = await saveLiveSetup({ youtube: 'yt-key', facebook: '' }, plan({ youtube: 'key' }));
    expect(r.keysWarning).toBeNull();
    expect(order).toEqual(['plan', 'keys']);
    expect((await loadPlan({ youtube: false, facebook: false })).youtube).toBe('key');
    expect((await loadStreamKeys()).youtube).toBe('yt-key');
  });

  it("FAISAL's case: account mode, no keys anywhere, secure store broken — the destination still saves", async () => {
    failSecureSet = true; // would reject if attempted
    const r = await saveLiveSetup({ youtube: '', facebook: '' }, plan({ youtube: 'account' }));
    expect(r.keysWarning).toBeNull();
    expect(secureSetCalls).toBe(0); // nothing to persist, so the fallible write is never attempted
    const saved = await loadPlan({ youtube: false, facebook: false });
    expect(saved.youtube).toBe('account');
    expect(hasDestination(saved)).toBe(true);
  });

  it('a refused secure-store write no longer vetoes the destination — it comes back as a warning', async () => {
    failSecureSet = true;
    const r = await saveLiveSetup({ youtube: 'yt-key', facebook: '' }, plan({ youtube: 'key' }));
    expect(r.keysWarning).toMatch(/destination was saved/);
    expect((await loadPlan({ youtube: false, facebook: false })).youtube).toBe('key');
  });

  it('throws only when the plan itself cannot be saved, and never touches the keys then', async () => {
    failPlanSet = true;
    await expect(saveLiveSetup({ youtube: 'yt-key', facebook: '' }, plan({ youtube: 'key' }))).rejects.toThrow(/disk full/);
    expect(secureSetCalls).toBe(0);
  });

  it('still writes the keys when clearing previously stored ones', async () => {
    await saveStreamKeys({ youtube: 'old-key', facebook: '' });
    secureSetCalls = 0;
    const r = await saveLiveSetup({ youtube: '', facebook: '' }, plan({ youtube: 'account' }));
    expect(r.keysWarning).toBeNull();
    expect(secureSetCalls).toBe(1);
    expect((await loadStreamKeys()).youtube).toBe('');
  });
});
