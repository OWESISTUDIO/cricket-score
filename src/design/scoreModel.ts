import { chase, oversText } from '@/engine/replay';
import type { BallMark, MatchState } from '@/engine/types';
import { sanitizeLogoUrl } from '@/team/teamLogo';
import { designById, readableOn, type Layout, type Palette } from './themes';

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
  layout: Layout;
  corner: number;
  team: { short: string; name: string; colour: string; text: string; /** Gallery-picked local logo, or null: never a remote URL. */ logo: string | null };
  opponent: string;
  /** The bowling side's team colour, for its badge on the TV bug. */
  opponentColour: string;
  /** The other side's gallery-picked local logo, or null. */
  opponentLogo: string | null;
  score: string;
  overs: string;
  batters: { name: string; runs: number; balls: number; onStrike: boolean }[];
  bowler: { name: string; figures: string } | null;
  chips: Chip[];
  /** The line under the bar: result, free hit, or what the chase needs. */
  banner: string | null;
  /** The single orange line under the TV bug's centre block, from the same facts as the
   * strip: the chase line when a target is set, the rates and partnership in the first
   * innings, the result once the match is done, FREE HIT while one is live. */
  bugStrip: string | null;
  /** The thin information strip under the bar, as on TV: rates, target, partnership. */
  strip: StripItem[];
}

export interface StripItem {
  text: string;
  /** Shown in the accent colour: the one thing that matters most right now. */
  hot: boolean;
}

/** A big moment for the full-width sweep: what happened, in whose colour, and who did it. */
export interface Moment {
  label: string;
  colour: string;
  sub: string;
  accent: string;
  /** For a wicket, how it fell (bowled, caught, lbw, runout, stumped…), so it gets its own animation. */
  how?: string;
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
  const strip = stripFor(state);

  return {
    palette: p,
    layout: d.layout,
    corner: d.shape === 'pill' ? 999 : d.shape === 'soft' ? 14 : 3,
    team: { short: bat.short, name: bat.name, colour, text: readableOn(colour), logo: sanitizeLogoUrl(bat.logoUrl) ?? null },
    opponent: bowl.short,
    opponentColour: teamColours[inn.batting === 0 ? 1 : 0],
    opponentLogo: sanitizeLogoUrl(bowl.logoUrl) ?? null,
    score: `${String(inn.runs)}-${String(inn.wickets)}`,
    overs: `${oversText(inn.legalBalls, state.setup.rules.ballsPerOver)} / ${String(state.setup.overs)}`,
    batters: [inn.striker, inn.nonStriker]
      .filter((id): id is string => !!id)
      .map((id, i) => ({ name: names.get(id) ?? '', runs: card(id)?.runs ?? 0, balls: card(id)?.balls ?? 0, onStrike: i === 0 && id === inn.striker })),
    bowler: bowler
      ? { name: names.get(bowler.player) ?? '', figures: `${String(bowler.wickets)}-${String(bowler.runs)} (${oversText(bowler.balls, state.setup.rules.ballsPerOver)})` }
      : null,
    chips: recent.map((b) => chipFor(b, p)),
    strip,
    bugStrip: bugStripFor(state, strip),
    banner: r
      ? r.kind === 'won'
        ? `${state.setup.teams[r.winner].name} won by ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'}`
        : r.kind === 'tie'
          ? 'Match tied'
          : 'No result'
      : inn.freeHit
        ? 'FREE HIT'
        : need
          ? `Need ${String(need.runs)} off ${String(need.balls)}`
          : null,
  };
}

const rate = (runs: number, balls: number, bpo: number) => (balls > 0 ? (runs * bpo) / balls : 0).toFixed(2);

