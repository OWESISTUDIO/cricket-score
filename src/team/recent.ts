import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/** Matches this phone joined with a code, newest first, so a restart is one tap back in. */
export interface RecentJoin {
  code: string;
  title: string;
  at: number;
}

const KEY = 'cwm:recentJoins';
const KEEP_MS = 2 * 24 * 3600_000;

export async function loadRecentJoins(): Promise<RecentJoin[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as RecentJoin[];
    return list.filter((r) => Date.now() - r.at < KEEP_MS);
  } catch {
    return [];
  }
}

export async function rememberJoin(code: string, title: string): Promise<void> {
  const list = (await loadRecentJoins()).filter((r) => r.code !== code);
  await AsyncStorage.setItem(KEY, JSON.stringify([{ code, title, at: Date.now() }, ...list].slice(0, 5))).catch(() => undefined);
}

export function useRecentJoins(): RecentJoin[] {
  const [list, setList] = useState<RecentJoin[]>([]);
  useEffect(() => {
    void loadRecentJoins().then(setList);
  }, []);
  return list;
}
