import type { BallMark, MatchState } from './types';

/**
 * One line of Roman Urdu commentary per delivery, newest first. Lines rotate by ball number
 * so the same event does not read the same way twice in a row.
 */
const pick = (options: string[], n: number) => options[n % options.length] ?? options[0] ?? '';

function line(b: BallMark, bat: string, bowl: string, n: number): string {
  switch (b.kind) {
    case 'six':
      return pick([`CHHAKKA! ${bat} ne ${bowl} ki ball maidan se bahar maar di!`, `SIX! ${bat} ka zabardast shot!`, `Upar se 6! ${bowl} sar pakar ke khare hain.`], n);
    case 'four':
      return pick([`CHAUKA! ${bat} ka khoobsurat shot boundary tak.`, `FOUR! Gap dhoond liya ${bat} ne.`, `4 run — ${bowl} ki ball seedhi rassi par.`], n);
    case 'wicket': {
      // Retiring is not a wicket taken by the bowler.
      if (b.dismissal === 'retired') return `${bat} retire ho kar wapas ja rahe hain.`;
      const how = b.dismissal === 'caught' ? 'catch out' : b.dismissal === 'bowled' ? 'bowled' : b.dismissal === 'runout' ? 'run out' : b.dismissal === 'lbw' ? 'LBW' : b.dismissal === 'stumped' ? 'stumped' : 'out';
      return pick([`OUT! ${bat} ${how} — ${bowl} ko wicket!`, `WICKET! ${bat} wapas pavilion, ${how}.`, `${bowl} ne kaam kar dikhaya — ${bat} ${how}!`], n);
    }
    case 'extra':
      return b.label.startsWith('Wd') ? `Wide! ${bowl} ki ball line se bahar.` : b.label.startsWith('Nb') ? `No-ball! Agli ball free hit.` : `${b.label} — extra run.`;
    case 'dot':
      return pick([`Dot ball. ${bowl} ki tight bowling.`, `Koi run nahi — ${bat} ne rok di.`, `${bowl} ka dabao barh raha hai.`], n);
    default:
      return b.runs === 1 ? `${bat} ne ek run le liya.` : `${String(b.runs)} run — ${bat} ki tez daud.`;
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
