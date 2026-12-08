import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { playerStats } from '../src/engine/stats';
import { batsmanProfile } from '../src/engine/profile';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

const team = (name: string, short: string, players: [string, string][]) => ({
  name,
  short,
  players: players.map(([id, pname]) => ({ id, name: pname })),
});
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
const six = ball(6, { boundary: true });

function play(s: MatchSetup, events: MatchEvent[]): MatchState {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(s, done), e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(s, done);
}

const setup = (id: string, aName = 'Team A', cName = 'Team B'): MatchSetup => ({
  id,
  title: 'T',
  teams: [
    team(aName, 'A', [['A1', 'Ahmed Raza'], ['A2', 'A 2'], ['A3', 'A 3']]),
    team(cName, 'B', [['B1', 'B 1'], ['B2', 'B 2'], ['B3', 'B 3']]),
  ],
  overs: 20,
  battingFirst: 0,
  rules: DEFAULT_RULES,
});
const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };

/** Ahmed's hundred. A single off each over's last ball keeps him on strike
 * across the over break (the ends swap cancels the crossing). */
const hundred = (id: string) =>
  play(setup(id), [
    open,
    six, six, six, six, six, ball(1),
    { type: 'bowler', player: 'B2' },
    six, six, six, six, six, ball(1),
    { type: 'bowler', player: 'B1' },
    six, six, six, six, six, six,
    { type: 'bowler', player: 'B2' },
    ball(1), // A 2 crosses at the start of the over; Ahmed is back on strike
    ball(2),
  ]); // 31 + 31 + 36 + 2 = 100 off 19 balls, not out

/** Ahmed's 55, then bowled: a fifty and a dismissal. */
const fiftyAndOut = (id: string) =>
  play(setup(id), [
    open,
    six, six, six, six, six, ball(1),
    { type: 'bowler', player: 'B2' },
    six, six, six, six,
    ball(0, { wicket: { kind: 'bowled', out: 'A1' } }),
  ]); // 31 + 24 = 55 off 11 balls, out

describe('100/50 counting in playerStats', () => {
  it('counts a hundred as a hundred, never also as a fifty', () => {
    const a1 = playerStats([hundred('m1')]).find((p) => p.name === 'Ahmed Raza');
    expect(a1).toMatchObject({ runs: 100, balls: 19, hundreds: 1, fifties: 0, highest: 100, highestNotOut: true });
  });

  it('counts 50–99 as a fifty and 49 as neither', () => {
    const fifty = playerStats([fiftyAndOut('m2')]).find((p) => p.name === 'Ahmed Raza');
    expect(fifty).toMatchObject({ runs: 55, hundreds: 0, fifties: 1, outs: 1 });
    const fortyNine = play(setup('m3'), [
      open,
      six, six, six, six, six, ball(1),
      { type: 'bowler', player: 'B2' },
      six, six, six,
    ]);
    const a1 = playerStats([fortyNine]).find((p) => p.name === 'Ahmed Raza');
    expect(a1).toMatchObject({ runs: 49, hundreds: 0, fifties: 0 });
  });
});

describe('batsmanProfile', () => {
  it('builds the career line across matches: matches, runs, average, SR, 100/50, high score', () => {
    const p = batsmanProfile('Ahmed Raza', 'Team A', [hundred('m1'), fiftyAndOut('m2')]);
    expect(p).not.toBeNull();
    expect(p).toMatchObject({ name: 'Ahmed Raza', team: 'Team A', matches: 2, runs: 155, hundreds: 1, fifties: 1, highest: 100, highestNotOut: true });
    // One dismissal in two innings: the average is runs per dismissal.
    expect(p?.average).toBe(155);
    expect(p?.strikeRate).toBeCloseTo((155 * 100) / 30, 5);
  });

  it('average and SR stay null until they exist — never a fake number', () => {
    const p = batsmanProfile('Ahmed Raza', 'Team A', [hundred('m1')]);
    expect(p?.average).toBeNull(); // never dismissed yet
    expect(p?.strikeRate).toBeCloseTo((100 * 100) / 19, 5);
    expect(batsmanProfile('Nobody', 'Team A', [hundred('m1')])).toBeNull();
  });

  it('keeps a same-name player on another team apart', () => {
    const s = setup('mx');
    s.teams[1] = team('Team B', 'B', [['B1', 'Ahmed Raza'], ['B2', 'B 2'], ['B3', 'B 3']]);
    // Team B's Ahmed has no innings; Team A's Ahmed has the hundred.
    const p = batsmanProfile('Ahmed Raza', 'Team A', [play(s, [open, six])]);
    expect(p).toMatchObject({ team: 'Team A', runs: 6, matches: 1 });
  });

  it('merges a recorded team move into one career, hundreds and fifties included', () => {
    const forA = fiftyAndOut('ma'); // 55 and out, for Team A
    const cSetup = setup('mc', 'Team C', 'Team B');
    const forC = play(cSetup, [
      open,
      six, six, six, six, six, ball(1),
      { type: 'bowler', player: 'B2' },
      six, six, six, six, six, ball(1),
      { type: 'bowler', player: 'B1' },
      six, six, six, six, six, six,
      { type: 'bowler', player: 'B2' },
      ball(1), // A 2 crosses at the start of the over; Ahmed is back on strike
      six, six, ball(2),
    ]); // 31 + 31 + 36 + 14 = 112 not out for Team C
    const states = [forA, forC];
    const unlinked = batsmanProfile('Ahmed Raza', 'Team C', states);
    expect(unlinked).toMatchObject({ runs: 112, matches: 1, hundreds: 1, fifties: 0 });
    const linked = batsmanProfile('Ahmed Raza', 'Team C', states, [{ name: 'Ahmed Raza', fromTeam: 'Team A', toTeam: 'Team C' }]);
    expect(linked).toMatchObject({ runs: 167, matches: 2, hundreds: 1, fifties: 1, highest: 112, highestNotOut: true });
    expect(linked?.average).toBe(167); // dismissed once, in the Team A innings
  });
});
