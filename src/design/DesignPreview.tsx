import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Image, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { problemWith, replay } from '@/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '@/engine/types';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { ScoreBar } from './ScoreBar';
import { designById } from './themes';

const FIELD = require('../../assets/images/preview-field.jpg') as number;
const VW = 1280;
const VH = 720;

const PLAYERS = [
  ['Ali', 'Usman', 'Hamza', 'Saad', 'Zain', 'Fahad', 'Bilal', 'Asad', 'Imran', 'Kashif', 'Tariq'],
  ['Moosa', 'Rizwan', 'Waseem', 'Shan', 'Hasan', 'Nabeel', 'Arif', 'Junaid', 'Faisal', 'Omer', 'Danish'],
] as const;

const BASE: MatchEvent[] = [
  { type: 'openers', striker: 'a0', nonStriker: 'a1', bowler: 'b0' },
  { type: 'ball', runs: 1 },
  { type: 'ball', runs: 4, boundary: true },
  { type: 'ball', runs: 0 },
  { type: 'ball', runs: 2 },
];

type Kind = 'six' | 'four' | 'wicket';

/** A sample match in the real team names, grown by the moments played. */
export function useSampleState(names: [string, string], shorts: [string, string], added: Kind[] = []): MatchState {
  const setup: MatchSetup = useMemo(
    () => ({
      id: 'demo',
      title: 'Demo',
      overs: 10,
      battingFirst: 0,
      rules: DEFAULT_RULES,
      teams: [0, 1].map((t) => ({
        name: names[t as 0 | 1],
        short: shorts[t as 0 | 1],
        players: PLAYERS[t as 0 | 1].map((n, i) => ({ id: `${t === 0 ? 'a' : 'b'}${String(i)}`, name: n })),
      })) as MatchSetup['teams'],
    }),
    [names, shorts],
  );
  return useMemo(() => {
    const out = [...BASE];
    let used = 2;
    for (const kind of added) {
      let st = replay(setup, out);
      if (st.current.needs === 'batter') {
        out.push({ type: 'batter', player: `a${String(used++)}`, onStrike: true });
        st = replay(setup, out);
      }
      if (st.current.needs === 'bowler') {
        out.push({ type: 'bowler', player: st.current.lastOverBowler === 'b0' ? 'b1' : 'b0' });
        st = replay(setup, out);
      }
      const e: MatchEvent =
        kind === 'six' ? { type: 'ball', runs: 6, boundary: true } : kind === 'four' ? { type: 'ball', runs: 4, boundary: true } : { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: st.current.striker ?? 'a0' } };
      if (!problemWith(st, e)) out.push(e);
    }
    return replay(setup, out);
  }, [setup, added]);
}

/**
 * The score bar on a stadium picture in the live video's own shape (16:9), laid out at the
 * stream's size and scaled down, so what you see is what the live shows.
 */
export function DesignFrame({ state, designId, colours, children, rounded = radius.lg, mini }: { state: MatchState; designId: string; colours: [string, string]; children?: React.ReactNode; rounded?: number; mini?: boolean }) {
  const [w, setW] = useState(0);
  // A small tile shows only the bottom of a narrower frame, so the bar itself is big enough to see.
  const vw = mini ? 760 : VW;
  const vh = mini ? 300 : VH;
  const s = w / vw;
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: vw / vh, borderRadius: rounded, overflow: 'hidden', backgroundColor: '#0B1020' }}>
      <Image source={FIELD} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: mini ? '240%' : '100%' }} resizeMode="cover" />
      {w > 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: vw, height: vh, transform: [{ scale: s }], transformOrigin: 'top left', padding: mini ? 14 : 18, justifyContent: 'flex-end' }}>
          <ScoreBar state={state} designId={designId} teamColours={colours} still />
          {/* Overlay children (the moment scenes) ride in their own layer ABOVE the bar.
              The bar's own decorated parts — the PSL badges (zIndex 3, elevation 6), the
              hanging batsman pills (zIndex 2, elevation 6), the in-bar flip (zIndex 5) —
              carry zIndex/elevation so they sit proud of the bar itself; left at the
              default level the moment layer ranked BELOW them on Android and the badges
              and pills punched through the scene (FAISAL's design-screen photo,
              2026-12-08). The moment is a full-frame treatment: while it plays, the bar
              is fully covered — the same moments on the stream are the native full-frame
              scenes, and the in-bar flip is a separate thing that never runs here
              (the preview bar is `still`). */}
          {children ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: vw, height: vh, zIndex: 20, elevation: 20 }}>
              {children}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** The big preview with SIX / FOUR / WICKET buttons that play the live's moment animations. */
