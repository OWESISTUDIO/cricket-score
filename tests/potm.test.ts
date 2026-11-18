import { describe, expect, it } from 'vitest';
import { playerOfTheMatch } from '../src/engine/potm';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });

/** Scores a whole match; asks for bowlers and new batters the way the screen would. */
function finish(first: MatchEvent[], second: MatchEvent[]) {
  const done: MatchEvent[] = [];
  const bowl = { A: 0, B: 0 };
  const push = (e: MatchEvent) => {
    let st = replay(setup, done);
    while (st.current.needs) {
      const batting = st.current.batting === 0 ? 'A' : 'B';
      const fielding = batting === 'A' ? 'B' : 'A';
      if (st.current.needs === 'openers') done.push({ type: 'openers', striker: `${batting}1`, nonStriker: `${batting}2`, bowler: `${fielding}1` });
      else if (st.current.needs === 'bowler') {
        bowl[fielding] = (bowl[fielding] % 5) + 1;
        done.push({ type: 'bowler', player: `${fielding}${String(bowl[fielding] + 1)}` });
      } else {
        const next = st.current.order.length + 1;
        done.push({ type: 'batter', player: `${batting}${String(next)}`, onStrike: true });
      }
      st = replay(setup, done);
    }
    const p = problemWith(st, e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  };
  for (const e of [...first, ...second]) push(e);
  return replay(setup, done);
}

const dots = (n: number) => Array.from({ length: n }, () => ball(0));
const W = (out: string) => ball(0, { wicket: { kind: 'bowled', out } });

describe('player of the match', () => {
  it('is empty until the match is over', () => {
    expect(playerOfTheMatch(replay(setup, []))).toEqual([]);
  });

  it('a big fast innings for the winners wins it', () => {
    const six = ball(6, { boundary: true });
    const st = finish([six, six, six, six, six, ball(0), ...dots(6)], dots(12));
    const [best] = playerOfTheMatch(st);
    expect(best).toMatchObject({ player: 'A1', reason: '30* (6)' });
  });

  it('a bowler who takes wickets cheaply beats a slow scorer', () => {
    const st = finish(
      [ball(1), ...dots(11)],
      [W('B1'), W('B3'), W('B4'), ...dots(9)],
    );
    expect(st.result).toMatchObject({ kind: 'won', winner: 0 });
    const [best] = playerOfTheMatch(st);
    // A1 opened the bowling in the second innings: three wickets for none.
    expect(best?.player).toBe('A1');
    expect(best?.reason).toMatch(/aur 3\/0$/);
  });

  it('gives the same answer every time', () => {
    const st = finish(dots(12), dots(12));
    expect(st.result?.kind).toBe('tie');
    expect(playerOfTheMatch(st)).toEqual(playerOfTheMatch(st));
  });
});
