import { feed } from './feed';
import { replay } from './replay';
import type { MatchEvent, MatchSetup } from './types';

/** A recorded stretch of the match on this phone: the file and when it ran (ms since 1970). */
export interface Recording {
  path: string;
  start: number;
  end?: number;
}

export type MomentKind = 'six' | 'four' | 'wicket';

export interface Moment {
  /** Index of the ball in the match's events. */
  index: number;
  kind: MomentKind;
  /** When the ball was scored (ms). */
  at: number;
  over: string;
  label: string;
  /** The batting side when it happened (0 or 1). */
  team: 0 | 1;
}

/** Whether a moment falls inside one of the recordings. */
export const recorded = (m: Moment, recordings: readonly Recording[]) => recordings.some((r) => m.at >= r.start && m.at <= (r.end ?? Number.POSITIVE_INFINITY));

/** The 4s, 6s and wickets that have a time (balls scored on this phone). */
export function moments(setup: MatchSetup, events: readonly MatchEvent[], times: readonly number[] | undefined, kinds: readonly MomentKind[] = ['six', 'four', 'wicket']): Moment[] {
  if (!times?.length) return [];
  // Who was batting at each event, for both teams' moments.
  const batting: Array<0 | 1> = [];
  replay(setup, events, (st) => batting.push(st.current.batting));
  const out: Moment[] = [];
  for (const it of feed(setup, events, 'en')) {
    if (it.kind !== 'ball') continue;
    const kind = it.mark.kind;
    if (kind !== 'six' && kind !== 'four' && kind !== 'wicket') continue;
    if (!kinds.includes(kind)) continue;
    const index = Number(it.id.split('-')[1]) - 1;
    const at = times[index] ?? 0;
    if (at > 0) out.push({ index, kind, at, over: it.over, label: it.mark.label, team: batting[index] ?? 0 });
  }
  // The feed lists the newest first; moments go in match order.
  return out.sort((a, b) => a.index - b.index);
}

/** The ball is scored a few seconds after the shot: take a little before, a little after. */
export const BEFORE_MS = 9000;
export const AFTER_MS = 4000;

/**
 * Which pieces to cut from which recording: each moment becomes [at - before, at + after] in
 * that recording's own time, overlapping pieces are joined, and recordings with nothing are left out.
 */
export function cutPlan(list: readonly Moment[], recordings: readonly Recording[], before = BEFORE_MS, after = AFTER_MS): Array<{ path: string; segments: Array<[number, number]> }> {
  const out: Array<{ path: string; segments: Array<[number, number]> }> = [];
  for (const r of recordings) {
    const end = r.end ?? Number.POSITIVE_INFINITY;
    const raw = list
      .filter((m) => m.at >= r.start && m.at <= end)
      .map((m) => [Math.max(0, m.at - r.start - before), Math.min(m.at - r.start + after, end - r.start)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const s of raw) {
      const last = merged[merged.length - 1];
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
      else merged.push([s[0], s[1]]);
    }
    if (merged.length) out.push({ path: r.path, segments: merged });
  }
  return out;
}

/** The best moments for a short reel (sixes, then wickets, then fours), kept in match order. */
export function reelPick(list: readonly Moment[], count = 5): Moment[] {
  const rank: Record<MomentKind, number> = { six: 0, wicket: 1, four: 2 };
  const chosen = [...list].sort((a, b) => rank[a.kind] - rank[b.kind] || a.at - b.at).slice(0, count);
  return chosen.sort((a, b) => a.at - b.at);
}
