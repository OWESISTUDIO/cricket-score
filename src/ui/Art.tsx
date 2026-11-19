import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { useColors } from './tokens';

export type ArtIcon = keyof typeof MaterialCommunityIcons.glyphMap;

/** Old emoji props map onto vector art, so every empty state reads the same, sharp at any size. */
const FROM_EMOJI: Record<string, ArtIcon> = {
  '🔎': 'magnify',
  '🏏': 'cricket',
  '⏳': 'timer-sand',
  '📊': 'chart-bar',
  '🏆': 'trophy',
};
export const artFor = (emoji: string): ArtIcon => FROM_EMOJI[emoji] ?? 'cricket';

/**
 * A small vector illustration: soft gradient rings, a large icon in the brand colour, and two
 * floating accent dots. Drawn from vectors and gradients only, so it stays crisp on any screen.
 */
export function Spot({ icon, size = 132 }: { icon: ArtIcon; size?: number }) {
  const c = useColors();
  const ring = size;
  const inner = size * 0.68;
  return (
    <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient colors={[c.primarySoft, c.surface]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ position: 'absolute', width: ring, height: ring, borderRadius: ring / 2 }} />
      <View style={{ position: 'absolute', width: ring - 18, height: ring - 18, borderRadius: (ring - 18) / 2, borderWidth: 1.5, borderColor: c.glassEdge }} />
      <LinearGradient
        colors={[c.primaryTop, c.primaryBottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: inner,
          height: inner,
          borderRadius: inner / 2,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: c.primary,
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        <MaterialCommunityIcons name={icon} size={inner * 0.52} color="#FFFFFF" />
      </LinearGradient>
      <View style={{ position: 'absolute', top: size * 0.08, right: size * 0.1, width: size * 0.11, height: size * 0.11, borderRadius: size, backgroundColor: c.accent }} />
      <View style={{ position: 'absolute', bottom: size * 0.12, left: size * 0.06, width: size * 0.07, height: size * 0.07, borderRadius: size, backgroundColor: c.good }} />
    </View>
  );
}
