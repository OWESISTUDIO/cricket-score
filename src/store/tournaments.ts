import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { doubleRoundRobin, groupRoundRobin, roundRobin, seriesFixtures, type Fixture, type Tournament } from '@/engine/tournament';
import { newUid } from '@/live/random';

/** Tournaments kept on the phone. Small, so the whole list is one record. */
const KEY = 'cwm:tournaments';
/** Last good copy of the list, written after the main record on every save. */
const BACKUP_KEY = 'cwm:tournaments:backup';
let list: Tournament[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const uid = newUid;

function emit(): void {
  list = [...list];
  for (const l of listeners) l();
}

/** A stored tournament whole enough to show; anything else is skipped, never shown. */
export function isUsableTournament(x: unknown): x is Tournament {
  const t = x as Partial<Tournament> | null;
  return (
    !!t &&
    typeof t.id === 'string' &&
    typeof t.name === 'string' &&
    (t.kind === undefined || t.kind === 'league' || t.kind === 'series') &&
    (t.isPublic === undefined || typeof t.isPublic === 'boolean') &&
    (t.format === undefined || t.format === 'league' || t.format === 'double' || t.format === 'groups') &&
    typeof t.overs === 'number' &&
    Number.isFinite(t.overs) &&
    Array.isArray(t.teams) &&
    t.teams.every((tm) => typeof tm?.id === 'string' && typeof tm?.name === 'string' && typeof tm?.short === 'string') &&
    Array.isArray(t.fixtures) &&
    t.fixtures.every(
      (f) =>
        typeof f?.id === 'string' &&
        typeof f?.round === 'number' &&
        typeof f?.home === 'string' &&
        typeof f?.away === 'string' &&
        (f?.stage === undefined || f.stage === 'league' || f.stage === 'semi' || f.stage === 'final') &&
        (f?.group === undefined || (typeof f.group === 'string' && f.group.length <= 2)),
    )
  );
}

/** The usable tournaments in a saved JSON list, or null when the text is unreadable. */
function parseTournaments(raw: string | null): Tournament[] | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    // Keep only tournaments whole enough to show; a half-written one is skipped, not shown.
    return parsed.filter(isUsableTournament);
  } catch {
    return null;
  }
}

async function persist(): Promise<void> {
  // The list is a single record, so there is no index to fall out of step with it — but a
  // crash mid-write can still leave torn JSON behind. The backup key holds the last good
  // list written, so loadTournaments() can fall back to it instead of losing everything.
  // (AsyncStorage multiSet is not atomic either, so no true transaction is possible here.)
  const text = JSON.stringify(list);
  await AsyncStorage.setItem(KEY, text);
  await AsyncStorage.setItem(BACKUP_KEY, text);
}

export function allTournaments(): Tournament[] {
  return [...list];
}

/**
 * Adds already-validated tournaments from a backup. Callers must validate with
 * isUsableTournament() first; tournaments already here are never overwritten.
 */
export async function importStoredTournaments(records: Tournament[]): Promise<void> {
  const fresh = records.filter((t) => !list.some((x) => x.id === t.id));
  if (fresh.length === 0) return;
  list = [...fresh, ...list];
  emit();
  await persist();
}

export async function loadTournaments(): Promise<void> {
  if (loaded) return;
  const raw = await AsyncStorage.getItem(KEY);
  const parsed = parseTournaments(raw);
  if (parsed) {
    list = parsed;
  } else if (raw) {
    // Unreadable main record: try the last good copy before giving up on the list.
    const fromBackup = parseTournaments(await AsyncStorage.getItem(BACKUP_KEY));
    if (fromBackup) {
      list = fromBackup;
    } else {
      // Unreadable: set the old text aside before the next save writes over it, so it can be
      // recovered by hand instead of being lost for good.
      await AsyncStorage.setItem(`${KEY}:damaged:${String(Date.now())}`, raw);
      list = [];
    }
  } else {
    list = [];
  }
  loaded = true;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useTournaments(): Tournament[] {
  return useSyncExternalStore(subscribe, () => list);
}

export function useTournament(id: string | undefined): Tournament | undefined {
  const all = useSyncExternalStore(subscribe, () => list);
  return all.find((t) => t.id === id);
}

function shortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.slice(0, 3).map((w) => w[0]?.toUpperCase() ?? '').join('');
  return (words[0] ?? 'T').slice(0, 3).toUpperCase();
}

