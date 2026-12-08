import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Player identity links (item 71). Players are identified in match data by
 * (team name, player name) — a match mints its own player ids, and My Teams
 * stores plain names — so a player who changes teams would normally start a
 * second, separate career in the rankings. The honest link is an EXPLICIT
 * one: when the organizer moves a player to another team from the team
 * editor ("player ko doosri team mein bhejo"), the move is recorded here as
 * a link between the (from team, name) and (to team, name) identities, and
 * career aggregates (rankings, the player stats card) merge the linked rows
 * into one person. Per-team stats (team history) never merge — they stay
 * about matches played FOR that team.
 *
 * The limit, stated plainly: a player typed FRESH into a second team (never
 * moved through the editor) is not linked — same-name matching alone would
 * merge different people who happen to share a name, which is worse.
 */
export interface PlayerLink {
  name: string;
  fromTeam: string;
  toTeam: string;
  at: number;
}

const KEY = 'cwm:player-links';
let links: PlayerLink[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function emit(): void {
  links = [...links];
  for (const l of listeners) l();
}

async function persist(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(links));
  } catch {
    // A failed save loses the newest link, never the app.
  }
}

export async function loadPlayerLinks(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      links = parsed.filter(
        (x): x is PlayerLink =>
          !!x && typeof x === 'object' && typeof (x as PlayerLink).name === 'string' && typeof (x as PlayerLink).fromTeam === 'string' && typeof (x as PlayerLink).toTeam === 'string',
      );
    }
  } catch {
    links = [];
  }
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function usePlayerLinks(): PlayerLink[] {
  return useSyncExternalStore(subscribe, () => links);
}

export function allPlayerLinks(): PlayerLink[] {
  return links;
}

/** Records a move; returns the updated list. Duplicate moves are ignored. */
export async function recordPlayerMove(name: string, fromTeam: string, toTeam: string): Promise<void> {
  void loadPlayerLinks();
  const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
  const link: PlayerLink = { name: clean(name), fromTeam: clean(fromTeam), toTeam: clean(toTeam), at: Date.now() };
  if (!link.name || !link.fromTeam || !link.toTeam || link.fromTeam.toLowerCase() === link.toTeam.toLowerCase()) return;
  if (links.some((l) => l.name.toLowerCase() === link.name.toLowerCase() && l.fromTeam.toLowerCase() === link.fromTeam.toLowerCase() && l.toTeam.toLowerCase() === link.toTeam.toLowerCase())) return;
  links = [...links, link];
  emit();
  await persist();
}
