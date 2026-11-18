import type { MatchState } from './types';

/**
 * A league: teams play each other once (round robin). Each fixture links to the match that was
 * scored for it; points and net run rate are derived from those matches, never typed in.
 */
export interface TournamentTeam {
  id: string;
  name: string;
  short: string;
}

export interface Fixture {
  id: string;
  round: number;
  home: string;
  away: string;
  matchId?: string;
}

export interface Tournament {
  id: string;
  name: string;
  overs: number;
  teams: TournamentTeam[];
  fixtures: Fixture[];
  createdAt: number;
}

export interface TableRow {
  team: TournamentTeam;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
}

/** Circle method: every team meets every other once; with an odd count one team rests each round. */
export function roundRobin(teamIds: readonly string[], makeId: () => string): Fixture[] {
  const ids: Array<string | null> = [...teamIds];
  if (ids.length % 2 === 1) ids.push(null);
  const n = ids.length;
  const fixtures: Fixture[] = [];
  for (let round = 0; round < n - 1; round++) {
    for (let i = 0; i < n / 2; i++) {
      const a = ids[i];
      const b = ids[n - 1 - i];
      if (a && b) fixtures.push({ id: makeId(), round: round + 1, home: round % 2 ? b : a, away: round % 2 ? a : b });
    }
    // Keep the first in place, rotate the rest one step.
    ids.splice(1, 0, ids.pop() ?? null);
  }
  return fixtures;
}

/**
 * Points: win 2, tie or abandoned 1 each, loss 0. NRR = runs scored per over − runs conceded per
 * over, where a side bowled out is charged its full quota of overs (the standard rule).
 */
export function pointsTable(t: Tournament, matchOf: (matchId: string) => MatchState | undefined): TableRow[] {
  const rows = new Map(t.teams.map((team) => [team.id, { team, played: 0, won: 0, lost: 0, tied: 0, points: 0, nrr: 0 }]));
  const runs = new Map<string, { for: number; ballsFor: number; against: number; ballsAgainst: number }>();
  const acc = (id: string) => {
    let r = runs.get(id);
    if (!r) runs.set(id, (r = { for: 0, ballsFor: 0, against: 0, ballsAgainst: 0 }));
    return r;
  };

  for (const f of t.fixtures) {
    const st = f.matchId ? matchOf(f.matchId) : undefined;
    if (!st?.result) continue;
    const side = [f.home, f.away] as const; // match team 0 = home, 1 = away
    const home = rows.get(f.home);
    const away = rows.get(f.away);
    if (!home || !away) continue;
    home.played += 1;
    away.played += 1;
    const r = st.result;
    if (r.kind === 'won') {
      const winner = rows.get(side[r.winner]);
      const loser = rows.get(side[r.winner === 0 ? 1 : 0]);
      if (winner) {
        winner.won += 1;
        winner.points += 2;
      }
      if (loser) loser.lost += 1;
    } else {
      home.tied += 1;
      away.tied += 1;
      home.points += 1;
      away.points += 1;
    }
    if (r.kind === 'abandoned') continue;
    const quota = st.setup.overs * st.setup.rules.ballsPerOver;
    for (const inn of st.innings) {
      const batting = side[inn.batting];
      const bowling = side[inn.batting === 0 ? 1 : 0];
      const size = st.setup.teams[inn.batting].players.length;
      const allOut = inn.wickets >= (st.setup.rules.lastManStands ? size : size - 1);
      const balls = allOut ? quota : inn.legalBalls;
      acc(batting).for += inn.runs;
      acc(batting).ballsFor += balls;
      acc(bowling).against += inn.runs;
      acc(bowling).ballsAgainst += balls;
    }
  }

  for (const [id, row] of rows) {
    const r = runs.get(id);
    if (r && r.ballsFor > 0 && r.ballsAgainst > 0) {
      row.nrr = (r.for * 6) / r.ballsFor - (r.against * 6) / r.ballsAgainst;
    }
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.nrr - a.nrr || a.team.name.localeCompare(b.team.name));
}
