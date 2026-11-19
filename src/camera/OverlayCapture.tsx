import { useEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import { snapshot } from '@/ui/snapshot';
import { ScoreBar } from '@/design/ScoreBar';
import type { MatchState } from '@/engine/types';

/**
 * Draws the scoreboard exactly as the app shows it — in the match's own design and layout — into
 * a transparent frame the shape of the stream, off-screen, and hands back a PNG after every change.
 * The native stream lays that picture over the camera, so whatever design is chosen in the app is
 * what YouTube and Facebook see. If drawing fails, `onImage(null)` lets the native painter take over.
 */
export function OverlayCapture({
  state,
  designId,
  teamColours,
  upright,
  onImage,
  quality = 1080,
  size = 'small',
}: {
  state: MatchState;
  designId: string;
  teamColours: [string, string];
  upright: boolean;
  onImage: (uri: string | null) => void;
  /** Stream height: 1080 draws the picture three times the frame (1920 wide), 720 twice. */
  quality?: 720 | 1080;
  /** 'small' (default) keeps the bar slim on the video; 'medium' draws it larger. */
  size?: 'small' | 'medium';
}) {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const turn = useRef(0);
  // The bar is drawn in a frame the stream's shape and captured at the stream's size. A bigger
  // frame makes the bar a smaller share of the picture (and lets it use its slim one-row layout).
  const long = size === 'medium' ? 960 : 1280;
  const short = size === 'medium' ? 540 : 720;
  const w = upright ? short : long;
  const h = upright ? long : short;
  const scale = (quality === 1080 ? 1080 : 720) / short;

  useEffect(() => {
    const mine = ++turn.current;
    const t = setTimeout(() => {
      snapshot(frame.current, { width: w, height: h }, scale)
        .then((uri) => {
          if (mine === turn.current) onImage(uri);
        })
        .catch(() => {
          if (mine === turn.current) onImage(null);
        });
    }, 150);
    return () => clearTimeout(t);
  }, [state, designId, teamColours, upright, w, h, onImage, scale]);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0, width: w, height: h }}>
      <View ref={frame} collapsable={false} style={{ width: w, height: h, backgroundColor: 'transparent', justifyContent: 'flex-end', padding: 18 }}>
        <ScoreBar state={state} designId={designId} teamColours={teamColours} still />
      </View>
    </View>
  );
}
