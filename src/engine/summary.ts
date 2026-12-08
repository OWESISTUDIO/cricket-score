import { highlights, highlightsText } from './highlights';
import { chase, oversText } from './replay';
import { playerOfTheMatch } from './potm';
import type { MatchEvent, MatchSetup, MatchState, Toss } from './types';

/** The side that bats first after a toss. */
export const battingFirstAfter = (toss: Toss): 0 | 1 => (toss.chose === 'bat' ? toss.winner : toss.winner === 0 ? 1 : 0);

/** 'Team A won the toss and chose to bowl', or null for a match saved without a toss. */
export function tossText(setup: MatchSetup): string | null {
  if (!setup.toss) return null;
  const team = setup.teams[setup.toss.winner].name;
  return `${team} won the toss and chose to ${setup.toss.chose === 'bat' ? 'bat' : 'bowl'}`;
}

/** A short scorecard for WhatsApp: totals, top batters and bowlers, and the result. */
export function summaryText(state: MatchState, link?: string, events?: readonly MatchEvent[]): string {
  const { setup } = state;
  const bpo = setup.rules.ballsPerOver;
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const lines: string[] = [`🏏 *${setup.teams[0].name} vs ${setup.teams[1].name}*`];
  const toss = tossText(setup);
  if (toss) lines.push(`🪙 ${toss}`);

  for (const inn of state.innings) {
    if (inn.order.length === 0) continue;
    lines.push('', `*${setup.teams[inn.batting].name}${inn.superOver ? ' (Super Over)' : ''}: ${String(inn.runs)}/${String(inn.wickets)}* (${oversText(inn.legalBalls, bpo)} ov)`);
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
        ? r.superOver
          ? `🏆 Match tied — ${setup.teams[r.winner].name} won the Super Over`
          : `🏆 ${setup.teams[r.winner].name} won by ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'}`
        : r.kind === 'tie'
          ? '🤝 Match tied'
          : 'No result',
    );
    const best = playerOfTheMatch(state, 1)[0];
    if (best) lines.push(`🏅 Player of the match: ${best.name} — ${best.reason}`);
  } else if (state.target !== null) {
    const need = chase(state);
    const team = setup.teams[state.current.batting].name;
    lines.push(
      '',
      need && state.current.legalBalls > 0
        ? `🎯 ${team} need ${String(need.runs)} off ${String(need.balls)} balls`
        : `🎯 Target: ${String(state.target)}`,
    );
  }
  // The best few moments, when the events are at hand (match screen).
  if (events?.length) {
    const top = highlightsText(setup, highlights(setup, events), 3).split('\n').slice(1);
    if (top.length) lines.push('', '⭐ Key moments', ...top);
  }
  if (link) lines.push('', `Live: ${link}`);
  lines.push('', '_Cricket with Moosa_');
  return lines.join('\n');
}
