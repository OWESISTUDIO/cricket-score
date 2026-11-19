import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { ClipKind } from '@/engine/voice';

/**
 * Commentary clips recorded on this phone: the commentator's own lines for each kind of moment
 * (several per kind, played in turn) and players saying their own names. Names are keyed by the
 * name itself (lower-case, trimmed), so a player recorded once is heard in every later match.
 */
export interface ClipStore {
  lines: Partial<Record<ClipKind, string[]>>;
  names: Record<string, string>;
}

const KEY = 'voice-clips-v1';
let store: ClipStore = { lines: {}, names: {} };
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const nameKey = (name: string) => name.trim().toLowerCase();

function load(): void {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<ClipStore>;
      store = { lines: parsed.lines ?? {}, names: parsed.names ?? {} };
      emit();
    })
    .catch(() => undefined);
}

function save(next: ClipStore): void {
  store = next;
  emit();
  void AsyncStorage.setItem(KEY, JSON.stringify(store)).catch(() => undefined);
}

export function useClips(): ClipStore {
  load();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => store,
  );
}

export function clipsNow(): ClipStore {
  load();
  return store;
}

/**
 * Moves a fresh recording somewhere it will last: the app's own documents folder on a phone (the
 * recorder writes to a cache that may be cleared), or a data URI on the web (blob links die with
 * the page).
 */
async function keep(tmpUri: string, tag: string): Promise<string> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(tmpUri)).blob();
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error('read failed'));
      r.readAsDataURL(blob);
    });
  }
  const FS = await import('expo-file-system/legacy');
  const dir = `${FS.documentDirectory ?? ''}voice/`;
  await FS.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const ext = tmpUri.split('.').pop() ?? 'm4a';
  const to = `${dir}${tag}-${String(Date.now())}.${ext}`;
  await FS.copyAsync({ from: tmpUri, to });
  return to;
}

export async function addLine(kind: ClipKind, tmpUri: string): Promise<void> {
  const uri = await keep(tmpUri, kind);
  const cur = store.lines[kind] ?? [];
  save({ ...store, lines: { ...store.lines, [kind]: [...cur, uri] } });
}

export function removeLine(kind: ClipKind, uri: string): void {
  const cur = store.lines[kind] ?? [];
  save({ ...store, lines: { ...store.lines, [kind]: cur.filter((u) => u !== uri) } });
}

export async function setName(name: string, tmpUri: string): Promise<void> {
  const uri = await keep(tmpUri, `name-${nameKey(name).replace(/[^a-z0-9]+/g, '_')}`);
  save({ ...store, names: { ...store.names, [nameKey(name)]: uri } });
}

export function removeName(name: string): void {
  const names = { ...store.names };
  delete names[nameKey(name)];
  save({ ...store, names });
}

/* ---------------------------------------------------------------------------------------------
 * Backup: every clip in one JSON file (audio as data URIs), to carry the voice to another phone.
 * ------------------------------------------------------------------------------------------- */

interface Backup {
  kind: 'cricket-voice-clips';
  v: 1;
  lines: Partial<Record<ClipKind, string[]>>;
  names: Record<string, string>;
}

async function asDataUri(uri: string): Promise<string> {
  if (uri.startsWith('data:')) return uri;
  const FS = await import('expo-file-system/legacy');
  const b64 = await FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64 });
  const ext = uri.split('.').pop()?.toLowerCase() ?? 'm4a';
  return `data:audio/${ext === 'webm' ? 'webm' : ext === 'wav' ? 'wav' : 'mp4'};base64,${b64}`;
}

/** Builds the backup text (JSON). */
export async function backupText(): Promise<string> {
  const lines: Backup['lines'] = {};
  for (const [k, list] of Object.entries(store.lines) as Array<[ClipKind, string[]]>) {
    lines[k] = await Promise.all(list.map(asDataUri));
  }
  const names: Record<string, string> = {};
  for (const [n, uri] of Object.entries(store.names)) names[n] = await asDataUri(uri);
  const b: Backup = { kind: 'cricket-voice-clips', v: 1, lines, names };
  return JSON.stringify(b);
}

/** Saves a data URI as a real file on a phone (players stream files, not giant strings). */
async function fromDataUri(data: string, tag: string): Promise<string> {
  if (Platform.OS === 'web') return data;
  const FS = await import('expo-file-system/legacy');
  const dir = `${FS.documentDirectory ?? ''}voice/`;
  await FS.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const m = /^data:audio\/([a-z0-9]+);base64,(.*)$/s.exec(data);
  const ext = m?.[1] === 'webm' ? 'webm' : m?.[1] === 'wav' ? 'wav' : 'm4a';
  const to = `${dir}${tag}-${String(Date.now())}-${String(Math.floor(Math.random() * 1e6))}.${ext}`;
  await FS.writeAsStringAsync(to, m?.[2] ?? '', { encoding: FS.EncodingType.Base64 });
  return to;
}

/**
 * Adds the clips from a backup to this phone's clips (nothing already here is removed; a name in
 * the backup replaces the same name here). Returns how many clips were added, or null if the
 * text is not a clip backup.
 */
export async function restoreFrom(text: string): Promise<number | null> {
  let b: Backup;
  try {
    b = JSON.parse(text) as Backup;
  } catch {
    return null;
  }
  if (b.kind !== 'cricket-voice-clips' || typeof b.lines !== 'object') return null;
  let added = 0;
  const lines = { ...store.lines };
  for (const [k, list] of Object.entries(b.lines) as Array<[ClipKind, string[]]>) {
    const kept = await Promise.all(list.map((d) => fromDataUri(d, k)));
    lines[k] = [...(lines[k] ?? []), ...kept];
    added += kept.length;
  }
  const names = { ...store.names };
  for (const [n, d] of Object.entries(b.names ?? {})) {
    names[n] = await fromDataUri(d, `name-${n.replace(/[^a-z0-9]+/g, '_')}`);
    added += 1;
  }
  save({ lines, names });
  return added;
}
