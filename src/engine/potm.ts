import type { MatchState, PlayerId } from './types';

export interface PotmPick {
  player: PlayerId;
  name: string;
  team: 0 | 1;
  score: number;
  /** "64 (38) and 2/18" */
  reason: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Player of the match, picked from the finished scorecard. Batting: runs, plus a bonus or penalty
 * for scoring faster or slower than a run a ball. Bowling: 20 a wicket, 5 a maiden, plus a bonus
 * for conceding less than 1.25 a ball (7.5 an over). Players on the winning side get 10% more.
 * Ties go to more wickets, then more runs, then the earlier name in the team list — so the same
 * match always gives the same answer. Nothing until the match has a result (not abandoned).
 */
export function playerOfTheMatch(state: MatchState, top = 3): PotmPick[] {
  const r = state.result;
  if (!r || r.kind === 'abandoned') return [];
  const { setup } = state;
  const order = new Map<PlayerId, { name: string; team: 0 | 1; at: number }>();
  setup.teams.forEach((t, team) =>
    t.players.forEach((p, i) => order.set(p.id, { name: p.name, team: team as 0 | 1, at: team * 100 + i })),
  );

  const tally = new Map<PlayerId, { runs: number; balls: number; out: boolean; batted: boolean; wkts: number; conceded: number; bowled: number; maidens: number }>();
  const get = (id: PlayerId) => {
    let t = tally.get(id);
    if (!t) tally.set(id, (t = { runs: 0, balls: 0, out: false, batted: false, wkts: 0, conceded: 0, bowled: 0, maidens: 0 }));
    return t;
  };
  for (const inn of state.innings) {
    for (const b of inn.batters) {
      const t = get(b.player);
      t.runs += b.runs;
      t.balls += b.balls;
      t.out ||= Boolean(b.out);
      t.batted = true;
    }
    for (const w of inn.bowlers) {
      const t = get(w.player);
      t.wkts += w.wickets;
      t.conceded += w.runs;
      t.bowled += w.balls;
      t.maidens += w.maidens;
    }
  }

  const picks: Array<PotmPick & { wkts: number; runs: number; at: number }> = [];
  for (const [player, t] of tally) {
    const who = order.get(player);
    if (!who) continue;
    const bat = t.batted ? t.runs + clamp((t.runs - t.balls) * 0.5, -10, 25) : 0;
    const bowl = t.bowled > 0 ? t.wkts * 20 + t.maidens * 5 + clamp((t.bowled * 1.25 - t.conceded) * 0.5, -15, 15) : 0;
    const won = r.kind === 'won' && r.winner === who.team;
    const score = Math.round((bat + bowl) * (won ? 1.1 : 1) * 10) / 10;
    const parts: string[] = [];
    if (t.batted && (t.balls > 0 || t.runs > 0)) parts.push(`${String(t.runs)}${t.out ? '' : '*'} (${String(t.balls)})`);
    if (t.bowled > 0 && (t.wkts > 0 || parts.length === 0)) parts.push(`${String(t.wkts)}/${String(t.conceded)}`);
    picks.push({ player, name: who.name, team: who.team, score, reason: parts.join(' and '), wkts: t.wkts, runs: t.runs, at: who.at });
  }
  return picks
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || b.wkts - a.wkts || b.runs - a.runs || a.at - b.at)
    .slice(0, top)
    .map(({ player, name, team, score, reason }) => ({ player, name, team, score, reason }));
}
