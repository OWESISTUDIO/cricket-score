import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';

const GOLD = '#FFC93C';
const LOOP = 6000;
const WORD = 'TOURNAMENTS'.split('');
const CONFETTI = Array.from({ length: 16 }, (_, i) => ({ x: ((i * 73) % 340) - 170, delay: (i * 0.137) % 1, size: 6 + ((i * 5) % 7), colour: [GOLD, '#E8253F', '#FFFFFF', '#4DE8C2'][i % 4] ?? GOLD, spin: i % 2 ? 1 : -1 }));

function seg(v: number, a: number, b: number) {
  'worklet';
  return Math.min(1, Math.max(0, (v - a) / (b - a)));
}
function back(v: number) {
  'worklet';
  const c = 1.9;
  return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2;
}

/**
 * Tournaments, coming soon — the same kind of moment as the intro and the replays, full screen:
 * the stadium dark with turning light, the trophy bursting up with a gold shockwave, confetti,
 * the word dropping in letter by letter and COMING SOON with a light sweep. The whole thing loops,
 * and only while this tab is open.
 */
export default function Tournaments() {
  const focused = useIsFocused();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!focused) {
      cancelAnimation(t);
      return undefined;
    }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: LOOP, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [focused, t]);

  // The scene fades out at the end of each loop and the entrance plays again.
  const scene = useAnimatedStyle(() => ({ opacity: 1 - seg(t.value, 0.93, 1) }));
  const rays = useAnimatedStyle(() => ({ transform: [{ rotate: `${String(t.value * 120)}deg` }], opacity: 0.4 + 0.6 * seg(t.value, 0, 0.12) }));
  const cup = useAnimatedStyle(() => {
    const k = seg(t.value, 0.02, 0.2);
    const idle = t.value > 0.2 ? Math.sin((t.value - 0.2) * Math.PI * 6) * 8 : 0;
    return { opacity: Math.min(1, k * 3), transform: [{ translateY: 160 * (1 - k) - idle }, { scale: k <= 0 ? 0.4 : 0.4 + 0.6 * back(k) }] };
  });
  const wave = useAnimatedStyle(() => {
    const k = seg(t.value, 0.18, 0.42);
    return { opacity: k > 0 && k < 1 ? 1 - k : 0, transform: [{ scale: 0.4 + k * 3.2 }] };
  });
  const flash = useAnimatedStyle(() => ({ opacity: t.value > 0.18 ? 0.7 * (1 - seg(t.value, 0.18, 0.3)) : 0 }));
  const glow = useAnimatedStyle(() => ({ opacity: seg(t.value, 0.18, 0.35) * (0.45 + 0.2 * Math.sin(t.value * Math.PI * 8)) }));
  const soon = useAnimatedStyle(() => {
    const k = seg(t.value, 0.48, 0.6);
    return { opacity: k, transform: [{ scale: k <= 0 ? 0.6 : back(k) }] };
  });
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -120 + seg(t.value, 0.62, 0.78) * 320 }, { rotate: '20deg' }] }));
  const line = useAnimatedStyle(() => ({ opacity: seg(t.value, 0.58, 0.72) }));

  return (
    <Screen nav="tournaments" scroll={false}>
      <LinearGradient colors={['#05070F', '#0D1430', '#1B0A14']} style={styles.bleed} />
      <Animated.View style={[styles.center, scene]}>
        <View style={styles.stage}>
          <Animated.View style={[styles.rays, rays]}>
            {[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5].map((d) => (
              <View key={d} style={[styles.ray, { transform: [{ rotate: `${String(d)}deg` }] }]} />
            ))}
          </Animated.View>
          <Animated.View style={[styles.glow, glow]} />
          <Animated.View style={[styles.wave, wave]} />
          <Animated.View style={cup}>
            <LinearGradient colors={['#FFE9A0', GOLD, '#B8860B']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.cup}>
              <Ionicons name="trophy" size={84} color="#5A3E00" />
            </LinearGradient>
          </Animated.View>
        </View>
        <View style={styles.word}>
          {WORD.map((ch, i) => (
            <Letter key={i} t={t} ch={ch} i={i} />
          ))}
        </View>
        <Animated.View style={[styles.rule, line]} />
        <Animated.View style={[styles.soon, soon]}>
          <Text style={{ color: '#3A2A00', fontWeight: '900', letterSpacing: 3 }}>COMING SOON</Text>
          <Animated.View style={[styles.sweep, sweep]} />
        </Animated.View>
        <Animated.Text style={[styles.sub, line]}>Leagues and cups with fixtures, a points table, top players and every match live.</Animated.Text>
      </Animated.View>
      {CONFETTI.map((p, i) => (
        <Confetti key={i} t={t} {...p} />
      ))}
      <Animated.View pointerEvents="none" style={[styles.flash, flash]} />
    </Screen>
  );
}

function Letter({ t, ch, i }: { t: SharedValue<number>; ch: string; i: number }) {
  const s = useAnimatedStyle(() => {
    const k = seg(t.value, 0.24 + i * 0.018, 0.34 + i * 0.018);
    return { opacity: Math.min(1, k * 3), transform: [{ translateY: -60 * (1 - k) }, { scale: k <= 0 ? 1.8 : 2 - back(k) }] };
  });
  return (
    <Animated.View style={s}>
      <Text style={styles.letter}>{ch}</Text>
    </Animated.View>
  );
}

function Confetti({ t, x, delay, size, colour, spin }: { t: SharedValue<number>; x: number; delay: number; size: number; colour: string; spin: number }) {
  const s = useAnimatedStyle(() => {
    const k = (t.value * 2 + delay) % 1;
    return { opacity: t.value < 0.2 ? 0 : 0.9 * (1 - seg(t.value, 0.9, 1)), transform: [{ translateX: x + Math.sin(k * Math.PI * 4) * 16 }, { translateY: -80 + k * 820 }, { rotate: `${String(spin * k * 720)}deg` }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.confetti, { width: size, height: size * 1.6, backgroundColor: colour }, s]} />;
}

const styles = StyleSheet.create({
  bleed: { position: 'absolute', top: -200, bottom: -200, left: -40, right: -40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 90 },
  stage: { width: 300, height: 290, alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', width: 760, height: 760, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 46, height: 760, backgroundColor: 'rgba(255,201,60,0.06)' },
  glow: { position: 'absolute', width: 230, height: 230, borderRadius: 115, backgroundColor: 'rgba(255,201,60,0.35)' },
  wave: { position: 'absolute', width: 160, height: 160, borderRadius: 80, borderWidth: 4, borderColor: GOLD },
  cup: { width: 156, height: 156, borderRadius: 78, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#FFF3C4' },
  word: { flexDirection: 'row', marginTop: 4 },
  letter: { color: '#FFFFFF', fontWeight: '900', fontSize: 32, letterSpacing: 1, textShadowColor: 'rgba(0,0,0,0.4)', textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 10 },
  rule: { width: 140, height: 3, borderRadius: 2, backgroundColor: GOLD, marginTop: 8 },
  soon: { marginTop: 16, backgroundColor: GOLD, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, overflow: 'hidden' },
  sweep: { position: 'absolute', top: -20, bottom: -20, width: 30, backgroundColor: 'rgba(255,255,255,0.6)' },
  sub: { color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginTop: 16, lineHeight: 21, maxWidth: 290, fontFamily: 'Poppins_500Medium' },
  confetti: { position: 'absolute', top: 0, left: '50%', borderRadius: 2 },
  flash: { position: 'absolute', top: -200, bottom: -200, left: -40, right: -40, backgroundColor: '#FFF3C4' },
});
