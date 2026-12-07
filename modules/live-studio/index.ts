import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

export interface LiveStatusEvent {
  state: 'preview' | 'connecting' | 'live' | 'retrying' | 'failed' | 'stopped';
  destination: 'youtube' | 'facebook';
  message: string | null;
}

export interface LiveStudioViewProps extends ViewProps {
  /** [YouTube RTMP URL, Facebook RTMPS URL]; an empty string skips that destination. */
  urls: [string, string];
  streaming: boolean;
  /** Hold a break slate briefly while a saved broadcast reconnects. */
  resumeBreak?: boolean;
  facing: 'back' | 'front';
  /** JSON of the score model (src/design/scoreModel.ts) — drawn natively if no image is given. */
  overlay: string;
  /**
   * A PNG (file:// uri) of the scoreboard drawn by the app in the match's design, the size of the
   * stream frame with a transparent background. When set it is laid over the picture as is.
   */
  overlayImage?: string;
  /** Stream height: 1080 (Full HD, default) or 720. Read when the camera is prepared. */
  quality?: 720 | 1080;
  /** The screen's way round, sent after it turns; the stream is prepared again to match. */
  orientation?: 'portrait' | 'landscape';
  /** Phone microphone in the stream (default on). */
  mic?: boolean;
  /** JSON {id,label,colour}; a new id plays the celebration once. */
  celebration: string;
  onStatus?: (event: { nativeEvent: LiveStatusEvent }) => void;
  /** Record without going live (the Record button). */
  recordOnly?: boolean;
  /** JSON {id, seconds, slow, endAt, label, colour, accent}: a new id replays a moment with a wipe. */
  replayAsk?: string;
  onReplay?: (event: { nativeEvent: { state: 'preparing' | 'playing' | 'ended' | 'failed'; message?: string; path?: string } }) => void;
  /** Record the match to the phone while live (default on). */
  record?: boolean;
  /** Recording started / stopped / failed, with the file path and the time (ms). */
  onRecord?: (event: { nativeEvent: { state: 'started' | 'stopped' | 'failed'; path: string; at: number; message?: string } }) => void;
  /** "level|id": a new id zooms to that level (clamped to what the camera can do). */
  zoomTo?: string;
  /** The camera's zoom now and its most, after a pinch, a button or a camera start. */
  onZoom?: (event: { nativeEvent: { zoom: number; max: number } }) => void;
  /** Picture brightness with 1.0 as neutral. */
  brightness?: number;
  exposureCompensation?: number;
  /** Lock the camera's automatic exposure. */
  exposureLock?: boolean;
  onExposure?: (event: { nativeEvent: { min: number; max: number; locked: boolean } }) => void;
  /** "normX,normY|id" to trigger tap-to-focus on the camera feed. */
  focusAt?: string;
  /** JSON {id, uri} to play a sponsor video ad on stream, or "" to stop. */
  adVideo?: string;
  onAdVideo?: (event: { nativeEvent: { state: 'playing' | 'ended' | 'failed'; message?: string } }) => void;
  /**
   * Two angles (main camera only): JSON {port} to listen on the LAN for the second
   * camera's feed, or "" to stop listening. The feed is drawn under the scoreboard.
   */
  feedListen?: string;
  /** "1|id" / "2|id": which camera angle is live (a new id applies it once). */
  angle?: string;
  /**
   * Second-camera feed events: connected (a sender arrived), stats (measured
   * frames/s, kilobits/s, longest gap), angle (the live angle changed), lost (the
   * feed died — the stream already fell back to Camera 1), failed.
   */
  onFeed?: (event: { nativeEvent: { state: 'connected' | 'stats' | 'angle' | 'lost' | 'failed'; angle?: number; fps?: number; kbps?: number; gapMs?: number; message?: string } }) => void;
}

export const LiveStudioView: ComponentType<LiveStudioViewProps> = requireNativeView('LiveStudio');

export interface CameraFeedViewProps extends ViewProps {
  /** The main phone's LAN address (from the owner's order). */
  host: string;
  /** The main phone's feed port. */
  port: number;
  /** Send this camera to the main phone. */
  sending: boolean;
  /** preview | connecting | sending | reconnecting | failed. */
  onFeedStatus?: (event: { nativeEvent: { state: 'preview' | 'connecting' | 'sending' | 'reconnecting' | 'failed'; message?: string } }) => void;
}

/**
 * The second camera phone's screen: its own camera, previewed so the operator can
 * aim it, and sent to the main phone over the local network while `sending` is on.
 * This phone never streams to YouTube or Facebook itself.
 */
export const CameraFeedView: ComponentType<CameraFeedViewProps> = requireNativeView('CameraFeed');

/**
 * This phone's LAN address (WiFi or hotspot), for the second camera's feed.
 * Null when there is no local network — on mobile data alone the two camera
 * phones cannot reach each other, so two angles do not work. Android only.
 */
export function getLanAddress(): Promise<string | null> {
  const m = requireNativeModule<{ getLanAddress: () => Promise<string | null> }>('LiveStudio');
  return m.getLanAddress();
}

/**
 * Cuts moments ([startMs, endMs] from the start of a recording) out of a recorded match and joins
 * them into one MP4 at `output` (plain paths, no file://). Android only.
 */
export function makeHighlightsMany(parts: Array<{ path: string; segments: Array<[number, number]> }>, output: string): Promise<string> {
  const m = requireNativeModule<{ makeHighlightsMany: (p: Array<{ path: string; segments: Array<[number, number]> }>, o: string) => Promise<string> }>('LiveStudio');
  return m.makeHighlightsMany(parts, output);
}

export function makeHighlights(input: string, segments: Array<[number, number]>, output: string): Promise<string> {
  const m = requireNativeModule<{ makeHighlights: (i: string, s: Array<[number, number]>, o: string) => Promise<string> }>('LiveStudio');
  return m.makeHighlights(input, segments, output);
}

/**
 * Motion samples out of the last windowMs of a replay clip, every stepMs, for
 * automatic ball-speed detection. Android only; the JSON is parsed by
 * parseMotionSamples in src/engine/ballSpeedDetect.ts. Throws when the clip
 * cannot be opened — the caller treats that as "couldn't measure".
 */
export function sampleMotion(path: string, windowMs = 3000, stepMs = 100): Promise<string> {
  const m = requireNativeModule<{ sampleMotion: (p: string, w: number, s: number) => Promise<string> }>('LiveStudio');
  return m.sampleMotion(path, windowMs, stepMs);
}