/** CRR, and in a chase the target, what is needed and the required rate; the partnership. */
export function stripFor(state: MatchState): StripItem[] {
  const inn = state.current;
  const bpo = state.setup.rules.ballsPerOver;
  const r = state.result;
  if (r) {
    const text =
      r.kind === 'won'
        ? `${state.setup.teams[r.winner].name.toUpperCase()} WON BY ${String(r.margin)} ${r.by === 'runs' ? 'RUNS' : 'WICKETS'}`
        : r.kind === 'tie'
          ? 'MATCH TIED'
          : 'NO RESULT';
    return [{ text, hot: true }];
  }
  const out: StripItem[] = [];
  if (inn.freeHit) out.push({ text: 'FREE HIT', hot: true });
  const need = chase(state);
  if (need && state.target !== null) {
    out.push({ text: `NEED ${String(need.runs)} OFF ${String(need.balls)}`, hot: !inn.freeHit });
    out.push({ text: `TARGET ${String(state.target)}`, hot: false });
  }
  if (inn.legalBalls > 0) out.push({ text: `CRR ${rate(inn.runs, inn.legalBalls, bpo)}`, hot: false });
  if (need && need.balls > 0) out.push({ text: `RRR ${rate(need.runs, need.balls, bpo)}`, hot: false });
  // Last ball's timed speed, when the scorer marked it (ballSpeed.ts) — always an estimate.
  const lastBall = inn.thisOver[inn.thisOver.length - 1] ?? inn.overs[inn.overs.length - 1]?.at(-1);
  if (lastBall?.speedKmh) out.push({ text: `LAST BALL ${String(lastBall.speedKmh)} KM/H (EST)`, hot: false });
  const last = inn.fallOfWickets[inn.fallOfWickets.length - 1];
  const pRuns = inn.runs - (last?.runs ?? 0);
  const pBalls = inn.legalBalls - (last?.balls ?? 0);
  if (inn.legalBalls > 0) out.push({ text: `P'SHIP ${String(pRuns)} (${String(pBalls)})`, hot: false });
  return out;
}

/**
 * The TV bug's orange line, from the same facts as the strip (same source, same conditions):
 * the chase line "TARGET: N | NEED X OFF Y BALLS (RRR r)" when a target is set; in the first
 * innings the same items the strip shows (run rate, last ball's speed, partnership); the
 * result once the match is done; FREE HIT while one is live. Null when there is nothing to
 * say yet (no ball bowled in the first innings).
 */
export function bugStripFor(state: MatchState, strip: StripItem[]): string | null {
  if (state.result) return strip[0]?.text ?? null;
  if (state.current.freeHit) return 'FREE HIT';
  const need = chase(state);
  if (need && state.target !== null) {
    return `TARGET: ${String(state.target)} | NEED ${String(need.runs)} OFF ${String(need.balls)} BALLS (RRR ${need.rate.toFixed(2)})`;
  }
  return strip.length ? strip.map((s) => s.text).join(' · ') : null;
}

const HOW: Record<string, string> = {
  bowled: 'BOWLED',
  caught: 'CAUGHT',
  lbw: 'LBW',
  stumped: 'STUMPED',
  runout: 'RUN OUT',
  hitwicket: 'HIT WICKET',
  obstructing: 'OBSTRUCTING',
  handled: 'HANDLED BALL',
};

/**
 * The moment the last ball made, for the full-width sweep on the app and the stream: a fifty or
 * hundred first (it is the bigger story), then six, four, wicket. Retiring is not a wicket taken.
 */
export function momentFor(state: MatchState, p: Palette): Moment | null {
  for (let i = state.innings.length - 1; i >= 0; i--) {
    const inn = state.innings[i];
    if (!inn) continue;
    const b = inn.thisOver[inn.thisOver.length - 1] ?? inn.overs[inn.overs.length - 1]?.at(-1);
    if (!b) continue;
    const names = new Map(state.setup.teams.flatMap((t) => t.players.map((x) => [x.id, x.name] as const)));
    const card = inn.batters.find((c) => c.player === b.batter);
    const name = (names.get(b.batter ?? '') ?? '').toUpperCase();
    const gained = b.kind === 'run' || b.kind === 'four' || b.kind === 'six' ? b.runs : 0;
    if (card && gained > 0) {
      for (const [mark, label] of [[100, 'HUNDRED'], [50, 'FIFTY']] as const) {
        if (card.runs >= mark && card.runs - gained < mark) {
          return { label, colour: p.accent, sub: `${name} · ${String(card.runs)} (${String(card.balls)})`, accent: p.panel };
        }
      }
    }
    if (b.kind === 'six') return { label: 'SIX', colour: p.six, sub: name, accent: p.accent };
    if (b.kind === 'four') return { label: 'FOUR', colour: p.four, sub: name, accent: p.accent };
    if (b.kind === 'wicket' && b.dismissal !== 'retired') {
      const outId = inn.fallOfWickets[inn.fallOfWickets.length - 1]?.player ?? b.batter ?? '';
      const outCard = inn.batters.find((c) => c.player === outId);
      const who = (names.get(outId) ?? '').toUpperCase();
      const how = HOW[b.dismissal ?? ''] ?? 'OUT';
      return {
        label: 'WICKET',
        how: b.dismissal ?? 'out',
        colour: p.wicket,
        sub: outCard ? `${who} · ${how} · ${String(outCard.runs)} (${String(outCard.balls)})` : `${who} · ${how}`,
        accent: p.accent,
      };
    }
    return null;
  }
  return null;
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
