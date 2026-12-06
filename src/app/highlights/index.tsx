import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { stateOf, useMatches } from '@/store/matches';
import { resultLine } from '@/ui/MatchCards';
import { Empty, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/** Highlights: first choose the match (only ones with at least one innings done). */
export default function HighlightsMatches() {
  const c = useColors();
  const matches = useMatches()
    .filter((m) => {
      const st = stateOf(m);
      return !!st.result || st.innings.length > 1 || (st.innings[0]?.closed ?? false);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Highlights' }} />
      <Text style={{ color: c.muted, marginBottom: space(4) }}>Choose a match</Text>
      {matches.length === 0 ? (
        <Empty emoji="🎬" title="No highlights yet" text="Highlights show here once a match has at least one innings done." />
      ) : (
        <View style={{ gap: space(2) }}>
          {matches.map((m) => {
            const st = stateOf(m);
            const first = st.innings[0];
            const line = st.result ? resultLine(m, st) : first ? `${m.setup.teams[first.batting].short} ${String(first.runs)}/${String(first.wickets)} · innings break` : '';
            return (
              <Pressable accessibilityRole="button" accessibilityLabel={`${m.setup.teams[0].name} vs ${m.setup.teams[1].name}`}
                key={m.setup.id}
                onPress={() => router.push({ pathname: '/highlights/[id]' as never, params: { id: m.setup.id } })}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space(4), borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.surface2 : c.surface })}
              >
                <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: m.teamColours[0] }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
                    {m.setup.teams[0].name} <Text style={{ color: c.muted, fontWeight: '600' }}>vs</Text> {m.setup.teams[1].name}
                  </Text>
                  <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                    {new Date(m.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {line}
                  </Text>
                </View>
                <Ionicons name="film-outline" size={20} color={c.primary} />
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
