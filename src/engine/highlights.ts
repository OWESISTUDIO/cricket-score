import { oversText, replay } from './replay';
import type { InningsState, MatchEvent, MatchSetup, MatchState } from './types';

export type MomentKind = 'four' | 'six' | 'wicket' | 'fifty' | 'hundred' | 'five-for' | 'innings' | 'result';

export interface Moment {
  innings: number;
  /** "12.3" after the ball, as the scorer sees it. */
  over: string;
  kind: MomentKind;
  title: string;
  text: string;
}

const marksOf = (inn: InningsState) => inn.overs.reduce((n, o) => n + o.length, 0) + inn.thisOver.length;
const lastMark = (inn: InningsState) => inn.thisOver[inn.thisOver.length - 1] ?? inn.overs[inn.overs.length - 1]?.at(-1);

/** Just what highlights compares between one event and the next. */
interface Snap {
  closed: boolean;
  marks: number;
  batters: Map<string, { runs: number; out: boolean }>;
  bowlers: Map<string, number>;
}
const snap = (inn: InningsState): Snap => ({
  closed: inn.closed,
  marks: marksOf(inn),
  batters: new Map(inn.batters.map((b) => [b.player, { runs: b.runs, out: Boolean(b.out) }])),
  bowlers: new Map(inn.bowlers.map((b) => [b.player, b.wickets])),
});

/**
 * The moments worth showing again: boundaries, wickets, fifties and hundreds, five-wicket hauls,
 * innings ends and the result. One pass over the match: after each event every open innings is
 * compared with a small copy of itself from before, so milestones come from the real scorecard
 * (no-ball runs off the bat included) — and the ball that ends the first innings, which also
 * opens the second, is still seen.
 */
export function highlights(setup: MatchSetup, events: readonly MatchEvent[]): Moment[] {
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const name = (id: string | undefined) => names.get(id ?? '') ?? 'Player';
  const bpo = setup.rules.ballsPerOver;
  const out: Moment[] = [];
  const prev: (Snap | undefined)[] = [];
  let hadResult = false;

  const check = (cur: InningsState, was: Snap | undefined, k: number) => {
    const over = oversText(cur.legalBalls, bpo);
    const add = (kind: MomentKind, title: string, text: string) => out.push({ innings: k, over, kind, title, text });
    if (marksOf(cur) > (was?.marks ?? 0)) {
      const m = lastMark(cur);
      if (m?.kind === 'six') add('six', 'Six', `${name(m.batter)} hits ${name(m.bowler)} for six.`);
      if (m?.kind === 'four') add('four', 'Four', `${name(m.batter)} hits ${name(m.bowler)} for four.`);
      if (m?.kind === 'wicket' && m?.dismissal !== 'retired') {
        const fell = cur.batters.find((b) => b.out && !was?.batters.get(b.player)?.out);
        add('wicket', 'Wicket', `${name(fell?.player ?? m.batter)} out (${String(fell?.runs ?? 0)}) — wicket for ${name(m.bowler)}. Score ${String(cur.runs)}/${String(cur.wickets)}.`);
      }
    }
    for (const b of cur.batters) {
      const runs = was?.batters.get(b.player)?.runs ?? 0;
      if (runs < 100 && b.runs >= 100) add('hundred', 'Century!', `${name(b.player)} reaches a century: ${String(b.runs)} (${String(b.balls)} balls).`);
      else if (runs < 50 && b.runs >= 50) add('fifty', 'Fifty', `${name(b.player)} reaches 50: ${String(b.runs)} (${String(b.balls)} balls).`);
    }
    for (const w of cur.bowlers) {
      const had = was?.bowlers.get(w.player) ?? 0;
      if (had < 5 && w.wickets >= 5) add('five-for', '5 wickets', `${name(w.player)} takes 5 wickets!`);
    }
    if (cur.closed && !was?.closed) {
      const team = setup.teams[cur.batting]?.name ?? 'Team';
      add('innings', 'Innings over', `${team}: ${String(cur.runs)}/${String(cur.wickets)} (${over} overs).`);
    }
  };

  replay(setup, events, (next: MatchState) => {
    next.innings.forEach((cur, k) => {
      const was = prev[k];
      if (was?.closed) return; // a finished innings never changes again
      check(cur, was, k);
      prev[k] = snap(cur);
    });
    if (next.result && !hadResult) {
      hadResult = true;
      const r = next.result;
      const text =
        r.kind === 'won'
          ? r.superOver
            ? `Match tied — ${setup.teams[r.winner]?.name ?? 'Team'} won the Super Over!`
            : `${setup.teams[r.winner]?.name ?? 'Team'} won by ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'}!`
          : r.kind === 'tie'
            ? 'Match tied!'
            : 'No result.';
      const k = next.innings.length - 1;
      out.push({ innings: k, over: oversText(next.innings[k]?.legalBalls ?? 0, bpo), kind: 'result', title: 'Result', text });
    }
  });
  return out;
}

/** The best moments as a short WhatsApp message. */
export function highlightsText(setup: MatchSetup, moments: readonly Moment[], limit = 10): string {
  const rank: Record<MomentKind, number> = { result: 0, hundred: 1, 'five-for': 2, fifty: 3, wicket: 4, six: 5, innings: 6, four: 7 };
  const top = [...moments]
    .map((m, order) => ({ m, order }))
    .sort((a, b) => rank[a.m.kind] - rank[b.m.kind] || a.order - b.order)
    .slice(0, limit)
    .sort((a, b) => a.order - b.order)
    .map(({ m }) => `• ${m.over} — ${m.text}`);
  return [`*${setup.teams[0]?.name ?? ''} vs ${setup.teams[1]?.name ?? ''} — Highlights*`, ...top].join('\n');
}
