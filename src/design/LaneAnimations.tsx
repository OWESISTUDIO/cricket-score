import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Text } from '@/ui/Text';
import { CONDENSED } from './type';

/**
 * The lane above the scoreboard where the broadcast characters cross: the decorated
 * truck that carries a batsman's milestone (50 / 100 / 150…), and the duck that walks
 * for a batsman out for nought. Both are drawn from plain views — truck-art colours and
 * shapes, no image assets — so the app bar, the captured stream overlay and the design
 * previews all show the same characters the native painter mirrors.
 */

const cond = { fontFamily: CONDENSED } as const;

/** One row of truck-art diamonds. */
function DiamondRow({ colors, size = 9 }: { colors: string[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3, justifyContent: 'center' }}>
      {colors.map((c, i) => (
        <View key={i} style={{ width: size, height: size, backgroundColor: c, transform: [{ rotate: '45deg' }] }} />
      ))}
    </View>
  );
}

/**
 * A Pakistani truck in profile, driving right: the batsman's name rides on a board
 * over the cargo, the milestone number stands big on the cargo's side, a bright cab
 * leads, and two big wheels carry it. Every part is painted solid — no see-through
 * or ghost panels anywhere — so the truck sits on the scoreboard as one body.
 * ~168 units wide; the wheels are its lowest point.
 */
