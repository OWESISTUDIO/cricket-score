import { playerOfTheMatch } from '@/engine/potm';
import { oversText } from '@/engine/replay';
import { topBatters, topBowlers } from '@/engine/top';
import type { MatchState } from '@/engine/types';
import { liveUrl } from '@/live/links';
import type { StoredMatch } from '@/store/matches';

/**
 * Everything a match poster prints, worked out from the stored match (and, for a
 * finished match, its replayed state) and nothing else — a poster never invents a
 * date, a score or a player honour. The poster components only draw what is here,
 * so this module is where the truth of both posters is tested.
 */

export interface PosterSide {
  name: string;
  short: string;
  colour: string;
  logoUrl?: string;
}

export interface UpcomingPosterData {
  kind: 'upcoming';
  title: string;
  /** 'T20 · 20 overs' — the wizard's format names, then the overs. */
  formatText: string;
  /** 'Sat, 20 Dec 2026' — the scheduled day when one was picked, else the day the match was made. */
  dateText: string;
  /** '5:30 PM' when a start time was picked with the day, else null (the row is left off). */
  timeText: string | null;
  venue: string | null;
  /** The match's real live code, printed big so it can be typed into the app. */
  code: string;
  /** The live-score link the poster's QR code encodes — the same link the success screen's QR carries. */
  link: string;
  teams: [PosterSide, PosterSide];
}

export interface PosterInningsLine {
  side: 0 | 1;
  /** '148/6', or null when that side never batted. */
  scoreText: string | null;
  /** '20 ov' — the overs the innings lasted, as the scorecard writes them. */
  oversText: string | null;
}

export interface PosterPerformer {
  name: string;
  team: 0 | 1;
  /** '62* (38)' for a batter, '3/28 (4 ov)' for a bowler, the engine's own words for the player of the match. */
  figures: string;
}

export interface ResultPosterData {
  kind: 'result';
  title: string;
  /** The day the match was played: the day it started, else the day it was made. */
  dateText: string;
  venue: string | null;
  outcome: 'won' | 'tie' | 'abandoned';
  /** The winning side, or null on a tie / no result. */
  winner: 0 | 1 | null;
  /** 'Royal XI won by 6 wickets', 'Match tied', 'No result' — the scorecard's own sentence. */
  resultText: string;
  /** Both sides in batting order (first innings first). */
  innings: [PosterInningsLine, PosterInningsLine];
  topScorer: PosterPerformer | null;
  bestBowling: PosterPerformer | null;
  /** The engine's player of the match (src/engine/potm.ts), derived from the scorecard alone. */
  playerOfTheMatch: PosterPerformer | null;
  teams: [PosterSide, PosterSide];
}

const side = (m: StoredMatch, i: 0 | 1): PosterSide => ({
  name: m.setup.teams[i].name,
  short: m.setup.teams[i].short,
  colour: m.teamColours[i],
  ...(m.setup.teams[i].logoUrl ? { logoUrl: m.setup.teams[i].logoUrl } : {}),
});

/** The Create Match wizard's format names (src/app/new.tsx), keyed by overs per innings. */
export function formatLabel(overs: number): string {
  switch (overs) {
    case 10:
      return 'T10';
    case 20:
      return 'T20';
    case 30:
      return '30 Overs';
    case 40:
      return '40 Overs';
    case 50:
      return 'ODI';
    default:
      return `${String(overs)} Overs`;
  }
}

/** 'Sat, 20 Dec 2026' — with the weekday, the way a poster announces a day. */
export const posterDayText = (ms: number): string =>
  new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** 'HH:MM' (24h, as stored) → '5:30 PM' for display. */
export function posterTimeText(t: string): string {
  const [hRaw, mRaw] = t.split(':');
  const h = Number(hRaw);
  const mm = (mRaw ?? '00').padStart(2, '0');
  if (!Number.isFinite(h)) return t;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12)}:${mm} ${suffix}`;
}

export function upcomingPosterData(m: StoredMatch): UpcomingPosterData {
  return {
    kind: 'upcoming',
    title: m.setup.title,
    formatText: `${formatLabel(m.setup.overs)} · ${String(m.setup.overs)} overs`,
    dateText: posterDayText(m.scheduledDay ?? m.createdAt),
    timeText: m.scheduledTime ? posterTimeText(m.scheduledTime) : null,
    venue: m.venue ?? null,
    code: m.liveCode,
    link: liveUrl(m.liveCode),
    teams: [side(m, 0), side(m, 1)],
  };
}

/** The result poster for a finished match, or null while there is no result to announce. */
export function resultPosterData(m: StoredMatch, state: MatchState): ResultPosterData | null {
  const r = state.result;
  if (!r) return null;
  const bpo = m.setup.rules.ballsPerOver;
  const order: (0 | 1)[] = [m.setup.battingFirst, m.setup.battingFirst === 0 ? 1 : 0];
  const line = (s: 0 | 1): PosterInningsLine => {
    const inn = state.innings.find((i) => i.batting === s && i.order.length > 0);
    return inn
      ? { side: s, scoreText: `${String(inn.runs)}/${String(inn.wickets)}`, oversText: `${oversText(inn.legalBalls, bpo)} ov` }
      : { side: s, scoreText: null, oversText: null };
  };
  const bat = topBatters(state, 1)[0];
  const bowl = topBowlers(state, 1)[0];
  const potm = playerOfTheMatch(state, 1)[0];
  return {
    kind: 'result',
    title: m.setup.title,
    dateText: posterDayText(m.startedAt ?? m.createdAt),
    venue: m.venue ?? null,
    outcome: r.kind,
    winner: r.kind === 'won' ? r.winner : null,
    resultText:
      r.kind === 'won'
        ? `${m.setup.teams[r.winner].name} won by ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'}`
        : r.kind === 'tie'
          ? 'Match tied'
          : 'No result',
    innings: [line(order[0]), line(order[1])],
    topScorer: bat ? { name: bat.name, team: bat.team, figures: `${String(bat.runs)}${bat.out ? '' : '*'} (${String(bat.balls)})` } : null,
    bestBowling: bowl ? { name: bowl.name, team: bowl.team, figures: `${String(bowl.wickets)}/${String(bowl.runs)} (${bowl.overs} ov)` } : null,
    playerOfTheMatch: potm ? { name: potm.name, team: potm.team, figures: potm.reason } : null,
    teams: [side(m, 0), side(m, 1)],
  };
}
