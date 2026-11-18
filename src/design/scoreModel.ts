import { chase, oversText } from '@/engine/replay';
import type { BallMark, MatchState } from '@/engine/types';
import { designById, readableOn, type Palette } from './themes';

/**
 * Everything the scoreboard shows, already decided: texts, and the colour of every chip.
 * The app's scoreboard (React Native) and the camera's burned-in scoreboard (canvas) both draw
 * from this, so the two can never disagree — and contrast is decided once, here.
 */
export interface Chip {
  label: string;
  bg: string;
  fg: string;
  border: string | null;
}

export interface ScoreModel {
  palette: Palette;
  corner: number;
  team: { short: string; name: string; colour: string; text: string };
  opponent: string;
  score: string;
  overs: string;
  batters: Array<{ name: string; runs: number; balls: number; onStrike: boolean }>;
  bowler: { name: string; figures: string } | null;
  chips: Chip[];
  /** The line under the bar: result, free hit, or what the chase needs. */
  banner: string | null;
}

export function chipFor(b: BallMark, p: Palette): Chip {
  switch (b.kind) {
    case 'six':
      return { label: b.label, bg: p.six, fg: readableOn(p.six), border: null };
    case 'four':
      return { label: b.label, bg: p.four, fg: readableOn(p.four), border: null };
    case 'wicket':
      return { label: b.label, bg: p.wicket, fg: readableOn(p.wicket), border: null };
    case 'extra':
      return { label: b.label, bg: p.accent, fg: readableOn(p.accent), border: null };
    case 'dot':
      // Outlined, so a dot reads on light and dark designs alike.
      return { label: '•', bg: 'transparent', fg: p.text, border: p.muted };
    default:
      return { label: b.label, bg: p.panel, fg: p.text, border: p.muted };
  }
}

export function scoreModel(state: MatchState, designId: string, teamColours: [string, string]): ScoreModel {
  const d = designById(designId);
  const p = d.palette;
  const inn = state.current;
  const bat = state.setup.teams[inn.batting];
  const bowl = state.setup.teams[inn.batting === 0 ? 1 : 0];
  const colour = teamColours[inn.batting];
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((x) => [x.id, x.name] as const)));
  const card = (id: string) => inn.batters.find((b) => b.player === id);
  const bowler = inn.bowlers.find((b) => b.player === inn.bowler);
  const need = chase(state);
  const recent: BallMark[] = inn.thisOver.length ? inn.thisOver : (inn.overs[inn.overs.length - 1] ?? []);
  const r = state.result;

  return {
    palette: p,
    corner: d.shape === 'pill' ? 999 : d.shape === 'soft' ? 14 : 3,
    team: { short: bat.short, name: bat.name, colour, text: readableOn(colour) },
    opponent: bowl.short,
    score: `${String(inn.runs)}-${String(inn.wickets)}`,
    overs: `${oversText(inn.legalBalls, state.setup.rules.ballsPerOver)} / ${String(state.setup.overs)}`,
    batters: [inn.striker, inn.nonStriker]
      .filter((id): id is string => !!id)
      .map((id, i) => ({ name: names.get(id) ?? '', runs: card(id)?.runs ?? 0, balls: card(id)?.balls ?? 0, onStrike: i === 0 && id === inn.striker })),
    bowler: bowler
      ? { name: names.get(bowler.player) ?? '', figures: `${String(bowler.wickets)}-${String(bowler.runs)} (${oversText(bowler.balls, state.setup.rules.ballsPerOver)})` }
      : null,
    chips: recent.map((b) => chipFor(b, p)),
    banner: r
      ? r.kind === 'won'
        ? `${state.setup.teams[r.winner].name} jeet gaye · ${String(r.margin)} ${r.by === 'runs' ? 'run' : 'wicket'} se`
        : r.kind === 'tie'
          ? 'Match tie'
          : 'Match roka gaya'
      : inn.freeHit
        ? 'FREE HIT'
        : need
          ? `${String(need.runs)} run chahiye · ${String(need.balls)} balls`
          : null,
  };
}

/** The ball that just happened, if it deserves a celebration. */
export function celebrationFor(b: BallMark | undefined, p: Palette): { label: string; colour: string } | null {
  if (!b) return null;
  if (b.kind === 'six') return { label: 'SIX!', colour: p.six };
  if (b.kind === 'four') return { label: 'FOUR!', colour: p.four };
  // Retiring is not a wicket taken; nothing to celebrate on the stream.
  if (b.kind === 'wicket' && b.dismissal !== 'retired') return { label: 'WICKET!', colour: p.wicket };
  return null;
}

/** Total deliveries so far — grows with each ball, shrinks on undo. */
export function deliveries(state: MatchState): number {
  return state.innings.reduce((n, i) => n + i.thisOver.length + i.overs.reduce((a, o) => a + o.length, 0), 0);
}

/**
 * The latest delivery of the match. The ball that ends the first innings also opens the second
 * (still empty), so the search walks back through earlier innings instead of stopping there.
 */
export function lastBall(state: MatchState): BallMark | undefined {
  for (let i = state.innings.length - 1; i >= 0; i--) {
    const inn = state.innings[i];
    if (!inn) continue;
    const last = inn.thisOver[inn.thisOver.length - 1] ?? inn.overs[inn.overs.length - 1]?.at(-1);
    if (last) return last;
  }
  return undefined;
}
