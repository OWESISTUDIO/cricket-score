import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppHeader } from '@/ui/AppHeader';
import { stateOf, useMatches } from '@/store/matches';
import { resultLine } from '@/ui/MatchCards';
import { Empty, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the match list, like Home and My Teams. */
const STADIUM = require('../../../assets/images/stadium-blue.jpg') as number;

/** Highlights: first choose the match (only ones with at least one innings done). */
export default function HighlightsMatches() {
  const c = useColors();
  const dark = useIsDark();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const matches = useMatches()
    .filter((m) => {
      const st = stateOf(m);
      return !!st.result || st.innings.length > 1 || (st.innings[0]?.closed ?? false);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Highlights</Text>
      </View>
      {/* Crisp stadium behind the match list, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(3) }}>
      <Text style={{ color: c.muted }}>Choose a match</Text>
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
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space(4), borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.surface2 : c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 })}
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
        </View>
      </View>
    </Screen>
  );
}
