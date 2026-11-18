import type { MatchState } from './types';

/**
 * Career numbers across every match on this phone. Players are matched by name (ignoring case
 * and extra spaces) because each match has its own player ids.
 */
export interface PlayerStats {
  name: string;
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  outs: number;
  highest: number;
  highestNotOut: boolean;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  bestWickets: number;
  bestRuns: number;
}

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export function playerStats(states: readonly MatchState[]): PlayerStats[] {
  const all = new Map<string, PlayerStats>();
  const get = (name: string): PlayerStats => {
    const k = key(name);
    let s = all.get(k);
    if (!s) {
      s = { name: name.trim(), matches: 0, innings: 0, runs: 0, balls: 0, fours: 0, sixes: 0, outs: 0, highest: 0, highestNotOut: false, wickets: 0, ballsBowled: 0, runsConceded: 0, bestWickets: 0, bestRuns: -1 };
      all.set(k, s);
    }
    return s;
  };

  for (const st of states) {
    const names = new Map(st.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
    const played = new Set<string>();
    for (const inn of st.innings) {
      for (const b of inn.batters) {
        const n = names.get(b.player);
        if (!n) continue;
        const s = get(n);
        played.add(key(n));
        s.innings += 1;
        s.runs += b.runs;
        s.balls += b.balls;
        s.fours += b.fours;
        s.sixes += b.sixes;
        if (b.out) s.outs += 1;
        if (b.runs > s.highest || (b.runs === s.highest && !b.out)) {
          s.highest = b.runs;
          s.highestNotOut = !b.out;
        }
      }
      for (const b of inn.bowlers) {
        const n = names.get(b.player);
        if (!n) continue;
        const s = get(n);
        played.add(key(n));
        s.wickets += b.wickets;
        s.ballsBowled += b.balls;
        s.runsConceded += b.runs;
        // bestRuns -1 means no spell recorded yet.
        if (s.bestRuns < 0 || b.wickets > s.bestWickets || (b.wickets === s.bestWickets && b.runs < s.bestRuns)) {
          s.bestWickets = b.wickets;
          s.bestRuns = b.runs;
        }
      }
    }
    for (const k of played) {
      const s = all.get(k);
      if (s) s.matches += 1;
    }
  }
  return [...all.values()];
}

export const battingAverage = (s: PlayerStats) => (s.outs ? s.runs / s.outs : s.runs);
export const strikeRate = (s: PlayerStats) => (s.balls ? (s.runs * 100) / s.balls : 0);
export const economy = (s: PlayerStats, ballsPerOver = 6) => (s.ballsBowled ? (s.runsConceded * ballsPerOver) / s.ballsBowled : 0);
