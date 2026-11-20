import { describe, expect, it } from 'vitest';
import { feed } from '../src/engine/feed';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p}${String(i + 1)}` })),
});
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 2, battingFirst: 0, rules: DEFAULT_RULES };
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
const six = ball(6, { boundary: true });
function valid(events: MatchEvent[]) {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(setup, done), e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return done;
}

describe('commentary feed', () => {
  // A1 hits nine sixes across two overs: a fifty, a 50 partnership, an innings break.
  const first = valid([
    { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
    six, six, six, six, six, ball(1),
    { type: 'bowler', player: 'B2' },
    // A1 (31) keeps the strike after the over change: 37, 43, 49, 55 — fifty on the fourth six.
    six, six, six, six, ball(1), ball(0),
  ]);

  it('every ball is there, newest first, with over number and score', () => {
    const f = feed(setup, first, 'ur');
    const balls = f.filter((x) => x.kind === 'ball');
    expect(balls).toHaveLength(12);
    expect(balls[0]).toMatchObject({ over: '1.6', score: '56-0' });
    expect(balls[balls.length - 1]).toMatchObject({ over: '0.1', score: '6-0' });
  });

  it('summarises each over, marks the fifty and the partnership, and the innings break', () => {
    const f = feed(setup, first, 'ur');
    const overs = f.filter((x) => x.kind === 'over');
    expect(overs.map((o) => (o.kind === 'over' ? [o.over, o.runs, o.score] : null))).toEqual([
      [2, 25, '56-0'],
      [1, 31, '31-0'],
    ]);
    const titles = f.filter((x) => x.kind === 'moment').map((x) => (x.kind === 'moment' ? x.title : ''));
    expect(titles).toContain('FIFTY!');
    expect(titles).toContain('50 KI PARTNERSHIP');
    expect(titles).toContain('INNINGS KHATAM');
  });

  it('in a close chase the ball says what is needed; the result closes the feed; English works', () => {
    const chase = valid([
      ...first,
      { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' },
      // Target 57: B make 36 in the first over, then 6, 6 and four dots — A win by 8.
      six, six, six, six, six, six,
      { type: 'bowler', player: 'A2' },
      six, six, ball(0), ball(0), ball(0), ball(0),
    ]);
    const ur = feed(setup, chase, 'ur');
    expect(ur[0]).toMatchObject({ kind: 'moment', title: 'NATIJA' });
    const notes = ur.filter((x) => x.kind === 'ball' && x.note).map((x) => (x.kind === 'ball' ? x.note : ''));
    expect(notes.some((n) => /balls par \d+ chahiye/.test(n ?? ''))).toBe(true);
    const en = feed(setup, chase, 'en');
    expect(en[0]).toMatchObject({ kind: 'moment', title: 'RESULT' });
    expect(en.some((x) => x.kind === 'ball' && /^SIX!|huge|SIX!/.test(x.text))).toBe(true);
  });
});
