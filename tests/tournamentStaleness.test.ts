import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replay } from '../src/engine/replay';
import { roundRobin, type Tournament } from '../src/engine/tournament';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';
import { STALE_AFTER_MS } from '../src/live/staleness';
import { isTournamentPage, pageLiveCodes, tournamentPageData, type TournamentPage } from '../src/live/tournamentPage';

/**
 * Item: the staleness rule on tournament pages. A tournament page's live
 * codes carry each match's last-scoring stamp (ball times only, via the
 * publisher's scoringFor), and readers drop a code whose scoring stopped
 * over an hour ago — the same rule as the Live list.
 */
const players = (k: string) => Array.from({ length: 11 }, (_, i) => ({ id: `${k}${i + 1}`, name: `${k} ${i + 1}` }));
const ball = (runs: number): MatchEvent => ({ type: 'ball', runs });

function inProgress(id: string) {
  const setup: MatchSetup = {
    id,
    title: 'Alpha Aces vs Bravo Blasters',
    overs: 20,
    battingFirst: 0,
    rules: DEFAULT_RULES,
    teams: [
      { name: 'Alpha Aces', short: 'AA', players: players('AA') },
      { name: 'Bravo Blasters', short: 'BB', players: players('BB') },
    ],
  };
  return replay(setup, [{ type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' }, ball(4), ball(1)]);
}

function cup(): { t: Tournament; states: Map<string, ReturnType<typeof inProgress>> } {
  const teams = [
    { id: 't-AA', name: 'Alpha Aces', short: 'AA' },
    { id: 't-BB', name: 'Bravo Blasters', short: 'BB' },
  ];
  const fixtures = roundRobin(teams.map((x) => x.id), () => 'fx1');
  fixtures[0]!.matchId = 'm1';
  const states = new Map([['m1', inProgress('m1')]]);
  return { t: { id: 'tm-stale', name: 'Staleness Cup', overs: 20, teams, fixtures, createdAt: 1 }, states };
}

const NOW = 1_800_000_000_000;

describe('tournament page staleness', () => {
  beforeEach(() => { vi.spyOn(Date, 'now').mockReturnValue(NOW); });
  afterEach(() => { vi.restoreAllMocks(); });
  it('the builder stamps the live code with the scoring time it is given', () => {
    const { t, states } = cup();
    const stamp = NOW - 5 * 60_000;
    const page = tournamentPageData(t, (mid) => states.get(mid), () => 'live01', () => stamp);
    expect(page.liveCodes).toEqual(['LIVE01']);
    expect(page.liveScoring).toEqual({ LIVE01: stamp });
    expect(isTournamentPage(JSON.parse(JSON.stringify(page)))).toBe(true);
  });

  it('no stamp is published when the publisher cannot say (older data path)', () => {
    const { t, states } = cup();
    const page = tournamentPageData(t, (mid) => states.get(mid), () => 'live01');
    expect(page.liveCodes).toEqual(['LIVE01']);
    expect(page.liveScoring).toBeUndefined();
  });

  it('pageLiveCodes keeps a fresh match and drops one silent for over an hour', () => {
    const base: TournamentPage = {
      v: 1, kind: 'tournament', code: 'ABC123', name: 'Cup', overs: 20, format: 'league', series: false,
      teams: [], tables: [], results: [], fixtures: [],
      liveCodes: ['FRESH1', 'STALE1'],
      liveScoring: { FRESH1: NOW - 10 * 60_000, STALE1: NOW - STALE_AFTER_MS - 1 },
      updatedAt: NOW,
    };
    expect(pageLiveCodes(base, NOW)).toEqual(['FRESH1']);
  });

  it('an unstamped code ages from the page publish time, like an unstamped card', () => {
    const fresh: TournamentPage = {
      v: 1, kind: 'tournament', code: 'ABC123', name: 'Cup', overs: 20, format: 'league', series: false,
      teams: [], tables: [], results: [], fixtures: [], liveCodes: ['OLDAPP'], updatedAt: NOW - 10 * 60_000,
    };
    expect(pageLiveCodes(fresh, NOW)).toEqual(['OLDAPP']);
    expect(pageLiveCodes({ ...fresh, updatedAt: NOW - STALE_AFTER_MS - 1 }, NOW)).toEqual([]);
  });

  it('a stamp ahead of the reader clock counts as live (clock skew never hides a match)', () => {
    const page: TournamentPage = {
      v: 1, kind: 'tournament', code: 'ABC123', name: 'Cup', overs: 20, format: 'league', series: false,
      teams: [], tables: [], results: [], fixtures: [], liveCodes: ['SKEW1'],
      liveScoring: { SKEW1: NOW + 30 * 60_000 }, updatedAt: NOW,
    };
    expect(pageLiveCodes(page, NOW)).toEqual(['SKEW1']);
  });

  it('the guard rejects a malformed liveScoring', () => {
    const { t, states } = cup();
    const page = tournamentPageData(t, (mid) => states.get(mid), () => 'live01', () => 123);
    expect(isTournamentPage({ ...page, liveScoring: { LIVE01: 'soon' } })).toBe(false);
    expect(isTournamentPage({ ...page, liveScoring: 7 })).toBe(false);
  });
});
