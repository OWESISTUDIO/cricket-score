import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { bytesToUtf8 } from '@noble/ciphers/utils';
import { hmac } from '@noble/hashes/hmac';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { MatchEvent } from '@/engine/types';

/**
 * Two phones on one match. The phone that made the match (the owner) keeps it and decides every
 * ball; a helper joins with a code "LIVECODE-SECRET". The live code alone only lets people watch.
 * The secret signs the helper's commands (so watchers cannot score) and locks the stream address
 * the owner sends to a helper's camera (so watchers cannot take the stream).
 */

/** What the owner's phone does; the helper does the rest. */
export type OwnerRole = 'both' | 'score';
/** The helper's part, as watchers and helpers see it. */
export type HelperRole = 'score' | 'camera';
export const helperRoleFor = (owner: OwnerRole): HelperRole => (owner === 'both' ? 'score' : 'camera');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const SECRET_LENGTH = 10;

export function newSecret(random: (n: number) => Uint8Array): string {
  return Array.from(random(SECRET_LENGTH), (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** "K7M3PX-ABCDEFGHJK" (any case, spaces or dashes) → its parts, or null. */
export function parseJoinCode(text: string): { liveCode: string; secret: string } | null {
  const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 6 + SECRET_LENGTH) return null;
  const all = [...clean].every((ch) => ALPHABET.includes(ch));
  return all ? { liveCode: clean.slice(0, 6), secret: clean.slice(6) } : null;
}

export const joinCode = (liveCode: string, secret: string) => `${liveCode}-${secret}`;

export interface TeamKeys {
  mac: Uint8Array;
  box: Uint8Array;
}

/** Both keys from the secret, slowed down so a guessed secret costs real time. */
export function teamKeys(liveCode: string, secret: string): TeamKeys {
  const k = pbkdf2(sha256, utf8ToBytes(secret), utf8ToBytes(`cricketwithmoosa:${liveCode}`), { c: 4000, dkLen: 64 });
  return { mac: k.slice(0, 32), box: k.slice(32) };
}

export const topics = (liveCode: string) => {
  const base = `cricketwithmoosa/v1/${liveCode.toUpperCase()}`;
  return { cmd: `${base}/cmd`, ack: `${base}/ack`, cam: `${base}/cam` };
};

/* ---------------------------------------------------------------------------------------------
 * Helper → owner: signed commands.
 * ------------------------------------------------------------------------------------------- */

export type CommandBody =
  | { op: 'ball'; base: number; ev: MatchEvent }
  | { op: 'undo'; base: number }
  | { op: 'cam'; cam: 'request' | 'stop' }
  | { op: 'ads'; payload: string }
  | { op: 'camera-catalog' }
  | { op: 'camera-control'; control: CameraControl }
  | { op: 'speed'; speedKmh: number; confidence: 'high' | 'medium' | 'low'; at: number }
  /**
   * A remote scorer starting or ending the match's viewer poll. The owner's phone
   * validates the draft (apply.ts) and owns the tally; the poll itself then rides
   * the public snapshot like the score does. Signed like every other command, so
   * a mere watcher (who has only the live code) can never start a poll.
   */
  | { op: 'poll'; action: 'start' | 'end'; question?: string; options?: string[] }
  | { op: 'hello' }
  /**
   * A camera phone announcing itself for two angles: its stable camera id, its LAN
   * address and the port it listens on for a second camera's feed. The owner assigns
   * the first camera Camera 1 (the streamer) and the second Camera 2 (the feeder).
   */
  | { op: 'cam-announce'; cameraId: string; ip: string; port: number }
  /**
   * The main camera phone reporting which angle is live and how the second camera's
   * link is doing, so the scorer always sees it. fps/kbps are the measured feed rate.
   */
  | { op: 'angle'; cameraId: string; angle: 1 | 2; feed: 'connected' | 'connecting' | 'lost' | 'off'; fps?: number; kbps?: number };

export type Command = CommandBody & { v: 1; n: string; at: number; mac: string };

function signature(keys: TeamKeys, body: Omit<Command, 'mac'>): string {
  return bytesToHex(hmac(sha256, keys.mac, utf8ToBytes(JSON.stringify(body))));
}

export function signCommand(keys: TeamKeys, body: CommandBody, nonce: string, at = Date.now()): Command {
  const unsigned = { v: 1 as const, n: nonce, at, ...body };
  return { ...unsigned, mac: signature(keys, unsigned) };
}

/** Owner side: a command is accepted once, if signed with this match's secret and recent. */
export class CommandGate {
  private readonly seen = new Map<string, number>();
  constructor(private readonly keys: TeamKeys) {}

  check(raw: unknown, now = Date.now()): Command | null {
    const c = raw as Partial<Command> | null;
    if (!c || c.v !== 1 || typeof c.n !== 'string' || typeof c.at !== 'number' || typeof c.mac !== 'string') return null;
    if (Math.abs(now - c.at) > 120_000 || this.seen.has(c.n)) return null;
    const { mac, ...rest } = c as Command;
    const want = signature(this.keys, rest);
    if (want.length !== mac.length) return null;
    let diff = 0;
    for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ mac.charCodeAt(i);
    if (diff !== 0) return null;
    this.seen.set(c.n, now);
    for (const [n, t] of this.seen) if (now - t > 300_000) this.seen.delete(n);
    return c as Command;
  }
}

/** Owner → helper, not secret: whether a command was taken, and why not. */
export interface Ack {
  n: string;
  ok: boolean;
  why?: string;
  payload?: string;
}

/* ---------------------------------------------------------------------------------------------
 * Owner → camera helper: the stream addresses, locked with the secret.
 * ------------------------------------------------------------------------------------------- */

export interface CamOrder {
  /** YouTube and Facebook addresses ('' when that one is off). */
  urls: [string, string];
  /** True while the owner wants the camera phone streaming. */
  live: boolean;
  at: number;
  transportAt?: number;
  note?: string;
  /** Where people watch (YouTube, Facebook), to share from the camera phone. */
  watch?: [string, string];
  /** Remote graphic id (e.g. 'scorecard', 'summary') or null to hide. */
  graphic?: string | null;
  /** Timestamp nonce when the scoring phone triggers a replay on the camera phone. */
  replayAt?: number;
  replayStopAt?: number;
  adPick?: { id: string | null; at: number };
  /** Remote break slate ("MATCH WILL BE CONTINUED SHORTLY") toggle. */
  breakSlate?: boolean;
  /** Remote ticker patti settings from the scoring phone. */
  ticker?: { on: boolean; text: string; pos: 'top' | 'bottom' };
  /** The persistent corner sponsor logo: an image ad's id (null = no bug) and its corner. */
  sponsorBug?: { id: string | null; corner: 'tl' | 'tr' };
  /** Whether the end-of-over graphic auto-appears on the camera phone's stream after each over. */
  endOfOver?: boolean;
  /** Whether the innings break cycles from the slate into the finished innings' highlights (item 33). */
  breakHighlights?: boolean;
  /** Whether the ticker also carries other live matches' scores from this tournament (item 51). */
  tickerScores?: boolean;
  /**
   * Which camera this order is for (its stable camera id). Absent means every camera
   * phone — the old orders never set it, so a single camera behaves exactly as before.
   */
  forCamera?: string;
  /**
   * Two angles: what this camera does about the second feed. The main camera listens
   * on `listenPort` for the second camera; the second camera sends its picture to
   * `to` (the main phone's LAN address). `width`/`height` are the feed size the main
   * phone's stream wants. Absent means one camera, as before.
   */
  feed?: { role: 'main' | 'second'; listenPort?: number; to?: { host: string; port: number }; width?: number; height?: number };
  /** Which angle is live now (1 = main camera, 2 = second camera). */
  angle?: 1 | 2;
  /** The cameras the owner knows about, so a remote scorer sees both too. */
  cameras?: { id: string; role: 'main' | 'second' }[];
}

export interface CameraAdCatalog {
  ads: { id: string; name: string; kind: 'image' | 'video' }[];
  active: string | null;
}

export type CameraControl = Pick<CamOrder, 'graphic' | 'replayAt' | 'replayStopAt' | 'breakSlate' | 'ticker' | 'adPick' | 'angle' | 'sponsorBug' | 'endOfOver' | 'breakHighlights' | 'tickerScores'>;

/** Normalize a scorer's command using the camera phone's clock. */
export function readCameraControl(input: CameraControl | undefined, at: number): CameraControl | null {
  if (!input || typeof input !== 'object') return null;
  if (input.angle === 1 || input.angle === 2) return { angle: input.angle };
  if (input.graphic === null || (typeof input.graphic === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(input.graphic))) {
    return { graphic: input.graphic };
  }
  if (typeof input.replayStopAt === 'number') return { replayStopAt: at };
  if (typeof input.replayAt === 'number') return { replayAt: at };
  if (typeof input.breakSlate === 'boolean') return { breakSlate: input.breakSlate };
  if (typeof input.endOfOver === 'boolean') return { endOfOver: input.endOfOver };
  if (typeof input.breakHighlights === 'boolean') return { breakHighlights: input.breakHighlights };
  if (typeof input.tickerScores === 'boolean') return { tickerScores: input.tickerScores };
  const ticker = input.ticker;
  if (ticker && typeof ticker.on === 'boolean' && typeof ticker.text === 'string' && (ticker.pos === 'top' || ticker.pos === 'bottom')) {
    return { ticker: { on: ticker.on, text: ticker.text.slice(0, 300), pos: ticker.pos } };
  }
  const id = input.adPick?.id;
  if (id === null || (typeof id === 'string' && id.length > 0 && id.length <= 80)) return { adPick: { id, at } };
  const bug = input.sponsorBug;
  if (bug && (bug.corner === 'tl' || bug.corner === 'tr') && (bug.id === null || (typeof bug.id === 'string' && bug.id.length > 0 && bug.id.length <= 80))) {
    return { sponsorBug: { id: bug.id, corner: bug.corner } };
  }
  return null;
}

function lockPayload(keys: TeamKeys, value: unknown, nonce24: Uint8Array): string {
  const box = xchacha20poly1305(keys.box, nonce24).encrypt(utf8ToBytes(JSON.stringify(value)));
  return JSON.stringify({ v: 1, iv: bytesToHex(nonce24), box: bytesToHex(box) });
}

function openPayload(keys: TeamKeys, payload: string): unknown {
  try {
    const p = JSON.parse(payload) as { v?: number; iv?: string; box?: string };
    if (p.v !== 1 || !p.iv || !p.box) return null;
    const plain = xchacha20poly1305(keys.box, hexToBytes(p.iv)).decrypt(hexToBytes(p.box));
    return JSON.parse(bytesToUtf8(plain)) as unknown;
  } catch {
    return null;
  }
}

export function lockCam(keys: TeamKeys, order: CamOrder, nonce24: Uint8Array): string {
  return lockPayload(keys, order, nonce24);
}

export function openCam(keys: TeamKeys, payload: string): CamOrder | null {
  return openPayload(keys, payload) as CamOrder | null;
}

export function lockCameraAds(keys: TeamKeys, catalog: CameraAdCatalog, nonce24: Uint8Array): string {
  const ads = catalog.ads.slice(0, 50).map(({ id, name, kind }) => ({ id, name: name.slice(0, 96), kind }));
  return lockPayload(keys, { ads, active: catalog.active }, nonce24);
}

export function openCameraAds(keys: TeamKeys, payload: string): CameraAdCatalog | null {
  const catalog = openPayload(keys, payload) as Partial<CameraAdCatalog> | null;
  if (!catalog || !Array.isArray(catalog.ads) || catalog.ads.length > 50) return null;
  const ads = catalog.ads;
  if (ads.some((ad) => !ad || typeof ad.id !== 'string' || ad.id.length > 80 ||
    typeof ad.name !== 'string' || ad.name.length > 96 || (ad.kind !== 'image' && ad.kind !== 'video'))) return null;
  return { ads: ads.map(({ id, name, kind }) => ({ id, name, kind })), active: ads.some((ad) => ad.id === catalog.active) ? catalog.active ?? null : null };
}
