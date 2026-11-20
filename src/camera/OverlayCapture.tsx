import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';
import { snapshot } from '@/ui/snapshot';
import { ScoreBar } from '@/design/ScoreBar';
import { stripFor } from '@/design/scoreModel';
import type { MatchState } from '@/engine/types';
import { InningsCard } from '@/scoring/Scorecard';
import { ScoreImage } from '@/scoring/ShareImage';
import { Text } from '@/ui/Text';

/** A TV graphic shown on the live video, only when the scorer chooses. */
export type Graphic = 'card' | 'summary' | 'stats';

/**
 * Draws the scoreboard exactly as the app shows it — in the match's own design and layout — into
 * a transparent frame the shape of the stream, off-screen, and hands back a PNG after every change.
 * The native stream lays that picture over the camera, so whatever design is chosen in the app is
 * what YouTube and Facebook see. If drawing fails, `onImage(null)` lets the native painter take over.
 * A chosen graphic (scorecard, summary, stats) is drawn instead of the bar, scaled to fit.
 */
export function OverlayCapture({
  state,
  designId,
  teamColours,
  upright,
  onImage,
  quality = 1080,
  size = 'small',
  graphic = null,
  hideBar = false,
  badge,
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
  graphic?: Graphic | null;
  /** Nothing on the video (no bar), unless a graphic is shown. */
  hideBar?: boolean;
  /** A tag at the top corner, e.g. REPLAY while a replay plays. */
  badge?: string;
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

  // A graphic is laid out at its natural size, then scaled to fit the frame (and grown if small).
  const [measured, setMeasured] = useState<{ g: Graphic; w: number; h: number } | null>(null);
  const natural = measured && measured.g === graphic ? measured : null;
  const fit = natural ? Math.min((w - 60) / natural.w, (h - 60) / natural.h, 2.2) : 1;

  useEffect(() => {
    if (graphic && !natural) return; // wait until the graphic has been measured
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
  }, [state, designId, teamColours, upright, w, h, onImage, scale, graphic, natural, hideBar, badge]);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0, width: w, height: h }}>
      <View ref={frame} collapsable={false} style={{ width: w, height: h, backgroundColor: 'transparent', justifyContent: graphic ? 'center' : 'flex-end', alignItems: graphic ? 'center' : 'stretch', padding: 18 }}>
        {badge ? (
          <View style={{ position: 'absolute', top: 24, left: 24, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(11,18,38,0.88)', borderRadius: 12, overflow: 'hidden', borderBottomWidth: 4, borderBottomColor: '#FFC93C' }}>
            <View style={{ backgroundColor: '#D10F25', paddingHorizontal: 14, alignSelf: 'stretch', justifyContent: 'center' }}>
              <View style={{ width: 0, height: 0, borderTopWidth: 9, borderBottomWidth: 9, borderLeftWidth: 14, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#FFFFFF' }} />
            </View>
            <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 22, letterSpacing: 4, paddingHorizontal: 16, paddingVertical: 9 }}>{badge}</Text>
          </View>
        ) : null}
        {graphic ? (
          <View
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              // Re-measured whenever the card grows (a new batter) or another graphic is chosen.
              if (width > 0 && height > 0 && (!natural || Math.abs(natural.w - width) > 1 || Math.abs(natural.h - height) > 1)) setMeasured({ g: graphic, w: width, h: height });
            }}
            style={{ transform: [{ scale: fit }], opacity: natural ? 1 : 0 }}
          >
            <GraphicView state={state} graphic={graphic} colours={teamColours} />
          </View>
        ) : hideBar ? null : (
          <ScoreBar state={state} designId={designId} teamColours={teamColours} still />
        )}
      </View>
    </View>
  );
}

function GraphicView({ state, graphic, colours }: { state: MatchState; graphic: Graphic; colours: [string, string] }) {
  if (graphic === 'summary') return <ScoreImage state={state} colours={colours} />;
  if (graphic === 'card') {
    const inn = state.current;
    return (
      <View style={{ width: 380, backgroundColor: '#F7F5EF', borderRadius: 18, padding: 10, paddingBottom: 0 }}>
        <InningsCard state={state} inn={inn} colour={colours[inn.batting]} />
      </View>
    );
  }
  // Stats: the strip items (run rate, partnership, what is needed) as a clean lower third.
  const items = stripFor(state);
  return (
    <View style={{ width: 520, backgroundColor: 'rgba(12,16,28,0.94)', borderRadius: 18, padding: 18, gap: 10, borderTopWidth: 4, borderTopColor: colours[state.current.batting] }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 18, letterSpacing: 1 }}>{state.setup.teams[state.current.batting].name.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {items.map((s) => (
          <View key={s.text} style={{ backgroundColor: s.hot ? '#FFC93C' : 'rgba(255,255,255,0.1)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: s.hot ? '#111' : '#FFFFFF', fontWeight: '800', fontSize: 16 }}>{s.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
