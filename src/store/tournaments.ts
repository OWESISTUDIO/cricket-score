import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { roundRobin, type Tournament } from '@/engine/tournament';

/** Tournaments kept on the phone. Small, so the whole list is one record. */
const KEY = 'cwm:tournaments';
let list: Tournament[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function emit(): void {
  list = [...list];
  for (const l of listeners) l();
}

async function persist(): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export async function loadTournaments(): Promise<void> {
  if (loaded) return;
  const raw = await AsyncStorage.getItem(KEY);
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) throw new Error('not a list');
    // Keep only tournaments whole enough to show; a half-written one is skipped, not shown.
    list = parsed.filter(
      (x): x is Tournament =>
        !!x && typeof (x as Tournament).id === 'string' && Array.isArray((x as Tournament).teams) && Array.isArray((x as Tournament).fixtures),
    );
  } catch {
    // Unreadable: set the old text aside before the next save writes over it, so it can be
    // recovered by hand instead of being lost for good.
    if (raw) await AsyncStorage.setItem(`${KEY}:damaged:${String(Date.now())}`, raw);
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

export async function createTournament(name: string, overs: number, teamNames: string[]): Promise<Tournament> {
  const teams = teamNames.map((n) => ({ id: uid(), name: n.trim(), short: shortName(n) }));
  const t: Tournament = { id: uid(), name: name.trim(), overs, teams, fixtures: roundRobin(teams.map((x) => x.id), uid), createdAt: Date.now() };
  list = [t, ...list];
  emit();
  await persist();
  return t;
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