export function DesignPreview({ designId, names, shorts, colours }: { designId: string; names: [string, string]; shorts: [string, string]; colours: [string, string] }) {
  const c = useColors();
  const [added, setAdded] = useState<Kind[]>([]);
  const [playing, setPlaying] = useState<{ kind: Kind; n: number } | null>(null);
  const state = useSampleState(names, shorts, added);
  const t = useSharedValue(0);
  const pal = designById(designId).palette;

  const play = (kind: Kind) => {
    setAdded((a) => (a.length >= 8 ? [kind] : [...a, kind]));
    // eslint-disable-next-line react-hooks/purity -- Event handler: the timestamp is a nonce so tapping the same kind twice replays the sweep.
    setPlaying({ kind, n: Date.now() });
    t.value = 0;
    t.value = withTiming(2.2, { duration: 3300, easing: Easing.linear });
  };

  return (
    <View style={{ gap: space(3) }}>
      <DesignFrame state={state} designId={designId} colours={colours}>
        {playing ? <Moment key={playing.n} kind={playing.kind} t={t} colour={playing.kind === 'six' ? pal.six : playing.kind === 'four' ? pal.four : pal.wicket} /> : null}
      </DesignFrame>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
        {(
          [
            ['six', 'SIX', pal.six],
            ['four', 'FOUR', pal.four],
            ['wicket', 'WICKET', pal.wicket],
          ] as const
        ).map(([k, label, col]) => (
          <Pressable key={k} onPress={() => play(k)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: c.surface, borderWidth: 1.5, borderColor: col, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
            <Ionicons name="play" size={14} color={col} />
            <Text style={{ color: c.text, fontWeight: '800', fontSize: 13 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const clamp = (v: number) => {
  'worklet';
  return Math.min(1, Math.max(0, v));
};
const seg = (t: number, a: number, b: number) => {
  'worklet';
  return clamp((t - a) / (b - a));
};
const eOut = (v: number) => {
  'worklet';
  return 1 - (1 - v) ** 3;
};
const back = (v: number) => {
  'worklet';
  const c1 = 1.9;
  return 1 + (c1 + 1) * (v - 1) ** 3 + c1 * (v - 1) ** 2;
};

const eIn = (v: number) => {
  'worklet';
  return v * v * v;
};
const eInOut = (v: number) => {
  'worklet';
  return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
};

// SIX: where the bat meets the ball, and where the ball leaves the screen.
const HX = 307;
const HY = 533;
const OUTX = 1480;
const OUTY = -200;
const TRAIL_ANGLE = (Math.atan2(OUTY - HY, OUTX - HX) * 180) / Math.PI;
const TRAIL_LEN = Math.hypot(OUTX - HX, OUTY - HY);
// FOUR: the ground line and the rope.
const GY = 576;
const ROPE_X = 1010;

/** The live's moment animations, for the preview (drawn in the 1280×720 frame). */
function Moment({ kind, t, colour }: { kind: Kind; t: SharedValue<number>; colour: string }) {
  const six = kind === 'six';
  const four = kind === 'four';
  const wicket = kind === 'wicket';

  // ---- SIX: the bat swings, the ball comes in and flies out up a gold line ----
  const batS = useAnimatedStyle(() => {
    const v = t.value;
    const sw = eInOut(seg(v, 0, 0.4));
    return { opacity: six ? 1 - seg(v, 0.45, 0.62) : 0, transform: [{ translateY: 140 }, { rotate: `${String(-77 + sw * 109)}deg` }, { translateY: -140 }] };
  });
  const ballIn = useAnimatedStyle(() => {
    const v = t.value;
    const k = eIn(seg(v, 0, 0.32));
    const x = 704 + (HX - 704) * k;
    const y = 302 + (HY - 302) * k;
    const s = 0.27 + 0.73 * k;
    return { opacity: six && v < 0.32 ? 1 : 0, transform: [{ translateX: x - 30 }, { translateY: y - 30 }, { scale: s }] };
  });
  const ballOut = useAnimatedStyle(() => {
    const v = t.value;
    const f = seg(v, 0.32, 0.8);
    const k = eIn(f);
    return { opacity: six && f > 0 && f < 1 ? 1 : 0, transform: [{ translateX: HX + (OUTX - HX) * k - 30 }, { translateY: HY + (OUTY - HY) * k - 30 }, { scale: 1 + 5 * k }] };
  });
  const trail = useAnimatedStyle(() => {
    const v = t.value;
    const f = seg(v, 0.32, 0.8);
    return { opacity: six && f > 0 && v < 1.0 ? 1 - seg(v, 0.8, 1.0) : 0, transform: [{ rotate: `${String(TRAIL_ANGLE)}deg` }, { scaleX: Math.max(0.001, eIn(f)) }] };
  });
  const hitFlash = useAnimatedStyle(() => {
    const v = t.value;
    const at = six ? 0.32 : four ? 0.6 : 0.55;
    return { opacity: v > at ? 0.9 * (1 - seg(v, at, at + 0.25)) : 0, transform: [{ scale: 0.4 + seg(v, at, at + 0.25) * 1.6 }] };
  });
  // The screen closes along the ball's line, the 6 stamps in, then it splits open.
  const a = useAnimatedStyle(() => {
    const close = eOut(seg(t.value, 0.5, 0.95)) * (1 - eOut(seg(t.value, 1.4, 1.9)));
    return { opacity: six ? 1 : 0, transform: [{ translateX: -900 * (1 - close) }, { translateY: -500 * (1 - close) }, { rotate: '-29deg' }] };
  });
  const b = useAnimatedStyle(() => {
    const close = eOut(seg(t.value, 0.5, 0.95)) * (1 - eOut(seg(t.value, 1.4, 1.9)));
    return { opacity: six ? 1 : 0, transform: [{ translateX: 900 * (1 - close) }, { translateY: 500 * (1 - close) }, { rotate: '-29deg' }] };
  });

  // ---- FOUR: a burning ball races to the rope, the rope lights, a wave floods in ----
  const roll = useAnimatedStyle(() => {
    const k = eIn(seg(t.value, 0.05, 0.6));
    return { opacity: four && t.value < 0.62 ? 1 : 0, transform: [{ translateX: -60 + (ROPE_X + 60) * k - 22 }, { rotate: `${String(t.value * 1400)}deg` }] };
  });
  const fire = (lag: number) =>
    // A fixed five, always in the same order.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAnimatedStyle(() => {
      const k = eIn(seg(t.value - lag, 0.05, 0.6));
      return { opacity: four && t.value < 0.62 && k > 0 ? 0.85 - lag * 3 : 0, transform: [{ translateX: -60 + (ROPE_X + 60) * k - 18 }, { scale: 1 - lag * 4 }] };
    });
  const f1 = fire(0.03);
  const f2 = fire(0.06);
  const f3 = fire(0.09);
  const f4 = fire(0.12);
  const f5 = fire(0.15);
  const rope = useAnimatedStyle(() => {
    const g = seg(t.value, 0.6, 0.75) * (1 - seg(t.value, 0.9, 1.3) * 0.6);
    return { opacity: four ? 1 - seg(t.value, 1.4, 1.7) : 0, borderLeftColor: g > 0.05 ? '#FFC93C' : '#FFFFFF', shadowOpacity: g };
  });
  const wave = useAnimatedStyle(() => {
    const p = eOut(seg(t.value, 0.7, 1.05)) - eOut(seg(t.value, 1.45, 1.9));
    return { opacity: four ? 1 : 0, transform: [{ translateX: VW * 1.2 - p * VW * 1.25 }] };
  });

  // ---- WICKET: the stumps fall, the bails fly, a red veil ----
  const veil = useAnimatedStyle(() => ({ opacity: wicket ? 0.82 * seg(t.value, 0.9, 1.2) * (1 - seg(t.value, 1.6, 2.0)) : 0 }));
  const stump = (i: number) =>
    // A fixed three, always in the same order.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAnimatedStyle(() => {
      const k = eOut(seg(t.value, 0.35, 0.75));
      const tilt = [-30, 50, 26][i] ?? 0;
      return { opacity: wicket ? 1 - seg(t.value, 1.4, 1.7) : 0, transform: [{ translateY: 120 }, { rotate: `${String(tilt * k)}deg` }, { translateY: -120 }] };
    });
  const s0 = stump(0);
  const s1 = stump(1);
  const s2 = stump(2);
  const bail = useAnimatedStyle(() => {
    const k = seg(t.value, 0.35, 1.1);
    return { opacity: wicket ? 1 - seg(t.value, 1.0, 1.2) : 0, transform: [{ translateX: 300 * k }, { translateY: -420 * k + 700 * k * k }, { rotate: `${String(720 * k)}deg` }] };
  });

  const word = useAnimatedStyle(() => {
    const from = six ? 0.72 : four ? 0.75 : 0.55;
    const v = seg(t.value, from, from + 0.35);
    return { opacity: v * (1 - seg(t.value, 1.4, 1.7)), transform: [{ scale: v <= 0 ? 0.3 : back(v) }] };
  });
  const label = six ? '6  SIX' : four ? '4  FOUR' : 'OUT!';
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: VW, height: VH, overflow: 'hidden' }}>
      {/* SIX */}
      <Animated.View style={[{ position: 'absolute', left: HX, top: HY - 7, width: TRAIL_LEN, height: 14, borderRadius: 7, backgroundColor: '#FFC93C', transformOrigin: 'left center' }, trail]} />
      <Animated.View style={[{ position: 'absolute', left: 217 - 26, top: 718 - 280, width: 52, height: 280, alignItems: 'center' }, batS]}>
        <View style={{ width: 52, height: 205, borderRadius: 20, backgroundColor: '#F2D6A0', borderWidth: 4, borderColor: '#C49658' }} />
        <View style={{ width: 18, height: 78, borderRadius: 9, backgroundColor: '#1E1E22', marginTop: -3 }} />
      </Animated.View>
      <Animated.View style={[styles_ball, ballIn]} />
      <Animated.View style={[styles_ball, ballOut]} />
      <Animated.View style={[{ position: 'absolute', left: (six ? HX : four ? ROPE_X : VW / 2) - 160, top: (six ? HY : four ? GY : VH * 0.66) - 160, width: 320, height: 320, borderRadius: 160, backgroundColor: '#FFFFFF' }, hitFlash]} />
      <Animated.View style={[{ position: 'absolute', left: -400, top: -600, width: 2200, height: 960, backgroundColor: colour }, a]} />
      <Animated.View style={[{ position: 'absolute', left: -400, top: 360, width: 2200, height: 960, backgroundColor: colour, opacity: 0.85 }, b]} />
      {/* FOUR */}
      <Animated.View style={[{ position: 'absolute', left: ROPE_X - 60, top: -100, width: 500, height: VH + 200, borderRadius: 400, borderLeftWidth: 12, shadowColor: '#FFC93C', shadowRadius: 30, shadowOffset: { width: 0, height: 0 } }, rope]} />
      {[f5, f4, f3, f2, f1].map((st, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: 0, top: GY - 18, width: 36, height: 36, borderRadius: 18, backgroundColor: i < 2 ? '#FF6A00' : '#FFB000' }, st]} />
      ))}
      <Animated.View style={[{ position: 'absolute', left: 0, top: GY - 22, width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', borderWidth: 4, borderColor: '#D10F25' }, roll]} />
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: VW * 1.3, height: VH, backgroundColor: colour, borderTopLeftRadius: 360, borderBottomLeftRadius: 360 }, wave]} />
      {/* WICKET */}
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: VW, height: VH, backgroundColor: colour }, veil]} />
      {[s0, s1, s2].map((st, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: VW / 2 - 60 + i * 48, top: 210, width: 22, height: 240, borderRadius: 10, backgroundColor: '#F5E6C8' }, st]} />
      ))}
      <Animated.View style={[{ position: 'absolute', left: VW / 2 - 50, top: 200, width: 110, height: 18, borderRadius: 9, backgroundColor: '#FFF6E0' }, bail]} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: VW, height: VH, alignItems: 'center', justifyContent: 'center' }, word]}>
        <Text style={{ color: wicket ? '#FFFFFF' : '#FFC93C', fontWeight: '900', fontStyle: 'italic', fontSize: 200, textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 8 }, textShadowRadius: 16 }}>{label}</Text>
      </Animated.View>
    </View>
  );
}

const styles_ball = { position: 'absolute' as const, left: 0, top: 0, width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFFFFF', borderWidth: 5, borderColor: '#D10F25' };
