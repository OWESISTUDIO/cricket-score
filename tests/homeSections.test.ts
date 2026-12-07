import { describe, expect, it } from 'vitest';
import type { Tournament } from '../src/engine/tournament';
import type { MatchState } from '../src/engine/types';
import { futureEvents, matchBucket, tournamentProgress, tournamentStatus } from '../src/home/sections';
import type { StoredMatch } from '../src/store/matches';

const state = (result?: MatchState['result']) => ({ result }) as unknown as MatchState;

/** A match just whole enough for the section logic: id, teams, events, dates. */
function match(id: string, createdAt: number, events: unknown[] = []): StoredMatch {
  return {
    setup: {
      id,
      title: `Match ${id}`,
      teams: [
        { name: 'A', short: 'A', players: [] },
        { name: 'B', short: 'B', players: [] },
      ],
      overs: 10,
      battingFirst: 0,
      toss: { winner: 0, chose: 'bat' },
      rules: { freeHit: true, lastManStands: false, wideRuns: 1, noBallRuns: 1, ballsPerOver: 6 },
    },
    events: events as never[],
    liveCode: 'K7PQ2M',
    designId: 'broadcast',
    teamColours: ['#D62828', '#118AB2'],
    createdAt,
    updatedAt: createdAt,
  } as unknown as StoredMatch;
}

function tournament(id: string, createdAt: number, fixtures: Tournament['fixtures']): Tournament {
  return {
    id,
    name: `Cup ${id}`,
    overs: 10,
    teams: [
      { id: 't1', name: 'A', short: 'A' },
      { id: 't2', name: 'B', short: 'B' },
    ],
    fixtures,
    createdAt,
  };
}

describe('matchBucket', () => {
  it('scheduled before a ball, live once started, finished with a result', () => {
    expect(matchBucket(0, false)).toBe('scheduled');
    expect(matchBucket(3, false)).toBe('live');
    expect(matchBucket(120, true)).toBe('finished');
  });

  it('a match started with Start Now is live even before its first ball', () => {
    expect(matchBucket(0, false, true)).toBe('live');
    expect(matchBucket(0, true, true)).toBe('finished');
    expect(matchBucket(0, false, false)).toBe('scheduled');
  });
});

describe('tournamentStatus', () => {
  const none = () => undefined;
  it('future when no fixture has a match yet', () => {
    const t = tournament('c1', 1000, [
      { id: 'f1', round: 1, home: 't1', away: 't2' },
      { id: 'f2', round: 1, home: 't2', away: 't1' },
    ]);
    expect(tournamentStatus(t, none)).toBe('future');
    expect(tournamentProgress(t, none)).toEqual({ played: 0, total: 2 });
  });

  it('happening when a match is in progress or some fixtures are done', () => {
    const inProgress = tournament('c2', 1000, [
      { id: 'f1', round: 1, home: 't1', away: 't2', matchId: 'm1' },
      { id: 'f2', round: 1, home: 't2', away: 't1' },
    ]);
    expect(tournamentStatus(inProgress, (id) => (id === 'm1' ? state() : undefined))).toBe('happening');
    const halfDone = tournament('c3', 1000, [
      { id: 'f1', round: 1, home: 't1', away: 't2', matchId: 'm1' },
      { id: 'f2', round: 1, home: 't2', away: 't1' },
    ]);
    expect(
      tournamentStatus(halfDone, (id) => (id === 'm1' ? state({ kind: 'won', winner: 0, by: 'runs', margin: 10 }) : undefined)),
    ).toBe('happening');
    expect(tournamentProgress(halfDone, (id) => (id === 'm1' ? state({ kind: 'won', winner: 0, by: 'runs', margin: 10 }) : undefined))).toEqual({
      played: 1,
      total: 2,
    });
  });

  it('past only when every fixture has a finished match', () => {
    const t = tournament('c4', 1000, [
      { id: 'f1', round: 1, home: 't1', away: 't2', matchId: 'm1' },
      { id: 'f2', round: 1, home: 't2', away: 't1', matchId: 'm2' },
    ]);
    const done = () => state({ kind: 'won', winner: 1, by: 'wickets', margin: 3 });
    expect(tournamentStatus(t, done)).toBe('past');
    expect(tournamentProgress(t, done)).toEqual({ played: 2, total: 2 });
  });
});

describe('futureEvents', () => {
  it('merges unstarted matches and unplayed tournaments, newest first', () => {
    const events = futureEvents(
      [match('m1', 1000), match('m2', 3000, [{ ball: 1 }]), match('m3', 2000)],
      [
        tournament('c1', 4000, [{ id: 'f1', round: 1, home: 't1', away: 't2' }]),
        tournament('c2', 500, [{ id: 'f1', round: 1, home: 't1', away: 't2', matchId: 'm1' }]),
      ],
      (id) => (id === 'm1' ? state() : undefined),
    );
    // m2 has started (not coming up); c2 has a match in progress (not future).
    expect(events.map((e) => (e.kind === 'match' ? e.match.setup.id : e.tournament.id))).toEqual(['c1', 'm3', 'm1']);
  });

  it('keeps a future-dated match until it is started, then drops it', () => {
    const future = { ...match('m9', 1000), scheduledDay: 9_999_999 } as StoredMatch;
    const started = { ...match('m10', 2000), scheduledDay: 9_999_999, startedAt: 8_000_000 } as StoredMatch;
    const events = futureEvents([future, started], [], () => undefined);
    expect(events.map((e) => (e.kind === 'match' ? e.match.setup.id : e.tournament.id))).toEqual(['m9']);
  });
});
