import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** This build's number; each released APK has a higher one (android versionCode matches). */
export const APP_BUILD = 16;
export const APP_VERSION = '1.0.16';

const VERSION_URL = 'https://owesistudio.github.io/cricket-live/version.json';

export interface UpdateInfo {
  build: number;
  version: string;
  url: string;
  notes?: string;
}

/** A newer release, if the website lists one (checked once per app start, Android only). */
export function useUpdate(): UpdateInfo | null {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    let alive = true;
    fetch(`${VERSION_URL}?t=${String(Date.now())}`)
      .then((r) => (r.ok ? (r.json() as Promise<Partial<UpdateInfo>>) : null))
      .then((v) => {
        if (alive && v && typeof v.build === 'number' && v.build > APP_BUILD && typeof v.url === 'string' && v.url.startsWith('https://')) {
          setInfo({ build: v.build, version: v.version ?? String(v.build), url: v.url, ...(v.notes ? { notes: v.notes } : {}) });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return info;
}
