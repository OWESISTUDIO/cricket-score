import { describe, expect, it } from 'vitest';
import { pointsTable, roundRobin, type Tournament } from '../src/engine/tournament';
import { DEFAULT_RULES, type MatchState } from '../src/engine/types';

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

  /** A finished match with no innings detail: enough for points, NRR stays 0. */
  const result = (r: MatchState['result']) =>
    ({ result: r, innings: [], setup: { overs: 5, rules: DEFAULT_RULES, teams: [] } }) as unknown as MatchState;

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
      m1: result({ kind: 'won', winner: 0, by: 'runs', margin: 5 }),
      m2: result({ kind: 'abandoned' }),
      m3: result({ kind: 'tie' }),
    };
    const table = pointsTable(t, (m) => matches[m]);
    const cat = table.find((r) => r.team.id === 'Cat');
    expect(cat).toMatchObject({ played: 2, tied: 1, noResult: 1, points: 2 });
    // Zed (one win) and Cat (two draws) both have 2 points and NRR 0: the win puts Zed first.
    expect(table.map((r) => r.team.id).slice(0, 2)).toEqual(['Zed', 'Cat']);
  });
});
