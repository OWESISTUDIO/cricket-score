/**
 * The custom-overs scale's maths (Create Match wizard, step 2): instead of
 * typing a number, the scorer scrubs along a ruler to pick the overs. Pure and
 * dependency-free, like labels.ts, so tests can import it without pulling in
 * React Native.
 */

export const MIN_OVERS = 1;
export const MAX_OVERS = 50;

/** Any value the scale can rest on: a whole number of overs, in range. */
export function clampOvers(n: number): number {
  if (!Number.isFinite(n)) return MIN_OVERS;
  return Math.min(MAX_OVERS, Math.max(MIN_OVERS, Math.round(n)));
}

/**
 * Where a value sits along a scale of the given pixel width. With no inset
 * the ends of the range sit at the very edges (0..width); a positive inset
 * (the tape-measure redesign rests its thumb knob inside the band) pulls
 * both ends in by that many pixels, so the knob and the end labels always
 * stay inside the band.
 */
export function positionForOvers(overs: number, width: number, inset = 0): number {
  if (!(width > 0)) return 0;
  const inner = width - inset * 2;
  if (!(inner > 0)) return 0;
  const t = (clampOvers(overs) - MIN_OVERS) / (MAX_OVERS - MIN_OVERS);
  return inset + t * inner;
}

/** The overs value under a finger at x pixels along a scale of the given width. */
export function oversFromPosition(x: number, width: number, inset = 0): number {
  if (!(width > 0)) return MIN_OVERS;
  const inner = width - inset * 2;
  if (!(inner > 0)) return MIN_OVERS;
  const t = Math.min(1, Math.max(0, (x - inset) / inner));
  return clampOvers(MIN_OVERS + t * (MAX_OVERS - MIN_OVERS));
}
