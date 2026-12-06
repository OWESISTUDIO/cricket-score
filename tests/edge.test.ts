import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string, n = 11) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: n }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});
const mk = (over: Partial<MatchSetup> = {}): MatchSetup => ({ id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES, ...over });
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };

function play(s: MatchSetup, events: MatchEvent[]) {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(s, done), e);
    if (p) throw new Error(`${p} @${String(done.length)} ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(s, done);
}

describe('hard cases a scorer meets', () => {
  it('run out off a no-ball: runs count, it is not the bowler\'s wicket, the ball does not count', () => {
    const st = play(mk(), [open, ball(1, { extra: 'noball', wicket: { kind: 'runout', out: 'A2' } })]);
    const inn = st.current;
    expect(inn.runs).toBe(2);
    expect(inn.wickets).toBe(1);
    expect(inn.legalBalls).toBe(0);
    expect(inn.bowlers[0]?.wickets).toBe(0);
    expect(inn.freeHit).toBe(true);
  });

  it('stumping off a no-ball and a catch on a free hit are refused', () => {
    const s = mk();
    const before = play(s, [open]);
    expect(problemWith(before, ball(0, { extra: 'noball', wicket: { kind: 'stumped', out: 'A1' } }))).not.toBeNull();
    const fh = play(s, [open, ball(0, { extra: 'noball' })]);
    expect(problemWith(fh, ball(0, { wicket: { kind: 'caught', out: 'A1' } }))).not.toBeNull();
    expect(problemWith(fh, ball(1, { wicket: { kind: 'runout', out: 'A2' } }))).toBeNull();
  });

  it('a six on the last ball wins the chase with every run counted', () => {
    const s = mk({ overs: 1 });
    const first = [open, ball(4, { boundary: true }), ball(0), ball(0), ball(0), ball(0), ball(0)];
    const st = play(s, [...first, { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' }, ball(0), ball(0), ball(0), ball(0), ball(0), ball(6, { boundary: true })]);
    expect(st.result).toEqual({ kind: 'won', winner: 1, by: 'wickets', margin: 10 });
    expect(st.innings[1]?.runs).toBe(6);
  });

  it('a seven-a-side team is all out at six wickets', () => {
    const s = mk({ teams: [team('A', 7), team('B', 7)] });
    const ev: MatchEvent[] = [open];
    for (let k = 3; k <= 7; k++) ev.push(ball(0, { wicket: { kind: 'bowled', out: ev.length === 1 ? 'A1' : `A${String(k - 1)}` } }), { type: 'batter', player: `A${String(k)}`, onStrike: true });
    ev.push(ball(0, { wicket: { kind: 'bowled', out: 'A7' } }));
    const st = play(s, ev);
    expect(st.innings[0]?.wickets).toBe(6);
    expect(st.innings[0]?.closed).toBe(true);
  });

  it('retired out is a wicket but not a ball: the over and the free hit carry on', () => {
    const s = mk();
    const st = play(s, [open, ball(0, { extra: 'noball' }), ball(0, { wicket: { kind: 'retired', out: 'A2' } })]);
    const inn = st.current;
    expect(inn.wickets).toBe(1);
    expect(inn.legalBalls).toBe(0);
    expect(inn.freeHit).toBe(true);
    expect(inn.batters.find((b) => b.player === 'A1')?.balls).toBe(1);
    expect(inn.bowlers[0]?.balls).toBe(0);
    expect(inn.needs).toBe('batter');
    expect(problemWith(st, ball(0))).not.toBeNull();
    expect(problemWith(play(s, [open]), ball(2, { wicket: { kind: 'retired', out: 'A1' } }))).not.toBeNull();
  });

  it('undo of a retirement gives back exactly the state before it', () => {
    const s = mk();
    const ev = [open, ball(1)];
    const st = play(s, [...ev, ball(0, { wicket: { kind: 'retired', out: 'A1' } })]);
    expect(st.current.wickets).toBe(1);
    expect(replay(s, ev)).toEqual(play(s, ev));
  });
});

describe('scoring edge cases', () => {
  it('records 8+ runs on a ball (overthrows), and still refuses more than 100', () => {
    const s = mk();
    const st = play(s, [open, ball(8)]);
    expect(st.current.runs).toBe(8);
    expect(st.current.legalBalls).toBe(1);
    expect(problemWith(replay(s, [open]), ball(100))).toBeNull();
    expect(problemWith(replay(s, [open]), ball(101))).toMatch(/0 to 100/);
  });

  it('refuses a wide flagged as a boundary', () => {
    const s = mk();
    expect(problemWith(replay(s, [open]), ball(4, { extra: 'wide', boundary: true }))).toMatch(/wide.*boundary/i);
    expect(problemWith(replay(s, [open]), ball(4, { extra: 'wide' }))).toBeNull();
  });

  it('does not let a new batter overwrite the striker when the non-striker is already in', () => {
    const s = mk();
    const st = play(s, [open, ball(0, { wicket: { kind: 'bowled', out: 'A1' } })]);
    expect(st.current.striker).toBeNull();
    expect(st.current.nonStriker).toBe('A2');
    expect(problemWith(st, { type: 'batter', player: 'A3', onStrike: false })).toMatch(/non-striker/);
    expect(problemWith(st, { type: 'batter', player: 'A3', onStrike: true })).toBeNull();
  });

  it('refuses a bowler change in the middle of an over', () => {
    const s = mk();
    const mid = play(s, [open, ball(1)]);
    expect(problemWith(mid, { type: 'bowler', player: 'B2' })).toMatch(/start of an over/);
    const over = play(s, [open, ...Array.from({ length: 6 }, () => ball(0))]);
    expect(over.current.needs).toBe('bowler');
    expect(problemWith(over, { type: 'bowler', player: 'B2' })).toBeNull();
    expect(problemWith(over, { type: 'bowler', player: 'B1' })).toMatch(/two overs in a row/);
  });

  it('a retired batter may return, but a dismissed batter may not', () => {
    const s = mk();
    // Retired striker returns and scores; the retirement still counts as a wicket.
    const st = play(s, [open, ball(0, { wicket: { kind: 'retired', out: 'A1' } }), { type: 'batter', player: 'A1', onStrike: true }, ball(2)]);
    expect(st.current.striker).toBe('A1');
    expect(st.current.wickets).toBe(1);
    expect(st.current.batters.find((b) => b.player === 'A1')).toMatchObject({ runs: 2, out: undefined });
    // And if they get out again, that is a second wicket.
    const outAgain = play(s, [
      open,
      ball(0, { wicket: { kind: 'retired', out: 'A1' } }),
      { type: 'batter', player: 'A1', onStrike: true },
      ball(0, { wicket: { kind: 'bowled', out: 'A1' } }),
    ]);
    expect(outAgain.current.wickets).toBe(2);
    // A retired non-striker may return at the non-striker's end.
    const st2 = play(s, [open, ball(1), ball(0, { wicket: { kind: 'retired', out: 'A1' } })]);
    expect(problemWith(st2, { type: 'batter', player: 'A1', onStrike: false })).toBeNull();
    // A genuinely dismissed batter may not return.
    const out = play(s, [open, ball(0, { wicket: { kind: 'bowled', out: 'A1' } })]);
    expect(problemWith(out, { type: 'batter', player: 'A1', onStrike: true })).toMatch(/already batted/);
  });

  it('last-man-stands chase margin is the wickets remaining', () => {
    const s = mk({ teams: [team('A', 3), team('B', 3)], overs: 1, rules: { ...DEFAULT_RULES, lastManStands: true } });
    const st = play(s, [
      open,
      ball(4, { boundary: true }), ball(0), ball(0), ball(0), ball(0), ball(0),
      { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' },
      ball(0, { wicket: { kind: 'bowled', out: 'B1' } }),
      { type: 'batter', player: 'B3', onStrike: true },
      ball(6, { boundary: true }),
    ]);
    // Three players, one wicket lost: 3 − 1 players, one of them the anchor — 1 wicket in hand.
    expect(st.result).toEqual({ kind: 'won', winner: 1, by: 'wickets', margin: 1 });
  });

  it('a retirement adds no mark to the over', () => {
    const s = mk();
    const st = play(s, [open, ball(1), ball(0, { wicket: { kind: 'retired', out: 'A2' } })]);
    expect(st.current.thisOver).toHaveLength(1);
    expect(st.current.thisOver[0]?.label).toBe('1');
    expect(st.current.legalBalls).toBe(1);
  });
});

describe('commentary on a retirement', () => {
  it('does not credit the bowler', async () => {
    const { commentary } = await import('../src/engine/commentary');
    const st = play(mk(), [open, ball(1), ball(0, { wicket: { kind: 'retired', out: 'A2' } })]);
    const [latest] = commentary(st, 1);
    expect(latest?.text).toBe('A 2 retires.');
  });
});

describe('team lists', () => {
  it('fills a short list up to the players per side, so all out comes at the right wicket', async () => {
    const { rosterNames } = await import('../src/engine/roster');
    expect(rosterNames(['Ali', ' ', 'Usman'], 4)).toEqual(['Ali', 'Usman', 'Player 3', 'Player 4']);
    expect(rosterNames([], 2)).toEqual(['Player 1', 'Player 2']);
    expect(rosterNames(['A', 'B', 'C'], 2)).toEqual(['A', 'B', 'C']);
  });
});

describe('changing a side mid-match', () => {
  it('refuses a new player for a side that was all out, but allows renames and safe additions', async () => {
    const { rosterChangeProblem } = await import('../src/engine/roster');
    const s = mk({ teams: [team('A', 3), team('B', 3)], overs: 5 });
    const ev: MatchEvent[] = [open, ball(0, { wicket: { kind: 'bowled', out: 'A1' } }), { type: 'batter', player: 'A3', onStrike: true }, ball(0, { wicket: { kind: 'bowled', out: 'A3' } })];
    const st = play(s, ev);
    expect(st.innings[0]?.closed).toBe(true);
    const grown = [...s.teams[0].players, { id: 'A4', name: 'A 4' }];
    expect(rosterChangeProblem(s, ev, 0, grown)).not.toBeNull();
    const renamed = s.teams[0].players.map((p) => ({ ...p, name: `${p.name}!` }));
    expect(rosterChangeProblem(s, ev, 0, renamed)).toBeNull();
    // The fielding side growing changes nothing that has happened.
    expect(rosterChangeProblem(s, ev, 1, [...s.teams[1].players, { id: 'B4', name: 'B 4' }])).toBeNull();
  });
});

describe('WhatsApp summary', () => {
  it('during a chase says what is needed, and lists a few big moments when given the events', async () => {
    const { summaryText } = await import('../src/engine/summary');
    const s = mk({ overs: 1 });
    const six: MatchEvent = { type: 'ball', runs: 6, boundary: true };
    const ev: MatchEvent[] = [open, six, ball(0), ball(0), ball(0), ball(0), ball(0), { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' }, ball(1)];
    const st = play(s, ev);
    const text = summaryText(st, undefined, ev);
    expect(text).toContain('Team B need 6 off 5 balls');
    expect(text).toContain('⭐ Key moments');
    expect(text).toContain('for six');
  });
});

describe('toss', () => {
  it('decides who bats first and is told in the summary; old matches have no toss line', async () => {
    const { battingFirstAfter, summaryText, tossText } = await import('../src/engine/summary');
    expect(battingFirstAfter({ winner: 0, chose: 'bat' })).toBe(0);
    expect(battingFirstAfter({ winner: 0, chose: 'bowl' })).toBe(1);
    expect(battingFirstAfter({ winner: 1, chose: 'bowl' })).toBe(0);
    const s = { ...mk({ overs: 1 }), toss: { winner: 0 as const, chose: 'bowl' as const } };
    expect(tossText(s)).toBe('Team A won the toss and chose to bowl');
    expect(summaryText(play(s, [open]))).toContain('🪙 Team A won the toss and chose to bowl');
    expect(tossText(mk({ overs: 1 }))).toBeNull();
    expect(summaryText(play(mk({ overs: 1 }), [open]))).not.toContain('toss');
  });
});
