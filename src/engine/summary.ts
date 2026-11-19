import { highlights, highlightsText } from './highlights';
import { chase, oversText } from './replay';
import { playerOfTheMatch } from './potm';
import type { MatchEvent, MatchState } from './types';

/** A short scorecard for WhatsApp: totals, top batters and bowlers, and the result. */
export function summaryText(state: MatchState, link?: string, events?: readonly MatchEvent[]): string {
  const { setup } = state;
  const bpo = setup.rules.ballsPerOver;
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const lines: string[] = [`🏏 *${setup.teams[0].name} vs ${setup.teams[1].name}*`];

  for (const inn of state.innings) {
    if (inn.order.length === 0) continue;
    lines.push('', `*${setup.teams[inn.batting].name}: ${String(inn.runs)}/${String(inn.wickets)}* (${oversText(inn.legalBalls, bpo)} ov)`);
    const bats = [...inn.batters].sort((a, b) => b.runs - a.runs).slice(0, 3);
    for (const b of bats) lines.push(`  ${names.get(b.player) ?? ''} ${String(b.runs)}${b.out ? '' : '*'} (${String(b.balls)})`);
    const bowls = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs).slice(0, 2);
    for (const b of bowls) lines.push(`  ⚾ ${names.get(b.player) ?? ''} ${String(b.wickets)}/${String(b.runs)}`);
  }

  const r = state.result;
  if (r) {
    lines.push(
      '',
      r.kind === 'won'
        ? `🏆 ${setup.teams[r.winner].name} jeet gaye — ${String(r.margin)} ${r.by === 'runs' ? 'run' : 'wicket'} se`
        : r.kind === 'tie'
          ? '🤝 Match tie'
          : 'Match roka gaya',
    );
    const best = playerOfTheMatch(state, 1)[0];
    if (best) lines.push(`🏅 Player of the match: ${best.name} — ${best.reason}`);
  } else if (state.target !== null) {
    const need = chase(state);
    const team = setup.teams[state.current.batting].name;
    lines.push(
      '',
      need && state.current.legalBalls > 0
        ? `🎯 ${team} ko ${String(need.balls)} balls par ${String(need.runs)} run chahiye`
        : `🎯 Target: ${String(state.target)}`,
    );
  }
  // The best few moments, when the events are at hand (match screen).
  if (events?.length) {
    const top = highlightsText(setup, highlights(setup, events), 3).split('\n').slice(1);
    if (top.length) lines.push('', '⭐ Khaas lamhe', ...top);
  }
  if (link) lines.push('', `Live: ${link}`);
  lines.push('', '_Cricket with Moosa_');
  return lines.join('\n');
}
