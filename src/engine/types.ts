/**
 * Cricket scoring model. A match is its setup plus an ordered list of events; every number on
 * screen (score, cards, who is on strike, result) is derived from those events by `replay`.
 * Undo is "drop the last event". Nothing is ever patched in place, so the score cannot drift.
 */

export type PlayerId = string;

export interface Player {
  id: PlayerId;
  name: string;
}

export interface TeamSetup {
  name: string;
  short: string;
  /**
   * Gallery-picked local logo image, never a remote URL: the scorer chooses it from
   * the device gallery and it is stored as a local file URI (see `src/team/teamLogo.ts`).
   * Anything remote is treated as absent wherever the logo is read.
   */
  logoUrl?: string;
  players: Player[];
}

export interface Rules {
  /** Legal deliveries per over. */
  ballsPerOver: number;
  /** Penalty runs for a wide / no-ball (usually 1). */
  wideRuns: number;
  noBallRuns: number;
  /** The ball after a no-ball is a free hit. */
  freeHit: boolean;
  /** The last batter may bat alone (common in tape-ball cricket). */
  lastManStands: boolean;
}

export const DEFAULT_RULES: Rules = {
  ballsPerOver: 6,
  wideRuns: 1,
  noBallRuns: 1,
  freeHit: true,
  lastManStands: false,
};

export interface MatchSetup {
  id: string;
  title: string;
  teams: [TeamSetup, TeamSetup];
  /** Overs per innings. */
  overs: number;
  /** Index of the team batting first. */
  battingFirst: 0 | 1;
  rules: Rules;
  /** Who won the toss and what they chose. Older matches have none. */
  toss?: Toss;
}

export interface Toss {
  winner: 0 | 1;
  chose: 'bat' | 'bowl';
}

export type Extra = 'wide' | 'noball' | 'bye' | 'legbye';

/** On a no-ball, the runs taken were off the bat, or byes / leg-byes. */
export type NoBallRunsFrom = 'bat' | 'bye' | 'legbye';

export type DismissalKind =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'stumped'
  | 'runout'
  | 'hitwicket'
  | 'obstructing'
  | 'handled'
  | 'retired';

export interface Wicket {
  kind: DismissalKind;
  /** Who is out (for a run out this may be the non-striker). */
  out: PlayerId;
  fielder?: PlayerId;
}

export type MatchEvent =
  | { type: 'openers'; striker: PlayerId; nonStriker: PlayerId; bowler: PlayerId }
  | {
      type: 'ball';
      /** Runs run or hit. For a wide: runs run after the wide (not the penalty). */
      runs: number;
      extra?: Extra;
      noBallRunsFrom?: NoBallRunsFrom;
      /** A boundary off the bat (or 4 byes/leg-byes). Runs must equal 4 or 6. */
      boundary?: boolean;
      wicket?: Wicket;
      /** Estimated release speed, km/h (see src/engine/ballSpeed.ts). */
      speedKmh?: number;
    }
  | { type: 'batter'; player: PlayerId; onStrike: boolean }
  | { type: 'bowler'; player: PlayerId }
  | { type: 'swap' }
  | { type: 'end-innings'; reason: 'declared' | 'abandoned' };

export interface BatterCard {
  player: PlayerId;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out?: Wicket & { bowler: PlayerId };
}

export interface BowlerCard {
  player: PlayerId;
  balls: number;
  runs: number;
  wickets: number;
  maidens: number;
  wides: number;
  noballs: number;
}

/** One delivery as shown in "this over": "1", "4", "W", "Wd", "Nb+4", "2Lb". */
export interface BallMark {
  label: string;
  legal: boolean;
  runs: number;
  kind: 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra';
  /** Who faced and who bowled — for commentary and highlights. */
  batter?: PlayerId;
  bowler?: PlayerId;
  /** Set on a wicket ball: how the batter was out. */
  dismissal?: DismissalKind;
  /**
   * Estimated release speed, km/h (see src/engine/ballSpeed.ts) — measured by the
   * scorer marking release and arrival. Always shown with "Est."; absent when the
   * ball was not timed.
   */
  speedKmh?: number;
}

export interface InningsState {
  batting: 0 | 1;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: { wide: number; noball: number; bye: number; legbye: number };
  batters: BatterCard[];
  bowlers: BowlerCard[];
  /** Batting order as they came in. */
  order: PlayerId[];
  striker: PlayerId | null;
  nonStriker: PlayerId | null;
  bowler: PlayerId | null;
  freeHit: boolean;
  /** Balls of the over in progress (and the last completed over until the next ball). */
  thisOver: BallMark[];
  overs: BallMark[][];
  fallOfWickets: { wicket: number; runs: number; balls: number; player: PlayerId; dismissal?: DismissalKind }[];
  /** What the scorer must do next before another ball can be recorded. */
  needs: 'openers' | 'batter' | 'bowler' | null;
  lastOverBowler: PlayerId | null;
  closed: boolean;
  /** Closed by declaration (an 'end-innings' event with reason 'declared'). NRR charges a declared innings its full quota of overs. */
  declared?: boolean;
}

export type Result =
  | { kind: 'won'; winner: 0 | 1; by: 'runs' | 'wickets'; margin: number }
  | { kind: 'tie' }
  | { kind: 'abandoned' };

export interface MatchState {
  setup: MatchSetup;
  innings: InningsState[];
  current: InningsState;
  target: number | null;
  result: Result | null;
}
