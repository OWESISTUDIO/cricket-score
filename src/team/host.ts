import { useSyncExternalStore } from 'react';
import { loadPlan } from '@/accounts/plan';
import { prepareLive, resumePrepared, serializeSessions } from '@/accounts/prepare';
import type { LiveSession } from '@/accounts/youtubeApi';
import { allMatches, getMatch, record, setLiveSession, setWatch, subscribeMatches, undo } from '@/store/matches';
import { loadStreamKeys } from '@/store/streamKeys';
import { applyCommand } from './apply';
import { TeamHost } from './link';
import type { CamOrder } from './protocol';

/** What the owner's phone knows about the camera phone of a match. */
export interface CamState {
  /** Last time the helper phone was heard from. */
  seenAt?: number;
  /** The camera phone asked to go live / stop. */
  asked?: 'request' | 'stop';
  /** True while the owner's phone is preparing the live (making it on YouTube / Facebook). */
  preparing?: boolean;
  /** The order last sent to the camera phone (addresses never kept here). */
  live?: boolean;
  problems?: string[];
}

const hosts = new Map<string, { host: TeamHost; secret: string }>();
const sessions = new Map<string, LiveSession[]>();
let cams = new Map<string, CamState>();
const camListeners = new Set<() => void>();

function setCam(id: string, patch: Partial<CamState>): void {
  cams = new Map(cams);
  cams.set(id, { ...cams.get(id), ...patch });
  for (const l of camListeners) l();
}

const lastOrders = new Map<string, Omit<CamOrder, 'at'>>();

function order(id: string, o: Omit<CamOrder, 'at'>): void {
  lastOrders.set(id, o);
  hosts.get(id)?.host.sendCam({ ...o, at: Date.now() });
  setCam(id, { live: o.live, problems: o.note ? [o.note] : [] });
}

/** Sends replay, graphic, break-slate, or ticker controls from the scoring phone to the camera phone. */
export function sendCameraControl(
  id: string,
  patch: Pick<CamOrder, 'graphic' | 'replayAt' | 'breakSlate' | 'ticker'>,
): void {
  const prev = lastOrders.get(id) ?? { urls: ['', ''] as [string, string], live: !!cams.get(id)?.live };
  const next: Omit<CamOrder, 'at'> = { ...prev, ...patch };
  lastOrders.set(id, next);
  hosts.get(id)?.host.sendCam({ ...next, at: Date.now() });
}

/** Owner side of "Sirf scoring": make the live with this phone's accounts, send it to the camera. */
export async function startCameraLive(id: string, startNew = false): Promise<void> {
  const m = getMatch(id);
  if (!m || cams.get(id)?.preparing) return;
  setCam(id, { preparing: true, problems: [] });
  try {
    const keys = await loadStreamKeys();
    const plan = await loadPlan({ youtube: !!keys.youtube.trim(), facebook: !!keys.facebook.trim() });
    const title = `${m.setup.teams[0].name} vs ${m.setup.teams[1].name}`;
    const p = m.liveSession && !startNew ? await resumePrepared(m.liveSession, plan, keys) : await prepareLive(plan, keys, title);
    const any = !!(p.urls[0] || p.urls[1]);
    if (any) {
      sessions.set(id, p.sessions);
      const saved = serializeSessions(p.sessions);
      if (saved || startNew) await setLiveSession(id, startNew ? saved ?? null : { ...m.liveSession, ...saved });
      await setWatch(id, p.watch);
    }
    const note = p.problems.join('\n') || (any ? undefined : 'Choose where to go live (YouTube / Facebook) in Settings first.');
    const previous = lastOrders.get(id);
    order(id, { ...previous, urls: p.urls, live: any, watch: p.watch, note });
  } catch {
    setCam(id, { problems: ['Could not prepare the camera phone live. Try again.'] });
  } finally {
    setCam(id, { preparing: false, asked: undefined });
  }
}

export async function stopCameraLive(id: string): Promise<void> {
  let ending = sessions.get(id);
  sessions.delete(id);
  order(id, { ...lastOrders.get(id), urls: ['', ''], live: false, watch: ['', ''], breakSlate: false, note: undefined });
  const saved = getMatch(id)?.liveSession;
  if (!ending && saved) {
    const keys = await loadStreamKeys();
    const plan = await loadPlan({ youtube: !!keys.youtube.trim(), facebook: !!keys.facebook.trim() });
    const prepared = await resumePrepared(saved, plan, keys);
    ending = prepared.sessions;
  }
  await Promise.allSettled((ending ?? []).map((session) => session.end()));
  await setLiveSession(id, null);
  await setWatch(id, ['', '']);
  setCam(id, { asked: undefined });
}

function hostFor(id: string, liveCode: string, secret: string): TeamHost {
  return new TeamHost(liveCode, secret, (c) => {
    setCam(id, { seenAt: Date.now() });
    return applyCommand(c, {
      count: () => getMatch(id)?.events.length ?? null,
      record: (ev) => record(id, ev),
      undo: () => undo(id),
      camera: (ask) => {
        setCam(id, { asked: ask });
        // The camera phone asks; this phone (which has the accounts) makes the live and answers.
        if (ask === 'request') void startCameraLive(id);
        else void stopCameraLive(id);
      },
    });
  });
}

/** Keeps one listener per match that has a second phone, while the app runs. */
function sync(): void {
  const recent = Date.now() - 2 * 24 * 3600_000;
  const want = new Map(allMatches().filter((m) => m.team && m.updatedAt > recent).map((m) => [m.setup.id, m]));
  for (const [id, h] of hosts) {
    const m = want.get(id);
    if (!m?.team || m.team.secret !== h.secret) {
      h.host.close();
      hosts.delete(id);
    }
  }
  for (const [id, m] of want) {
    if (!hosts.has(id) && m.team) hosts.set(id, { host: hostFor(id, m.liveCode, m.team.secret), secret: m.team.secret });
  }
}

let started = false;
export function startTeamHosts(): void {
  if (started) return;
  started = true;
  sync();
  subscribeMatches(sync);
}

export function useCamState(id: string): CamState {
  return useSyncExternalStore(
    (l) => {
      camListeners.add(l);
      return () => camListeners.delete(l);
    },
    () => cams.get(id) ?? EMPTY,
    () => EMPTY,
  );
}
const EMPTY: CamState = {};
