import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { placeholderName } from '../src/engine/roster';
import type { MatchSetup } from '../src/engine/types';

const { disk } = vi.hoisted(() => ({ disk: new Map<string, string>() }));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
      disk.set(k, v);
      return Promise.resolve();
    },
    getAllKeys: () => Promise.resolve([...disk.keys()]),
    multiGet: (keys: string[]) => Promise.resolve(keys.map((k) => [k, disk.get(k) ?? null] as [string, string | null])),
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));

/** A stand-in WebSocket: creating a match opens a live publisher, which only needs open/close. */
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

beforeEach(() => {
  disk.clear();
  FakeSocket.all = [];
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const RULES = { ballsPerOver: 6, wideRuns: 1, noBallRuns: 1, freeHit: true, lastManStands: false };
const filler11 = () => Array.from({ length: 11 }, (_, i) => ({ id: `f${String(i)}`, name: placeholderName(i) }));

/** A setup exactly as the tournament fixture path builds one: eleven generated placeholders a side. */
const fixtureSetup = (id: string): MatchSetup => ({
  id,
  title: 'Royal Stars vs Legends CC',
  teams: [
    { name: 'Royal Stars', short: 'RS', players: filler11() },
    { name: 'Legends CC', short: 'LC', players: filler11() },
  ],
  overs: 20,
  battingFirst: 0,
  rules: RULES,
});

const ROYAL = ['Ahmed Raza', 'Bilal Khan', 'Chen Wei', 'Danish Ali'];
const LEGENDS = ['Elias Ford', 'Farhan Iqbal'];

async function loadStores() {
  const teams = await import('../src/team/teams');
  await teams.loadTeams();
  const store = await import('../src/store/matches');
  return { teams, store };
}

async function seedSavedTeams(teams: Awaited<ReturnType<typeof loadStores>>['teams']) {
  await teams.createTeam({ name: 'Royal Stars', players: ROYAL });
  await teams.createTeam({ name: 'Legends CC', players: LEGENDS });
}

const look = { designId: 'classic', teamColours: ['#D62828', '#118AB2'] as [string, string] };
const namesOf = (m: { setup: MatchSetup } | undefined, side: 0 | 1) => m?.setup.teams[side].players.map((p) => p.name);

describe('roster inheritance at createMatch', () => {
  it('a fixture-style setup (all placeholders) inherits both saved rosters exactly', async () => {
    const { teams, store } = await loadStores();
    await seedSavedTeams(teams);
    const m = await store.createMatch(fixtureSetup('fix1'), look);
    expect(namesOf(m, 0)).toEqual(ROYAL);
    expect(namesOf(m, 1)).toEqual(LEGENDS);
    // No generated padding trails the saved lists, and ids are fresh.
    expect(m.setup.teams[0].players).toHaveLength(ROYAL.length);
    expect(m.setup.teams[0].players.every((p) => p.id && !p.id.startsWith('f'))).toBe(true);
  });

  it('a picked side (saved names + generated padding) inherits the exact saved list', async () => {
    const { teams, store } = await loadStores();
    await seedSavedTeams(teams);
    const setup = fixtureSetup('fix2');
    setup.teams[0] = {
      name: 'Royal Stars',
      short: 'RS',
      players: [...ROYAL.map((name, i) => ({ id: `w${String(i)}`, name })), { id: 'w4', name: placeholderName(4) }, { id: 'w5', name: placeholderName(5) }],
    };
    const m = await store.createMatch(setup, look);
    expect(namesOf(m, 0)).toEqual(ROYAL);
  });

  it('names the user authored themselves are never replaced, even under a saved team’s name', async () => {
    const { teams, store } = await loadStores();
    await seedSavedTeams(teams);
    const setup = fixtureSetup('fix3');
    setup.teams[0] = { name: 'Royal Stars', short: 'RS', players: [{ id: 'x1', name: 'Guest One' }, { id: 'x2', name: 'Guest Two' }] };
    const m = await store.createMatch(setup, look);
    expect(namesOf(m, 0)).toEqual(['Guest One', 'Guest Two']);
    expect(namesOf(m, 1)).toEqual(LEGENDS);
  });

  it('with no saved teams the setup is stored exactly as given', async () => {
    const { store } = await loadStores();
    const m = await store.createMatch(fixtureSetup('fix4'), look);
    expect(namesOf(m, 0)).toEqual(filler11().map((p) => p.name));
    expect(namesOf(m, 1)).toEqual(filler11().map((p) => p.name));
  });

  it('team-name matching is case-insensitive, like My Teams itself', async () => {
    const { teams, store } = await loadStores();
    await teams.createTeam({ name: 'royal stars', players: ROYAL });
    const m = await store.createMatch(fixtureSetup('fix5'), look);
    expect(namesOf(m, 0)).toEqual(ROYAL);
  });
});

describe('backfillPlayers (repairing matches made before inheritance)', () => {
  it('a placeholder match with no balls takes the saved rosters when they appear', async () => {
    const { teams, store } = await loadStores();
    const m = await store.createMatch(fixtureSetup('old1'), look);
    expect(namesOf(m, 0)?.[0]).toBe(placeholderName(0));
    await seedSavedTeams(teams);
    expect(await store.backfillPlayers(m.setup.id, 0)).toBe(true);
    expect(await store.backfillPlayers(m.setup.id, 1)).toBe(true);
    const healed = store.getMatch(m.setup.id);
    expect(namesOf(healed, 0)).toEqual(ROYAL);
    expect(namesOf(healed, 1)).toEqual(LEGENDS);
    // Healed sides no longer qualify — a second pass changes nothing.
    expect(await store.backfillPlayers(m.setup.id, 0)).toBe(false);
  });

  it('with balls recorded the ids stay and only the names change', async () => {
    const { teams, store } = await loadStores();
    const m = await store.createMatch(fixtureSetup('old2'), look);
    const before = store.getMatch(m.setup.id);
    const ids0 = before?.setup.teams[0].players.map((p) => p.id);
    const striker = before?.setup.teams[0].players[0]?.id ?? '';
    const nonStriker = before?.setup.teams[0].players[1]?.id ?? '';
    const bowler = before?.setup.teams[1].players[0]?.id ?? '';
    expect(await store.record(m.setup.id, { type: 'openers', striker, nonStriker, bowler })).toBeNull();
    expect(await store.record(m.setup.id, { type: 'ball', runs: 1 })).toBeNull();
    await seedSavedTeams(teams);
    expect(await store.backfillPlayers(m.setup.id, 0)).toBe(true);
    const healed = store.getMatch(m.setup.id);
    expect(healed?.setup.teams[0].players.map((p) => p.id)).toEqual(ids0);
    expect(namesOf(healed, 0)?.slice(0, ROYAL.length)).toEqual(ROYAL);
    expect(healed?.events).toHaveLength(2);
  });

  it('a side with a name the user typed is never overwritten', async () => {
    const { teams, store } = await loadStores();
    const setup = fixtureSetup('old3');
    setup.teams[0] = {
      name: 'Royal Stars',
      short: 'RS',
      players: filler11().map((p, i) => (i === 2 ? { ...p, name: 'Typed By Hand' } : p)),
    };
    const m = await store.createMatch(setup, look);
    await seedSavedTeams(teams);
    expect(await store.backfillPlayers(m.setup.id, 0)).toBe(false);
    expect(namesOf(store.getMatch(m.setup.id), 0)).toEqual(setup.teams[0].players.map((p) => p.name));
  });

  it('no saved team of that name: nothing happens', async () => {
    const { store } = await loadStores();
    const m = await store.createMatch(fixtureSetup('old4'), look);
    expect(await store.backfillPlayers(m.setup.id, 0)).toBe(false);
    expect(namesOf(store.getMatch(m.setup.id), 0)).toEqual(filler11().map((p) => p.name));
  });
});
