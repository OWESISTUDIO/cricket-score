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
  onReplay?: (event: { nativeEvent: { state: 'preparing' | 'playing' | 'ended' | 'failed'; message?: string } }) => void;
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
}

export const LiveStudioView: ComponentType<LiveStudioViewProps> = requireNativeView('LiveStudio');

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
