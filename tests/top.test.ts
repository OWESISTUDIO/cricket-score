import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { inningsTopBatters, inningsTopBowlers, topBatters, topBowlers } from '../src/engine/top';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string) => ({ name: `Team ${p}`, short: p, players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p}${String(i + 1)}` })) });
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });

describe('top performers for the share card', () => {
  it('ranks batters by runs then balls, bowlers by wickets then runs, across both innings', () => {
    const ev: MatchEvent[] = [
      { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
      ball(6, { boundary: true }), ball(4, { boundary: true }), ball(1), ball(0, { wicket: { kind: 'bowled', out: 'A2' } }),
      { type: 'batter', player: 'A3', onStrike: true }, ball(2), ball(1),
    ];
    const done: MatchEvent[] = [];
    for (const e of ev) {
      expect(problemWith(replay(setup, done), e)).toBeNull();
      done.push(e);
    }
    const st = replay(setup, done);
    expect(topBatters(st).map((b) => [b.name, b.runs, b.balls])).toEqual([
      ['A1', 11, 3],
      ['A3', 3, 2], // a two, then a single
      ['A2', 0, 1],
    ]);
    expect(topBowlers(st)).toEqual([{ name: 'B1', team: 1, wickets: 1, runs: 14, overs: '1.0' }]);
  });

  it('keeps the summary lists inside one innings', () => {
    const ev: MatchEvent[] = [
      { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
      ball(6, { boundary: true }), ball(4, { boundary: true }), ball(1), ball(0, { wicket: { kind: 'bowled', out: 'A2' } }),
      { type: 'batter', player: 'A3', onStrike: true }, ball(2), ball(1),
    ];
    const done: MatchEvent[] = [];
    for (const e of ev) {
      expect(problemWith(replay(setup, done), e)).toBeNull();
      done.push(e);
    }
    const st = replay(setup, done);
    const inn = st.innings[0]!;
    expect(inningsTopBatters(st, inn).map((b) => [b.name, b.runs, b.balls, b.out])).toEqual([
      ['A1', 11, 3, false],
      ['A3', 3, 2, false],
      ['A2', 0, 1, true],
    ]);
    expect(inningsTopBowlers(st, inn)).toEqual([{ name: 'B1', wickets: 1, runs: 14, overs: '1.0' }]);
    expect(inningsTopBatters(st, inn, 2)).toHaveLength(2);
  });
});
