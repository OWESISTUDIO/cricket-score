import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { tournamentLeaders, type Tournament } from '../src/engine/tournament';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

const team = (p: string, names: string[]) => ({ name: `Team ${p}`, short: p, players: names.map((n, i) => ({ id: `${p}${String(i + 1)}`, name: n })) });
const mk = (): MatchSetup => ({
  id: 'm',
  title: 'T',
  teams: [team('A', ['Ali', 'Babar', 'Chand']), team('B', ['Dani', 'Ehsan', 'Faraz'])],
  overs: 1,
  battingFirst: 0,
  rules: DEFAULT_RULES,
});
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
function play(s: MatchSetup, events: MatchEvent[]): MatchState {
  const done: MatchEvent[] = [];
  for (const e of events) {
    const p = problemWith(replay(s, done), e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return replay(s, done);
}
const six = ball(6, { boundary: true });

describe('tournament leaders', () => {
  it('top scorers and wicket-takers across the league, and a player of the series', () => {
    const s = mk();
    // Ali hits 18 off 6 balls here and 7 off 2 later; Babar takes two wickets in the chase.
    const m1 = play(s, [
      { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
      six, six, six, ball(0), ball(0), ball(0),
      { type: 'openers', striker: 'B1', nonStriker: 'B2', bowler: 'A2' },
      ball(0, { wicket: { kind: 'bowled', out: 'B1' } }), { type: 'batter', player: 'B3', onStrike: true },
      ball(0, { wicket: { kind: 'bowled', out: 'B3' } }),
    ]);
    const m2 = play(s, [{ type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' }, six, ball(1)]);
    const t: Tournament = {
      id: 't', name: 'L', overs: 1, createdAt: 0,
      teams: [{ id: 'A', name: 'Team A', short: 'A' }, { id: 'B', name: 'Team B', short: 'B' }],
      fixtures: [
        { id: 'f1', round: 1, home: 'A', away: 'B', matchId: 'm1' },
        { id: 'f2', round: 2, home: 'A', away: 'B', matchId: 'm2' },
        { id: 'f3', round: 3, home: 'A', away: 'B' },
      ],
    };
    const l = tournamentLeaders(t, (id) => ({ m1, m2 })[id as 'm1' | 'm2']);
    expect(l.batters[0]).toEqual({ name: 'Ali', runs: 25, balls: 8 });
    expect(l.bowlers[0]).toMatchObject({ name: 'Babar', wickets: 2 });
    // Two wickets for none in a won match outweigh 18 off 6; the unfinished match counts for no one.
    expect(l.series?.name).toBe('Babar');
  });
});
