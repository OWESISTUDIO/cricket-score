import { playerOfTheMatch } from './potm';
import { playerStats } from './stats';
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
  /** Abandoned: a point each, but not a tie. */
  noResult: number;
  points: number;
  nrr: number;
}

/** Circle method: every team meets every other once; with an odd count one team rests each round. */
export function roundRobin(teamIds: readonly string[], makeId: () => string): Fixture[] {
  const ids: (string | null)[] = [...teamIds];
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

/** Team names compared ignoring case and extra spaces, so "Team  A" still matches "team a". */
const norm = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Points: win 2, tie or no result (abandoned) 1 each, loss 0. NRR = runs scored per over − runs conceded per
 * over, where a side bowled out or that declared is charged its full quota of overs (the standard rule).
 * A match's teams are matched to the fixture's teams by name, never by position; a match whose teams
 * do not match the fixture is left out of the table rather than credited to the wrong team.
 */
export function pointsTable(t: Tournament, matchOf: (matchId: string) => MatchState | undefined): TableRow[] {
  const rows = new Map(t.teams.map((team) => [team.id, { team, played: 0, won: 0, lost: 0, tied: 0, noResult: 0, points: 0, nrr: 0 }]));
  // Overs, not balls, so matches with different balls-per-over still add up correctly.
  const runs = new Map<string, { for: number; oversFor: number; against: number; oversAgainst: number }>();
  const acc = (id: string) => {
    let r = runs.get(id);
    if (!r) runs.set(id, (r = { for: 0, oversFor: 0, against: 0, oversAgainst: 0 }));
    return r;
  };

  for (const f of t.fixtures) {
    const st = f.matchId ? matchOf(f.matchId) : undefined;
    if (!st?.result) continue;
    const home = rows.get(f.home);
    const away = rows.get(f.away);
    if (!home || !away) continue;
    // Match the match's teams to the fixture's teams by name, not by position: the scorer
    // may have entered the sides in either order (toss, batting first). If a match's teams
    // do not match the fixture's teams, skip it — crediting the wrong team is worse than
    // leaving the fixture out of the table.
    const byName = new Map(
      [f.home, f.away].map((id) => [norm(rows.get(id)?.team.name ?? ''), id] as const),
    );
    const side = st.setup.teams.map((tm) => byName.get(norm(tm.name)));
    if (side[0] === undefined || side[1] === undefined || side[0] === side[1]) continue;
    const pair = side as [string, string];
    home.played += 1;
    away.played += 1;
    const r = st.result;
    if (r.kind === 'won') {
      const winner = rows.get(pair[r.winner]);
      const loser = rows.get(pair[r.winner === 0 ? 1 : 0]);
      if (winner) {
        winner.won += 1;
        winner.points += 2;
      }
      if (loser) loser.lost += 1;
    } else {
      const column = r.kind === 'tie' ? 'tied' : 'noResult';
      home[column] += 1;
      away[column] += 1;
      home.points += 1;
      away.points += 1;
    }
    if (r.kind === 'abandoned') continue;
    const bpo = st.setup.rules.ballsPerOver;
    const quota = st.setup.overs * bpo;
    for (const inn of st.innings) {
      const batting = pair[inn.batting];
      const bowling = pair[inn.batting === 0 ? 1 : 0];
      const size = st.setup.teams[inn.batting].players.length;
      const allOut = inn.wickets >= (st.setup.rules.lastManStands ? size : size - 1);
      // A side bowled out — or that declared — is charged its full quota of overs (standard rule).
      const overs = (allOut || inn.declared ? quota : inn.legalBalls) / bpo;
      acc(batting).for += inn.runs;
      acc(batting).oversFor += overs;
      acc(bowling).against += inn.runs;
      acc(bowling).oversAgainst += overs;
    }
  }

  for (const [id, row] of rows) {
    const r = runs.get(id);
    if (r && r.oversFor > 0 && r.oversAgainst > 0) {
      row.nrr = r.for / r.oversFor - r.against / r.oversAgainst;
    }
  }
  // Points, then net run rate, then wins, then name — the same order every time.
  return [...rows.values()].sort(
    (a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won || a.team.name.localeCompare(b.team.name),
  );
}

export interface Leaders {
  batters: { name: string; runs: number; balls: number }[];
  bowlers: { name: string; wickets: number; runs: number }[];
  /** Highest total of player-of-the-match scores across finished matches. */
  series: { name: string; score: number } | null;
}

/** Top run-scorers, wicket-takers and the player of the series, from the league's own matches. */
export function tournamentLeaders(t: Tournament, matchOf: (matchId: string) => MatchState | undefined, top = 5): Leaders {
  const states = t.fixtures.map((f) => (f.matchId ? matchOf(f.matchId) : undefined)).filter((s): s is MatchState => !!s);
  const stats = playerStats(states);
  const batters = stats
    .filter((s) => s.runs > 0)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls || a.name.localeCompare(b.name))
    .slice(0, top)
    .map((s) => ({ name: s.name, runs: s.runs, balls: s.balls }));
  const bowlers = stats
    .filter((s) => s.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded || a.name.localeCompare(b.name))
    .slice(0, top)
    .map((s) => ({ name: s.name, wickets: s.wickets, runs: s.runsConceded }));
  const total = new Map<string, { name: string; score: number }>();
  for (const st of states) {
    for (const p of playerOfTheMatch(st, Number.MAX_SAFE_INTEGER)) {
      const k = p.name.trim().toLowerCase();
      const cur = total.get(k) ?? { name: p.name.trim(), score: 0 };
      cur.score = Math.round((cur.score + p.score) * 10) / 10;
      total.set(k, cur);
    }
  }
  const series = [...total.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))[0] ?? null;
  return { batters, bowlers, series };
}
