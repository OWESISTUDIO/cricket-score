import { describe, expect, it } from 'vitest';
import { celebrationFor, deliveries, lastBall, scoreModel } from '../src/design/scoreModel';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 1, battingFirst: 0, rules: DEFAULT_RULES };
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
function play(events: MatchEvent[]) {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(setup, done), e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(setup, done);
}
const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };
const P = { six: '#7c3aed', four: '#2563a8', wicket: '#c2412d' } as never;

describe('score bar on the stream', () => {
  it('shows batters, bowler figures and this over', () => {
    const st = play([open, ball(4, { boundary: true }), ball(1), ball(0, { extra: 'wide' })]);
    const m = scoreModel(st, 'classic', ['#1e7a4c', '#2563a8']);
    expect(m.score).toBe('6-0');
    expect(m.overs).toBe('0.2 / 1');
    expect(m.batters).toEqual([
      { name: 'A 2', runs: 0, balls: 0, onStrike: true },
      { name: 'A 1', runs: 5, balls: 2, onStrike: false },
    ]);
    expect(m.bowler?.figures).toBe('0-6 (0.2)');
    expect(m.chips.map((c) => c.label)).toEqual(['4', '1', 'Wd']);
  });

  it('celebrates the six that ends the first innings, though the second has begun', () => {
    const st = play([open, ball(0), ball(0), ball(0), ball(0), ball(0), ball(6, { boundary: true })]);
    expect(st.innings).toHaveLength(2);
    const before = play([open, ball(0), ball(0), ball(0), ball(0), ball(0)]);
    expect(deliveries(st)).toBe(deliveries(before) + 1);
    expect(celebrationFor(lastBall(st), P)?.label).toBe('SIX!');
    expect(scoreModel(st, 'classic', ['#1e7a4c', '#2563a8']).banner).toBe('7 run chahiye · 6 balls');
  });

  it('a retirement is shown in the over but not celebrated', () => {
    const st = play([open, ball(1), ball(0, { wicket: { kind: 'retired', out: 'A1' } })]);
    expect(lastBall(st)?.label).toBe('Ret');
    expect(celebrationFor(lastBall(st), P)).toBeNull();
  });
});
