import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';
import { playerOfTheMatch } from '@/engine/potm';
import type { MatchState } from '@/engine/types';
import { Text } from '@/ui/Text';
import { radius, space } from '@/ui/tokens';
import { MatchSummaryPanel } from './SummaryPanel';

const GOLD = '#E8B84A';

/**
 * The end of a match: the TV match-summary panel (both innings in their teams' colours,
 * top batters and bowlers, the result in the silver footer), with the player of the
 * match kept underneath it.
 */
export function ResultCard({ state, colours }: { state: MatchState; colours: [string, string] }) {
  if (!state.result) return null;
  const best = playerOfTheMatch(state, 1)[0];

  return (
    <View>
      <MatchSummaryPanel state={state} colours={colours} style={{ marginTop: 0 }} />
      {best ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            marginTop: space(3),
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: '#E0E7F0',
            borderRadius: radius.md,
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}
        >
          <MaterialCommunityIcons name="star-circle" size={30} color={GOLD} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#8A6D1F', fontWeight: '800', fontSize: 11, letterSpacing: 2 }}>PLAYER OF THE MATCH</Text>
            <Text style={{ fontWeight: '800', fontSize: 17 }}>{best.name}</Text>
            <Text style={{ color: '#66758B', fontSize: 13 }}>{best.reason}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
