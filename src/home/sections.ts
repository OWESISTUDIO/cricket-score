import type { Tournament } from '@/engine/tournament';
import type { MatchState } from '@/engine/types';
import type { StoredMatch } from '@/store/matches';

export type MatchBucket = 'scheduled' | 'live' | 'finished';

/**
 * Where a match sits: scheduled = created but not a ball bowled yet (the app stores no
 * future date, so "scheduled" is a match that has not started); live = balls bowled and
 * no result yet; finished = a result is in.
 */
export function matchBucket(eventCount: number, hasResult: boolean): MatchBucket {
  if (hasResult) return 'finished';
  return eventCount === 0 ? 'scheduled' : 'live';
}

export type TournamentStatus = 'future' | 'happening' | 'past';

/** The linked match's state for one fixture, or undefined when the fixture has no match yet. */
export type FixtureState = (matchId: string) => MatchState | undefined;

/** How far through its fixtures a tournament is, from the matches actually scored. */
export function tournamentProgress(t: Tournament, matchOf: FixtureState): { played: number; total: number } {
  const played = t.fixtures.filter((f) => (f.matchId ? matchOf(f.matchId)?.result : false)).length;
  return { played, total: t.fixtures.length };
}

/**
 * Where a tournament sits: future = no fixture has a match yet; happening = at least one
 * match is in progress, or some fixtures are done and some are still to play; past = every
 * fixture has a finished match. A tournament with no fixtures at all counts as future.
 */
export function tournamentStatus(t: Tournament, matchOf: FixtureState): TournamentStatus {
  if (t.fixtures.length === 0) return 'future';
  let linked = 0;
  let finished = 0;
  let inProgress = false;
  for (const f of t.fixtures) {
    if (!f.matchId) continue;
    linked += 1;
    const st = matchOf(f.matchId);
    if (!st) continue;
    if (st.result) finished += 1;
    else inProgress = true;
  }
  if (inProgress) return 'happening';
  if (linked > 0 && finished === linked && finished === t.fixtures.length) return 'past';
  if (finished > 0) return 'happening';
  return 'future';
}

export type FutureEvent =
  | { kind: 'match'; at: number; match: StoredMatch }
  | { kind: 'tournament'; at: number; tournament: Tournament };

/**
 * Everything coming up: matches not yet started and tournaments with no match played yet,
 * newest created first. There is no scheduled date anywhere in the data, so "soonest" is
 * the most recently created — the same order the lists already use.
 */
export function futureEvents(
  matches: StoredMatch[],
  tournaments: Tournament[],
  matchOf: FixtureState,
): FutureEvent[] {
  const events: FutureEvent[] = [];
  for (const m of matches) {
    // A match with no balls bowled yet is coming up; one with a result cannot have none.
    if (m.events.length === 0) {
      events.push({ kind: 'match', at: m.createdAt, match: m });
    }
  }
  for (const t of tournaments) {
    if (tournamentStatus(t, matchOf) === 'future') {
      events.push({ kind: 'tournament', at: t.createdAt, tournament: t });
    }
  }
  return events.sort((a, b) => b.at - a.at);
}
