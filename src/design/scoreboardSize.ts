import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The scoreboard size choice (item 85): Chhota / Normal / Bara. One factor,
 * applied everywhere the scoreboard is drawn big: the stream overlay the
 * camera phone captures (OverlayCapture), the in-app live page's bar, and
 * the native fallback painter (through the LiveStudio `barScale` prop).
 * It is NOT the Live plan's "Score bar" Small/Medium choice — that one
 * changes the overlay's capture frame (and with it every graphic in it);
 * this one scales only the bar itself, about its bottom edge, so the bar
 * grows up from where it sits instead of drifting.
 *
 * The factors are deliberately modest: Bara at 1.2 fills the frame width
 * from the bar's usual ~83% share; Chhota at 0.85 leaves clear air around
 * it. Anything wilder starts clipping team names on narrow designs.
 */
export type ScoreboardSize = 'small' | 'normal' | 'large';

export const SCOREBOARD_SIZES: readonly ScoreboardSize[] = ['small', 'normal', 'large'];

export const SCOREBOARD_SIZE_FACTOR: Readonly<Record<ScoreboardSize, number>> = {
  small: 0.85,
  normal: 1,
  large: 1.2,
};

export function isScoreboardSize(x: unknown): x is ScoreboardSize {
  return x === 'small' || x === 'normal' || x === 'large';
}

/** The factor for a choice; anything unreadable is Normal (1). */
export function scoreboardFactor(size: unknown): number {
  return isScoreboardSize(size) ? SCOREBOARD_SIZE_FACTOR[size] : 1;
}

/**
 * The layout width a bar of `contentWidth` is laid out at so that, scaled
 * by `factor` about its bottom edge, it lands exactly on `contentWidth`
 * when Bara and inside it when Chhota. Pure layout math, shared by the
 * overlay capture and the live page.
 */
export function scaledBarLayoutWidth(contentWidth: number, factor: number): number {
  if (!(factor > 0) || !(contentWidth > 0)) return contentWidth;
  return contentWidth / factor;
}

const KEY = 'cwm:scoreboardSize';

let size: ScoreboardSize = 'normal';
let loaded = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export async function loadScoreboardSize(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (isScoreboardSize(raw)) size = raw;
  } catch {
    loaded = false;
  }
  emit();
}

export function useScoreboardSize(): { size: ScoreboardSize; factor: number } {
  const s = useSyncExternalStore(subscribe, () => size);
  return { size: s, factor: SCOREBOARD_SIZE_FACTOR[s] };
}

/** The current factor without a hook (one-shot readers: the camera screen). */
export function currentScoreboardFactor(): number {
  return SCOREBOARD_SIZE_FACTOR[size];
}

export async function setScoreboardSize(next: ScoreboardSize): Promise<void> {
  size = next;
  loaded = true;
  emit();
  try {
    await AsyncStorage.setItem(KEY, next);
  } catch {
    // The choice still applies for this session.
  }
}
