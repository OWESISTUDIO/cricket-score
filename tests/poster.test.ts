import { describe, expect, it, vi } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState, type TeamSetup } from '../src/engine/types';
import { formatLabel, resultPosterData, upcomingPosterData } from '../src/poster/posterData';
import type { StoredMatch } from '../src/store/matches';

// posterData reads the live link builder, which reads Platform (as in pro.test.ts).
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const team = (p: 'A' | 'B', name: string, short: string): TeamSetup => ({
  name,
  short,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p === 'A' ? 'Alpha' : 'Beta'} ${String(i + 1)}` })),
});

const setup = (overs = 2): MatchSetup => ({
  id: 'm',
  title: 'Sunday Friendly',
  teams: [team('A', 'Alpha XI', 'ALP'), team('B', 'Beta CC', 'BET')],
  overs,
  battingFirst: 0,
  rules: DEFAULT_RULES,
});

const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
const W = (out: string) => ball(0, { wicket: { kind: 'bowled', out } });
const B = (runs: number) => ball(runs, runs === 4 || runs === 6 ? { boundary: true } : {});

/** Scores a match ball by ball, filling openers / bowlers / new batters the way the screen would. */
function play(stp: MatchSetup, balls: MatchEvent[]): { state: MatchState; events: MatchEvent[] } {
  const done: MatchEvent[] = [];
  const bowl = { A: 0, B: 0 };
  const push = (e: MatchEvent) => {
    let st = replay(stp, done);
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
      st = replay(stp, done);
    }
    const p = problemWith(st, e);
    if (p) throw new Error(`${p}: ${JSON.stringify(e)}`);
    done.push(e);
  };
  for (const e of balls) push(e);
  return { state: replay(stp, done), events: done };
}

const stored = (stp: MatchSetup, events: MatchEvent[], over: Partial<StoredMatch> = {}): StoredMatch => ({
  setup: stp,
  events,
  liveCode: 'K7M3PX',
  designId: 'broadcast',
  teamColours: ['#7A1FA2', '#D62828'],
  createdAt: new Date(2026, 11, 20, 15, 0).getTime(),
  updatedAt: new Date(2026, 11, 20, 18, 0).getTime(),
  ...over,
});

describe('format label', () => {
  it('uses the wizard names for the standard formats', () => {
    expect(formatLabel(10)).toBe('T10');
    expect(formatLabel(20)).toBe('T20');
    expect(formatLabel(30)).toBe('30 Overs');
    expect(formatLabel(40)).toBe('40 Overs');
    expect(formatLabel(50)).toBe('ODI');
    expect(formatLabel(12)).toBe('12 Overs');
  });
});

describe('upcoming poster data', () => {
  it('carries the scheduled day, time, venue and the real code', () => {
    const day = new Date(2026, 11, 25).getTime();
    const d = upcomingPosterData(stored(setup(20), [], { scheduledDay: day, scheduledTime: '17:30', venue: 'National Cricket Ground' }));
    expect(d.formatText).toBe('T20 · 20 overs');
    expect(d.dateText).toContain('25');
    expect(d.dateText).toContain('Dec');
    expect(d.dateText).toContain('2026');
    expect(d.timeText).toBe('5:30 PM');
    expect(d.venue).toBe('National Cricket Ground');
    expect(d.code).toBe('K7M3PX');
    expect(d.link.endsWith('/live/K7M3PX')).toBe(true);
    expect(d.teams.map((t) => t.name)).toEqual(['Alpha XI', 'Beta CC']);
  });

  it('an immediate match is dated the day it was made, with no invented time or venue', () => {
    const d = upcomingPosterData(stored(setup(20), []));
    expect(d.dateText).toContain('20');
    expect(d.dateText).toContain('Dec');
    expect(d.dateText).toContain('2026');
    expect(d.timeText).toBeNull();
    expect(d.venue).toBeNull();
  });
});

/** Alpha 32/1 (A1 16* off 5, A3 14* off 5) beats Beta 22/1 — a win by 10 runs. */
function finishedMatch() {
  const stp = setup(2);
  const { state, events } = play(stp, [
    // Innings 1, over 1 (14/1) and over 2 (18/0)
    B(4), B(6), B(1), B(2), W('A2'), B(1),
    B(6), B(4), B(1), B(4), B(1), B(2),
    // Innings 2, over 1 (8/1) and over 2 (14/0) — 22/1, short of 33
    B(4), B(1), B(0), W('B2'), B(2), B(1),
    B(4), B(6), B(1), B(1), B(2), B(0),
  ]);
  return { stp, state, events };
}

describe('result poster data', () => {
  it('is null until the match has a result', () => {
    const stp = setup(2);
    expect(resultPosterData(stored(stp, []), replay(stp, []))).toBeNull();
  });

  it('derives the winner, the margin and both innings from the scorecard', () => {
    const { stp, state, events } = finishedMatch();
    const d = resultPosterData(stored(stp, events, { venue: 'National Cricket Ground', startedAt: new Date(2026, 11, 20, 16, 0).getTime() }), state);
    expect(d).not.toBeNull();
    expect(d?.outcome).toBe('won');
    expect(d?.winner).toBe(0);
    expect(d?.resultText).toBe('Alpha XI won by 10 runs');
    expect(d?.innings.map((i) => i.scoreText)).toEqual(['32/1', '22/1']);
    expect(d?.innings.map((i) => i.oversText)).toEqual(['2.0 ov', '2.0 ov']);
    expect(d?.dateText).toContain('20');
    expect(d?.dateText).toContain('Dec');
    expect(d?.venue).toBe('National Cricket Ground');
  });

  it('top performers come from the real card: top scorer, best bowling, player of the match', () => {
    const { stp, state, events } = finishedMatch();
    const d = resultPosterData(stored(stp, events), state);
    expect(d?.topScorer).toEqual({ name: 'Alpha 1', team: 0, figures: '16* (5)' });
    expect(d?.bestBowling).toEqual({ name: 'Alpha 1', team: 0, figures: '1/8 (1.0 ov)' });
    expect(d?.playerOfTheMatch?.name).toBe('Alpha 1');
  });

  it('a tie has no winner and no player of the match is invented', () => {
    const stp = setup(1);
    const { state, events } = play(stp, [B(1), B(1), B(1), B(1), B(1), B(1), B(1), B(1), B(1), B(1), B(1), B(1)]);
    const d = resultPosterData(stored(stp, events), state);
    expect(d?.outcome).toBe('tie');
    expect(d?.winner).toBeNull();
    expect(d?.resultText).toBe('Match tied');
  });
});
