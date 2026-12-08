import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The two roles (phase 8): 'organizer' — the full app as it has always been;
 * 'viewer' — "Just Watching": live matches, a followed team, his own stats,
 * and nothing to create. The choice is asked once on first launch (the role
 * screen) and can be changed later in Settings. null = not chosen yet.
 *
 * The viewer's own bits (which team he follows, which player he is) live
 * here too: they are small, phone-only, and meaningless to the organizer
 * role — following a team never leaves this phone except as a subscription
 * to that team's published page.
 */
export type Role = 'organizer' | 'viewer';

const ROLE_KEY = 'cwm:role';
const VIEWER_KEY = 'cwm:viewer';

let role: Role | null = null;
let roleLoaded = false;
let followCode = '';
let myName = '';
let viewerLoaded = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export async function loadRole(): Promise<void> {
  if (roleLoaded) return;
  roleLoaded = true;
  try {
    const raw = await AsyncStorage.getItem(ROLE_KEY);
    if (raw === 'organizer' || raw === 'viewer') role = raw;
  } catch {
    // Unreadable storage: ask again next launch rather than guess a role.
    roleLoaded = false;
  }
  emit();
}

export function useRole(): { role: Role | null; loaded: boolean } {
  const r = useSyncExternalStore(subscribe, () => role);
  return { role: r, loaded: roleLoaded };
}

/** The current role without a hook (one-shot readers and tests). */
export function currentRole(): Role | null {
  return role;
}

export async function setRole(next: Role): Promise<void> {
  role = next;
  roleLoaded = true;
  emit();
  try {
    await AsyncStorage.setItem(ROLE_KEY, next);
  } catch {
    // The choice still applies for this session.
  }
}

export interface ViewerPrefs {
  /** The followed team's page code ('' = not following anyone yet). */
  followCode: string;
  /** The name the viewer picked as himself on his team's page ('' = not picked). */
  myName: string;
}

export async function loadViewerPrefs(): Promise<void> {
  if (viewerLoaded) return;
  viewerLoaded = true;
  try {
    const raw = await AsyncStorage.getItem(VIEWER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      const p = parsed as Partial<ViewerPrefs>;
      followCode = typeof p.followCode === 'string' ? p.followCode : '';
      myName = typeof p.myName === 'string' ? p.myName : '';
    }
  } catch {
    viewerLoaded = false;
  }
  emit();
}

export function useViewerPrefs(): ViewerPrefs {
  const code = useSyncExternalStore(subscribe, () => followCode);
  const name = useSyncExternalStore(subscribe, () => myName);
  return { followCode: code, myName: name };
}

/** The current viewer prefs without a hook (one-shot readers and tests). */
export function currentViewerPrefs(): ViewerPrefs {
  return { followCode, myName };
}

async function persistViewer(): Promise<void> {
  try {
    await AsyncStorage.setItem(VIEWER_KEY, JSON.stringify({ followCode, myName }));
  } catch {
    // Best effort: the follow still applies for this session.
  }
}

export async function setFollowTeam(code: string, keepName = false): Promise<void> {
  followCode = code.trim().toUpperCase();
  if (!keepName) myName = '';
  emit();
  await persistViewer();
}

export async function setMyName(name: string): Promise<void> {
  myName = name;
  emit();
  await persistViewer();
}
