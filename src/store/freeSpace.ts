import { Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';

/**
 * The phone's free disk space, from the SDK's own figure (Paths.availableDiskSpace).
 * Null when the platform cannot say — on web the getter answers 0, which must
 * never be read as "the disk is full", so anything not positive is unknown.
 */
export function freeDiskBytes(): number | null {
  try {
    const v = Paths.availableDiskSpace;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/**
 * Free space now, and — while `active` — re-read every `intervalMs`. Reading is
 * a cheap synchronous getter, so the poll is only about freshness: space only
 * shrinks while a recording is writing, which is when the guard watches it.
 */
export function useFreeSpace(active: boolean, intervalMs = 30_000): number | null {
  const [free, setFree] = useState<number | null>(() => freeDiskBytes());
  useEffect(() => {
    // A fresh read on (re)activation: the value must reflect the disk as the
    // guard starts watching, not whenever the screen first mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a synchronous external read, not derived state
    setFree(freeDiskBytes());
    if (!active) return;
    const t = setInterval(() => setFree(freeDiskBytes()), intervalMs);
    return () => clearInterval(t);
  }, [active, intervalMs]);
  return free;
}