/** Sets (or clears) the tournament's own logo — a gallery-picked local image URI, or null to remove it. */
export async function setTournamentLogo(tournamentId: string, logoUrl: string | null): Promise<void> {
  list = list.map((t) => (t.id === tournamentId ? { ...t, ...(logoUrl ? { logoUrl } : { logoUrl: undefined }) } : t));
  emit();
  await persist();
}

/** The directory off switch (item 82): false takes the tournament's public page down. */
export async function setTournamentPublic(tournamentId: string, isPublic: boolean): Promise<void> {
  list = list.map((t) => (t.id === tournamentId ? { ...t, isPublic } : t));
  emit();
  await persist();
}

export async function createTournament(
  name: string,
  overs: number,
  teamNames: string[],
  format: 'league' | 'double' | 'groups' = 'league',
): Promise<Tournament> {
  const clean = (n: string) => n.trim().replace(/\s+/g, ' ');
  if (!clean(name)) throw new Error('Give the tournament a name.');
  if (!Number.isInteger(overs) || overs < 1 || overs > 100) throw new Error('Overs must be between 1 and 100.');
  const teams = teamNames.map((n) => clean(n));
  if (teams.length < 2) throw new Error('A tournament needs at least two teams.');
  if (teams.some((n) => !n)) throw new Error('Every team needs a name.');
  const seen = new Set<string>();
  for (const n of teams) {
    const k = n.toLowerCase();
    if (seen.has(k)) throw new Error(`Two teams are called "${n}". Team names must be different.`);
    seen.add(k);
  }
  const made = teams.map((n) => ({ id: uid(), name: n, short: shortName(n) }));
  const ids = made.map((x) => x.id);
  const fixtures =
    format === 'double' ? doubleRoundRobin(ids, uid) : format === 'groups' ? groupRoundRobin(ids, uid).fixtures : roundRobin(ids, uid);
  const t: Tournament = { id: uid(), name: clean(name), overs, teams: made, fixtures, createdAt: Date.now(), ...(format === 'league' ? {} : { format }) };
  list = [t, ...list];
  emit();
  await persist();
  return t;
}

/** A series: two teams, a fixed number of matches, the winner the side with more wins when it ends. */
export async function createSeries(name: string, overs: number, teamA: string, teamB: string, matchCount: number): Promise<Tournament> {
  const clean = (n: string) => n.trim().replace(/\s+/g, ' ');
  if (!clean(name)) throw new Error('Give the series a name.');
  if (!Number.isInteger(overs) || overs < 1 || overs > 100) throw new Error('Overs must be between 1 and 100.');
  if (!clean(teamA) || !clean(teamB)) throw new Error('Both teams need a name.');
  if (clean(teamA).toLowerCase() === clean(teamB).toLowerCase()) throw new Error('The two teams must be different.');
  if (!Number.isInteger(matchCount) || matchCount < 1 || matchCount > 15) throw new Error('A series is between 1 and 15 matches.');
  const teams = [clean(teamA), clean(teamB)].map((n) => ({ id: uid(), name: n, short: shortName(n) }));
  const t: Tournament = {
    id: uid(),
    name: clean(name),
    overs,
    teams,
    fixtures: seriesFixtures(teams[0]?.id ?? '', teams[1]?.id ?? '', matchCount, uid),
    createdAt: Date.now(),
    kind: 'series',
  };
  list = [t, ...list];
  emit();
  await persist();
  return t;
}

/** Adds fixtures to a tournament (the playoffs: semi-finals, then the final). Ids already present are never duplicated. */
export async function addFixtures(tournamentId: string, fixtures: Fixture[]): Promise<void> {
  if (fixtures.length === 0) return;
  list = list.map((t) => {
    if (t.id !== tournamentId) return t;
    const have = new Set(t.fixtures.map((f) => f.id));
    const fresh = fixtures.filter((f) => !have.has(f.id));
    return fresh.length ? { ...t, fixtures: [...t.fixtures, ...fresh] } : t;
  });
  emit();
  await persist();
}

export async function linkFixture(tournamentId: string, fixtureId: string, matchId: string): Promise<void> {
  list = list.map((t) =>
    t.id === tournamentId ? { ...t, fixtures: t.fixtures.map((f) => (f.id === fixtureId ? { ...f, matchId } : f)) } : t,
  );
  emit();
  await persist();
}

export async function deleteTournament(id: string): Promise<void> {
  list = list.filter((t) => t.id !== id);
  emit();
  await persist();
}
