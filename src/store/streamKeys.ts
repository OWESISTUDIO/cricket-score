import AsyncStorage from '@react-native-async-storage/async-storage';

/** YouTube and Facebook stream keys, kept only on this phone. */
export interface StreamKeys {
  youtube: string;
  facebook: string;
}

const KEY = 'cwm:streamKeys';

export async function loadStreamKeys(): Promise<StreamKeys> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<StreamKeys>) : {};
    return { youtube: v.youtube ?? '', facebook: v.facebook ?? '' };
  } catch {
    return { youtube: '', facebook: '' };
  }
}

export async function saveStreamKeys(keys: StreamKeys): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ youtube: keys.youtube.trim(), facebook: keys.facebook.trim() }));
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
