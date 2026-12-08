import type { InningsState } from './types';

/**
 * The stand in progress: team runs and legal balls since the last wicket
 * fell (the whole innings so far for the first-wicket pair). Extras bowled
 * during the stand count in its runs, as they do on a broadcast graphic.
 */
export function partnership(inn: InningsState): { runs: number; balls: number } {
  const last = inn.fallOfWickets[inn.fallOfWickets.length - 1];
  return { runs: inn.runs - (last?.runs ?? 0), balls: inn.legalBalls - (last?.balls ?? 0) };
}

/**
 * How the partnership graphic's contribution bar splits between the two
 * batters, by their runs: each side's flex share of the pair's combined
 * runs, with a floor so a scoreless partner still shows a sliver of bar.
 * `labelled` says whether a share is wide enough to carry its name inside
 * the bar (a narrow side's name lives in its batter block below instead).
 * A pair with no runs between them gets no bar at all (null).
 */
export function contributionSplit(
  aRuns: number,
  bRuns: number,
): { aFlex: number; bFlex: number; aLabelled: boolean; bLabelled: boolean } | null {
  const total = aRuns + bRuns;
  if (total <= 0) return null;
  const aShare = aRuns / total;
  const bShare = bRuns / total;
  return {
    aFlex: Math.max(aShare, 0.055),
    bFlex: Math.max(bShare, 0.055),
    aLabelled: aShare >= 0.2,
    bLabelled: bShare >= 0.2,
  };
}
