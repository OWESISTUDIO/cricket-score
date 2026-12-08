import { problemWith, replay } from './replay';
import type { MatchEvent, MatchSetup } from './types';

type BallEvent = Extract<MatchEvent, { type: 'ball' }>;

/**
 * The first reason a whole event sequence cannot be played, or null when it
 * can: every event is checked against the state the ones before it produce.
 * This is the gate every past-ball edit must pass (item 65) — an edit is
 * only ever kept when the ENTIRE match still replays legally after it.
 */
export function sequenceProblem(setup: MatchSetup, events: readonly MatchEvent[]): string | null {
  if (events.length === 0) return null;
  let problem = problemWith(replay(setup, []), events[0] as MatchEvent);
  let i = 0;
  replay(setup, events, (st) => {
    i++;
    if (!problem && i < events.length) problem = problemWith(st, events[i] as MatchEvent);
  });
  return problem;
}

export interface EditedEvents {
  events: MatchEvent[];
  /** Indices into the OLD list whose entries disappear (the ball itself on a
   * delete, or the dependent batter event described below). */
  removed: number[];
  /** Where a dependent batter event was inserted, or null. */
  insertedAt: number | null;
}

/**
 * Edits one past ball (item 65) — replaces it with `next`, or deletes it
 * when `next` is null — and returns the new event list, or the reason the
 * edit is impossible. The engine's setup+events → replay() model does all
 * the recomputation; this function only guards consistency:
 *
 *  - A 'batter' event that exists ONLY because this ball was a wicket is
 *    dropped when the wicket is edited away (or the ball deleted) — left
 *    in, it would put a batter in who never came to the crease.
 *  - Editing a ball INTO a wicket inserts the 'batter' event the sequence
 *    now needs, for the next player in the batting order who has not
 *    batted, at the end the dismissed batter left (strike unless the
 *    non-striker was the one out). The scorer can rename players, but who
 *    came in is the order's next man — the honest default.
 *  - Whatever remains must pass sequenceProblem: every later event is
 *    re-checked. An edit that would strand later balls (e.g. turning the
 *    chase's winning ball into a wicket with a Super Over already scored
 *    after it) is refused with the reason, and nothing changes.
 */
export function editedEvents(
  setup: MatchSetup,
  events: readonly MatchEvent[],
  index: number,
  next: BallEvent | null,
): EditedEvents | { error: string } {
  const old = events[index];
  if (!old || old.type !== 'ball') return { error: 'Ball not found.' };
  const out = [...events];
  const removed: number[] = [];
  let insertedAt: number | null = null;
  const batterFollows = (i: number) => out[i + 1]?.type === 'batter';

  if (next === null) {
    if (old.wicket && batterFollows(index)) {
      out.splice(index, 2);
      removed.push(index, index + 1);
    } else {
      out.splice(index, 1);
      removed.push(index);
    }
  } else {
    out[index] = next;
    if (old.wicket && !next.wicket && batterFollows(index)) {
      out.splice(index + 1, 1);
      removed.push(index + 1);
    }
    if (!old.wicket && next.wicket && index + 1 < out.length) {
      let prefix;
      try {
        prefix = replay(setup, out.slice(0, index + 1));
      } catch {
        return { error: 'The match cannot be replayed with this change.' };
      }
      const inn = prefix.current;
      if (inn.needs === 'batter') {
        const incoming = setup.teams[inn.batting].players.find((p) => !inn.order.includes(p.id));
        if (incoming) {
          out.splice(index + 1, 0, { type: 'batter', player: incoming.id, onStrike: inn.striker == null });
          insertedAt = index + 1;
        }
      }
    }
  }

  const problem = sequenceProblem(setup, out);
  if (problem) return { error: problem };
  return { events: out, removed, insertedAt };
}
