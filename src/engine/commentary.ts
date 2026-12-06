import { oversText } from './replay';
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

export function commentary(state: MatchState, limit = 12): { over: string; text: string; kind: BallMark['kind'] }[] {
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bat = (id: string | undefined) => names.get(id ?? '') ?? 'Batter';
  const bowl = (id: string | undefined) => names.get(id ?? '') ?? 'Bowler';
  const bpo = state.setup.rules.ballsPerOver;
  // Collected oldest first, then reversed. A retirement is not a ball, so it has no mark to
  // hang a line on: it is placed from the fall of wickets, just after the last delivery
  // bowled before it. `sort` orders by time (higher = later in the match).
  const items: { sort: number; over: string; text: string; kind: BallMark['kind'] }[] = [];
  state.innings.forEach((inn, ii) => {
    const overs = [...inn.overs, inn.thisOver];
    overs.forEach((balls, o) => {
      let legal = 0;
      balls.forEach((b, i) => {
        if (b.legal) legal += 1;
        const ballNo = b.legal ? legal : legal + 1;
        items.push({ sort: ii * 1000000 + o * 10000 + i, over: `${String(o)}.${String(ballNo)}`, text: line(b, bat(b.batter), bowl(b.bowler), o * 7 + i), kind: b.kind });
      });
    });
    // The card alone cannot tell a retirement: the batter may have returned and been out
    // again, or be batting again — the fall of wickets carries the dismissal.
    for (const f of inn.fallOfWickets) {
      if (f.dismissal !== 'retired') continue;
      const overNo = Math.floor(f.balls / bpo);
      const target = f.balls % bpo;
      const marks = overs[overNo] ?? [];
      let legal = 0;
      let pos = -1; // index of the last delivery bowled before the retirement
      for (let i = 0; i < marks.length; i++) {
        if (marks[i]?.legal) legal += 1;
        if (legal <= target) pos = i;
        else break;
      }
      items.push({
        sort: ii * 1000000 + overNo * 10000 + pos + 0.5,
        over: oversText(f.balls, bpo),
        text: `${bat(f.player)} retires.`,
        kind: 'wicket',
      });
    }
  });
  return items
    .sort((a, b) => b.sort - a.sort)
    .slice(0, limit)
    .map(({ over, text, kind }) => ({ over, text, kind }));
}
