import type { BallMark, MatchState } from './types';

/**
 * One line of commentary per delivery, newest first. Lines rotate by ball number
 * so the same event does not read the same way twice in a row.
 */
const pick = (options: string[], n: number) => options[n % options.length] ?? options[0] ?? '';

function line(b: BallMark, bat: string, bowl: string, n: number): string {
  switch (b.kind) {
    case 'six':
      return pick([`SIX! ${bat} sends ${bowl} out of the ground!`, `SIX! What a shot from ${bat}!`, `Over the top for 6!`], n);
    case 'four':
      return pick([`FOUR! Lovely shot from ${bat}.`, `FOUR! ${bat} finds the gap.`, `4 runs, off ${bowl}.`], n);
    case 'wicket': {
      // Retiring is not a wicket taken by the bowler.
      if (b.dismissal === 'retired') return `${bat} retires.`;
      const how = b.dismissal === 'caught' ? 'caught' : b.dismissal === 'bowled' ? 'bowled' : b.dismissal === 'runout' ? 'run out' : b.dismissal === 'lbw' ? 'LBW' : b.dismissal === 'stumped' ? 'stumped' : 'out';
      return pick([`OUT! ${bat} ${how}. Wicket for ${bowl}!`, `WICKET! ${bat} is ${how}.`, `${bowl} strikes: ${bat} ${how}!`], n);
    }
    case 'extra':
      return b.label.startsWith('Wd') ? `Wide from ${bowl}.` : b.label.startsWith('Nb') ? `No-ball! Free hit next.` : `${b.label}: extra runs.`;
    case 'dot':
      return pick([`Dot ball. Tight from ${bowl}.`, `No run. ${bat} defends.`, `${bowl} keeps it tight.`], n);
    default:
      return b.runs === 1 ? `${bat} takes a single.` : `${String(b.runs)} runs to ${bat}.`;
  }
}

export function commentary(state: MatchState, limit = 12): Array<{ over: string; text: string; kind: BallMark['kind'] }> {
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const out: Array<{ over: string; text: string; kind: BallMark['kind'] }> = [];
  for (let ii = state.innings.length - 1; ii >= 0 && out.length < limit; ii--) {
    const inn = state.innings[ii];
    if (!inn) continue;
    const overs = [...inn.overs, inn.thisOver];
    for (let o = overs.length - 1; o >= 0 && out.length < limit; o--) {
      const balls = overs[o] ?? [];
      let legal = balls.filter((b) => b.legal).length;
      for (let i = balls.length - 1; i >= 0 && out.length < limit; i--) {
        const b = balls[i];
        if (!b) continue;
        const ballNo = b.legal ? legal-- : legal + 1;
        out.push({ over: `${String(o)}.${String(ballNo)}`, text: line(b, names.get(b.batter ?? '') ?? 'Batter', names.get(b.bowler ?? '') ?? 'Bowler', o * 7 + i), kind: b.kind });
      }
    }
  }
  return out;
}
