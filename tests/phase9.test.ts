import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory AsyncStorage, same pattern as tests/broadcastAds.test.ts.
const disk = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
      disk.set(k, v);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));

import { replay } from '../src/engine/replay';
import { groupRoundRobin, roundRobin, type Tournament } from '../src/engine/tournament';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';
import { isTournamentPage, tournamentCodeFor, tournamentPageData } from '../src/live/tournamentPage';
import { SCOREBOARD_SIZE_FACTOR, currentScoreboardFactor, isScoreboardSize, loadScoreboardSize, scaledBarLayoutWidth, scoreboardFactor, setScoreboardSize } from '../src/design/scoreboardSize';

beforeEach(() => {
  disk.clear();
  vi.resetModules();
});

const players = (k: string) => Array.from({ length: 11 }, (_, i) => ({ id: `${k}${i + 1}`, name: `${k} ${i + 1}` }));
const ball = (runs: number): MatchEvent => ({ type: 'ball', runs, ...(runs === 4 || runs === 6 ? { boundary: true } : {}) });

const NAMES: Record<string, [string, string]> = {
  AA: ['Alpha Aces', 'AA'],
  BB: ['Bravo Blasters', 'BB'],
  CK: ['City Kings', 'CK'],
  DD: ['Desert Daredevils', 'DD'],
};

/** A match between two named sides; `done` finishes it in one over each. */
function stateFor(id: string, a: string, b: string, done: boolean, started = false) {
  const setup: MatchSetup = {
    id,
    title: `${NAMES[a]![0]} vs ${NAMES[b]![0]}`,
    overs: 1,
    battingFirst: 0,
    rules: DEFAULT_RULES,
    teams: [
      { name: NAMES[a]![0], short: NAMES[a]![1], players: players(a) },
      { name: NAMES[b]![0], short: NAMES[b]![1], players: players(b) },
    ],
  };
  if (!done && !started) return replay(setup, []);
  const events: MatchEvent[] = [
    { type: 'openers', striker: `${a}1`, nonStriker: `${a}2`, bowler: `${b}1` },
    ...[4, 2, 0, 0, 6, 1].map(ball),
    ...(done
      ? [
          { type: 'openers', striker: `${b}1`, nonStriker: `${b}2`, bowler: `${a}1` } as MatchEvent,
          ...[1, 1, 0, 2, 1, 0].map(ball),
        ]
      : []),
  ];
  return replay(setup, events);
}

let n = 0;
const mkId = () => `fx${String(++n)}`;

function league(): { t: Tournament; states: Map<string, ReturnType<typeof stateFor>> } {
  n = 0;
  const teams = Object.keys(NAMES).map((k) => ({ id: `t-${k}`, name: NAMES[k]![0], short: NAMES[k]![1] }));
  const fixtures = roundRobin(teams.map((x) => x.id), mkId);
  const states = new Map<string, ReturnType<typeof stateFor>>();
  // Fixture 1 is played (home wins), fixture 2 is in progress, the rest wait.
  fixtures.forEach((f, i) => {
    const home = f.home.slice(2);
    const away = f.away.slice(2);
    const mid = `m${String(i)}`;
    f.matchId = mid;
    states.set(mid, stateFor(mid, home, away, i === 0, i === 1));
    if (i > 1) delete f.matchId;
  });
  const t: Tournament = { id: 'tm-lg', name: 'Ramadan Cup', overs: 1, teams, fixtures, createdAt: 1 };
  return { t, states };
}

