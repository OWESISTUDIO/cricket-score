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

describe('commentary on a retirement', () => {
  it('does not credit the bowler', async () => {
    const { commentary } = await import('../src/engine/commentary');
    const st = play(mk(), [open, ball(1), ball(0, { wicket: { kind: 'retired', out: 'A2' } })]);
    const [latest] = commentary(st, 1);
    expect(latest?.text).toBe('A 2 retire ho kar wapas ja rahe hain.');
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
    expect(text).toContain('Team B ko 5 balls par 6 run chahiye');
    expect(text).toContain('⭐ Khaas lamhe');
    expect(text).toContain('chhakka');
  });
});

describe('toss', () => {
  it('decides who bats first and is told in the summary; old matches have no toss line', async () => {
    const { battingFirstAfter, summaryText, tossText } = await import('../src/engine/summary');
    expect(battingFirstAfter({ winner: 0, chose: 'bat' })).toBe(0);
    expect(battingFirstAfter({ winner: 0, chose: 'bowl' })).toBe(1);
    expect(battingFirstAfter({ winner: 1, chose: 'bowl' })).toBe(0);
    const s = { ...mk({ overs: 1 }), toss: { winner: 0 as const, chose: 'bowl' as const } };
    expect(tossText(s)).toBe('Team A ne toss jeet kar bowling chuni');
    expect(summaryText(play(s, [open]))).toContain('🪙 Team A ne toss jeet kar bowling chuni');
    expect(tossText(mk({ overs: 1 }))).toBeNull();
    expect(summaryText(play(mk({ overs: 1 }), [open]))).not.toContain('toss');
  });
});
