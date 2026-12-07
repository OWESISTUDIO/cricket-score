import type { MatchEvent } from '@/engine/types';
import { isCameraId, isLanIp } from '@/live/cameraAngles';
import { cleanPollInput } from '@/live/poll';
import type { Command } from './protocol';

export interface ApplyDeps {
  /** Balls recorded so far on the owner's phone, or null when the match is gone. */
  count: () => number | null;
  record: (ev: MatchEvent) => Promise<string | null>;
  undo: () => Promise<void>;
  camera: (ask: 'request' | 'stop') => void;
  /** An auto-measured ball speed from the camera phone, for the next ball. */
  suggestSpeed: (speedKmh: number, confidence: 'high' | 'medium' | 'low', at: number) => void;
  /**
   * A remote scorer starting/ending the viewer poll on the owner's phone, which
   * owns the tally. Returns a problem to show the scorer, or null when it took.
   * Optional so older hosts (and test doubles) without poll support answer the
   * command with a plain refusal instead of failing to build.
   */
  poll?: (action: 'start' | 'end', question?: string, options?: string[]) => string | null;
  /** A camera phone announcing itself for two angles (id, LAN address, feed port). */
  announceCamera: (cameraId: string, ip: string, port: number) => void;
  /** The main camera reporting which angle is live and how the second link is doing. */
  reportAngle: (cameraId: string, angle: 1 | 2, feed: 'connected' | 'connecting' | 'lost' | 'off', fps?: number, kbps?: number) => void;
}

export const STALE = 'The score changed just now. Check it and tap again.';

/**
 * What the owner's phone does with a helper's signed command. A ball or undo is taken only if the
 * helper saw the same score the owner has (`base`), so two phones tapping at once never stack
 * the same ball twice, and a repeated message is turned away.
 */
export async function applyCommand(c: Command, d: ApplyDeps): Promise<{ ok: boolean; why?: string }> {
  const count = d.count();
  if (count === null) return { ok: false, why: 'This match is no longer on the owner’s phone.' };
  switch (c.op) {
    case 'hello':
      return { ok: true };
    case 'cam-announce': {
      // A camera phone saying "here I am" for two angles. The id is its stable
      // camera id, the address is its LAN address — a public or mobile-data address
      // is not a feed target, so it is refused rather than stored.
      if (!isCameraId(c.cameraId)) {
        return { ok: false, why: 'Unknown camera.' };
      }
      if (!isLanIp(c.ip) ||
        typeof c.port !== 'number' || !Number.isInteger(c.port) || c.port <= 0 || c.port > 65535) {
        return { ok: false, why: 'That camera is not on this WiFi or hotspot.' };
      }
      d.announceCamera(c.cameraId, c.ip, c.port);
      return { ok: true };
    }
    case 'angle': {
      if (!isCameraId(c.cameraId)) {
        return { ok: false, why: 'Unknown camera.' };
      }
      if (c.angle !== 1 && c.angle !== 2) return { ok: false, why: 'Unknown angle.' };
      if (c.feed !== 'connected' && c.feed !== 'connecting' && c.feed !== 'lost' && c.feed !== 'off') {
        return { ok: false, why: 'Unknown feed state.' };
      }
      if (c.fps !== undefined && (!Number.isInteger(c.fps) || c.fps < 0 || c.fps > 60)) {
        return { ok: false, why: 'Bad feed rate.' };
      }
      if (c.kbps !== undefined && (!Number.isInteger(c.kbps) || c.kbps < 0 || c.kbps > 20000)) {
        return { ok: false, why: 'Bad feed rate.' };
      }
      d.reportAngle(c.cameraId, c.angle, c.feed, c.fps, c.kbps);
      return { ok: true };
    }
    case 'ads':
      return { ok: false, why: 'Sponsor ads belong to the camera connection.' };
    case 'camera-catalog':
    case 'camera-control':
      return { ok: false, why: 'Camera controls need the camera connection.' };
    case 'cam':
      d.camera(c.cam);
      return { ok: true };
    case 'poll': {
      // The draft is validated here, before it reaches the owner's poll store, so a
      // malformed signed command gets the same answer as the host UI gives locally.
      if (!d.poll) return { ok: false, why: 'Poll is not available on the owner’s phone.' };
      if (c.action === 'end') {
        const why = d.poll('end');
        return why ? { ok: false, why } : { ok: true };
      }
      if (c.action !== 'start') return { ok: false, why: 'Unknown poll action.' };
      const cleaned = cleanPollInput(c.question ?? '', c.options ?? []);
      if (typeof cleaned === 'string') return { ok: false, why: cleaned };
      const why = d.poll('start', cleaned.question, cleaned.options);
      return why ? { ok: false, why } : { ok: true };
    }
    case 'speed': {
      // A suggestion, not a ball: no base check, but the speed must be plausible
      // and the confidence one of the three bands the detector reports.
      if (!Number.isInteger(c.speedKmh) || c.speedKmh < 40 || c.speedKmh > 200) {
        return { ok: false, why: 'That speed is not plausible.' };
      }
      if (c.confidence !== 'high' && c.confidence !== 'medium' && c.confidence !== 'low') {
        return { ok: false, why: 'Unknown confidence.' };
      }
      d.suggestSpeed(c.speedKmh, c.confidence, c.at);
      return { ok: true };
    }
    case 'ball': {
      if (c.base !== count) return { ok: false, why: STALE };
      const problem = await d.record(c.ev);
      return problem ? { ok: false, why: problem } : { ok: true };
    }
    case 'undo': {
      if (c.base !== count) return { ok: false, why: STALE };
      if (count === 0) return { ok: false, why: 'There is no ball to undo.' };
      await d.undo();
      return { ok: true };
    }
  }
}
