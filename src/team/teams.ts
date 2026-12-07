import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { StoredMatch } from '@/store/matches';
import { newUid } from '@/live/random';
import { teamsFromMatches } from '@/team/myTeams';
import { sanitizeLogoUrl } from '@/team/teamLogo';

/**
 * My Teams: the phone's own saved teams, kept apart from matches.
 *
 * A team is created here (the Teams screen) or when a match is created with a team
 * name the phone has never seen (the match setup saves it, so the next match can
 * pick it with its players already filled in). Teams are keyed by name
 * (case-insensitive) — "Royal XI" and "royal xi" are one team, and the best-cased
 * spelling wins the display name (same rule as `teamsFromMatches`).
 */

/** A saved team. `colour` is the badge colour for the initials fallback; `logoUrl` is a gallery-picked local image, never a remote URL. */
export interface StoredTeam {
  id: string;
  name: string;
  colour: string;
  logoUrl?: string;
  /** Player names, in the order they were added. */
  players: string[];
  /** Optional, and always one of `players` — the store drops a name that is not a player. */
  captain?: string;
  wicketKeeper?: string;
  updatedAt: number;
}

export interface TeamInput {
  name: string;
  colour?: string;
  logoUrl?: string;
  players?: string[];
  captain?: string;
  wicketKeeper?: string;
}

const KEY = 'cwm:teams';
/** Last good copy of the list, written after the main record on every save. */
const BACKUP_KEY = 'cwm:teams:backup';
/** Set once the teams already in saved matches have been imported into this store. */
const MIGRATED_KEY = 'cwm:teams:migrated';

export const DEFAULT_TEAM_COLOUR = '#D62828';

