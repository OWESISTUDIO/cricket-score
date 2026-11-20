import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

const GOLD = '#FFC93C';
const SPARKS = [
  [-120, -60, 0],
  [130, -90, 0.3],
  [-90, 80, 0.55],
  [110, 70, 0.8],
  [0, -140, 0.15],
  [-150, 10, 0.65],
  [155, -5, 0.45],
] as const;

/**
 * Tournaments are coming: a gold trophy under turning light, gently lifting, with sparkles. The
 * loop runs only while this tab is open and stops the moment it is left.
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
    t.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [focused, t]);

  const rays = useAnimatedStyle(() => ({ transform: [{ rotate: `${String(t.value * 360)}deg` }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: -10 * Math.sin(t.value * Math.PI * 4) }, { rotate: `${String(3 * Math.sin(t.value * Math.PI * 2))}deg` }] }));
  const glow = useAnimatedStyle(() => ({ opacity: 0.35 + 0.25 * Math.sin(t.value * Math.PI * 4), transform: [{ scale: 1 + 0.06 * Math.sin(t.value * Math.PI * 4) }] }));

  return (
    <Screen nav="tournaments" scroll={false}>
      <LinearGradient colors={['#14224A', '#0B1226']} style={styles.card}>
        <View style={styles.stage}>
          <Animated.View style={[styles.rays, rays]}>
            {[0, 30, 60, 90, 120, 150].map((d) => (
              <View key={d} style={[styles.ray, { transform: [{ rotate: `${String(d)}deg` }] }]} />
            ))}
          </Animated.View>
          <Animated.View style={[styles.glow, glow]} />
          {SPARKS.map(([x, y, d], i) => (
            <Spark key={i} t={t} x={x} y={y} delay={d} />
          ))}
          <Animated.View style={lift}>
            <LinearGradient colors={['#FFE9A0', GOLD, '#B8860B']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.cup}>
              <Ionicons name="trophy" size={78} color="#5A3E00" />
            </LinearGradient>
          </Animated.View>
        </View>
        <Text style={styles.title}>Tournaments</Text>
        <View style={styles.soon}>
          <Text style={{ color: '#3A2A00', fontWeight: '900', letterSpacing: 2 }}>COMING SOON</Text>
        </View>
        <Text style={styles.sub}>Leagues and cups with fixtures, a points table, top players and every match live — on the way.</Text>
      </LinearGradient>
    </Screen>
  );
}

function Spark({ t, x, y, delay }: { t: SharedValue<number>; x: number; y: number; delay: number }) {
  const s = useAnimatedStyle(() => {
    const k = (t.value * 3 + delay) % 1;
    const on = Math.sin(k * Math.PI);
    return { opacity: on, transform: [{ translateX: x }, { translateY: y - k * 14 }, { scale: 0.4 + on * 0.8 }, { rotate: '45deg' }] };
  });
  return <Animated.View style={[styles.spark, s]} />;
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', padding: space(6), overflow: 'hidden' },
  stage: { width: 300, height: 300, alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', width: 520, height: 520, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 40, height: 520, backgroundColor: 'rgba(255,201,60,0.07)' },
  glow: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,201,60,0.35)' },
  cup: { width: 150, height: 150, borderRadius: 75, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#FFF3C4' },
  spark: { position: 'absolute', width: 12, height: 12, borderRadius: 2, backgroundColor: GOLD },
  title: { color: '#FFFFFF', fontWeight: '900', fontSize: 30, marginTop: space(2) },
  soon: { marginTop: space(3), backgroundColor: GOLD, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999 },
  sub: { color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginTop: space(4), lineHeight: 21, maxWidth: 300 },
});
