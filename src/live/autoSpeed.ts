import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { ConfidenceBand } from '@/engine/ballSpeedDetect';

/**
 * Automatic ball speed: what the detector found for the last delivery, and the
 * switch that turns it off.
 *
 * Auto is ON BY DEFAULT (FAISAL's decision: "by default auto ho"). The detector
 * runs on the camera phone for every replay; a high-confidence speed attaches to
 * the next ball on its own, a medium one is shown to the scorer to tap to use,
 * and when the detector is unsure it says so and the ball goes unmeasured
 * (auto is the only mode — the manual taps are gone). The switch exists for
 * low-end phones — sampling frames costs CPU
 * while a replay plays — and it is persisted, so it stays as the scorer left it.
 *
 * The suggestion is per delivery: it is cleared when a ball is recorded (see
 * ScoringPanel) and it expires on its own after a minute, so a speed can never
 * leak onto the wrong ball.
 */

const SETTING_KEY = 'cwm:auto-speed';
/** A suggestion from a replay older than this is not the ball being scored now. */
export const SUGGESTION_FRESH_MS = 60_000;

export type AutoSpeedState =
  | { status: 'idle' }
  | { status: 'measuring' }
  | { status: 'measured'; speedKmh: number; confidence: ConfidenceBand; at: number }
  | { status: 'failed'; reason: string; at: number };

let enabled = true; // Default ON — see the module comment.
let settingLoaded = false;
let state: AutoSpeedState = { status: 'idle' };
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

/**
 * A suggestion is only for the delivery just played: it expires after a minute
 * on its own, so no screen has to check freshness at render time and a speed
 * can never leak onto a later ball.
 */
function armExpiry(at: number): void {
  if (expiryTimer !== null) clearTimeout(expiryTimer);
  expiryTimer = setTimeout(() => {
    expiryTimer = null;
    if ((state.status === 'measured' || state.status === 'failed') && state.at === at) {
      state = { status: 'idle' };
      emit();
    }
  }, SUGGESTION_FRESH_MS);
}

export async function loadAutoSpeedSetting(): Promise<void> {
  if (settingLoaded) return;
  try {
    const raw = await AsyncStorage.getItem(SETTING_KEY);
    if (raw === 'off') enabled = false;
    else if (raw === 'on') enabled = true;
    // Anything else (including nothing stored yet) keeps the default: ON.
    settingLoaded = true;
    emit();
  } catch {
    // Keep the default; a failed read retries on the next load call.
  }
}

/** Whether automatic detection runs. True until the setting is loaded or turned off. */
export function isAutoSpeedEnabled(): boolean {
  return enabled;
}

export function useAutoSpeedEnabled(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    () => enabled,
  );
}

export async function setAutoSpeedEnabled(value: boolean): Promise<void> {
  enabled = value;
  settingLoaded = true;
  emit();
  try {
    await AsyncStorage.setItem(SETTING_KEY, value ? 'on' : 'off');
  } catch {
    // The in-memory switch still applies for this session.
  }
}

export function useAutoSpeed(): AutoSpeedState {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    () => state,
  );
}

/** The current suggestion state, for non-React callers (tests, event handlers). */
export function getAutoSpeedState(): AutoSpeedState {
  return state;
}

/** A detection run started for the replay now playing. */
export function setAutoSpeedMeasuring(): void {
  state = { status: 'measuring' };
  emit();
}

/** The detector measured a speed for the last delivery. */
export function suggestAutoSpeed(speedKmh: number, confidence: ConfidenceBand, at = Date.now()): void {
  state = { status: 'measured', speedKmh, confidence, at };
  armExpiry(at);
  emit();
}

/** The detector could not measure this delivery — it goes without a speed. */
export function noteAutoSpeedFailed(reason: string): void {
  const at = Date.now();
  state = { status: 'failed', reason, at };
  armExpiry(at);
  emit();
}

/** The ball was recorded (or the suggestion was dismissed): forget this delivery. */
export function clearAutoSpeed(): void {
  if (state.status === 'idle') return;
  if (expiryTimer !== null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  state = { status: 'idle' };
  emit();
}
