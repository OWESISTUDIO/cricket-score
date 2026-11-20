import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/Text';

const RED = '#C8102E';
const GOLD = '#FFC93C';
const native = Platform.OS !== 'web';

/** The OBS overlay page must stay transparent, so it never shows the intro. */
function wanted(): boolean {
  if (native) return true;
  try {
    return !window.location.pathname.includes('/overlay/');
  } catch {
    return true;
  }
}

/**
 * The opening a player sees after the splash: a ball is bowled in, the bat swings and sends it
 * away, the name comes up with a pulsing LIVE tag, and the whole thing fades into the app.
 * About two and a half seconds; the app loads underneath meanwhile, and a tap skips it.
 */
export function LaunchIntro() {
  const [show, setShow] = useState(wanted);
  const ball = useRef(new Animated.Value(0)).current; // 0 → 1 bowled in, 1 → 2 hit away
  const bat = useRef(new Animated.Value(0)).current; // the swing
  const flash = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const live = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!show) return;
    const t = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue, duration, easing, useNativeDriver: native });
    const pulse = Animated.loop(Animated.sequence([t(live, 1, 450, Easing.inOut(Easing.quad)), t(live, 0.35, 450, Easing.inOut(Easing.quad))]));
    const run = Animated.sequence([
      Animated.parallel([t(ball, 1, 650, Easing.in(Easing.quad)), Animated.sequence([Animated.delay(380), t(bat, 1, 270, Easing.in(Easing.cubic))])]),
      Animated.parallel([
        t(ball, 2, 520, Easing.out(Easing.quad)),
        Animated.sequence([t(flash, 1, 80), t(flash, 0, 300)]),
        t(bat, 1.15, 200),
        Animated.sequence([Animated.delay(120), t(words, 1, 520, Easing.out(Easing.back(1.6)))]),
      ]),
      Animated.delay(800),
      t(out, 0, 380, Easing.in(Easing.quad)),
    ]);
    pulse.start();
    run.start(() => {
      pulse.stop();
      setShow(false);
    });
    return () => {
      pulse.stop();
      run.stop();
    };
  }, [show, ball, bat, flash, words, live, out]);

  if (!show) return null;

  const ballX = ball.interpolate({ inputRange: [0, 1, 2], outputRange: [-170, 18, 260] });
  const ballY = ball.interpolate({ inputRange: [0, 1, 2], outputRange: [210, 40, -360] });
  const ballScale = ball.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 0.35] });
  const ballSpin = ball.interpolate({ inputRange: [0, 2], outputRange: ['0deg', '900deg'] });
  const swing = bat.interpolate({ inputRange: [0, 1, 1.15], outputRange: ['-75deg', '30deg', '42deg'] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: out }]} onTouchEnd={() => setShow(false)}>
      <View style={styles.glow} />
      <View style={styles.stage}>
        {/* The bat swings about its handle at the bottom. */}
        <Animated.View style={[styles.batPivot, { transform: [{ translateY: 70 }, { rotate: swing }, { translateY: -70 }] }]}>
          <View style={styles.blade}>
            <View style={styles.spine} />
          </View>
          <View style={styles.handle}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={styles.grip} />
            ))}
          </View>
        </Animated.View>
        <Animated.View style={[styles.ball, { transform: [{ translateX: ballX }, { translateY: ballY }, { scale: ballScale }, { rotate: ballSpin }] }]}>
          <View style={styles.seam} />
          <View style={styles.shine} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
      </View>

      <Animated.View style={{ alignItems: 'center', opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }}>
        <View style={styles.liveTag}>
          <Animated.View style={[styles.liveDot, { opacity: live }]} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>
        <Text style={styles.title}>CRICKET</Text>
        <Text style={styles.sub}>with Moosa</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: RED, alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  glow: { position: 'absolute', top: -260, left: -120, right: -120, height: 520, borderRadius: 400, backgroundColor: 'rgba(255,255,255,0.10)' },
  stage: { width: 260, height: 260, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  batPivot: { position: 'absolute', alignItems: 'center', left: 80, top: 20 },
  blade: { width: 42, height: 150, borderRadius: 18, backgroundColor: '#F2D6A0', borderWidth: 3, borderColor: '#C49658', alignItems: 'center', paddingVertical: 14 },
  spine: { width: 3, flex: 1, backgroundColor: '#D6B074', borderRadius: 2 },
  handle: { width: 16, height: 62, borderRadius: 8, backgroundColor: '#1E1E22', marginTop: -2, justifyContent: 'space-evenly', alignItems: 'center' },
  grip: { width: 16, height: 3, backgroundColor: '#4A4A50', transform: [{ rotate: '-18deg' }] },
  ball: { position: 'absolute', width: 54, height: 54, borderRadius: 27, backgroundColor: '#FFF', overflow: 'hidden', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  seam: { height: 9, marginHorizontal: -4, borderTopWidth: 2, borderBottomWidth: 2, borderStyle: 'dashed', borderColor: '#D10F25', transform: [{ rotate: '-30deg' }] },
  shine: { position: 'absolute', top: 9, left: 11, width: 13, height: 9, borderRadius: 6, backgroundColor: 'rgba(209,15,37,0.25)' },
  flash: { position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.55)', left: 110, top: 30 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5, marginBottom: 10 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E5383B' },
  liveText: { color: '#D10F25', fontWeight: '900', fontSize: 15, letterSpacing: 1 },
  title: { color: '#FFF', fontWeight: '900', fontSize: 46, letterSpacing: 2 },
  sub: { color: GOLD, fontWeight: '700', fontSize: 24, marginTop: -6 },
});
