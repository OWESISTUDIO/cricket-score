import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { playerOfTheMatch } from '@/engine/potm';
import type { MatchState } from '@/engine/types';
import { Text } from '@/ui/Text';
import { radius, space } from '@/ui/tokens';

const GOLD = '#E8B84A';

/** Shown once the match has a result, broadcast style: the pick, why, and the two runners-up. */
export function PotmCard({ state }: { state: MatchState }) {
  const [best, ...rest] = playerOfTheMatch(state);
  if (!best) return null;
  return (
    <LinearGradient colors={['#0B1530', '#16244A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.lg, marginBottom: space(4), overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(232,184,74,0.35)' }}>
      <View style={{ height: 3, backgroundColor: GOLD }} />
      <View style={{ padding: space(4), flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <MaterialCommunityIcons name="star-circle" size={40} color={GOLD} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: GOLD, fontWeight: '800', fontSize: 11, letterSpacing: 2 }}>PLAYER OF THE MATCH</Text>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 20 }}>{best.name}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.75)' }}>
            {best.reason} · {state.setup.teams[best.team].name}
          </Text>
          {rest.length > 0 ? (
            <View style={{ marginTop: space(2) }}>
              {rest.map((p) => (
                <Text key={p.player} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13 }}>
                  {p.name} — {p.reason}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </LinearGradient>
  );
}
