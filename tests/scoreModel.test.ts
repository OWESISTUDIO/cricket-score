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
    expect(scoreModel(st, 'classic', ['#1e7a4c', '#2563a8']).banner).toBe('Need 7 off 6');
  });

  it('a retirement is not a ball: the last ball stays the one before it, and nothing is celebrated', () => {
    const st = play([open, ball(1), ball(0, { wicket: { kind: 'retired', out: 'A1' } })]);
    expect(lastBall(st)?.label).toBe('1');
    expect(deliveries(st)).toBe(1);
    expect(celebrationFor(lastBall(st), P)).toBeNull();
  });
});

describe('TV bug orange line', () => {
  const six = ball(6, { boundary: true });

  it('shows the chase line with target, need and required rate', () => {
    // First innings: 36 off the over, so the target is 37.
    const st = play([open, six, six, six, six, six, six]);
    expect(scoreModel(st, 'tv-bug', ['#1e7a4c', '#2563a8']).bugStrip).toBe('TARGET: 37 | NEED 37 OFF 6 BALLS (RRR 37.00)');
    // Second innings: 4 off the first ball, so 33 off 5 at 39.60.
    const second = play([
      open,
      six,
      six,
      six,
      six,
      six,
      six,
      { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' },
      ball(4, { boundary: true }),
    ]);
    expect(scoreModel(second, 'tv-bug', ['#1e7a4c', '#2563a8']).bugStrip).toBe('TARGET: 37 | NEED 33 OFF 5 BALLS (RRR 39.60)');
  });

  it('shows the same rates and partnership as the strip in the first innings', () => {
    const st = play([open, ball(4, { boundary: true }), ball(2)]);
    expect(scoreModel(st, 'tv-bug', ['#1e7a4c', '#2563a8']).bugStrip).toBe("CRR 18.00 · P'SHIP 6 (2)");
  });

  it('says FREE HIT while one is live, and the result once the match is done', () => {
    const freeHit = play([open, ball(0, { extra: 'noball' })]);
    expect(scoreModel(freeHit, 'tv-bug', ['#1e7a4c', '#2563a8']).bugStrip).toBe('FREE HIT');
    // Team A make 30 (five sixes and a dot); Team B chase 31 and finish on 29 (four
    // sixes, a four and a single): one short, so Team A win by a run.
    const done = play([
      open,
      six,
      six,
      six,
      six,
      six,
      ball(0),
      { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A1' },
      six,
      six,
      six,
      six,
      ball(4, { boundary: true }),
      ball(1),
    ]);
    expect(scoreModel(done, 'tv-bug', ['#1e7a4c', '#2563a8']).bugStrip).toBe('TEAM A WON BY 1 RUNS');
  });

  it('the TV Bug design exists, with the bowling side’s colour in the model', async () => {
    const { DESIGNS } = await import('../src/design/themes');
    const d = DESIGNS.find((x) => x.id === 'tv-bug');
    expect(d?.layout).toBe('tvbug');
    const st = play([open, ball(1)]);
    const m = scoreModel(st, 'tv-bug', ['#1e7a4c', '#2563a8']);
    expect(m.layout).toBe('tvbug');
    expect(m.opponentColour).toBe('#2563a8');
    expect(m.bugStrip).toBe("CRR 6.00 · P'SHIP 1 (1)");
  });
});

describe('broadcast strip and big moments', () => {
  const P2 = { six: '#7c3aed', four: '#2563a8', wicket: '#c2412d', accent: '#f4c430', panel: '#15244b' } as never;
  const long: MatchSetup = { ...setup, overs: 20 };
  function playLong(events: MatchEvent[]) {
    const done: MatchEvent[] = [];
    for (const e of events) {
      const p = problemWith(replay(long, done), e);
      if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
      done.push(e);
    }
    return replay(long, done);
  }

  it('strip shows the run rate and the partnership since the last wicket', async () => {
    const { stripFor } = await import('../src/design/scoreModel');
    const st = playLong([open, ball(4, { boundary: true }), ball(2), ball(0, { wicket: { kind: 'bowled', out: 'A1' } }), { type: 'batter', player: 'A3', onStrike: true }, ball(1)]);
    const texts = stripFor(st).map((s) => s.text);
    expect(texts).toContain('CRR 10.50'); // 7 runs off 4 balls
    expect(texts).toContain("P'SHIP 1 (1)");
  });

  it('a fifty beats the six that made it; the sweep names who did it', async () => {
    const { momentFor } = await import('../src/design/scoreModel');
    const six = ball(6, { boundary: true });
    // Over 1: A1 hits six sixes (36). Over 2: A2 takes a single, A1 hits 6, 6 (48) then a four (52).
    const st = playLong([open, six, six, six, six, six, six, { type: 'bowler', player: 'B2' }, ball(1), six, six, ball(4, { boundary: true })]);
    const m = momentFor(st, P2);
    expect(m?.label).toBe('FIFTY');
    expect(m?.sub).toBe('A 1 · 52 (9)');
  });

  it('a six names the batter; a wicket says how; retired says nothing', async () => {
    const { momentFor } = await import('../src/design/scoreModel');
    expect(momentFor(playLong([open, ball(6, { boundary: true })]), P2)).toMatchObject({ label: 'SIX', sub: 'A 1' });
    expect(momentFor(playLong([open, ball(0, { wicket: { kind: 'caught', out: 'A1', fielder: 'B3' } })]), P2)).toMatchObject({
      label: 'WICKET',
      sub: 'A 1 · CAUGHT · 0 (1)',
    });
    expect(momentFor(playLong([open, ball(1)]), P2)).toBeNull();
  });
});

describe('the three broadcast designs (2026-12-07)', () => {
  it('are registered with their own layouts', async () => {
    const { designById } = await import('../src/design/themes');
    expect(designById('pro-bug').layout).toBe('probug');
    expect(designById('pro-bug').name).toBe('Pro Bug');
    expect(designById('glass-league').layout).toBe('glassleague');
    expect(designById('glass-league').name).toBe('Glass League');
    expect(designById('grand').layout).toBe('grand');
    expect(designById('grand').name).toBe('Grand Broadcast');
  });

  it('chips say what the ball was, so the new balls can colour themselves', () => {
    const st = play([open, ball(4, { boundary: true }), ball(0), ball(0, { extra: 'wide' })]);
    const m = scoreModel(st, 'pro-bug', ['#1e7a4c', '#2563a8']);
    expect(m.chips.map((c) => c.kind)).toEqual(['four', 'dot', 'extra']);
  });

  it('carries the title, the venue, both rates and the fielding side yet to bat', () => {
    const st = play([open, ball(4, { boundary: true }), ball(1), ball(0, { extra: 'wide' })]);
    const m = scoreModel(st, 'glass-league', ['#1e7a4c', '#2563a8'], 'National Cricket Ground');
    expect(m.title).toBe('T');
    expect(m.venue).toBe('National Cricket Ground');
    expect(m.opponentName).toBe('Team B');
    expect(m.opponentScore).toBeNull();
    expect(m.opponentOvers).toBeNull();
    // 6 runs (4 + 1 + wide) off 2 legal balls of a 6-ball over.
    expect(m.crr).toBe('18.00');
    expect(m.partnership).toBe('6 (2)');
    expect(scoreModel(st, 'glass-league', ['#1e7a4c', '#2563a8']).venue).toBeNull();
  });

  it('in the second innings the fielding side shows its first-innings total', () => {
    const six = ball(6, { boundary: true });
    const st = play([open, six, six, six, six, six, six]);
    expect(st.innings).toHaveLength(2);
    const m = scoreModel(st, 'grand', ['#1e7a4c', '#2563a8']);
    expect(m.opponentName).toBe('Team A');
    expect(m.opponentScore).toBe('36/0');
    expect(m.opponentOvers).toBe('1.0');
  });
});