describe('tournament page (item 82)', () => {
  it('the code is stable for a tournament and changes with its identity', () => {
    const { t } = league();
    expect(tournamentCodeFor(t)).toBe(tournamentCodeFor({ ...t }));
    expect(tournamentCodeFor(t)).toMatch(/^[A-HJ-KMNP-Z2-9]{6}$/);
    expect(tournamentCodeFor({ ...t, id: 'tm-other' })).not.toBe(tournamentCodeFor(t));
  });

  it('builds the table, the result line, the fixtures and the live codes', () => {
    const { t, states } = league();
    const stateOf = (mid: string) => states.get(mid);
    const liveCodeFor = (mid: string) => (mid === 'm1' ? 'live01' : undefined);
    const page = tournamentPageData(t, stateOf, liveCodeFor);

    expect(page.series).toBe(false);
    expect(page.tables).toHaveLength(1);
    const rows = page.tables[0]!.rows;
    const played = rows.filter((r) => r.played === 1);
    expect(played).toHaveLength(2);
    expect(played.find((r) => r.won === 1)?.points).toBe(2);
    expect(played.find((r) => r.lost === 1)?.points).toBe(0);

    expect(page.results).toHaveLength(1);
    expect(page.results[0]).toContain('won by 8 runs');
    // The in-progress fixture is a fixture line, not a result — and its
    // live code rides along, upper-cased.
    expect(page.liveCodes).toEqual(['LIVE01']);
    expect(page.fixtures.length).toBeGreaterThan(0);
    expect(page.fixtures.some((f) => f.includes('· Round'))).toBe(true);
  });

  it('a series page carries no table', () => {
    const { t, states } = league();
    const series: Tournament = { ...t, kind: 'series', teams: t.teams.slice(0, 2), fixtures: t.fixtures.slice(0, 1) };
    const page = tournamentPageData(series, (mid) => states.get(mid));
    expect(page.series).toBe(true);
    expect(page.tables).toEqual([]);
  });

  it('a groups page carries one table per group', () => {
    n = 0;
    const teams = Object.keys(NAMES).map((k) => ({ id: `t-${k}`, name: NAMES[k]![0], short: NAMES[k]![1] }));
    const { fixtures } = groupRoundRobin(teams.map((x) => x.id), mkId, 2);
    const t: Tournament = { id: 'tm-gr', name: 'Groups Cup', overs: 1, teams, fixtures, createdAt: 1, format: 'groups' };
    const page = tournamentPageData(t, () => undefined);
    expect(page.tables.map((tb) => tb.group)).toEqual(['A', 'B']);
    expect(page.tables.every((tb) => tb.rows.length === 2)).toBe(true);
  });

  it('caps results at 30 and fixtures at 40', () => {
    const teams = [
      { id: 't-AA', name: 'Alpha Aces', short: 'AA' },
      { id: 't-BB', name: 'Bravo Blasters', short: 'BB' },
    ];
    const fixtures = Array.from({ length: 45 }, (_, i) => ({ id: `cf${String(i)}`, round: 1, home: 't-AA', away: 't-BB', matchId: `cm${String(i)}` }));
    const states = new Map(fixtures.map((f) => [f.matchId, stateFor(f.matchId, 'AA', 'BB', true)]));
    const t: Tournament = { id: 'tm-cap', name: 'Cap Cup', overs: 1, teams, fixtures, createdAt: 1 };
    const page = tournamentPageData(t, (mid) => states.get(mid));
    expect(page.results).toHaveLength(30);

    const open: Tournament = { ...t, fixtures: fixtures.map((f) => ({ ...f, matchId: undefined })) };
    expect(tournamentPageData(open, () => undefined).fixtures).toHaveLength(40);
  });

  it('the guard accepts a built page and rejects lookalikes', () => {
    const { t, states } = league();
    const page = tournamentPageData(t, (mid) => states.get(mid));
    expect(isTournamentPage(page)).toBe(true);
    expect(isTournamentPage(JSON.parse(JSON.stringify(page)))).toBe(true);
    expect(isTournamentPage(null)).toBe(false);
    expect(isTournamentPage({})).toBe(false);
    expect(isTournamentPage({ ...page, kind: 'team' })).toBe(false);
    expect(isTournamentPage({ ...page, tables: [{ group: null, rows: [{ name: 'X' }] }] })).toBe(false);
    expect(isTournamentPage({ ...page, liveCodes: 'LIVE01' })).toBe(false);
    for (const malformed of [
      { results: [null] }, { fixtures: [{}] }, { liveCodes: [null] }, { liveCodes: ['ABC12+'] },
      { overs: Infinity }, { code: 'ABC12+' }, { updatedAt: Date.now() + 86_400_000 },
      { tables: [{ group: null, rows: [{ ...page.tables[0]?.rows[0], won: {} }] }] },
    ]) expect(isTournamentPage({ ...page, ...malformed })).toBe(false);
  });
});

describe('scoreboard size (item 85)', () => {
  it('the factors are the documented Chhota / Normal / Bara steps', () => {
    expect(SCOREBOARD_SIZE_FACTOR).toEqual({ small: 0.85, normal: 1, large: 1.2 });
    expect(scoreboardFactor('small')).toBe(0.85);
    expect(scoreboardFactor('large')).toBe(1.2);
    expect(scoreboardFactor('huge')).toBe(1);
    expect(scoreboardFactor(undefined)).toBe(1);
    expect(isScoreboardSize('normal')).toBe(true);
    expect(isScoreboardSize('')).toBe(false);
  });

  it('the layout width is the content width divided by the factor', () => {
    expect(scaledBarLayoutWidth(1200, 1)).toBe(1200);
    expect(scaledBarLayoutWidth(1200, 1.2)).toBeCloseTo(1000);
    expect(scaledBarLayoutWidth(1200, 0.85)).toBeCloseTo(1411.76, 2);
    expect(scaledBarLayoutWidth(0, 1.2)).toBe(0);
    expect(scaledBarLayoutWidth(1200, 0)).toBe(1200);
  });

  it('the choice persists and loads back', async () => {
    const store = await import('../src/design/scoreboardSize');
    await store.setScoreboardSize('large');
    expect(disk.get('cwm:scoreboardSize')).toBe('large');
    expect(store.currentScoreboardFactor()).toBe(1.2);

    vi.resetModules();
    disk.set('cwm:scoreboardSize', 'small');
    const again = await import('../src/design/scoreboardSize');
    await again.loadScoreboardSize();
    expect(again.currentScoreboardFactor()).toBe(0.85);
  });

  it('an unreadable stored choice falls back to Normal', async () => {
    disk.set('cwm:scoreboardSize', 'enormous');
    const store = await import('../src/design/scoreboardSize');
    await store.loadScoreboardSize();
    expect(store.currentScoreboardFactor()).toBe(1);
  });
});
