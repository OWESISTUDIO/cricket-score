import { useSyncExternalStore } from 'react';
import { getRandomBytes } from 'expo-crypto';
import { facebookSaved, youTubeAccount } from '@/accounts/auth';
import { hasDestination, loadPlan } from '@/accounts/plan';
import { prepareLive, resumePrepared, serializeSessions } from '@/accounts/prepare';
import type { LiveSession } from '@/accounts/youtubeApi';
import { FEED_PORT, clearLiveAngle, setLiveAngle, type CameraAngle } from '@/live/cameraAngles';
import { getBroadcastAds } from '@/store/broadcastAds';
import { allMatches, getMatch, record, setLiveSession, setWatch, subscribeMatches, undo } from '@/store/matches';
import { loadStreamKeys } from '@/store/streamKeys';
import { applyCommand } from './apply';
import { suggestAutoSpeed } from '@/live/autoSpeed';
import { endPoll, startPoll } from '@/live/poll';
import { TeamHost, keysFor } from './link';
import { lockCameraAds, openCameraAds, readCameraControl, type CameraAdCatalog, type CameraControl, type CamOrder } from './protocol';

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
  ads?: CameraAdCatalog;
  localControl?: CameraControl;
  /** The camera phones of this match, first announced = Camera 1 (the streamer). */
  cameras?: CameraPresence[];
  /** Which angle is live now (1 = main camera, 2 = second camera). */
  angle?: CameraAngle;
  /** How the second camera's link is doing, as the main camera last reported it. */
  feed?: 'connected' | 'connecting' | 'lost' | 'off';
  /** The measured feed rate, when the main camera reports it. */
  feedFps?: number;
  feedKbps?: number;
}

/** One camera phone, as the owner knows it. */
export interface CameraPresence {
  id: string;
  role: 'main' | 'second';
  ip: string;
  port: number;
  seenAt: number;
  /** The owner's own phone filming — always Camera 1. */
  local?: boolean;
}

/**
 * A camera not heard from for this long has left; it stops being offered as an angle.
 * Cameras announce every 20 s while their screen is open, so 45 s is two missed
 * announcements — a closed camera frees its role quickly, but one slow announce
 * never flaps the roles mid-match.
 */
const CAMERA_STALE_MS = 45_000;

const localCameras = new Set<string>();
const localControlTimes = new Map<string, number>();

export function registerLocalCamera(id: string): () => void {
  localCameras.add(id);
  const match = getMatch(id);
  const host = match?.team ? hosts.get(id)?.host : undefined;
  if (match?.team && host) {
    const state = getBroadcastAds();
    setCam(id, { ads: { ads: state.ads.map(({ id, name, kind }) => ({ id, name, kind })), active: state.activeAdId } });
  }
  return () => {
    localCameras.delete(id);
    setCam(id, { localControl: undefined });
  };
}

/**
 * The owner's own phone filming is Camera 1 by definition. Called with its camera id
 * and LAN address once the camera screen opens; without a LAN address (no WiFi or
 * hotspot) two angles cannot work from this phone, and the single camera is unaffected.
 */
export function setLocalCameraFeed(id: string, cameraId: string, ip: string | null): void {
  if (!ip) return;
  noteCamera(id, { id: cameraId, ip, port: FEED_PORT, seenAt: Date.now(), local: true });
}

/** The cameras of a match that are still around, oldest first. */
function liveCameras(id: string): CameraPresence[] {
  const now = Date.now();
  return (cams.get(id)?.cameras ?? []).filter((c) => now - c.seenAt < CAMERA_STALE_MS);
}

/**
 * A camera phone announced itself. The first camera is Camera 1 (it streams to
 * YouTube/Facebook); the second is Camera 2 (it feeds Camera 1 over the LAN). A third
 * phone gets no role and no order, so it can never stream by accident. The owner's
 * own phone filming is always Camera 1: if it opens after a remote Camera 1, the
 * remote one is demoted to Camera 2 and both orders are re-sent.
 */
