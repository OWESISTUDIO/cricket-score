import type { MatchState } from './types';
import type { Tournament } from './tournament';
import { champion } from './tournament';

/** Looks a fixture's match state up by id (the same shape the tournament engine uses). */
export type FixtureState = (matchId: string) => MatchState | undefined;

/**
 * The organizer dashboard's day view (item 76): today's matches in the
 * order an organizer thinks about them — live now first (with the score),
 * then today's upcoming (with their planned times), then today's finished
 * (with the result) — plus the tournaments still in progress. Pure bucketing
 * over data the app already stores; nothing new is persisted.
 *
 * "Today" is the phone's local calendar day. A match belongs to today when
 * it was scheduled for today (scheduledDay), or — with no planned day — when
 * it was created today; a live match always shows, whatever day it started,
 * because it needs the organizer now.
 */
export interface DashboardMatch {
  id: string;
  title: string;
  /** "AA 126/4 · BB yet to bat" style line, or the planned time for upcoming. */
  line: string;
  time?: string;
  liveCode?: string;
  tournamentName?: string;
}

export interface DashboardData {
  live: DashboardMatch[];
  upcoming: DashboardMatch[];
  completed: DashboardMatch[];
  tournaments: { id: string; name: string; line: string }[];
}

export interface DashboardMatchInput {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** Planned day as a timestamp (the store keeps it as ms), when set. */
  scheduledDay?: number;
  scheduledTime?: string;
  liveCode?: string;
  tournamentName?: string;
  state: MatchState;
}

const dayKey = (d: Date) => `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function scoreLine(st: MatchState): string {
  const parts = st.innings.map((inn) => {
    const t = st.setup.teams[inn.batting];
    return `${t?.short ?? ''} ${String(inn.runs)}/${String(inn.wickets)}`;
  });
  return parts.length ? parts.join(' · ') : 'Not started';
}

function resultLine(st: MatchState): string {
  const r = st.result;
  if (!r) return scoreLine(st);
  if (r.kind === 'won') {
    const w = st.setup.teams[r.winner];
    return `${w?.name ?? 'A team'} won by ${String(r.margin)} ${r.by === 'runs' ? 'runs' : 'wickets'}${r.superOver ? ' (Super Over)' : ''}`;
  }
  return r.kind === 'tie' ? 'Match tied' : 'No result';
}

export function organizerToday(matches: readonly DashboardMatchInput[], tournaments: readonly Tournament[], matchOf: FixtureState, now = new Date()): DashboardData {
  const today = dayKey(now);
  const live: DashboardMatch[] = [];
  const upcoming: DashboardMatch[] = [];
  const completed: DashboardMatch[] = [];
  for (const m of matches) {
    const st = m.state;
    const started = st.innings.some((i) => i.legalBalls > 0 || i.batters.length > 0);
    const plannedDay = m.scheduledDay != null ? dayKey(new Date(m.scheduledDay)) : dayKey(new Date(m.createdAt));
    const isToday = plannedDay === today;
    const base = { id: m.id, title: m.title, liveCode: m.liveCode, tournamentName: m.tournamentName };
    if (st.result) {
      // Finished today: it ended today (updatedAt) or was planned for today.
      if (isToday || dayKey(new Date(m.updatedAt)) === today) completed.push({ ...base, line: resultLine(st) });
    } else if (started) {
      live.push({ ...base, line: scoreLine(st) });
    } else if (isToday) {
      upcoming.push({ ...base, line: m.scheduledTime ? `Starts ${m.scheduledTime}` : 'Today', time: m.scheduledTime });
    }
  }
  upcoming.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
  const inProgress = tournaments
    .filter((t) => !champion(t, matchOf))
    .map((t) => {
      const played = t.fixtures.filter((f) => f.matchId && matchOf(f.matchId)?.result).length;
      return { id: t.id, name: t.name, line: `${String(played)} of ${String(t.fixtures.length)} matches played`, played };
    })
    .sort((a, b) => b.played - a.played)
    .map(({ id, name, line }) => ({ id, name, line }));
  return { live, upcoming, completed, tournaments: inProgress };
}
