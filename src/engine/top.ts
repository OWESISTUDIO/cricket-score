import { oversText } from './replay';
import type { InningsState, MatchState } from './types';

export interface TopBatter {
  name: string;
  team: 0 | 1;
  runs: number;
  balls: number;
  out: boolean;
}

export interface TopBowler {
  name: string;
  team: 0 | 1;
  wickets: number;
  runs: number;
  overs: string;
}

/** The best batters of the match across both innings: most runs, then fewer balls. */
export function topBatters(state: MatchState, n = 3): TopBatter[] {
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  return state.innings
    .flatMap((inn) => inn.batters.map((b) => ({ name: names.get(b.player) ?? '?', team: inn.batting, runs: b.runs, balls: b.balls, out: !!b.out })))
    .filter((b) => b.balls > 0 || b.runs > 0)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, n);
}

export interface InningsBatterLine {
  name: string;
  runs: number;
  balls: number;
  out: boolean;
}

export interface InningsBowlerLine {
  name: string;
  wickets: number;
  runs: number;
  overs: string;
}

/**
 * One innings' best batters, the match-summary way: most runs, then fewer balls.
 * Same ranking as the match-wide list, kept to the single innings the summary prints.
 */
export function inningsTopBatters(state: MatchState, inn: InningsState, n = 4): InningsBatterLine[] {
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  return inn.batters
    .map((b) => ({ name: names.get(b.player) ?? '?', runs: b.runs, balls: b.balls, out: !!b.out }))
    .filter((b) => b.balls > 0 || b.runs > 0)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, n);
}

/** One innings' best bowlers: most wickets, then fewest runs. */
export function inningsTopBowlers(state: MatchState, inn: InningsState, n = 4): InningsBowlerLine[] {
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bpo = state.setup.rules.ballsPerOver;
  return inn.bowlers
    .filter((b) => b.balls > 0)
    .map((b) => ({ name: names.get(b.player) ?? '?', wickets: b.wickets, runs: b.runs, overs: oversText(b.balls, bpo) }))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, n);
}

/** The best bowlers: most wickets, then fewest runs. Their team is the side that bowled. */
export function topBowlers(state: MatchState, n = 3): TopBowler[] {
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bpo = state.setup.rules.ballsPerOver;
  return state.innings
    .flatMap((inn) =>
      inn.bowlers.map((b) => ({
        name: names.get(b.player) ?? '?',
        team: (inn.batting === 0 ? 1 : 0) as 0 | 1,
        wickets: b.wickets,
        runs: b.runs,
        overs: oversText(b.balls, bpo),
        balls: b.balls,
      })),
    )
    .filter((b) => b.balls > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, n)
    .map(({ balls: _balls, ...rest }) => rest);
}
