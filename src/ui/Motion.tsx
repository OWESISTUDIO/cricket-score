import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Small motion pieces for screens. All run on the UI thread, at the screen's refresh rate. */

/** A block that rises into place when the screen opens; `i` staggers blocks one after another. */
export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  // Only the first time a screen shows in this session: coming back to it (a tab, Back) must
  // not make the cards move again.
  const key = `${usePathname()}#${String(i)}`;
  // On the web Reanimated's entering leaves blocks absolutely placed (siblings without it then
  // overlap), so the web shows blocks in place.
  const [first] = useState(() => Platform.OS !== 'web' && !seenRise.has(key));
  useEffect(() => {
    seenRise.add(key);
  }, [key]);
  return (
    <Animated.View {...(first ? { entering: FadeInDown.delay(i * 45).duration(280).withInitialValues({ opacity: 0, transform: [{ translateY: 10 }] }) } : {})} style={style}>
      {children}
    </Animated.View>
  );
}
const seenRise = new Set<string>();
const counted = new Map<number, number>();

/** A pressable that gives a little under the finger and springs back. */
export function Squish({ children, style, box, scaleTo = 0.95, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; box?: StyleProp<ViewStyle>; scaleTo?: number; children: ReactNode }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      {...rest}
      style={box}
      onPressIn={(e) => {
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value: assigning .value in a press handler is the documented way to drive the animation.
        s.value = withSpring(scaleTo, { damping: 15, stiffness: 400 });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value: assigning .value in a press handler is the documented way to drive the animation.
        s.value = withSpring(1, { damping: 12, stiffness: 300 });
        rest.onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, a]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A light sweep that crosses its parent every few seconds (the parent needs overflow hidden). */
export function Shine({ width = 60, every = 3200 }: { width?: number; every?: number }) {
  const x = useSharedValue(-1);
  useEffect(() => {
    x.value = withRepeat(withSequence(withDelay(every, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) })), withTiming(-1, { duration: 0 })), -1);
  }, [x, every]);
  const a = useAnimatedStyle(() => ({ left: `${String(x.value * 70 + 40)}%`, transform: [{ rotate: '20deg' }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.shine, { width, marginLeft: -width / 2 }, a]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** A dot that breathes (for LIVE). */
export function Pulse({ size = 8, colour = '#FFF' }: { size?: number; colour?: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }), -1);
  }, [v]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - v.value, transform: [{ scale: 1 + v.value * 1.6 }] }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: colour }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: colour }} />
    </View>
  );
}

/** A number that counts up from zero when it first shows. */
export function useCountUp(target: number, delay = 300): number {
  // Counts from where it last stood, so coming back to a screen does not count again from zero.
  const from = counted.get(delay) ?? 0;
  const v = useSharedValue(from);
  const [shown, setShown] = useState(from);
  useEffect(() => {
    counted.set(delay, target);
    v.value = withDelay(from === target ? 0 : delay, withTiming(target, { duration: from === target ? 0 : 1100, easing: Easing.out(Easing.cubic) }));
  }, [v, target, delay, from]);
  useAnimatedReaction(
    () => Math.round(v.value),
    (now, before) => {
      if (now !== before) scheduleOnRN(setShown, now);
    },
  );
  return shown;
}

const styles = StyleSheet.create({
  shine: { position: 'absolute', top: '-40%', height: '180%' },
});
