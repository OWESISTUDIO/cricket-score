import { Platform } from 'react-native';

/**
 * Where live links point. On the web the app links to itself; on a phone it links to the
 * published web app, which opens in the app when installed (and in any browser otherwise).
 * The web app is published on GitHub Pages under /cricket-live; EXPO_PUBLIC_WEB_URL overrides it.
 */
const PUBLISHED = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://owesistudio.github.io/cricket-live';

/** The folder the web build lives in ("/cricket-live" on GitHub Pages, empty locally). */
const BASE = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');

export function webBase(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}${BASE}`;
  return PUBLISHED;
}

export const liveUrl = (code: string) => `${webBase()}/live/${code}`;
export const overlayUrl = (code: string) => `${webBase()}/overlay/${code}`;
