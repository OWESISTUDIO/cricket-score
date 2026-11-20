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
          {children}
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
    setPlaying({ kind, n: Date.now() });
    t.value = 0;
    t.value = withTiming(2.2, { duration: 2200, easing: Easing.linear });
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

/** The live's moment animations, shortened for the preview (drawn in the 1280×720 frame). */
function Moment({ kind, t, colour }: { kind: Kind; t: SharedValue<number>; colour: string }) {
  // Covering pieces: SIX closes two slanted halves; FOUR floods a wave; WICKET drops a red veil.
  const a = useAnimatedStyle(() => {
    const close = kind === 'four' ? 0 : eOut(seg(t.value, 0.3, 0.75)) * (1 - eOut(seg(t.value, 1.4, 1.9)));
    return { opacity: kind === 'six' ? 1 : 0, transform: [{ translateX: -900 * (1 - close) }, { translateY: -500 * (1 - close) }, { rotate: '-29deg' }] };
  });
  const b = useAnimatedStyle(() => {
    const close = eOut(seg(t.value, 0.3, 0.75)) * (1 - eOut(seg(t.value, 1.4, 1.9)));
    return { opacity: kind === 'six' ? 1 : 0, transform: [{ translateX: 900 * (1 - close) }, { translateY: 500 * (1 - close) }, { rotate: '-29deg' }] };
  });
  const wave = useAnimatedStyle(() => {
    const p = eOut(seg(t.value, 0.2, 0.8)) - eOut(seg(t.value, 1.4, 1.9));
    return { opacity: kind === 'four' ? 1 : 0, transform: [{ translateX: VW * 1.2 - p * VW * 1.25 }] };
  });
  const veil = useAnimatedStyle(() => ({ opacity: kind === 'wicket' ? 0.82 * seg(t.value, 0.9, 1.2) * (1 - seg(t.value, 1.6, 2.0)) : 0 }));
  const word = useAnimatedStyle(() => {
    const v = seg(t.value, 0.55, 0.95);
    return { opacity: v * (1 - seg(t.value, 1.4, 1.7)), transform: [{ scale: v <= 0 ? 0.3 : back(v) }] };
  });
  // Wicket: stumps fall and the bails fly.
  const stump = (i: number) =>
    // A fixed three, always in the same order.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAnimatedStyle(() => {
      const k = eOut(seg(t.value, 0.35, 0.75));
      const tilt = [-30, 50, 26][i] ?? 0;
      return { opacity: kind === 'wicket' ? 1 - seg(t.value, 1.4, 1.7) : 0, transform: [{ translateY: 120 }, { rotate: `${String(tilt * k)}deg` }, { translateY: -120 }] };
    });
  const s0 = stump(0);
  const s1 = stump(1);
  const s2 = stump(2);
  const bail = useAnimatedStyle(() => {
    const k = seg(t.value, 0.35, 1.1);
    return { opacity: kind === 'wicket' ? 1 - seg(t.value, 1.0, 1.2) : 0, transform: [{ translateX: 300 * k }, { translateY: -420 * k + 700 * k * k }, { rotate: `${String(720 * k)}deg` }] };
  });
  const label = kind === 'six' ? 'SIX' : kind === 'four' ? 'FOUR' : 'OUT!';
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: VW, height: VH, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', left: -400, top: -600, width: 2200, height: 960, backgroundColor: colour }, a]} />
      <Animated.View style={[{ position: 'absolute', left: -400, top: 360, width: 2200, height: 960, backgroundColor: colour, opacity: 0.85 }, b]} />
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: VW * 1.3, height: VH, backgroundColor: colour, borderTopLeftRadius: 360, borderBottomLeftRadius: 360 }, wave]} />
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: VW, height: VH, backgroundColor: colour }, veil]} />
      {[s0, s1, s2].map((st, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: VW / 2 - 60 + i * 48, top: 210, width: 22, height: 240, borderRadius: 10, backgroundColor: '#F5E6C8' }, st]} />
      ))}
      <Animated.View style={[{ position: 'absolute', left: VW / 2 - 50, top: 200, width: 110, height: 18, borderRadius: 9, backgroundColor: '#FFF6E0' }, bail]} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: VW, height: VH, alignItems: 'center', justifyContent: 'center' }, word]}>
        <Text style={{ color: kind === 'wicket' ? '#FFFFFF' : '#FFC93C', fontWeight: '900', fontStyle: 'italic', fontSize: 220, textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 8 }, textShadowRadius: 16 }}>{label}</Text>
      </Animated.View>
    </View>
  );
}
