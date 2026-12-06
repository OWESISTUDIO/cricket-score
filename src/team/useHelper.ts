import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLive } from '@/live/useLive';
import type { ScoreActions } from '@/scoring/ScoringPanel';
import type { StoredMatch } from '@/store/matches';
import { TeamHelper } from './link';
import { parseJoinCode, type CamOrder, type CameraAdCatalog, type CameraControl, type HelperRole } from './protocol';

export interface HelperView {
  /** False when the code is not a join code. */
  valid: boolean;
  liveCode: string;
  status: 'connecting' | 'waiting' | 'live';
  connected: boolean;
  /** The owner's match, rebuilt from the live feed (for the scoreboard and scoring panel). */
  match: StoredMatch | null;
  role: HelperRole | null;
  /** Balls and undo go to the owner's phone. */
  actions: ScoreActions;
  /** The latest locked order for a camera phone (stream addresses), once the owner sends one. */
  cam: CamOrder | null;
  askCam: (ask: 'request' | 'stop') => Promise<string | null>;
  reportAds: (catalog: CameraAdCatalog) => Promise<boolean>;
  loadCameraCatalog: () => Promise<CameraAdCatalog | null>;
  controlCamera: (control: CameraControl) => Promise<string | null>;
  /** Whether the owner's phone has answered this phone yet. */
  ownerHeard: boolean;
}

/** The helper phone: follows the owner's match by its join code and sends signed commands. */
export function useHelper(code: string | undefined): HelperView {
  const parsed = useMemo(() => (code ? parseJoinCode(code) : null), [code]);
  const live = useLive(parsed?.liveCode);
  const [cam, setCam] = useState<CamOrder | null>(null);
  const [ownerHeard, setOwnerHeard] = useState(false);
  const helper = useRef<TeamHelper | null>(null);
  const count = useRef(0);

  const snapshot = live.status === 'live' ? live.snapshot : null;
  // The latest event count, for the base of the next ball/undo the helper sends. Synced in
  // an effect (not during render) because the send callbacks read it at tap time.
  useEffect(() => {
    count.current = snapshot?.events.length ?? 0;
  }, [snapshot]);

  useEffect(() => {
    if (!parsed) return;
    const h = new TeamHelper(parsed.liveCode, parsed.secret, setCam);
    helper.current = h;
    let alive = true;
    // Say hello until the owner's phone answers, so both screens show they are joined.
    const hello = async () => {
      while (alive) {
        const a = await h.send({ op: 'hello' }, 6000);
        if (!alive) return;
        if (a.ok) {
          setOwnerHeard(true);
          return;
        }
        await new Promise((r) => setTimeout(r, 4000));
      }
    };
    void hello();
    return () => {
      alive = false;
      h.close();
      helper.current = null;
    };
  }, [parsed]);

  const match = useMemo<StoredMatch | null>(
    () =>
      snapshot
        ? {
            setup: snapshot.setup,
            events: snapshot.events,
            liveCode: parsed?.liveCode ?? '',
            designId: snapshot.designId,
            teamColours: snapshot.teamColours,
            createdAt: snapshot.updatedAt,
            updatedAt: snapshot.updatedAt,
          }
        : null,
    [snapshot, parsed],
  );

  const actions = useMemo<ScoreActions>(() => {
    const send = async (body: Parameters<TeamHelper['send']>[0]) => {
      const h = helper.current;
      if (!h) return 'Not connected yet. Tap again in a moment.';
      const a = await h.send(body);
      if (a.ok) setOwnerHeard(true);
      return a.ok ? null : (a.why ?? 'That did not work. Tap again.');
    };
    return {
      record: (ev) => send({ op: 'ball', base: count.current, ev }),
      undo: () => send({ op: 'undo', base: count.current }),
    };
  }, []);

  const askCam = async (ask: 'request' | 'stop') => {
    const h = helper.current;
    if (!h) return 'Not connected yet.';
    const a = await h.send({ op: 'cam', cam: ask });
    return a.ok ? null : (a.why ?? 'No answer.');
  };
  const reportAds = useCallback(async (catalog: CameraAdCatalog) => {
    const h = helper.current;
    if (!h) return false;
    return (await h.sendAds(catalog)).ok;
  }, []);
  const loadCameraCatalog = useCallback(async () => (await helper.current?.cameraCatalog()) ?? null, []);
  const controlCamera = useCallback(async (control: CameraControl) => {
    if (!helper.current) return 'The scoring phone is connecting. Try again in a moment.';
    const ack = await helper.current.send({ op: 'camera-control', control });
    return ack.ok ? null : ack.why ?? 'The camera phone did not accept this control.';
  }, []);

  return {
    valid: !!parsed,
    liveCode: parsed?.liveCode ?? '',
    status: live.status,
    connected: live.status === 'live' ? live.connected : live.status === 'waiting',
    match,
    role: snapshot?.helper ?? null,
    actions,
    cam,
    askCam,
    reportAds,
    loadCameraCatalog,
    controlCamera,
    ownerHeard,
  };
}
