import { describe, expect, it } from 'vitest';
import { rotatingFacts, scoreModel } from '../src/design/scoreModel';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});
const setup: MatchSetup = { id: 'm', title: 'Big Final', teams: [team('A'), team('B')], overs: 20, battingFirst: 0, rules: DEFAULT_RULES };
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };
const six = ball(6, { boundary: true });

function play(events: MatchEvent[], s: MatchSetup = setup): MatchState {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(s, done), e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(s, done);
}

/** n singles, changing the bowler at each over's end (cycling B2, B3, … so nobody bowls two in a row). */
function singles(n: number): MatchEvent[] {
  const ev: MatchEvent[] = [open];
  let bowler = 2;
  for (let i = 0; i < n; i++) {
    if (i > 0 && i % 6 === 0) ev.push({ type: 'bowler', player: `B${String(bowler++)}` });
    ev.push(ball(1));
  }
  return ev;
}

const keys = (st: MatchState, venue?: string | null) => rotatingFacts(st, venue).map((f) => f.key);
const fact = (st: MatchState, key: string, venue?: string | null) => rotatingFacts(st, venue).find((f) => f.key === key);

describe('rotating broadcast facts', () => {
  it('leads with the toss while the first innings is young, then drops it', () => {
    const withToss: MatchSetup = { ...setup, toss: { winner: 0, chose: 'bat' } };
    const young = play([open, ball(1)], withToss);
    expect(rotatingFacts(young)[0]).toMatchObject({ key: 'toss', text: 'TOSS TEAM A CHOSE TO BAT' });
    // 25 balls in (past four overs) the toss is history.
    const older = play(singles(25), withToss);
    expect(keys(older)).not.toContain('toss');
    // No toss recorded, no toss fact.
    expect(keys(play([open, ball(1)]))).not.toContain('toss');
  });

  it('carries the rates and the partnership once balls are bowled', () => {
    const st = play(singles(18)); // 18 off 18 balls: CRR 6.00, partnership 18 (18)
    expect(fact(st, 'crr')?.text).toBe('CRR 6.00');
    expect(fact(st, 'pship')?.text).toBe("P'SHIP 18 (18)");
    expect(keys(st).indexOf('crr')).toBeLessThan(keys(st).indexOf('pship'));
  });

  it('projects the score from the current rate once three overs are in', () => {
    const st = play(singles(18)); // 18 off 18, 102 balls left at 1.00/ball -> 120
    expect(fact(st, 'proj')?.text).toBe('PROJ 120');
    const early = play(singles(12));
    expect(fact(early, 'proj')).toBeUndefined();
  });

  it('counts this over and the last twelve balls', () => {
    // 12 balls: 6,4,1,1,1,1 (over 1) then 1,1,1,1,1,1 — 20 runs in the dozen.
    const st = play([open, six, ball(4, { boundary: true }), ball(1), ball(1), ball(1), ball(1), { type: 'bowler', player: 'B2' }, ball(1), ball(1), ball(1), ball(1), ball(1), ball(1)]);
    expect(fact(st, 'last12')?.text).toBe('LAST 12 20');
    expect(fact(st, 'over')?.text).toBe('THIS OVER 6');
    // Fewer than a dozen balls: no last-12 fact.
    expect(fact(play([open, six]), 'last12')).toBeUndefined();
  });

  it('counts boundaries and names the top scorer', () => {
    const st = play([open, six, ball(4, { boundary: true }), ball(1), ball(1), ball(1), ball(1)]);
    expect(fact(st, 'bounds')?.text).toBe('BOUNDARIES 4s 1 · 6s 1');
    // A1: 6 + 4 + 1, then after A2's two singles swap him back, one more single: 12 off 4.
    expect(fact(st, 'top')?.text).toBe('TOP SCORER A 1 12 (4)');
  });

  it('a wicket in the last over is urgent; an older one is not', () => {
    const just = play([open, ball(4, { boundary: true }), ball(0, { wicket: { kind: 'bowled', out: 'A1' } }), { type: 'batter', player: 'A3', onStrike: true }, ball(1)]);
    expect(fact(just, 'wkt')).toMatchObject({ text: 'LAST WKT A 1 4 (2)', urgent: true });
    // Seven more legal balls: the wicket is more than an over old.
    const later = play([
      open,
      ball(4, { boundary: true }),
      ball(0, { wicket: { kind: 'bowled', out: 'A1' } }),
      { type: 'batter', player: 'A3', onStrike: true },
      ball(1),
      ball(1),
      ball(1),
      ball(1),
      { type: 'bowler', player: 'B2' },
      ball(1),
      ball(1),
      ball(1),
    ]);
    expect(fact(later, 'wkt')?.urgent).toBe(false);
  });

  it('watches a milestone: fifty first, then the hundred takes over', () => {
    // A1 makes 38: six sixes (36), A2 takes a single to swap back, A1 a two.
    const fifty = play([open, six, six, six, six, six, six, { type: 'bowler', player: 'B2' }, ball(1), ball(2)]);
    expect(fact(fifty, 'mile')?.text).toBe('MILESTONE A 1 12 FROM FIFTY');

    // Drive A1 to 84 with sixes whenever he faces, singles from A2 to hand strike back.
    const done: MatchEvent[] = [open];
    let bowler = 2;
    for (let guard = 0; guard < 300; guard++) {
      const st = replay(setup, done);
      const card = st.current.batters.find((b) => b.player === 'A1');
      if (card && card.runs >= 84) break;
      if (st.current.needs === 'bowler') {
        done.push({ type: 'bowler', player: `B${String(bowler++)}` });
        continue;
      }
      done.push(st.current.striker === 'A1' ? six : ball(1));
    }
    const st = replay(setup, done);
    expect(fact(st, 'mile')?.text).toBe('MILESTONE A 1 16 FROM HUNDRED');
  });

  it('a free hit jumps the queue', () => {
    const st = play([open, ball(0, { extra: 'noball' })]);
    expect(fact(st, 'freehit')).toMatchObject({ text: 'FREE HIT', urgent: true });
  });

  it('in a chase the required rate comes before the equation', () => {
    const st = play(
      [
        open,
        six,
        six,
        six,
        six,
        six,
        six, // 36 off the only over: target 37
        { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' },
        ball(4, { boundary: true }),
      ],
      { ...setup, overs: 1 },
    );
    expect(fact(st, 'need')?.text).toBe('NEED 33 OFF 5');
    expect(fact(st, 'rrr')?.text).toBe('RRR 39.60');
    expect(keys(st).indexOf('rrr')).toBeLessThan(keys(st).indexOf('need'));
    // No toss fact in the second innings, however young it is.
    expect(keys(st)).not.toContain('toss');
  });

  it('closes with the venue and the match title; neither is invented', () => {
    const st = play([open, ball(1)]);
    const withVenue = rotatingFacts(st, 'National Cricket Ground');
    expect(withVenue.at(-2)).toMatchObject({ key: 'venue', text: 'VENUE NATIONAL CRICKET GROUND' });
    expect(withVenue.at(-1)).toMatchObject({ key: 'match', text: 'MATCH BIG FINAL' });
    expect(fact(st, 'venue')).toBeUndefined();
  });

  it('says nothing once the match has a result, and the model carries facts and the bowler id', () => {
    const done = play(
      [open, six, ball(0), ball(0), ball(0), ball(0), ball(0), { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' }, ball(1), six],
      { ...setup, overs: 1 },
    );
    expect(done.result).not.toBeNull();
    expect(rotatingFacts(done)).toEqual([]);
    const live = play([open, ball(1)]);
    const m = scoreModel(live, 'pro-bug', ['#1e7a4c', '#2563a8']);
    expect(m.facts.length).toBeGreaterThan(0);
    expect(m.bowler?.id).toBe('B1');
  });
});
