import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
  StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1 },
}));

import { replay } from '../src/engine/replay';
import {
  doubleRoundRobin,
  groupRoundRobin,
  groupTables,
  playoffFixtures,
  roundRobin,
  type Tournament,
} from '../src/engine/tournament';
import { alternateColour, clashAdjustedColours, colourDistance, coloursClash } from '../src/design/clash';
import { mergeLinkedStats } from '../src/engine/career';
import type { PlayerStats } from '../src/engine/stats';
import { scoreModel } from '../src/design/scoreModel';
import { organizerToday, type DashboardMatchInput } from '../src/engine/dashboard';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

let n = 0;
const uid = () => `u${String(++n)}`;
const players = (p: string) => Array.from({ length: 6 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` }));
const team = (short: string, name: string) => ({ name, short, players: players(short) });
const ball = (runs: number, extra?: object): MatchEvent => ({ type: 'ball', runs, ...(runs === 4 || runs === 6 ? { boundary: true } : {}), ...extra });

/** A finished 1-over match between the two named teams; `winnerSide` 0 or 1. */
function played(tA: ReturnType<typeof team>, tB: ReturnType<typeof team>, winnerSide: 0 | 1): MatchState {
  const setup: MatchSetup = { id: uid(), title: `${tA.name} vs ${tB.name}`, teams: [tA, tB], overs: 1, battingFirst: 0, rules: DEFAULT_RULES };
  const chase = winnerSide === 1 ? [6, 4, 1, 0, 0, 0] : [1, 1, 1, 1, 1, 0];
  const events: MatchEvent[] = [
    { type: 'openers', striker: `${tA.short}1`, nonStriker: `${tA.short}2`, bowler: `${tB.short}1` },
    ...[4, 6, 0, 0, 0, 0].map((r) => ball(r)),
    { type: 'openers', striker: `${tB.short}1`, nonStriker: `${tB.short}2`, bowler: `${tA.short}1` },
    ...chase.map((r) => ball(r)),
  ];
  return replay(setup, events);
}

describe('item 70 — tournament formats', () => {
  it('double round-robin: 6 teams = 30 fixtures, every pair twice, second leg swapped', () => {
    const ids = ['A', 'B', 'C', 'D', 'E', 'F'];
    const fx = doubleRoundRobin(ids, uid);
    expect(fx).toHaveLength(30);
    const pairs = new Map<string, number>();
    for (const f of fx) {
      const k = [f.home, f.away].sort().join('-');
      pairs.set(k, (pairs.get(k) ?? 0) + 1);
    }
    expect(pairs.size).toBe(15);
    expect([...pairs.values()].every((v) => v === 2)).toBe(true);
    const leg1 = fx.slice(0, 15);
    const leg2 = fx.slice(15);
    expect(leg2.every((f, i) => f.home === leg1[i]?.away && f.away === leg1[i]?.home)).toBe(true);
    expect(Math.min(...leg2.map((f) => f.round))).toBeGreaterThan(Math.max(...leg1.map((f) => f.round)));
  });

  it('groups: 8 teams = 2 groups of 4 and 12 group fixtures, all tagged', () => {
    const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const { fixtures, groups } = groupRoundRobin(ids, uid);
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.length === 4)).toBe(true);
    expect(fixtures).toHaveLength(12);
    expect(fixtures.every((f) => f.group === 'A' || f.group === 'B')).toBe(true);
    // No cross-group fixture in the group stage.
    const groupOf = new Map(groups.flatMap((g, gi) => g.map((id) => [id, gi] as const)));
    expect(fixtures.every((f) => groupOf.get(f.home) === groupOf.get(f.away))).toBe(true);
  });

  it('group tables are separate, and the semis cross the groups (A1 v B2, B1 v A2)', () => {
    const names: Record<string, string> = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel' };
    const ids = Object.keys(names);
    const { fixtures } = groupRoundRobin(ids, uid);
    const t: Tournament = {
      id: 'tg',
      name: 'Groups Cup',
      overs: 1,
      teams: ids.map((id) => ({ id, name: names[id] as string, short: id })),
      fixtures,
      createdAt: 0,
      format: 'groups',
    };
    // Every group match is won by the team listed first in the match (the
    // fixture's home side): deterministic standings per group.
    const states = new Map<string, MatchState>();
    for (const f of fixtures) {
      const home = team(f.home, names[f.home] as string);
      const away = team(f.away, names[f.away] as string);
      const st = played(home, away, 0);
      f.matchId = st.setup.id;
      states.set(st.setup.id, st);
    }
    const matchOf = (mid: string) => states.get(mid);
    const tables = groupTables(t, matchOf);
    expect(tables).toHaveLength(2);
    expect(tables.every((g) => g.rows.length === 4)).toBe(true);
    expect(tables.every((g) => g.rows.every((r) => r.played === 3))).toBe(true);
    const semis = playoffFixtures(t, matchOf, uid);
    expect(semis).toHaveLength(2);
    const [ga, gb] = tables;
    expect(semis[0]).toMatchObject({ home: ga?.rows[0]?.team.id, away: gb?.rows[1]?.team.id, stage: 'semi' });
    expect(semis[1]).toMatchObject({ home: gb?.rows[0]?.team.id, away: ga?.rows[1]?.team.id, stage: 'semi' });
  });

  it('single round-robin is untouched: 4 teams = 6 fixtures', () => {
    expect(roundRobin(['A', 'B', 'C', 'D'], uid)).toHaveLength(6);
  });
});

describe('item 72 — kit clash', () => {
  it('identical and near-identical colours clash; clearly different ones do not', () => {
    expect(colourDistance('#D62828', '#D62828')).toBe(0);
    expect(coloursClash('#D62828', '#C41F1F')).toBe(true);
    expect(coloursClash('#FF0000', '#0000FF')).toBe(false);
    expect(coloursClash('#D62828', '#1D8A99')).toBe(false);
  });

  it('the adjusted pair keeps team 1 and replaces team 2 with a non-clashing alternate', () => {
    const out = clashAdjustedColours(['#D62828', '#D62828']);
    expect(out.adjusted).toBe(true);
    expect(out.colours[0]).toBe('#D62828');
    expect(out.colours[1]).not.toBe('#D62828');
    expect(coloursClash(out.colours[0], out.colours[1])).toBe(false);
    const fine = clashAdjustedColours(['#D62828', '#1D8A99']);
    expect(fine.adjusted).toBe(false);
    expect(fine.colours).toEqual(['#D62828', '#1D8A99']);
    expect(alternateColour('#D62828')).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('the score model carries the adjustment and flags it', () => {
    const setup: MatchSetup = { id: 'kc', title: 'Red v Red', teams: [team('AA', 'Alpha Aces'), team('BB', 'Bravo Blasters')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
    const st = replay(setup, [{ type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' }, ball(4)]);
    const m = scoreModel(st, 'broadcast', ['#D62828', '#D62828']);
    expect(m.clashAdjusted).toBe(true);
    expect(m.opponentColour).not.toBe('#D62828');
    const ok = scoreModel(st, 'broadcast', ['#D62828', '#1D8A99']);
    expect(ok.clashAdjusted).toBe(false);
    expect(ok.opponentColour).toBe('#1D8A99');
  });
});

describe('item 71 — career identity links', () => {
  const row = (name: string, teamName: string, runs: number): PlayerStats => ({
    name,
    team: teamName,
    matches: 2,
    innings: 2,
    runs,
    balls: 20,
    fours: 2,
    sixes: 1,
    outs: 1,
    hundreds: 0,
    fifties: 0,
    highest: runs,
    highestNotOut: false,
    wickets: 1,
    ballsBowled: 12,
    runsConceded: 30,
    bestWickets: 1,
    bestRuns: 12,
  });

  it('a recorded move merges the two rows into one career; unlinked players stay separate', () => {
    const rows = [row('Ahmed Raza', 'Alpha Aces', 30), row('Ahmed Raza', 'City Kings', 20), row('Bilal Khan', 'Alpha Aces', 10)];
    const merged = mergeLinkedStats(rows, [{ name: 'Ahmed Raza', fromTeam: 'Alpha Aces', toTeam: 'City Kings' }]);
    expect(merged).toHaveLength(2);
    const ahmed = merged.find((r) => r.name === 'Ahmed Raza');
    expect(ahmed?.runs).toBe(50);
    expect(ahmed?.matches).toBe(4);
    expect(ahmed?.teams).toEqual(['Alpha Aces', 'City Kings']);
    const plain = mergeLinkedStats(rows, []);
    expect(plain).toHaveLength(3);
  });
});

describe('item 74 — free-hit window', () => {
  it('the model flags a free hit only for the delivery after a no-ball', () => {
    const setup: MatchSetup = { id: 'fh', title: 'FH', teams: [team('AA', 'Alpha Aces'), team('BB', 'Bravo Blasters')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
    const open: MatchEvent = { type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' };
    const noBall: MatchEvent = { type: 'ball', runs: 0, extra: 'noball' };
    const before = scoreModel(replay(setup, [open, ball(1)]), 'broadcast', ['#D62828', '#1D8A99']);
    expect(before.freeHit).toBe(false);
    const during = scoreModel(replay(setup, [open, noBall]), 'broadcast', ['#D62828', '#1D8A99']);
    expect(during.freeHit).toBe(true);
    const after = scoreModel(replay(setup, [open, noBall, ball(2)]), 'broadcast', ['#D62828', '#1D8A99']);
    expect(after.freeHit).toBe(false);
  });
});

describe('item 76 — organizer dashboard bucketing', () => {
  const now = new Date(2026, 11, 8, 12, 0, 0); // 8 Dec 2026, local noon
  const todayMs = new Date(2026, 11, 8, 9, 0, 0).getTime();
  const yesterdayMs = new Date(2026, 11, 7, 9, 0, 0).getTime();
  const tA = team('AA', 'Alpha Aces');
  const tB = team('BB', 'Bravo Blasters');
  const liveState = replay(
    { id: 'dl', title: 'Live One', teams: [tA, tB], overs: 2, battingFirst: 0, rules: DEFAULT_RULES },
    [{ type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' }, ball(4), ball(6)],
  );
  const doneState = played(tA, tB, 0);
  const freshState = replay({ id: 'du', title: 'Up', teams: [tA, tB], overs: 2, battingFirst: 0, rules: DEFAULT_RULES }, []);
  const input = (over: Partial<DashboardMatchInput>): DashboardMatchInput => ({
    id: over.id ?? uid(),
    title: over.title ?? 'Match',
    createdAt: todayMs,
    updatedAt: todayMs,
    state: freshState,
    ...over,
  });

  it('live first (even from yesterday), then upcoming today, then finished today; other days excluded', () => {
    const data = organizerToday(
      [
        input({ id: 'live1', title: 'Live One', state: liveState, createdAt: yesterdayMs, updatedAt: todayMs }),
        input({ id: 'up1', title: 'Later Today', scheduledDay: todayMs, scheduledTime: '15:00' }),
        input({ id: 'done1', title: 'Done Today', state: doneState }),
        input({ id: 'old1', title: 'Yesterday Plan', scheduledDay: yesterdayMs, createdAt: yesterdayMs, updatedAt: yesterdayMs }),
      ],
      [],
      () => undefined,
      now,
    );
    expect(data.live.map((m) => m.id)).toEqual(['live1']);
    expect(data.live[0]?.line).toContain('10/0');
    expect(data.upcoming.map((m) => m.id)).toEqual(['up1']);
    expect(data.upcoming[0]?.line).toContain('15:00');
    expect(data.completed.map((m) => m.id)).toEqual(['done1']);
    expect(data.completed[0]?.line).toContain('won by');
  });

  it('tournaments in progress are listed; a decided one is not', () => {
    const open: Tournament = { id: 't1', name: 'Open Cup', overs: 1, teams: [{ id: 'A', name: 'Alpha', short: 'A' }, { id: 'B', name: 'Bravo', short: 'B' }], fixtures: [{ id: 'f1', round: 1, home: 'A', away: 'B' }], createdAt: 0 };
    const finState = played(team('A', 'Alpha'), team('B', 'Bravo'), 0);
    const decided: Tournament = {
      id: 't2',
      name: 'Done Cup',
      overs: 1,
      teams: open.teams,
      fixtures: [{ id: 'f2', round: 2, home: 'A', away: 'B', stage: 'final', matchId: finState.setup.id }],
      createdAt: 0,
    };
    const data = organizerToday([], [open, decided], (mid: string) => (mid === finState.setup.id ? finState : undefined), now);
    expect(data.tournaments.map((t) => t.id)).toEqual(['t1']);
  });
});
