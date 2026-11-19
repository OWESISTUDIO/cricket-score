import { useAudioPlayer } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Vibration, View } from 'react-native';
import { readableOn } from '@/design/themes';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

type Side = 0 | 1;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

/**
 * The toss, done with a real-looking coin: one face per team. Tap, it flies up spinning, falls,
 * bounces and settles on the winner's face with a clink; then the winner picks bat or bowl.
 */
export function TossCoin({
  open,
  names,
  colours,
  onClose,
  onDone,
}: {
  open: boolean;
  names: [string, string];
  colours: [string, string];
  onClose: () => void;
  onDone: (winner: Side, chose: 'bat' | 'bowl') => void;
}) {
  const c = useColors();
  const spin = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const [winner, setWinner] = useState<Side | null>(null);
  const [flying, setFlying] = useState(false);
  const flipSound = useAudioPlayer(require('../../assets/sounds/coin-flip.wav'));
  const landSound = useAudioPlayer(require('../../assets/sounds/coin-land.wav'));

  const play = (p: typeof flipSound) => {
    try {
      void p.seekTo(0);
      p.play();
    } catch {
      // Sound is a nicety; the toss works without it.
    }
  };

  const toss = () => {
    if (flying) return;
    const w: Side = Math.random() < 0.5 ? 0 : 1;
    // An even number of half turns shows face 0 at the end, an odd number face 1.
    const halfTurns = 12 + w;
    setWinner(null);
    setFlying(true);
    spin.setValue(0);
    lift.setValue(0);
    play(flipSound);
    Animated.parallel([
      Animated.timing(spin, { toValue: halfTurns, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(lift, { toValue: 1, duration: 620, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0, duration: 560, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0.12, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0, duration: 160, easing: Easing.bounce, useNativeDriver: true }),
      ]),
    ]).start(() => {
      play(landSound);
      if (Platform.OS === 'android') Vibration.vibrate(30);
      setWinner(w);
      setFlying(false);
    });
  };

  const rotateX = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -190] });
  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] });

  const face = (side: Side, back: boolean) => (
    <Animated.View
      style={[
        styles.face,
        { backfaceVisibility: 'hidden', transform: [{ perspective: 800 }, { rotateX }, ...(back ? [{ rotateX: '180deg' }] : [])] },
      ]}
    >
      <LinearGradient colors={['#F9DE7C', '#E2B33B', '#B9861A']} style={[StyleSheet.absoluteFill, { borderRadius: 75 }]} />
      <View style={[styles.inner, { backgroundColor: colours[side] }]}>
        <Text style={{ color: readableOn(colours[side]), fontWeight: '800', fontSize: 38 }}>{initials(names[side])}</Text>
      </View>
    </Animated.View>
  );

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
        <View style={{ width: '100%', maxWidth: 420, backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), alignItems: 'center' }}>
          <Text style={{ fontWeight: '800', fontSize: 22 }}>Toss</Text>
          <Text style={{ color: c.muted, marginTop: 4, textAlign: 'center' }}>
            {names[0]} ka nishan ek taraf, {names[1]} ka doosri taraf
          </Text>
          <View style={{ height: 280, justifyContent: 'flex-end', alignItems: 'center', marginTop: space(2) }}>
            <Animated.View style={{ width: 150, height: 150, transform: [{ translateY }, { scale }] }}>
              {face(0, false)}
              {face(1, true)}
            </Animated.View>
            <View style={{ width: 110, height: 12, borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.12)', marginTop: 10 }} />
          </View>
          {winner === null ? (
            <Pressable
              disabled={flying}
              onPress={toss}
              style={({ pressed }) => ({ marginTop: space(5), alignSelf: 'stretch', borderRadius: radius.pill, overflow: 'hidden', opacity: flying ? 0.6 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
            >
              <LinearGradient colors={[c.primaryTop, c.primaryBottom]} style={{ paddingVertical: 15, alignItems: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>{flying ? 'Hawa mein…' : '🪙 Sikka uchhalein'}</Text>
              </LinearGradient>
            </Pressable>
          ) : (
            <View style={{ alignSelf: 'stretch', marginTop: space(5), alignItems: 'center' }}>
              <Text style={{ fontWeight: '800', fontSize: 20, textAlign: 'center' }}>{names[winner]} ne toss jeeta! 🎉</Text>
              <Text style={{ color: c.muted, marginTop: 4 }}>Kya chuna?</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: space(3), alignSelf: 'stretch' }}>
                {(['bat', 'bowl'] as const).map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => onDone(winner, k)}
                    style={({ pressed }) => ({ flex: 1, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: c.primarySoft, alignItems: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}
                  >
                    <Text style={{ color: c.primary, fontWeight: '700', fontSize: 16 }}>{k === 'bat' ? '🏏 Batting' : '⚾ Bowling'}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          <Pressable onPress={onClose} style={{ marginTop: space(4), padding: 6 }}>
            <Text style={{ color: c.muted, fontWeight: '600' }}>Band karein</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  face: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  inner: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.85)' },
});
