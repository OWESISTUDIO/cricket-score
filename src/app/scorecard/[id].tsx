import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { AppHeader } from '@/ui/AppHeader';
import { summaryText, tossText } from '@/engine/summary';
import { liveUrl } from '@/live/links';
import { MatchCentre, type CentreTab } from '@/scoring/MatchCentre';
import { ShareImageButton } from '@/scoring/ShareImage';
import { stateOf, useMatch } from '@/store/matches';
import { Button, Card, Empty, Screen, Segmented } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the scorecard, like Home and My Teams. */
const STADIUM = require('../../../assets/images/stadium-blue.jpg') as number;

/** Full scorecard from the phone's own record — works without internet. */
export default function Scorecard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const dark = useIsDark();
  const match = useMatch(id);
  const state = useMemo(() => (match ? stateOf(match) : null), [match]);
  const [tab, setTab] = useState<CentreTab>('scorecard');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!match || !state) {
    return (
      <Screen nav="matches">
        <Stack.Screen options={{ headerShown: false }} />
        <AppHeader />
        <Empty emoji="🔎" title="Match not found" text="It may have been deleted." />
      </Screen>
    );
  }
  const r = state.result;
  const result = r
    ? r.kind === 'won'
      ? `${state.setup.teams[r.winner].name} won by ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'}`
      : r.kind === 'tie'
        ? 'Match tie'
        : 'No result'
    : 'Match in progress';

  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Scorecard</Text>
      </View>
      {/* Crisp stadium behind the scorecard, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(4) }}>
          <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: 4 }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>{state.setup.title}</Text>
            <Text style={{ color: r ? c.primary : c.muted, fontWeight: '700' }}>{result}</Text>
            {tossText(state.setup) ? <Text style={{ color: c.muted, fontSize: 13 }}>{tossText(state.setup)}</Text> : null}
          </Card>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'scorecard', label: 'Scorecard' },
              { value: 'commentary', label: 'Commentary' },
            ]}
          />
          <MatchCentre tab={tab} state={state} events={match.events} colours={match.teamColours} />
          <View style={{ gap: space(3), marginTop: space(2) }}>
            <ShareImageButton state={state} colours={match.teamColours} link={liveUrl(match.liveCode)} />
            {r ? (
              <Button
                title="Result poster"
                tone="secondary"
                icon={<Ionicons name="image" size={20} color={c.text} />}
                onPress={() => router.push(`/poster/${match.setup.id}?kind=result`)}
              />
            ) : null}
            <Button
              title="Send as text"
              tone="secondary"
              icon={<Ionicons name="logo-whatsapp" size={20} color={c.text} />}
              onPress={() => void Share.share({ message: summaryText(state) }).catch(() => undefined)}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}
