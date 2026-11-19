import type { InningsState, Rules } from './types';

export interface OverBar {
  runs: number;
  /** Wickets taken in the over (a batter retiring is not one). */
  wickets: number;
}

/**
 * Runs and wickets in each over, for the Manhattan chart. A ball's mark carries the runs run or
 * hit; a wide or no-ball also gives its penalty, which the mark leaves out.
 */
export function runsPerOver(inn: InningsState, rules: Rules): OverBar[] {
  const all = inn.thisOver.length ? [...inn.overs, inn.thisOver] : inn.overs;
  return all.map((over) => ({
    runs: over.reduce(
      (s, b) => s + b.runs + (b.label.startsWith('Wd') ? rules.wideRuns : b.label.startsWith('Nb') ? rules.noBallRuns : 0),
      0,
    ),
    wickets: over.filter((b) => b.kind === 'wicket' && b.dismissal !== 'retired').length,
  }));
}
