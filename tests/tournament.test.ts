import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { pointsTable, roundRobin, type Tournament } from '../src/engine/tournament';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

let n = 0;
const id = () => `f${String(++n)}`;

describe('tournament', () => {
  it('odd number of teams: everyone plays everyone once, one rests each round', () => {
    const f = roundRobin(['A', 'B', 'C', 'D', 'E'], id);
    expect(f).toHaveLength(10);
    const pairs = new Set(f.map((x) => [x.home, x.away].sort().join('-')));
    expect(pairs.size).toBe(10);
    for (let r = 1; r <= 5; r++) {
      const inRound = f.filter((x) => x.round === r).flatMap((x) => [x.home, x.away]);
      expect(new Set(inRound).size).toBe(4);
    }
  });

  /** A finished match with no innings detail: enough for points, NRR stays 0. Teams are named so the table can match them to the fixture. */
  const result = (r: MatchState['result'], teams: [string, string]) =>
    ({ result: r, innings: [], setup: { overs: 5, rules: DEFAULT_RULES, teams: teams.map((n) => ({ name: n, short: n, players: [] })) } }) as unknown as MatchState;

  it('a no result is a point each but not a tie; level points go to more wins before the name', () => {
    const t: Tournament = {
      id: 't',
      name: 'L',
      overs: 5,
      createdAt: 0,
      teams: ['Zed', 'Bee', 'Cat', 'Dog'].map((x) => ({ id: x, name: x, short: x })),
      fixtures: [
        { id: '1', round: 1, home: 'Zed', away: 'Bee', matchId: 'm1' },
        { id: '2', round: 1, home: 'Cat', away: 'Dog', matchId: 'm2' },
        { id: '3', round: 2, home: 'Cat', away: 'Bee', matchId: 'm3' },
      ],
    };
    const matches: Record<string, MatchState> = {
      m1: result({ kind: 'won', winner: 0, by: 'runs', margin: 5 }, ['Zed', 'Bee']),
      m2: result({ kind: 'abandoned' }, ['Cat', 'Dog']),
      m3: result({ kind: 'tie' }, ['Cat', 'Bee']),
    };
    const table = pointsTable(t, (m) => matches[m]);
    const cat = table.find((r) => r.team.id === 'Cat');
    expect(cat).toMatchObject({ played: 2, tied: 1, noResult: 1, points: 2 });
    // Zed (one win) and Cat (two draws) both have 2 points and NRR 0: the win puts Zed first.
    expect(table.map((r) => r.team.id).slice(0, 2)).toEqual(['Zed', 'Cat']);
  });
});

describe('points table matches teams by name, not by position', () => {
  const league = (fixtures: Tournament['fixtures']): Tournament => ({
    id: 't', name: 'L', overs: 5, createdAt: 0,
    teams: ['Zed', 'Bee'].map((x) => ({ id: x, name: x, short: x })),
    fixtures,
  });

  it('credits the win to the fixture team even when the match lists the sides the other way round', () => {
    // Fixture: Zed (home) vs Bee (away). The match was scored with Bee as team 0, Zed as team 1.
    const t = league([{ id: '1', round: 1, home: 'Zed', away: 'Bee', matchId: 'm1' }]);
    const st = { result: { kind: 'won', winner: 1, by: 'runs', margin: 5 }, innings: [], setup: { overs: 5, rules: DEFAULT_RULES, teams: [{ name: 'Bee', players: [] }, { name: 'Zed', players: [] }] } } as unknown as MatchState;
    const table = pointsTable(t, () => st);
    expect(table.find((r) => r.team.id === 'Zed')).toMatchObject({ won: 1, points: 2, played: 1 });
    expect(table.find((r) => r.team.id === 'Bee')).toMatchObject({ lost: 1, points: 0, played: 1 });
  });

  it('skips a match whose teams do not match the fixture instead of guessing', () => {
    const t = league([{ id: '1', round: 1, home: 'Zed', away: 'Bee', matchId: 'm1' }]);
    const st = { result: { kind: 'won', winner: 0, by: 'runs', margin: 5 }, innings: [], setup: { overs: 5, rules: DEFAULT_RULES, teams: [{ name: 'Red', players: [] }, { name: 'Blue', players: [] }] } } as unknown as MatchState;
    const table = pointsTable(t, () => st);
    expect(table.every((r) => r.played === 0 && r.points === 0)).toBe(true);
  });

  it('charges a declared innings its full quota of overs for NRR', () => {
    const team = (p: string) => ({
      name: `Team ${p}`, short: p,
      players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
    });
    const s: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
    const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
    const events: MatchEvent[] = [
      { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
      ball(4, { boundary: true }),
      { type: 'end-innings', reason: 'declared' },
      { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' },
      ball(4, { boundary: true }),
      ball(1),
    ];
    const done: MatchEvent[] = [];
    for (const e of events) {
      const p = problemWith(replay(s, done), e);
      if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
      done.push(e);
    }
    const st = replay(s, done);
    expect(st.innings[0]?.declared).toBe(true);
    expect(st.result).toEqual({ kind: 'won', winner: 1, by: 'wickets', margin: 10 });
    const t: Tournament = {
      id: 't', name: 'L', overs: 2, createdAt: 0,
      teams: [{ id: 'a', name: 'Team A', short: 'A' }, { id: 'b', name: 'Team B', short: 'B' }],
      fixtures: [{ id: '1', round: 1, home: 'a', away: 'b', matchId: 'm' }],
    };
    const table = pointsTable(t, () => st);
    // Team A declared on 4 after one ball: charged the full 2 overs (2.0 rpo), not 1 ball (24 rpo).
    // Team B made 5 off 2 balls (15 rpo). NRR: A 2 − 15 = −13, B 15 − 2 = +13.
    expect(table.find((r) => r.team.id === 'b')).toMatchObject({ won: 1, points: 2 });
    expect(table.find((r) => r.team.id === 'b')?.nrr).toBeCloseTo(13, 5);
    expect(table.find((r) => r.team.id === 'a')?.nrr).toBeCloseTo(-13, 5);
  });
});
