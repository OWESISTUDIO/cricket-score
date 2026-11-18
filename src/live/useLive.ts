import { useEffect, useMemo, useState } from 'react';
import { replay } from '@/engine/replay';
import type { MatchState } from '@/engine/types';
import { watchLive, type LiveSnapshot } from './sync';

export type LiveView =
  | { status: 'connecting' }
  | { status: 'waiting' }
  | { status: 'live'; snapshot: LiveSnapshot; state: MatchState; connected: boolean };

/**
 * Follows a live code. "connecting" until a broker answers, "waiting" when connected but no
 * scoreboard has been published under this code yet, then "live" — and it stays live with the
 * last known score if the connection drops, showing that it is reconnecting.
 */
export function useLive(code: string | undefined): LiveView {
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!code) return;
    setSnapshot(null);
    return watchLive(code, setSnapshot, setConnected);
  }, [code]);

  const state = useMemo(() => (snapshot ? replay(snapshot.setup, snapshot.events) : null), [snapshot]);

  if (snapshot && state) return { status: 'live', snapshot, state, connected };
  return connected ? { status: 'waiting' } : { status: 'connecting' };
}
