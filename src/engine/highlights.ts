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

/**
 * The moments worth showing again: boundaries, wickets, fifties and hundreds, five-wicket hauls,
 * innings ends and the result. Each event is compared with the state just before it, so the
 * milestones come from the real scorecard (no-ball runs off the bat included), never a guess.
 */
export function highlights(setup: MatchSetup, events: readonly MatchEvent[]): Moment[] {
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const name = (id: string | undefined) => names.get(id ?? '') ?? 'Player';
  const bpo = setup.rules.ballsPerOver;
  const out: Moment[] = [];
  let prev: MatchState = replay(setup, []);

  for (let k = 1; k <= events.length; k++) {
    const next = replay(setup, events.slice(0, k));
    const i = next.innings.length - 1;
    const inn = next.innings[i];
    if (!inn) {
      prev = next;
      continue;
    }
    const before = prev.innings[i];
    const over = oversText(inn.legalBalls, bpo);
    const at = (kind: MomentKind, title: string, text: string) => out.push({ innings: i, over, kind, title, text });

    if (marksOf(inn) > (before ? marksOf(before) : 0)) {
      const m = lastMark(inn);
      if (m?.kind === 'six') at('six', 'Chhakka', `${name(m.batter)} ne ${name(m.bowler)} ko chhakka maara.`);
      if (m?.kind === 'four') at('four', 'Chauka', `${name(m.batter)} ka chauka, ${name(m.bowler)} ki ball par.`);
      if (m?.kind === 'wicket') {
        const fell = inn.batters.find((b) => b.out && !before?.batters.find((p) => p.player === b.player)?.out);
        at('wicket', 'Wicket', `${name(fell?.player ?? m.batter)} out (${fell?.runs ?? 0}) — ${name(m.bowler)} ko wicket. Score ${inn.runs}/${inn.wickets}.`);
      }
    }
    for (const b of inn.batters) {
      const was = before?.batters.find((p) => p.player === b.player)?.runs ?? 0;
      if (was < 100 && b.runs >= 100) at('hundred', 'Century!', `${name(b.player)} ki century — ${b.runs} (${b.balls} balls).`);
      else if (was < 50 && b.runs >= 50) at('fifty', 'Half century', `${name(b.player)} ke 50 poore — ${b.runs} (${b.balls} balls).`);
    }
    for (const w of inn.bowlers) {
      const was = before?.bowlers.find((p) => p.player === w.player)?.wickets ?? 0;
      if (was < 5 && w.wickets >= 5) at('five-for', '5 wickets', `${name(w.player)} ke 5 wicket poore!`);
    }
    if (inn.closed && !before?.closed) {
      const team = setup.teams[inn.batting]?.name ?? 'Team';
      at('innings', 'Innings khatam', `${team}: ${inn.runs}/${inn.wickets} (${over} overs).`);
    }
    if (next.result && !prev.result) {
      const r = next.result;
      const text =
        r.kind === 'won'
          ? `${setup.teams[r.winner]?.name ?? 'Team'} ${r.margin} ${r.by === 'runs' ? 'run' : 'wicket'} se jeet gayi!`
          : r.kind === 'tie'
            ? 'Match tie ho gaya!'
            : 'Match ruk gaya.';
      at('result', 'Natija', text);
    }
    prev = next;
  }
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
