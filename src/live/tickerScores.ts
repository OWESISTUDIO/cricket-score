import type { Tournament } from '@/engine/tournament';
import type { PublicCard } from './sync';

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The ticker segments for OTHER live matches in the same tournament
 * (item 51). The public directory cards carry no tournament id, so a card
 * counts as a tournament match when its two teams are exactly a fixture
 * pairing of this tournament — the honest join the published data allows.
 * The host's own match (same code) and cards with no score yet are skipped.
 * Each segment is the card's own score line plus the other side's short
 * name, e.g. "CK 124/3 (14.2) v DD".
 */
export function tournamentTickerScores(cards: readonly PublicCard[], tournament: Tournament, ownCode: string): string[] {
  const pairings = new Set(
    tournament.fixtures.map((f) => {
      const a = tournament.teams.find((t) => t.id === f.home)?.name ?? '';
      const b = tournament.teams.find((t) => t.id === f.away)?.name ?? '';
      return [a, b].sort().join('|').toLowerCase();
    }),
  );
  const out: string[] = [];
  for (const card of cards) {
    if (card.code.toUpperCase() === ownCode.toUpperCase()) continue;
    if (!card.score.trim()) continue;
    const key = [card.teams[0].name, card.teams[1].name].sort().join('|').toLowerCase();
    if (!pairings.has(key)) continue;
    const battingShort = card.score.split(' ')[0] ?? '';
    const other = same(card.teams[0].short, battingShort) ? card.teams[1] : card.teams[0];
    out.push(`${card.score} v ${other.short}`);
  }
  return out;
}

/** The full ticker text: the host's own text first, then the other scores. */
export function composeTicker(ownText: string, segments: readonly string[]): string {
  const parts = [ownText.trim(), ...segments].filter((s) => s.length > 0);
  return parts.join('  •  ');
}
