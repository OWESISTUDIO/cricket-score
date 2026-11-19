import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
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
}: {
  state: MatchState;
  designId: string;
  teamColours: [string, string];
  upright: boolean;
  onImage: (uri: string | null) => void;
}) {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const turn = useRef(0);
  // Logical frame size; captured at twice this, i.e. 1280×720 or 720×1280.
  const w = upright ? 360 : 640;
  const h = upright ? 640 : 360;

  useEffect(() => {
    const mine = ++turn.current;
    const t = setTimeout(() => {
      const target = frame as unknown as Parameters<typeof captureRef>[0];
      captureRef(target, { format: 'png', quality: 1, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile', width: w * 2, height: h * 2 })
        .then((uri) => {
          if (mine === turn.current) onImage(uri);
        })
        .catch(() => {
          if (mine === turn.current) onImage(null);
        });
    }, 150);
    return () => clearTimeout(t);
  }, [state, designId, teamColours, upright, w, h, onImage]);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0, width: w, height: h }}>
      <View ref={frame} collapsable={false} style={{ width: w, height: h, backgroundColor: 'transparent', justifyContent: 'flex-end', padding: 14 }}>
        <ScoreBar state={state} designId={designId} teamColours={teamColours} still />
      </View>
    </View>
  );
}
