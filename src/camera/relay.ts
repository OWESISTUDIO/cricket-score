/**
 * The laptop relay's address ("live code"), remembered on this phone. The Start-Live window on
 * the laptop prints it; it can also arrive in the app link as ?relay=… so nothing is typed.
 */
const KEY = 'cwm.relay';

export function readRelay(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const fromLink = new URLSearchParams(window.location.search).get('relay');
    if (fromLink && /^wss?:\/\//.test(fromLink)) {
      localStorage.setItem(KEY, fromLink);
      return fromLink;
    }
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveRelay(url: string): void {
  try {
    localStorage.setItem(KEY, url);
  } catch {
    // Private mode: works for this session only.
  }
}
