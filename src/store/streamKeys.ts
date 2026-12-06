import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** YouTube and Facebook stream keys, kept only on this phone. */
export interface StreamKeys {
  youtube: string;
  facebook: string;
}

const KEY = 'cwm:streamKeys';

/**
 * Stream keys are live-streaming credentials, so on phones they live in the OS secure store
 * (Keychain / Keystore), not plain AsyncStorage. Older installs saved them in AsyncStorage:
 * the first load migrates that copy into SecureStore and deletes the plain one.
 * Web has no SecureStore, so the browser build keeps the AsyncStorage copy (a stream key used
 * in a browser is only ever on that machine, and the web scorer cannot stream by itself).
 */
const useSecure = Platform.OS !== 'web';

async function readRaw(): Promise<string | null> {
  if (useSecure) {
    try {
      const secure = await SecureStore.getItemAsync(KEY);
      if (secure) return secure;
    } catch {
      // Fall through to the legacy copy below.
    }
    const legacy = await AsyncStorage.getItem(KEY);
    if (legacy) {
      // One-time migration: move it into the secure store, then remove the plain copy.
      try {
        await SecureStore.setItemAsync(KEY, legacy);
        await AsyncStorage.removeItem(KEY);
      } catch {
        // Migration is best-effort; the legacy copy still works for this load.
      }
    }
    return legacy;
  }
  return AsyncStorage.getItem(KEY);
}

async function writeRaw(value: string): Promise<void> {
  if (useSecure) {
    await SecureStore.setItemAsync(KEY, value);
    // Make sure no older plain copy is left behind.
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
    return;
  }
  await AsyncStorage.setItem(KEY, value);
}

export async function loadStreamKeys(): Promise<StreamKeys> {
  try {
    const raw = await readRaw();
    const v = raw ? (JSON.parse(raw) as Partial<StreamKeys>) : {};
    return { youtube: v.youtube ?? '', facebook: v.facebook ?? '' };
  } catch {
    return { youtube: '', facebook: '' };
  }
}

export async function saveStreamKeys(keys: StreamKeys): Promise<void> {
  await writeRaw(JSON.stringify({ youtube: keys.youtube.trim(), facebook: keys.facebook.trim() }));
}

/** A pasted key or a full URL both work; a bare key becomes the platform's ingest URL. */
export function ingestUrls(keys: StreamKeys): [string, string] {
  const yt = keys.youtube.trim();
  const fb = keys.facebook.trim();
  return [
    yt ? (/^rtmps?:\/\//.test(yt) ? yt : `rtmp://a.rtmp.youtube.com/live2/${yt}`) : '',
    fb ? (/^rtmps?:\/\//.test(fb) ? fb : `rtmps://live-api-s.facebook.com:443/rtmp/${fb}`) : '',
  ];
}