function noteCamera(id: string, presence: Omit<CameraPresence, 'role'>): void {
  const now = Date.now();
  let list = liveCameras(id).filter((c) => c.id !== presence.id);
  const wasMain = list.some((c) => c.role === 'main');
  if (!presence.local && getMatch(id)?.team?.ownerRole === 'both') {
    // "Stream + score": the owner's phone films, so a joined phone is only ever
    // the second angle — never Camera 1 and never the streamer, no matter who
    // announced first. (A remote phone made main before the role was set is
    // demoted here too.) Its tailored order carries no stream addresses, so it
    // settles as the feeder and stays there.
    list = list.map((c) => (c.role === 'main' && !c.local ? { ...c, role: 'second' as const } : c));
    if (list.some((c) => c.role === 'second')) return; // the angle is taken — this phone is a spare
    list.push({ ...presence, role: 'second', seenAt: now });
  } else if (presence.local) {
    // The owner's phone takes Camera 1; a remote Camera 1 becomes Camera 2.
    list = list.map((c) => (c.role === 'main' ? { ...c, role: 'second' as const } : c));
    list.unshift({ ...presence, role: 'main', seenAt: now });
  } else if (!wasMain) {
    list.push({ ...presence, role: 'main', seenAt: now });
  } else if (list.some((c) => c.role === 'second')) {
    // Both roles are taken: this phone is a spare and gets no order.
    return;
  } else {
    list.push({ ...presence, role: 'second', seenAt: now });
  }
  list = list.slice(0, 2);
  setCam(id, { cameras: list });
  publishCameraOrders(id);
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
const lastOrderTimes = new Map<string, number>();
const lastCatalogTimes = new Map<string, number>();

function publishOrder(id: string, order: Omit<CamOrder, 'at'>) {
  const at = Math.max(Date.now(), (lastOrderTimes.get(id) ?? 0) + 1);
  lastOrderTimes.set(id, at);
  hosts.get(id)?.host.sendCam({ ...order, at });
}

/**
 * The order, tailored per camera. Camera 1 gets the stream addresses and listens for
 * the feed; Camera 2 gets no addresses (it must never stream to YouTube itself) and
 * the main phone's LAN address to send its picture to. With no cameras known yet the
 * plain order goes out as before, so a camera joining later picks it up — and the
 * per-camera orders replace it as soon as the cameras announce.
 */
function publishCameraOrders(id: string): void {
  const base = lastOrders.get(id);
  if (!base) return;
  const list = liveCameras(id);
  const cameras = list.map(({ id: cid, role }) => ({ id: cid, role }));
  if (!list.length) {
    publishOrder(id, { ...base, ...(cameras.length ? { cameras } : {}) });
    return;
  }
  const main = list.find((c) => c.role === 'main');
  for (const cam of list) {
    if (cam.role === 'main') {
      publishOrder(id, { ...base, forCamera: cam.id, feed: { role: 'main', listenPort: FEED_PORT }, cameras });
    } else {
      publishOrder(id, {
        ...base,
        forCamera: cam.id,
        urls: ['', ''] as [string, string],
        live: false,
        feed: main ? { role: 'second', to: { host: main.ip, port: main.port } } : { role: 'second' },
        cameras,
      });
    }
  }
}

function order(id: string, o: Omit<CamOrder, 'at'>): void {
  const transport = { ...o, transportAt: Math.max(Date.now(), (lastOrders.get(id)?.transportAt ?? 0) + 1) };
  lastOrders.set(id, transport);
  publishCameraOrders(id);
  setCam(id, { live: o.live, problems: o.note ? [o.note] : [] });
}

/** Sends replay, graphic, break-slate, ticker or angle controls from the scoring phone to the camera phone. */
export function sendCameraControl(
  id: string,
  patch: CameraControl,
): void {
  const prev = lastOrders.get(id) ?? { urls: ['', ''] as [string, string], live: !!cams.get(id)?.live };
  const next: Omit<CamOrder, 'at'> = { ...prev, ...patch };
  if (patch.adPick?.id) next.breakSlate = false;
  if (patch.breakSlate) next.adPick = { id: null, at: Math.max(Date.now(), (prev.adPick?.at ?? 0) + 1) };
  if (patch.angle === 1 || patch.angle === 2) {
    // The switch shows at once on this phone and in the public snapshot; the main
    // camera's own report (below) confirms it when it lands.
    setLiveAngle(id, patch.angle);
    setCam(id, { angle: patch.angle });
  }
  lastOrders.set(id, next);
  // Per-camera, never plain: a plain order carries the stream addresses to EVERY
  // camera phone, so the second phone would start streaming on it — and stop
  // again on the next tailored feeder order, flip-flopping between streaming and
  // "connecting…" on every control tap and announce cycle (FAISAL's two-phone
  // test). publishCameraOrders gives Camera 1 the addresses and Camera 2 the
  // feeder order; with no camera known yet it falls back to the plain order, so
  // a lone camera phone still picks controls up before it announces.
  publishCameraOrders(id);
}

/**
 * The owner's own camera phone reporting its angle and second-link state — the
 * same state a remote main camera reports over MQTT. Only the main camera calls
 * this; it is main by definition (its own phone is always Camera 1).
 */
export function noteLocalAngle(id: string, angle: CameraAngle, feed: 'connected' | 'connecting' | 'lost' | 'off', fps?: number, kbps?: number): void {
  setLiveAngle(id, angle);
  setCam(id, { angle, feed, feedFps: fps, feedKbps: kbps });
}

/** Owner side of "Sirf scoring": make the live with this phone's accounts, send it to the camera. */
export async function startCameraLive(id: string, startNew = false): Promise<void> {
  const m = getMatch(id);
  if (!m || cams.get(id)?.preparing) return;
  setCam(id, { preparing: true, problems: [] });
  try {
    const keys = await loadStreamKeys();
    let plan = await loadPlan({ youtube: !!keys.youtube.trim(), facebook: !!keys.facebook.trim() });
    if (!hasDestination(plan)) {
      // The destination trap: the plan says "nowhere" but an account IS
      // connected — the owner connected YouTube/Facebook and never picked it as
      // the destination, so preparing used to produce no address and no error.
      // Fall back to the connected account instead of failing in silence.
      const [ytAccount, fbTargets] = await Promise.all([
        youTubeAccount().catch(() => null),
        facebookSaved().catch(() => []),
      ]);
      plan = {
        ...plan,
        youtube: ytAccount ? 'account' : plan.youtube,
        facebook: fbTargets.length ? 'account' : plan.facebook,
        fbTargetId: plan.fbTargetId || (fbTargets[0]?.id ?? ''),
      };
    }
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
  order(id, { ...lastOrders.get(id), urls: ['', ''], live: false, watch: ['', ''], breakSlate: false, adPick: { id: null, at: Date.now() }, note: undefined });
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
    if (c.op === 'camera-catalog' || c.op === 'camera-control') {
      if (getMatch(id)?.team?.ownerRole !== 'both' || !localCameras.has(id)) {
        return Promise.resolve({ ok: false, why: 'Open Live camera on the camera phone first.' });
      }
      const state = getBroadcastAds();
      if (c.op === 'camera-catalog') {
        const payload = lockCameraAds(keysFor(liveCode, secret), { ads: state.ads, active: state.activeAdId }, getRandomBytes(24));
        return Promise.resolve({ ok: true, payload });
      }
      const at = Math.max(Date.now(), (localControlTimes.get(id) ?? 0) + 1);
      const control = readCameraControl(c.control, at);
      if (!control) return Promise.resolve({ ok: false, why: 'Invalid camera control.' });
      const adId = control.adPick?.id;
      if (adId && !state.ads.some((ad) => ad.id === adId)) {
        return Promise.resolve({ ok: false, why: 'This sponsor ad is no longer on the camera phone.' });
      }
      const bugId = control.sponsorBug?.id;
      if (bugId && !state.ads.some((ad) => ad.id === bugId && ad.kind === 'image')) {
        return Promise.resolve({ ok: false, why: 'This sponsor logo is no longer on the camera phone.' });
      }
      localControlTimes.set(id, at);
      setCam(id, { localControl: control });
      if (control.angle === 1 || control.angle === 2) {
        // The scorer's angle switch: the owner's own camera reads the switch off
        // camState.angle (its local-control effect), the same bookkeeping
        // sendCameraControl does for a remote main camera.
        setLiveAngle(id, control.angle);
        setCam(id, { angle: control.angle });
      }
      return Promise.resolve({ ok: true });
    }
    if (c.op === 'ads') {
      if (typeof c.payload !== 'string' || c.payload.length > 20_000) return Promise.resolve({ ok: false, why: 'Invalid sponsor ad list.' });
      const ads = openCameraAds(keysFor(liveCode, secret), c.payload);
      if (!ads) return Promise.resolve({ ok: false, why: 'Could not read the camera phone’s sponsor ads.' });
      if (c.at >= (lastCatalogTimes.get(id) ?? 0)) {
        lastCatalogTimes.set(id, c.at);
        setCam(id, { ads });
      }
      return Promise.resolve({ ok: true });
    }
    return applyCommand(c, {
      count: () => getMatch(id)?.events.length ?? null,
      record: (ev) => record(id, ev),
      undo: () => undo(id),
      camera: (ask) => {
        if (getMatch(id)?.team?.ownerRole === 'both') {
          // "Stream + score": this phone streams from its own camera screen, and
          // a joined phone is only the second angle — its go-live ask can never
          // start a live here. (Its camera screen explains this; see remote/.)
          return;
        }
        setCam(id, { asked: ask });
        // The camera phone asks; this phone (which has the accounts) makes the live and answers.
        if (ask === 'request') void startCameraLive(id);
        else void stopCameraLive(id);
      },
      // The camera phone measured a ball speed off its replay; it lands in the
      // same suggestion store the scorer's SpeedTimer reads.
      suggestSpeed: (speedKmh, confidence, at) => suggestAutoSpeed(speedKmh, confidence, at),
      // A remote scorer starting/ending the viewer poll: the tally lives here, in
      // this phone's poll store, and rides the snapshot this phone publishes.
      poll: (action, question, options) => {
        if (action === 'end') {
          endPoll(id);
          return null;
        }
        return startPoll(id, question ?? '', options ?? []);
      },
      // Two angles: a camera phone saying "here I am" (first = Camera 1, second = Camera 2).
      announceCamera: (cameraId, ip, port) => noteCamera(id, { id: cameraId, ip, port, seenAt: Date.now() }),
      // The main camera reporting which angle is live and how the second link is doing.
      // Only the main camera's report counts; a second camera never sends one.
      reportAngle: (cameraId, angle, feed, fps, kbps) => {
        const main = liveCameras(id).find((cam) => cam.role === 'main');
        if (!main || main.id !== cameraId) return;
        setLiveAngle(id, angle);
        setCam(id, { angle, feed, feedFps: fps, feedKbps: kbps });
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
      lastCatalogTimes.delete(id);
      clearLiveAngle(id);
      setCam(id, { ads: undefined, cameras: undefined, angle: undefined, feed: undefined, feedFps: undefined, feedKbps: undefined });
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
