/**
 * Small shared display labels (match format, calendar day) used by the poster and the
 * live viewer's pre-start panel. Pure and dependency-free, so tests can import them
 * without pulling in React Native.
 */

/** The Create Match wizard's format names (src/app/new.tsx), keyed by overs per innings. */
export function formatLabel(overs: number): string {
  switch (overs) {
    case 10:
      return 'T10';
    case 20:
      return 'T20';
    case 30:
      return '30 Overs';
    case 40:
      return '40 Overs';
    case 50:
      return 'ODI';
    default:
      return `${String(overs)} Overs`;
  }
}

/** 'Sat, 20 Dec 2026' — with the weekday, the way a poster announces a day. */
export const dayText = (ms: number): string =>
  new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
