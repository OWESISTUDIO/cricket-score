import { oversText } from './replay';
import type { BatterCard, InningsState, MatchSetup, PlayerId } from './types';

/** How a batter got out, the way a scorecard writes it: "c Ali b Usman", "run out (Ali)". */
export function dismissalText(out: NonNullable<BatterCard['out']>, name: (id: PlayerId | undefined) => string): string {
  const b = name(out.bowler);
  const f = out.fielder ? name(out.fielder) : '';
  switch (out.kind) {
    case 'bowled':
      return `b ${b}`;
    case 'caught':
      if (out.fielder && out.fielder === out.bowler) return `c & b ${b}`;
      return f ? `c ${f} b ${b}` : `caught b ${b}`;
    case 'lbw':
      return `lbw b ${b}`;
    case 'stumped':
      return f ? `st ${f} b ${b}` : `st b ${b}`;
    case 'hitwicket':
      return `hit wicket b ${b}`;
    case 'runout':
      return f ? `run out (${f})` : 'run out';
    case 'retired':
      return 'retired out';
    case 'obstructing':
      return 'obstructing the field';
    case 'handled':
      return 'handled the ball';
  }
}

/** "1-23 (A 1, 3.2), 2-40 (B 2, 6.1)" */
export function fallOfWickets(inn: InningsState, setup: MatchSetup, name: (id: PlayerId) => string): string {
  return inn.fallOfWickets
    .map((w) => `${String(w.wicket)}-${String(w.runs)} (${name(w.player)}, ${oversText(w.balls, setup.rules.ballsPerOver)})`)
    .join(', ');
}

/** Batting side players who have not come in yet, in team-list order. */
export function yetToBat(inn: InningsState, setup: MatchSetup): PlayerId[] {
  const came = new Set(inn.order);
  return setup.teams[inn.batting].players.map((p) => p.id).filter((id) => !came.has(id));
}

/** Runs per over, one decimal; "—" before a ball is bowled. */
export function economy(runs: number, balls: number, ballsPerOver: number): string {
  return balls === 0 ? '—' : ((runs * ballsPerOver) / balls).toFixed(1);
}
