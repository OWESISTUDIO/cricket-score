import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

// No disk and no network: an in-memory store, and live publishing turned into a no-op.
const disk = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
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
vi.mock('../src/live/sync', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/live/sync')>();
  class LivePublisher {
    publish(): void {}
    close(): void {}
  }
  return { ...real, LivePublisher };
});

const team = (p: string) => ({ name: p, short: p, players: Array.from({ length: 6 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })) });
const setup: MatchSetup = { id: 'e1', title: 'A vs B', teams: [team('A'), team('B')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };
const ball = (runs: number, more: object = {}): MatchEvent => ({ type: 'ball', runs, ...more });

beforeEach(() => {
  disk.clear();
  vi.resetModules();
});

async function made(events: MatchEvent[]) {
  const store = await import('../src/store/matches');
  await store.createMatch(setup, { designId: 'broadcast', teamColours: ['#D10F25', '#1A6FD1'] });
  for (const e of events) expect(await store.record('e1', e)).toBeNull();
  return store;
}

describe('fixing a ball after the fact', () => {
  it('changes a dot to a four and the score follows', async () => {
    const s = await made([open, ball(0), ball(1)]);
    expect(await s.editEvent('e1', 1, ball(4, { boundary: true }))).toBeNull();
    const st = s.stateOf(s.getMatch('e1')!);
    expect(st.current.runs).toBe(5);
  });

  it('removes a ball', async () => {
    const s = await made([open, ball(2), ball(1)]);
    expect(await s.editEvent('e1', 1, null)).toBeNull();
    expect(s.stateOf(s.getMatch('e1')!).current.runs).toBe(1);
  });

  it('removing a wicket takes its incoming-batter event with it (item 65)', async () => {
    // A wicket, then the new batter comes in: editing the wicket away drops
    // the batter event that only existed because of it — A1 was never out.
    const s = await made([open, ball(0, { wicket: { kind: 'bowled', out: 'A1' } }), { type: 'batter', player: 'A3', onStrike: true }, ball(1)]);
    expect(await s.editEvent('e1', 1, ball(0))).toBeNull();
    expect(s.getMatch('e1')!.events).toHaveLength(3);
    const st = s.stateOf(s.getMatch('e1')!);
    expect(st.current.wickets).toBe(0);
    expect(st.current.runs).toBe(1);
  });

  it('refuses a change that would make later balls wrong, and keeps the match as it was', async () => {
    // The non-striker cannot be bowled: the change is impossible, nothing moves.
    const s = await made([open, ball(0, { wicket: { kind: 'bowled', out: 'A1' } }), { type: 'batter', player: 'A3', onStrike: true }, ball(1)]);
    const why = await s.editEvent('e1', 1, ball(0, { wicket: { kind: 'bowled', out: 'A2' } }));
    expect(why).toMatch(/not possible/);
    expect(s.getMatch('e1')!.events).toHaveLength(4);
  });
});

describe('changing the overs of a started match', () => {
  it('raises the overs', async () => {
    const s = await made([open, ball(1), ball(1)]);
    expect(await s.setOvers('e1', 10)).toBeNull();
    expect(s.getMatch('e1')!.setup.overs).toBe(10);
  });

  it('will not go below what is already bowled', async () => {
    const s = await made([open, ball(1), ball(1), ball(1), ball(1), ball(1), ball(1), { type: 'bowler', player: 'B2' }, ball(1)]);
    expect(await s.setOvers('e1', 1)).toMatch(/already bowled/);
    expect(s.getMatch('e1')!.setup.overs).toBe(2);
  });
});
