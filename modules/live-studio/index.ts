import { requireNativeView } from 'expo';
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
  /** "level|id": a new id zooms to that level (clamped to what the camera can do). */
  zoomTo?: string;
  /** The camera's zoom now and its most, after a pinch, a button or a camera start. */
  onZoom?: (event: { nativeEvent: { zoom: number; max: number } }) => void;
}

export const LiveStudioView: ComponentType<LiveStudioViewProps> = requireNativeView('LiveStudio');
