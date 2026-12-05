import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, View } from 'react-native';
import { snapshot } from '@/ui/snapshot';
import { ScoreBar } from '@/design/ScoreBar';
import type { MatchState } from '@/engine/types';
import { Text } from '@/ui/Text';
import { GraphicView, type Graphic } from './Graphics';

/** A TV graphic shown on the live video, only when the scorer chooses. */
export type { Graphic } from './Graphics';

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
  ticker,
  adImageUri,
  onAdImageError,
  breakSlate,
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
  /** Optional broadcast ticker patti (top or bottom). */
  ticker?: { text: string; pos: 'top' | 'bottom' } | null;
  /** Optional full-frame sponsor image ad URI. */
  adImageUri?: string | null;
  onAdImageError?: () => void;
  /** Optional "Match will be continued shortly" slate. */
  breakSlate?: { title: string; score: string } | null;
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
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const natural = measured && measured.g === graphic ? measured : null;
  const fit = natural ? Math.min((w - 60) / natural.w, (h - 60) / natural.h, 2.2) : 1;

  useEffect(() => {
    if (graphic && !natural) return; // wait until the graphic has been measured
    if (adImageUri && loadedImage !== adImageUri) return;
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
    return () => {
      turn.current += 1;
      clearTimeout(t);
    };
  }, [state, designId, teamColours, upright, w, h, onImage, scale, graphic, natural, hideBar, badge, ticker?.text, ticker?.pos, adImageUri, loadedImage, breakSlate?.title, breakSlate?.score]);

  const tickerNode = ticker?.text ? (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(16, 27, 58, 0.94)',
        borderRadius: 10,
        borderLeftWidth: 5,
        borderLeftColor: '#FFC93C',
        paddingHorizontal: 14,
        paddingVertical: 7,
        gap: 10,
        marginVertical: 4,
      }}
    >
      <View style={{ backgroundColor: '#D10F25', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
        <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 12, letterSpacing: 1 }}>LIVE</Text>
      </View>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16, flex: 1 }} numberOfLines={1}>
        {ticker.text}
      </Text>
    </View>
  ) : null;

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0, width: w, height: h }}>
      <View ref={frame} collapsable={false} style={{ width: w, height: h, backgroundColor: 'transparent', justifyContent: graphic ? 'center' : 'flex-end', alignItems: graphic ? 'center' : 'stretch', padding: 18 }}>
        {breakSlate ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#0A1024', alignItems: 'center', justifyContent: 'center', padding: 36, gap: 14 }}>
            <View style={{ backgroundColor: '#D10F25', paddingHorizontal: 18, paddingVertical: 6, borderRadius: 999 }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 16, letterSpacing: 2 }}>LIVE BREAK</Text>
            </View>
            <Text style={{ color: '#FFC93C', fontWeight: '900', fontSize: 32, textAlign: 'center', letterSpacing: 1 }}>
              MATCH WILL BE CONTINUED SHORTLY
            </Text>
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 22, textAlign: 'center' }} numberOfLines={1}>
              {breakSlate.title}
            </Text>
            {breakSlate.score ? (
              <View style={{ backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 12 }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 20 }}>{breakSlate.score}</Text>
              </View>
            ) : null}
          </View>
        ) : adImageUri ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#05070F', alignItems: 'center', justifyContent: 'center' }}>
            <Image key={adImageUri} source={{ uri: adImageUri }} onLoad={() => setLoadedImage(adImageUri)} onError={onAdImageError} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
            <View style={{ position: 'absolute', top: 20, right: 20, backgroundColor: 'rgba(16,27,58,0.88)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#FFC93C' }}>
              <Text style={{ color: '#FFC93C', fontWeight: '900', fontSize: 13, letterSpacing: 1.5 }}>SPONSOR</Text>
            </View>
          </View>
        ) : null}
        {tickerNode && ticker?.pos === 'top' ? (
          <View style={{ position: 'absolute', top: 16, left: 18, right: 18 }}>{tickerNode}</View>
        ) : null}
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
            {/* This view is snapshotted as a single PNG for the native live stream. Keep it stable;
                an entrance flip would be frozen halfway through inside that PNG. */}
            <GraphicView state={state} graphic={graphic} colours={teamColours} designId={designId} animateScorecard={false} />
          </View>
        ) : hideBar || breakSlate || adImageUri ? null : (
          <ScoreBar state={state} designId={designId} teamColours={teamColours} still />
        )}
        {tickerNode && ticker?.pos === 'bottom' ? tickerNode : null}
      </View>
    </View>
  );
}
