import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { CONDENSED, TABULAR } from '@/design/type';
import { playerOfTheMatch } from '@/engine/potm';
import { oversText } from '@/engine/replay';
import type { MatchState } from '@/engine/types';
import { Text } from '@/ui/Text';
import { radius, space } from '@/ui/tokens';

const GOLD = '#E8B84A';

/**
 * The end of a match, broadcast style: a deep navy panel with a gold rule, both teams with their
 * colour, score and overs (the winner lit up), the result line, and the player of the match.
 */
export function ResultCard({ state, colours }: { state: MatchState; colours: [string, string] }) {
  const r = state.result;
  if (!r) return null;
  const bpo = state.setup.rules.ballsPerOver;
  const winner = r.kind === 'won' ? r.winner : null;
  const line =
    r.kind === 'tie'
      ? 'MATCH TIE'
      : r.kind === 'abandoned'
        ? 'MATCH ROKA GAYA'
        : `${state.setup.teams[r.winner].name.toUpperCase()} WON BY ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'RUN' : 'RUNS') : r.margin === 1 ? 'WICKET' : 'WICKETS'}`;
  const best = playerOfTheMatch(state, 1)[0];

  return (
    <LinearGradient colors={['#0B1530', '#16244A', '#0B1530']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(232,184,74,0.35)' }}>
      <View style={{ height: 4, backgroundColor: GOLD }} />
      <View style={{ padding: space(5), gap: space(4) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MaterialCommunityIcons name="trophy" size={22} color={GOLD} />
          <Text style={{ fontFamily: CONDENSED, color: GOLD, fontWeight: '900', fontSize: 14, letterSpacing: 3 }}>RESULT</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(232,184,74,0.35)' }} />
        </View>

        {state.innings.map((inn, i) => {
          const t = inn.batting;
          const won = winner === t;
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: won ? 'rgba(232,184,74,0.14)' : 'rgba(255,255,255,0.05)', borderWidth: won ? 1 : 0, borderColor: 'rgba(232,184,74,0.5)' }}>
              <View style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: colours[t] }} />
              <Text style={{ fontFamily: CONDENSED, color: '#FFFFFF', fontWeight: '900', fontSize: 18, letterSpacing: 1, flex: 1 }} numberOfLines={1}>
                {state.setup.teams[t].name.toUpperCase()}
              </Text>
              {won ? <MaterialCommunityIcons name="crown" size={18} color={GOLD} /> : null}
              <Text style={{ fontFamily: CONDENSED, ...TABULAR, color: '#FFFFFF', fontWeight: '900', fontSize: 24 }}>
                {inn.runs}/{inn.wickets}
              </Text>
              <Text style={{ fontFamily: CONDENSED, ...TABULAR, color: 'rgba(255,255,255,0.65)', fontSize: 13, width: 54, textAlign: 'right' }}>({oversText(inn.legalBalls, bpo)})</Text>
            </View>
          );
        })}

        <Text style={{ fontFamily: CONDENSED, color: '#FFFFFF', fontWeight: '900', fontSize: 22, letterSpacing: 1.5, textAlign: 'center' }}>{line}</Text>

        {best ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: space(3), borderTopWidth: 1, borderTopColor: 'rgba(232,184,74,0.3)' }}>
            <MaterialCommunityIcons name="star-circle" size={30} color={GOLD} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: GOLD, fontWeight: '800', fontSize: 11, letterSpacing: 2 }}>PLAYER OF THE MATCH</Text>
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 17 }}>{best.name}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>{best.reason}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </LinearGradient>
  );
}