let list: StoredTeam[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function emit(): void {
  list = [...list];
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useTeams(): StoredTeam[] {
  return useSyncExternalStore(subscribe, () => list);
}

export function useTeam(id: string | undefined): StoredTeam | undefined {
  const all = useSyncExternalStore(subscribe, () => list);
  return all.find((t) => t.id === id);
}

export function allTeams(): StoredTeam[] {
  return [...list];
}

export function getTeam(id: string): StoredTeam | undefined {
  return list.find((t) => t.id === id);
}

/** "Royal XI" → "royal xi": the key a team is deduplicated on. */
export function teamKey(name: string): string {
  return name.trim().toLowerCase();
}

/** How many capital letters a name has — the best-cased spelling wins the display name. */
const upper = (s: string) => [...s].filter((ch) => ch >= 'A' && ch <= 'Z').length;

/** Player names, trimmed, de-duplicated (case-insensitive, first spelling kept), empties dropped. */
export function cleanPlayers(names: readonly string[] | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const n of names ?? []) {
    const name = n.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/**
 * Merge `incoming` into `existing` (same team, new information): the union of the
 * players, the better-cased name, and the newest colour/logo when given. Captain and
 * wicket keeper survive only when they are still players of the merged team.
 */
export function mergeTeams(existing: StoredTeam, incoming: TeamInput): StoredTeam {
  const players = cleanPlayers([...existing.players, ...(incoming.players ?? [])]);
  const name = upper(incoming.name.trim()) > upper(existing.name) ? incoming.name.trim() : existing.name;
  const colour = incoming.colour?.trim() || existing.colour;
  const logo = sanitizeLogoUrl(incoming.logoUrl) ?? existing.logoUrl;
  const captain = incoming.captain?.trim();
  const wicketKeeper = incoming.wicketKeeper?.trim();
  const next: StoredTeam = {
    ...existing,
    name,
    colour,
    players,
    updatedAt: Date.now(),
  };
  if (logo) next.logoUrl = logo;
  else delete next.logoUrl;
  const cap = captain && players.some((p) => p.toLowerCase() === captain.toLowerCase()) ? players.find((p) => p.toLowerCase() === captain.toLowerCase()) : undefined;
  const wk = wicketKeeper && players.some((p) => p.toLowerCase() === wicketKeeper.toLowerCase()) ? players.find((p) => p.toLowerCase() === wicketKeeper.toLowerCase()) : undefined;
  if (cap) next.captain = cap;
  else delete next.captain;
  if (wk) next.wicketKeeper = wk;
  else delete next.wicketKeeper;
  return next;
}

/** A stored team whole enough to show; anything else is skipped, never shown. */
export function isUsableTeam(x: unknown): x is StoredTeam {
  const t = x as Partial<StoredTeam> | null;
  return (
    !!t &&
    typeof t.id === 'string' &&
    typeof t.name === 'string' &&
    t.name.trim().length > 0 &&
    typeof t.colour === 'string' &&
    Array.isArray(t.players) &&
    t.players.every((p) => typeof p === 'string')
  );
}

/** The usable teams in a saved JSON list, or null when the text is unreadable. */
function parseTeams(raw: string | null): StoredTeam[] | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(isUsableTeam).map((t) => ({
      ...t,
      name: t.name.trim(),
      players: cleanPlayers(t.players),
      logoUrl: sanitizeLogoUrl(t.logoUrl),
      captain: t.captain && t.players.some((p) => p.toLowerCase() === t.captain?.toLowerCase()) ? t.captain : undefined,
      wicketKeeper: t.wicketKeeper && t.players.some((p) => p.toLowerCase() === t.wicketKeeper?.toLowerCase()) ? t.wicketKeeper : undefined,
    }));
  } catch {
    return null;
  }
}

async function persist(): Promise<void> {
  // Same pattern as tournaments: the backup key holds the last good list, so a crash
  // mid-write falls back to it instead of losing every team.
  const text = JSON.stringify(list);
  await AsyncStorage.setItem(KEY, text);
  await AsyncStorage.setItem(BACKUP_KEY, text);
}

export async function loadTeams(matches?: StoredMatch[]): Promise<void> {
  if (loaded) return;
  const raw = await AsyncStorage.getItem(KEY);
  const parsed = parseTeams(raw);
  if (parsed) {
    list = parsed;
  } else if (raw) {
    const fromBackup = parseTeams(await AsyncStorage.getItem(BACKUP_KEY));
    if (fromBackup) {
      list = fromBackup;
    } else {
      await AsyncStorage.setItem(`${KEY}:damaged:${String(Date.now())}`, raw);
      list = [];
    }
  } else {
    list = [];
  }
  // First run with matches on the phone: import the teams already in those matches,
  // so a user with matches does not start with an empty Teams screen. A stored team
  // is never overwritten by a migrated one — the stored one wins, the match's players
  // are merged in.
  const migrated = await AsyncStorage.getItem(MIGRATED_KEY);
  if (!migrated && matches) {
    const fromMatches = teamsFromMatches(matches).map((t) => ({
      name: t.name,
      colour: t.colour,
      logoUrl: t.logoUrl ?? undefined,
      players: t.players,
    }));
    let changed = false;
    for (const input of fromMatches) {
      const key = teamKey(input.name);
      const existing = list.find((t) => teamKey(t.name) === key);
      if (existing) {
        const merged = mergeTeams(existing, input);
        // mergeTeams always returns a new object, so compare the fields that matter.
        const changedFields =
          merged.name !== existing.name ||
          merged.colour !== existing.colour ||
          merged.logoUrl !== existing.logoUrl ||
          merged.players.length !== existing.players.length ||
          merged.players.some((p, i) => p !== existing.players[i]);
        if (changedFields) {
          list = list.map((t) => (t === existing ? merged : t));
          changed = true;
        }
      } else {
        list = [...list, { id: newUid(), ...input, players: cleanPlayers(input.players), updatedAt: Date.now() }];
        changed = true;
      }
    }
    await AsyncStorage.setItem(MIGRATED_KEY, '1');
    if (changed) await persist();
  }
  loaded = true;
  emit();
}

/** The teams in `matches`, as stored teams (the migration, pure — no storage). */
export function teamsFromMatchesForMigration(matches: StoredMatch[]): TeamInput[] {
  return teamsFromMatches(matches).map((t) => ({
    name: t.name,
    colour: t.colour,
    logoUrl: t.logoUrl ?? undefined,
    players: t.players,
  }));
}

function buildTeam(input: TeamInput): StoredTeam {
  const players = cleanPlayers(input.players);
  const team: StoredTeam = {
    id: newUid(),
    name: input.name.trim(),
    colour: input.colour?.trim() || DEFAULT_TEAM_COLOUR,
    players,
    updatedAt: Date.now(),
  };
  const logo = sanitizeLogoUrl(input.logoUrl);
  if (logo) team.logoUrl = logo;
  const cap = input.captain?.trim();
  if (cap && players.some((p) => p.toLowerCase() === cap.toLowerCase())) team.captain = players.find((p) => p.toLowerCase() === cap.toLowerCase());
  const wk = input.wicketKeeper?.trim();
  if (wk && players.some((p) => p.toLowerCase() === wk.toLowerCase())) team.wicketKeeper = players.find((p) => p.toLowerCase() === wk.toLowerCase());
  return team;
}

/** Create a team. The name must not be blank and must not already be a team (case-insensitive). */
export async function createTeam(input: TeamInput): Promise<StoredTeam> {
  const name = input.name.trim();
  if (!name) throw new Error('Team name is required.');
  if (list.some((t) => teamKey(t.name) === teamKey(name))) throw new Error('A team with this name already exists.');
  const team = buildTeam({ ...input, name });
  list = [...list, team];
  emit();
  await persist();
  return team;
}

/** Replace a team's fields. The name must not be blank and must not collide with another team. */
export async function updateTeam(id: string, input: TeamInput): Promise<StoredTeam> {
  const existing = list.find((t) => t.id === id);
  if (!existing) throw new Error('Team not found.');
  const name = input.name.trim();
  if (!name) throw new Error('Team name is required.');
  if (list.some((t) => t.id !== id && teamKey(t.name) === teamKey(name))) throw new Error('A team with this name already exists.');
  const next = buildTeam({ ...input, name });
  next.id = id;
  next.updatedAt = Date.now();
  list = list.map((t) => (t.id === id ? next : t));
  emit();
  await persist();
  return next;
}

export async function deleteTeam(id: string): Promise<void> {
  if (!list.some((t) => t.id === id)) return;
  list = list.filter((t) => t.id !== id);
  emit();
  await persist();
}

/**
 * The match-setup path: a team typed or picked while creating a match. An existing
 * team (same name) gets the new players merged in and its logo/colour refreshed; a
 * new name is saved as a team. Returns the stored team.
 */
export async function upsertTeam(input: TeamInput): Promise<StoredTeam> {
  const name = input.name.trim();
  if (!name) throw new Error('Team name is required.');
  const existing = list.find((t) => teamKey(t.name) === teamKey(name));
  if (existing) {
    const merged = mergeTeams(existing, input);
    list = list.map((t) => (t.id === existing.id ? merged : t));
    emit();
    await persist();
    return merged;
  }
  const team = buildTeam({ ...input, name });
  list = [...list, team];
  emit();
  await persist();
  return team;
}

/** What the match setup fills in when a saved team is picked: name, players, logo, colour. */
export function prefillFromTeam(team: StoredTeam): { name: string; playersText: string; logoUrl: string; colour: string } {
  return {
    name: team.name,
    playersText: team.players.join('\n'),
    logoUrl: team.logoUrl ?? '',
    colour: team.colour,
  };
}

/** The teams whose name matches the search, as typed (case-insensitive, substring). */
export function filterTeams(teams: readonly StoredTeam[], query: string): StoredTeam[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...teams];
  return teams.filter((t) => t.name.toLowerCase().includes(needle));
}
