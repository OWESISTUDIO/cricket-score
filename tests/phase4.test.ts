import { describe, expect, it, vi } from 'vitest';
import { batsmanForm, formLine, headToHead, teamRecord } from '../src/engine/history';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });

function play(s: MatchSetup, events: MatchEvent[]): MatchState {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(s, done), e);
    if (p) throw new Error(`${p} @${String(done.length)} ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(s, done);
}

/** One innings from a ball list ('W' = the striker is bowled). */
function innings(bat: string, bowl: string, balls: (number | 'W')[]): MatchEvent[] {
  const ev: MatchEvent[] = [{ type: 'openers', striker: `${bat}1`, nonStriker: `${bat}2`, bowler: `${bowl}1` }];
  let striker = 1;
  let nonStriker = 2;
  let nextIn = 3;
  balls.forEach((b, i) => {
    if (i > 0 && i % 6 === 0) ev.push({ type: 'bowler', player: `${bowl}${i / 6 + 1}` });
    if (b === 'W') {
      ev.push(ball(0, { wicket: { kind: 'bowled', out: `${bat}${String(striker)}` } }));
      // A wicket on the innings' last ball needs no new batter — the innings is over.
      if (nextIn <= 11 && i < balls.length - 1) {
        ev.push({ type: 'batter', player: `${bat}${String(nextIn)}`, onStrike: true });
        striker = nextIn;
        nextIn += 1;
      }
    } else {
      ev.push(ball(b, b === 4 || b === 6 ? { boundary: true } : {}));
      if (b % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
    }
    if ((i + 1) % 6 === 0) [striker, nonStriker] = [nonStriker, striker];
  });
  return ev;
}

const mk = (id: string, first: 'A' | 'B' = 'A'): MatchSetup => ({
  id, title: 'T', teams: first === 'A' ? [team('A'), team('B')] : [team('B'), team('A')], overs: 1, battingFirst: 0, rules: DEFAULT_RULES,
});

// A beats B (A 10, B 5 with a wicket); B beats A in the return (B 12, A 6, setup order swapped); a 6-6 tie; one live meeting.
const g1 = play(mk('g1'), [...innings('A', 'B', [6, 4, 0, 0, 0, 0]), ...innings('B', 'A', ['W', 1, 1, 1, 1, 1])]);
const g2 = play(mk('g2', 'B'), [...innings('B', 'A', [6, 6, 0, 0, 0, 0]), ...innings('A', 'B', [6, 0, 0, 0, 0, 0])]);
const g3 = play(mk('g3'), [...innings('A', 'B', [6, 0, 0, 0, 0, 0]), ...innings('B', 'A', [6, 0, 0, 0, 0, 0])]);
const g4: MatchState = { ...g1, result: { kind: 'abandoned' } };
const g5 = play(mk('g5'), innings('A', 'B', [4, 4]));
const all = [g1, g2, g3, g4, g5];

describe('head-to-head (item 27)', () => {
  it('counts wins for both sides, ties as ties, and no-results separately — never as ties', () => {
    const h = headToHead('Team A', 'Team B', all);
    expect(h).toEqual({ played: 4, wins: [1, 1], tied: 1, noResult: 1 });
  });

  it('is symmetric in the wins when the names swap', () => {
    const h = headToHead('Team B', 'Team A', all);
    expect(h?.wins).toEqual([1, 1]);
    expect(h?.played).toBe(4);
  });

  it('a live meeting does not count, and teams that never met get null (nothing shown)', () => {
    expect(headToHead('Team A', 'Team B', [g5])).toBeNull();
    expect(headToHead('Team A', 'Team C', all)).toBeNull();
  });
});

describe('team record (item 35)', () => {
  it('won / lost / tied / no-result add up, with the team’s own top players', () => {
    const r = teamRecord('Team A', all);
    expect(r.played).toBe(4);
    expect(r.won).toBe(1);
    expect(r.lost).toBe(1);
    expect(r.tied).toBe(1);
    expect(r.noResult).toBe(1);
    // A 1 scored 10 + 6 + 6 (+10 in the abandoned replay of g1's card) for Team A.
    expect(r.topScorer?.name).toBe('A 1');
    expect(r.topScorer?.runs).toBe(32);
    // A 1 also took the only wicket for A (in g1, and again in its abandoned twin).
    expect(r.topBowler?.name).toBe('A 1');
    expect(r.topBowler?.wickets).toBe(2);
  });

  it('a team with no finished matches has an empty record and no tops', () => {
    const r = teamRecord('Team A', [g5]);
    expect(r).toEqual({ played: 0, won: 0, lost: 0, tied: 0, noResult: 0 });
  });
});

describe('batsman form (item 28)', () => {
  // Six one-over matches; A 1 faces every ball (even runs only, so he keeps strike).
  const scores: { balls: (number | 'W')[] }[] = [
    { balls: [4, 4, 4, 0, 0, 'W'] }, // 12 out
    { balls: [4, 4, 0, 0, 0, 0] }, // 8*
    { balls: [4, 4, 4, 4, 0, 'W'] }, // 16 out
    { balls: [4, 0, 0, 0, 0, 0] }, // 4*
    { balls: [4, 4, 4, 4, 4, 'W'] }, // 20 out
    { balls: [2, 4, 0, 0, 0, 0] }, // 6*
  ];
  const states = scores.map((s, i) => play(mk(`f${String(i)}`), innings('A', 'B', s.balls)));

  it('returns the last five innings, oldest first, with not-out marks', () => {
    const form = batsmanForm('A 1', 'Team A', states);
    expect(form.map((f) => f.runs)).toEqual([8, 16, 4, 20, 6]);
    expect(form.map((f) => f.out)).toEqual([false, true, false, true, false]);
    expect(formLine(form)).toBe('8*, 16, 4*, 20, 6*');
  });

  it('a player who never came in has no form (nothing is shown, not zeros)', () => {
    expect(batsmanForm('A 5', 'Team A', states)).toEqual([]);
    expect(batsmanForm('A 1', 'Team B', states)).toEqual([]);
  });
});
