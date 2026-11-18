import { Platform } from 'react-native';

/**
 * Where live links point. On the web the app links to itself; on a phone it links to the
 * published web app, which opens in the app when installed (and in any browser otherwise).
 * Set EXPO_PUBLIC_WEB_URL when the web app is published.
 */
const PUBLISHED = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://cricket-with-moosa.pages.dev';

export function webBase(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return PUBLISHED;
}

export const liveUrl = (code: string) => `${webBase()}/live/${code}`;
export const overlayUrl = (code: string) => `${webBase()}/overlay/${code}`;
