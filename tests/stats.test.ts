import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { battingAverage, playerStats } from '../src/engine/stats';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string, players: Array<[string, string]>) => ({
  name: `Team ${p}`,
  short: p,
  players: players.map(([id, name]) => ({ id, name })),
});
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });

function play(s: MatchSetup, events: MatchEvent[]) {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(s, done), e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(s, done);
}

describe('career stats keep same-name players apart', () => {
  // Both sides have an Ahmed: A1 bats for Team A, B1 bowls for Team B.
  const s: MatchSetup = {
    id: 'm', title: 'T',
    teams: [team('A', [['A1', 'Ahmed'], ['A2', 'A 2']]), team('B', [['B1', 'Ahmed'], ['B2', 'B 2']])],
    overs: 2, battingFirst: 0, rules: DEFAULT_RULES,
  };
  const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };

  it('does not merge two Ahmeds on opposing teams in the same match', () => {
    const st = play(s, [
      open,
      ball(4, { boundary: true }), // Ahmed (A) hits 4
      ball(1), // crossed: A 2 on strike
      ball(2), // A 2 scores 2
      ball(0, { wicket: { kind: 'bowled', out: 'A2' } }), // Ahmed (B) takes the wicket
    ]);
    const ahmeds = playerStats([st]).filter((p) => p.name === 'Ahmed');
    expect(ahmeds).toHaveLength(2);
    const bat = ahmeds.find((p) => p.runs === 5);
    const bowl = ahmeds.find((p) => p.wickets === 1);
    expect(bat).toMatchObject({ runs: 5, balls: 2, outs: 0, matches: 1 });
    expect(bowl).toMatchObject({ wickets: 1, runsConceded: 7, ballsBowled: 4, matches: 1 });
  });

  it('still merges the same name on the same team across matches', () => {
    const one = play(s, [open, ball(4, { boundary: true })]);
    const two = play(s, [open, ball(6, { boundary: true })]);
    const ahmed = playerStats([one, two]).filter((p) => p.name === 'Ahmed' && p.runs > 0);
    expect(ahmed).toHaveLength(1);
    expect(ahmed[0]).toMatchObject({ runs: 10, matches: 2 });
  });
});

describe('batting average', () => {
  it('is null for a batter who has never been out, not their runs', () => {
    const s: MatchSetup = {
      id: 'm', title: 'T',
      teams: [team('A', [['A1', 'A 1'], ['A2', 'A 2']]), team('B', [['B1', 'B 1'], ['B2', 'B 2']])],
      overs: 2, battingFirst: 0, rules: DEFAULT_RULES,
    };
    const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };
    const st = play(s, [open, ball(4, { boundary: true }), ball(1), ball(2), ball(0, { wicket: { kind: 'bowled', out: 'A2' } })]);
    const a1 = playerStats([st]).find((p) => p.name === 'A 1');
    const a2 = playerStats([st]).find((p) => p.name === 'A 2');
    expect(a1).toMatchObject({ runs: 5, outs: 0 });
    expect(battingAverage(a1!)).toBeNull();
    expect(a2).toMatchObject({ runs: 2, outs: 1 });
    expect(battingAverage(a2!)).toBe(2);
  });
});

describe('best bowling is per match', () => {
  it('adds up both innings of the same match before judging the best', () => {
    // Hand-built: the same (team, player) bowls in both innings of one match. In a real
    // match a bowler only bowls one innings, so this pins the aggregation directly.
    const st = {
      setup: {
        teams: [
          { name: 'Stars', players: [{ id: 'S1', name: 'Star' }] },
          { name: 'Stars', players: [{ id: 'S1', name: 'Star' }] },
        ],
      },
      innings: [
        {
          batting: 0, runs: 30, wickets: 2, legalBalls: 12,
          batters: [{ player: 'S1', runs: 30, balls: 12, fours: 0, sixes: 0 }],
          bowlers: [{ player: 'S1', balls: 12, runs: 20, wickets: 2, maidens: 0, wides: 0, noballs: 0 }],
        },
        {
          batting: 1, runs: 25, wickets: 3, legalBalls: 18,
          batters: [{ player: 'S1', runs: 25, balls: 18, fours: 0, sixes: 0 }],
          bowlers: [{ player: 'S1', balls: 18, runs: 15, wickets: 3, maidens: 0, wides: 0, noballs: 0 }],
        },
      ],
    };
    const star = playerStats([st as never]).find((p) => p.name === 'Star');
    // Per innings the best would be 3/15; per match it is 5/35.
    expect(star).toMatchObject({ wickets: 5, bestWickets: 5, bestRuns: 35 });
  });
});
