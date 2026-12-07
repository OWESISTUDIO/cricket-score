import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/**
 * Grounds (the match "venue", renamed Ground Name in the creation flow): a ground
 * typed once is remembered, so the next match can pick it from the list instead of
 * typing it again. Newest first, names deduplicated ignoring case, kept on this
 * phone only — the same simple pattern as the recent-joins list.
 */
const KEY = 'cwm:grounds';
const MAX = 30;

export async function loadGrounds(): Promise<string[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter((g): g is string => typeof g === 'string' && !!g.trim()).slice(0, MAX);
  } catch {
    return [];
  }
}

/** Remember a ground name (no-op for blanks and names already saved). */
export async function rememberGround(name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return;
  const list = await loadGrounds();
  if (list.some((g) => g.toLowerCase() === clean.toLowerCase())) return;
  await AsyncStorage.setItem(KEY, JSON.stringify([clean, ...list].slice(0, MAX))).catch(() => undefined);
}

export function useGrounds(): string[] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    void loadGrounds().then(setList);
  }, []);
  return list;
}
