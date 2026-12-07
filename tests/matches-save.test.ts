import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MatchSetup } from '../src/engine/types';

const { disk, writeState } = vi.hoisted(() => ({
  disk: new Map<string, string>(),
  writeState: { fail: false },
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
      if (writeState.fail) return Promise.reject(new Error('storage full'));
      disk.set(k, v);
      return Promise.resolve();
    },
    getAllKeys: () => Promise.resolve([...disk.keys()]),
    multiGet: (keys: string[]) => Promise.resolve(keys.map((k) => [k, disk.get(k) ?? null])),
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));

/** A stand-in WebSocket: the match store only needs its open/close to be observable. */
class FakeSocket {
  static all: FakeSocket[] = [];
  binaryType = '';
  sent: Uint8Array[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(d: Uint8Array) {
    this.sent.push(d);
  }
  close() {
    this.closed = true;
  }
}

const setup: MatchSetup = {
  id: 'm1',
  title: 'A vs B',
  teams: [
    { name: 'A', short: 'A', players: [{ id: 'A1', name: 'A1' }, { id: 'A2', name: 'A2' }] },
    { name: 'B', short: 'B', players: [{ id: 'B1', name: 'B1' }, { id: 'B2', name: 'B2' }] },
  ],
  overs: 1,
  battingFirst: 0,
  rules: { ballsPerOver: 6, wideRuns: 1, noBallRuns: 1, freeHit: true, lastManStands: false },
};

beforeEach(() => {
  disk.clear();
  writeState.fail = false;
  FakeSocket.all = [];
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function startMatch() {
  const store = await import('../src/store/matches');
  const m = await store.createMatch(setup, { designId: 'classic', teamColours: ['#000000', '#ffffff'] });
  expect(await store.record(m.setup.id, { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' })).toBeNull();
  return { store, id: m.setup.id };
}

describe('serialised saves (#8)', () => {
  it('two record() calls fired together both land — no ball is lost', async () => {
    const { store, id } = await startMatch();
    const [first, second] = await Promise.all([
      store.record(id, { type: 'ball', runs: 1 }),
      store.record(id, { type: 'ball', runs: 2 }),
    ]);
    expect(first).toBeNull();
    expect(second).toBeNull();
    const saved = store.getMatch(id);
    expect(saved?.events).toHaveLength(3);
    expect(saved?.events.slice(1)).toEqual([
      { type: 'ball', runs: 1 },
      { type: 'ball', runs: 2 },
    ]);
  });

  it('a queued record still returns its problem string to the caller', async () => {
    const store = await import('../src/store/matches');
    const m = await store.createMatch(setup, { designId: 'classic', teamColours: ['#000000', '#ffffff'] });
    // No openers yet, so a ball is not allowed — the reason must come back, not null.
    const problem = await store.record(m.setup.id, { type: 'ball', runs: 1 });
    expect(problem).toEqual(expect.any(String));
    expect(store.getMatch(m.setup.id)?.events).toHaveLength(0);
  });
});

describe('scheduled matches (Create Match wizard)', () => {
  it('createMatch keeps the venue and planned day/time it was given', async () => {
    const store = await import('../src/store/matches');
    const m = await store.createMatch(setup, {
      designId: 'classic',
      teamColours: ['#000000', '#ffffff'],
      venue: 'National Cricket Ground',
      scheduledDay: 1_800_000_000_000,
      scheduledTime: '17:30',
    });
    expect(m.venue).toBe('National Cricket Ground');
    expect(m.scheduledDay).toBe(1_800_000_000_000);
    expect(m.scheduledTime).toBe('17:30');
    expect(m.startedAt).toBeUndefined();
  });

  it('startMatch stamps the start and drops the planned day — the day becomes today', async () => {
    const store = await import('../src/store/matches');
    const m = await store.createMatch(setup, {
      designId: 'classic',
      teamColours: ['#000000', '#ffffff'],
      scheduledDay: 1_800_000_000_000,
      scheduledTime: '17:30',
    });
    await store.startMatch(m.setup.id);
    const started = store.getMatch(m.setup.id);
    expect(started?.startedAt).toEqual(expect.any(Number));
    expect(started?.scheduledDay).toBeUndefined();
    expect(started?.scheduledTime).toBeUndefined();
    // Starting again changes nothing.
    await store.startMatch(m.setup.id);
    expect(store.getMatch(m.setup.id)?.startedAt).toBe(started?.startedAt);
  });

  it('the first ball starts a scheduled match even without Start Now', async () => {
    const store = await import('../src/store/matches');
    const m = await store.createMatch(setup, {
      designId: 'classic',
      teamColours: ['#000000', '#ffffff'],
      scheduledDay: 1_800_000_000_000,
    });
    expect(await store.record(m.setup.id, { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' })).toBeNull();
    const after = store.getMatch(m.setup.id);
    expect(after?.startedAt).toEqual(expect.any(Number));
    expect(after?.scheduledDay).toBeUndefined();
  });
});

describe('persist failure reaches the scorer (#8)', () => {
  it('a failed save sets the persist error, and the next good save clears it', async () => {
    const { store, id } = await startMatch();
    expect(store.getPersistError()).toBeNull();

    writeState.fail = true;
    // The ball is still scored in memory; only the on-phone save failed.
    expect(await store.record(id, { type: 'ball', runs: 1 })).toBeNull();
    expect(store.getMatch(id)?.events).toHaveLength(2);
    expect(store.getPersistError()).toBe('Score not saved on this phone — check storage, then try again');

    writeState.fail = false;
    expect(await store.record(id, { type: 'ball', runs: 2 })).toBeNull();
    expect(store.getPersistError()).toBeNull();
    expect(disk.get('cwm:match:m1')).toContain('"runs":2');
  });
});