export function TruckMark({ runs, name, scale = 1 }: { runs: number; name: string; scale?: number }) {
  const w = 168 * scale;
  const wheel = 26 * scale;
  return (
    <View style={{ width: w }}>
      {/* The name board on the cargo roof: navy, gold-framed, the name on the truck. */}
      <View style={{ width: 108 * scale, height: 17 * scale, backgroundColor: '#0B142E', borderWidth: 1.5, borderColor: '#FFC93C', borderRadius: 3 * scale, justifyContent: 'center', paddingHorizontal: 6 * scale, marginBottom: 2 * scale }}>
        <Text style={{ ...cond, color: '#FFFFFF', fontWeight: '800', fontSize: 10 * scale, letterSpacing: 0.6 * scale, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
          {name}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        {/* Cargo box: green body, gold roof rail, diamond rows, the number big on the side. */}
        <View style={{ width: 108 * scale, height: 62 * scale, backgroundColor: '#0E7A4F', borderRadius: 4 * scale, borderWidth: 2, borderColor: '#FFC93C', overflow: 'hidden' }}>
          <View style={{ height: 9 * scale, backgroundColor: '#D7263D', justifyContent: 'center' }}>
            <DiamondRow colors={['#FFC93C', '#FFFFFF', '#38B6FF', '#FFC93C', '#FFFFFF', '#38B6FF', '#FFC93C']} size={4.5 * scale} />
          </View>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ ...cond, color: '#FFFFFF', fontWeight: '900', fontSize: 34 * scale, lineHeight: 36 * scale, letterSpacing: 1, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3 }}>
              {runs}
            </Text>
          </View>
          <View style={{ height: 9 * scale, backgroundColor: '#FFC93C', justifyContent: 'center' }}>
            <DiamondRow colors={['#D7263D', '#0E7A4F', '#FFFFFF', '#D7263D', '#0E7A4F', '#FFFFFF', '#D7263D']} size={4.5 * scale} />
          </View>
        </View>
        {/* Cab: red, with a pale windshield and a gold grille. */}
        <View style={{ width: 44 * scale, marginLeft: 2 * scale }}>
          <View style={{ height: 26 * scale, backgroundColor: '#D7263D', borderTopRightRadius: 8 * scale, borderTopLeftRadius: 3 * scale, overflow: 'hidden', flexDirection: 'row' }}>
            <View style={{ flex: 1 }} />
            <View style={{ width: 17 * scale, height: 16 * scale, margin: 4 * scale, backgroundColor: '#BFE8F5', borderRadius: 2 * scale }} />
          </View>
          <View style={{ height: 20 * scale, backgroundColor: '#B01B30', borderBottomRightRadius: 3 * scale, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 * scale, gap: 3 * scale }}>
            <View style={{ width: 9 * scale, height: 9 * scale, borderRadius: 5 * scale, backgroundColor: '#FFC93C' }} />
            <View style={{ flex: 1, height: 3 * scale, backgroundColor: '#E8D8D8', borderRadius: 2 }} />
          </View>
        </View>
      </View>
      {/* Chassis + wheels. */}
      <View style={{ width: w * 0.94, height: 5 * scale, backgroundColor: '#263238', borderRadius: 2, marginTop: 1, alignSelf: 'center' }} />
      <View style={{ width: w * 0.9, flexDirection: 'row', justifyContent: 'space-between', marginTop: -3 * scale, paddingHorizontal: 8 * scale, alignSelf: 'center' }}>
        {[0, 1].map((i) => (
          <View key={i} style={{ width: wheel, height: wheel, borderRadius: wheel / 2, backgroundColor: '#14181F', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#455A64' }}>
            <View style={{ width: wheel * 0.42, height: wheel * 0.42, borderRadius: wheel * 0.21, backgroundColor: '#FFC93C' }} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** A cartoon duck in profile: yellow body and head, orange beak and feet, one dark eye. ~86×64 units. */
export function DuckMark({ scale = 1 }: { scale?: number }) {
  const s = scale;
  return (
    <View style={{ width: 88 * s, height: 66 * s }}>
      {/* Tail feathers. */}
      <View style={{ position: 'absolute', left: 0, top: 16 * s, width: 20 * s, height: 13 * s, backgroundColor: '#F2B705', borderRadius: 6 * s, transform: [{ rotate: '-24deg' }] }} />
      {/* Body. */}
      <View style={{ position: 'absolute', left: 10 * s, top: 14 * s, width: 56 * s, height: 38 * s, backgroundColor: '#FFD21F', borderRadius: 20 * s }} />
      {/* Wing. */}
      <View style={{ position: 'absolute', left: 22 * s, top: 24 * s, width: 30 * s, height: 19 * s, backgroundColor: '#F2B705', borderRadius: 10 * s, transform: [{ rotate: '-8deg' }] }} />
      {/* Head. */}
      <View style={{ position: 'absolute', right: 4 * s, top: 0, width: 32 * s, height: 32 * s, backgroundColor: '#FFD21F', borderRadius: 16 * s }} />
      {/* Beak. */}
      <View style={{ position: 'absolute', right: -6 * s, top: 13 * s, width: 17 * s, height: 10 * s, backgroundColor: '#F97B00', borderRadius: 5 * s }} />
      {/* Eye. */}
      <View style={{ position: 'absolute', right: 12 * s, top: 10 * s, width: 5.5 * s, height: 5.5 * s, backgroundColor: '#14181F', borderRadius: 3 * s }} />
      {/* Feet. */}
      <View style={{ position: 'absolute', left: 26 * s, bottom: 2 * s, width: 15 * s, height: 6 * s, backgroundColor: '#F97B00', borderRadius: 3 * s }} />
      <View style={{ position: 'absolute', left: 46 * s, bottom: 2 * s, width: 15 * s, height: 6 * s, backgroundColor: '#F97B00', borderRadius: 3 * s }} />
    </View>
  );
}

/** The duck with its name plate: the dismissed batsman and his 0. */
export function DuckWithName({ name, scale = 1 }: { name: string; scale?: number }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <DuckMark scale={scale} />
      <View style={{ marginTop: 2, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(16,27,58,0.15)', paddingHorizontal: 10, paddingVertical: 2.5, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}>
        <Text style={{ ...cond, color: '#101B3A', fontWeight: '800', fontSize: 11.5, letterSpacing: 1.2 }} numberOfLines={1}>
          {name} · 0
        </Text>
      </View>
    </View>
  );
}

/** The truck's whole journey, and the stretch of it spent parked on the board. */
export const TRUCK_MS = 5200;
const TRUCK_IN_END = 0.34;
const TRUCK_OUT_START = 0.56;
const TRUCK_W = 168;

const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);
const easeInCubic = (u: number) => u * u * u;

/**
 * Where the truck is at progress [t] across a bar [width] wide: its left edge and
 * its rolling bob. It rolls in from the left decelerating, parks centred on the
 * board for the middle stretch (settled — no bob; on the stream this is where the
 * horn sounds), then accelerates off the right. The native LanePainter follows the
 * same curve, so the app bar and the stream picture tell the same story.
 */
export function truckPose(t: number, width: number): { x: number; bob: number } {
  const startX = -TRUCK_W - 14;
  const span = width + TRUCK_W + 28;
  const pc = (width / 2 - TRUCK_W / 2 - startX) / span;
  let p: number;
  let bob = 0;
  if (t < TRUCK_IN_END) {
    const u = t / TRUCK_IN_END;
    p = pc * easeOutCubic(u);
    bob = Math.sin(u * Math.PI) * Math.sin(u * 4 * Math.PI) * 2.2;
  } else if (t < TRUCK_OUT_START) {
    p = pc;
  } else {
    const v = (t - TRUCK_OUT_START) / (1 - TRUCK_OUT_START);
    p = pc + (1 - pc) * easeInCubic(v);
    bob = Math.sin(v * Math.PI) * Math.sin(v * 5 * Math.PI) * 2.2;
  }
  return { x: startX + p * span, bob };
}

const TRUCK_KEYS = Array.from({ length: 29 }, (_, i) => i / 28);

/**
 * The truck driving along the scoreboard's top edge: its wheels rest on the bar's
 * top (the lane view sits flush on it, no gap), it parks mid-board for a second or
 * so, then drives off. `run` is a nonce — a new value starts a new journey. Calls
 * `onDone` at the end.
 */
export function TruckCrossing({ width, runs, name, run, onDone }: { width: number; runs: number; name: string; run: number; onDone?: () => void }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!run || width === 0) return;
    anim.setValue(0);
    const a = Animated.timing(anim, { toValue: 1, duration: TRUCK_MS, easing: Easing.linear, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) onDone?.();
    });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, width]);
  if (!run || width === 0) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: 0,
        zIndex: 6,
        transform: [
          { translateX: anim.interpolate({ inputRange: TRUCK_KEYS, outputRange: TRUCK_KEYS.map((t) => truckPose(t, width).x) }) },
          { translateY: anim.interpolate({ inputRange: TRUCK_KEYS, outputRange: TRUCK_KEYS.map((t) => -truckPose(t, width).bob) }) },
        ],
      }}
    >
      <TruckMark runs={runs} name={name} />
    </Animated.View>
  );
}

/** The duck waddling across the same lane: side to side as it goes, about three seconds. */
export function DuckCrossing({ width, name, run, onDone }: { width: number; name: string; run: number; onDone?: () => void }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!run || width === 0) return;
    anim.setValue(0);
    const a = Animated.timing(anim, { toValue: 1, duration: 3000, easing: Easing.linear, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) onDone?.();
    });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, width]);
  if (!run || width === 0) return null;
  const steps = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: 6,
        zIndex: 6,
        transform: [
          { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-110, width + 10] }) },
          { rotate: anim.interpolate({ inputRange: steps, outputRange: steps.map((_, i) => `${i % 2 === 0 ? -5 : 5}deg`) }) },
          { translateY: anim.interpolate({ inputRange: steps, outputRange: steps.map((_, i) => (i % 2 === 0 ? 0 : -3)) }) },
        ],
      }}
    >
      <DuckWithName name={name} />
    </Animated.View>
  );
}
