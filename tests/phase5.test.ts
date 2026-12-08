import { describe, expect, it, vi } from 'vitest';
import { matchup, matchupInMatch, matchupLine } from '../src/engine/history';
import { replay } from '../src/engine/replay';
import { isThriller } from '../src/engine/thriller';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';
import { bugStripFor, rotatingFacts, scoreModel, stripFor } from '../src/design/scoreModel';

vi.mock('react-native', () => ({ Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default } }));

const players = (k: string) => Array.from({ length: 11 }, (_, i) => ({ id: `${k}${i + 1}`, name: `${k} ${i + 1}` }));
const mk = (overs: number): MatchSetup => ({
  id: 'p5',
  title: 'Phase 5',
  overs,
  battingFirst: 0,
  rules: DEFAULT_RULES,
  teams: [
    { name: 'Alpha Aces', short: 'AA', players: players('AA') },
    { name: 'Bravo Blasters', short: 'BB', players: players('BB') },
  ],
});
const ball = (runs: number, extra?: object): MatchEvent => ({ type: 'ball', runs, ...(runs === 4 || runs === 6 ? { boundary: true } : {}), ...extra });

describe('matchup (item 37)', () => {
  // AA innings: AA1 faces BB1 — 4, 6, bowled. AA3 comes in: 2, wide, 1, 0 off
  // BB1 (over ends), then a 6 off BB2 in the next over.
  const ev: MatchEvent[] = [
    { type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' },
    ball(4),
    ball(6),
    { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: 'AA1' } },
    { type: 'batter', player: 'AA3', onStrike: true },
    ball(2),
    { type: 'ball', runs: 0, extra: 'wide' },
    ball(1),
    ball(0),
    { type: 'bowler', player: 'BB2' },
    ball(6),
  ];
  const st = replay(mk(5), ev);

  it('counts balls, runs and bowler-credited dismissals', () => {
    expect(matchup('AA 1', 'BB 1', [st])).toEqual({ balls: 3, runs: 10, outs: 1 });
    expect(matchupLine(matchup('AA 1', 'BB 1', [st])!)).toBe('3 balls · 10 runs · 1 baar out');
  });

  it('a wide is not a ball faced', () => {
    // AA3 faced 2, 1 (the single crossed him over), and the wide in between
    // does not count as a ball faced.
    expect(matchup('AA 3', 'BB 1', [st])).toEqual({ balls: 2, runs: 3, outs: 0 });
  });

  it('a pair that never met returns null, not zeros', () => {
    expect(matchup('AA 1', 'BB 2', [st])).toBeNull();
    expect(matchup('AA 4', 'BB 1', [st])).toBeNull();
  });

  it('the in-match version agrees, by id', () => {
    expect(matchupInMatch(st, 'AA1', 'BB1')).toEqual({ balls: 3, runs: 10, outs: 1 });
    expect(matchupInMatch(st, 'AA3', 'BB2')).toEqual({ balls: 1, runs: 6, outs: 0 });
  });

  it('a run out is not the bowler’s wicket', () => {
    const ev2: MatchEvent[] = [
      { type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' },
      ball(0),
      // AA2 is run out at the other end off a ball AA1 faced: the mark's
      // batter is AA1, the dismissal is a run out — not BB1's wicket.
      { type: 'ball', runs: 0, wicket: { kind: 'runout', out: 'AA2' } },
      { type: 'batter', player: 'AA3', onStrike: false },
      ball(2),
    ];
    const st2 = replay(mk(5), ev2);
    expect(matchup('AA 1', 'BB 1', [st2])).toEqual({ balls: 3, runs: 2, outs: 0 });
  });
});

describe('thriller (item 43)', () => {
  const over = (runs: number[], bowlerAfter?: string): MatchEvent[] => [
    ...runs.map((r) => ball(r)),
    ...(bowlerAfter ? [{ type: 'bowler', player: bowlerAfter } as MatchEvent] : []),
  ];
  // First innings: 90 off 30 balls (5 overs).
  const inn1: MatchEvent[] = [
    { type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' },
    ...over([4, 4, 4, 4, 4, 4], 'BB2'),
    ...over([2, 2, 2, 2, 2, 2], 'BB1'),
    ...over([6, 6, 6, 6, 6, 6], 'BB2'),
    ...over([0, 0, 0, 0, 0, 0], 'BB1'),
    ...over([4, 2, 4, 2, 4, 2]),
  ];
  const chaseTo = (oversRuns: number[][]) => {
    const ev: MatchEvent[] = [
      ...inn1,
      { type: 'openers', striker: 'BB1', nonStriker: 'BB2', bowler: 'AA1' },
      ...oversRuns.flatMap((runs, i) => over(runs, i < oversRuns.length - 1 ? (i % 2 === 0 ? 'AA2' : 'AA1') : undefined)),
    ];
    return replay(mk(5), ev);
  };

  it('fires in the last two overs with a steep ask: 19 off 12', () => {
    const st = chaseTo([
      [6, 6, 6, 6, 6, 6],
      [4, 4, 4, 4, 4, 4],
      [2, 2, 2, 2, 2, 2],
    ]);
    // 72 scored, target 91: need 19 off 12, RRR 9.5.
    expect(isThriller(st)).toBe(true);
    expect(rotatingFacts(st).some((f) => f.key === 'thriller' && f.urgent)).toBe(true);
    expect(scoreModel(st, 'classic', ['#D62828', '#118AB2']).thriller).toBe(true);
    // The TV bug's orange line keeps its pinned chase format even in a
    // thriller — the state shows in the frame and the fact, not this line.
    expect(bugStripFor(st, stripFor(st))).toBe('TARGET: 91 | NEED 19 OFF 12 BALLS (RRR 9.50)');
  });

  it('does not fire when the ask is gentle: 7 off 12', () => {
    const st = chaseTo([
      [6, 6, 6, 6, 6, 6],
      [6, 6, 6, 6, 6, 6],
      [2, 2, 2, 2, 2, 2],
    ]);
    // 84 scored: need 7 off 12, RRR 3.5.
    expect(isThriller(st)).toBe(false);
  });

  it('does not fire with more than two overs left, however steep', () => {
    const st = chaseTo([[6, 6, 6, 6, 6, 6]]);
    // 36 scored after one over: need 55 off 24.
    expect(isThriller(st)).toBe(false);
  });

  it('never fires in the first innings or after the result', () => {
    const first = replay(mk(5), inn1.slice(0, 20));
    expect(isThriller(first)).toBe(false);
    const won = chaseTo([
      [6, 6, 6, 6, 6, 6],
      [4, 4, 4, 4, 4, 4],
      [2, 2, 2, 2, 2, 2],
      [6, 6, 6, 2],
    ]);
    expect(won.result?.kind).toBe('won');
    expect(isThriller(won)).toBe(false);
  });
});
