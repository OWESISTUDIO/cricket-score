import type { StoredMatch } from './matches';

export interface MatchForm {
  names: [string, string];
  players: [string, string];
  count: number;
  overs: string;
  freeHit: boolean;
  lastManStands: boolean;
  wideRuns: 0 | 1;
  designId: string;
  colours: [string, string];
}

/** Names the app filled in itself ("Player 7") are not typed again. */
const typedOnly = (names: string[]) => names.filter((n) => !/^Player \d+$/.test(n)).join('\n');

/** The new-match form filled from an earlier match: same sides, players, overs, rules and look. */
export function formFromMatch(m: StoredMatch): MatchForm {
  const [a, b] = m.setup.teams;
  return {
    names: [a.name, b.name],
    players: [typedOnly(a.players.map((p) => p.name)), typedOnly(b.players.map((p) => p.name))],
    count: Math.max(a.players.length, b.players.length),
    overs: String(m.setup.overs),
    freeHit: m.setup.rules.freeHit,
    lastManStands: m.setup.rules.lastManStands,
    wideRuns: m.setup.rules.wideRuns === 0 ? 0 : 1,
    designId: m.designId,
    colours: m.teamColours,
  };
}
