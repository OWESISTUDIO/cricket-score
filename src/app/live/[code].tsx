import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Linking, Pressable, View } from 'react-native';
import { AppHeader } from '@/ui/AppHeader';
import { Text } from '@/ui/Text';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';
import { preStartDetails } from '@/live/preStart';
import { tossText } from '@/engine/summary';
import { MatchCentre, type CentreTab } from '@/scoring/MatchCentre';
import { Card, Empty, LiveBadge, Loading, Screen, Segmented, TeamDot } from '@/ui/kit';
import { space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the live score, like Home and My Teams. */
const STADIUM = require('../../../assets/images/stadium-blue.jpg') as number;

/** Anyone with the link: works in a browser and inside the app. */
export default function LiveViewer() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const dark = useIsDark();
  const live = useLive(code);
  const [tab, setTab] = useState<CentreTab>('overview');
  // Captured once per mount (lazy init) for the pre-start panel's Aaj/Kal day label.
  const [now] = useState(() => Date.now());
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Nothing for two minutes usually means a mistyped code or a scorer who has not started.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 120_000);
    return () => clearTimeout(t);
  }, [code]);

  if (live.status === 'connecting') {
    return (
      <Screen nav="matches">
        <Stack.Screen options={{ headerShown: false }} />
        <AppHeader />
        <Loading title="Connecting…" text={`Getting the score for ${code ?? ''}`} />
      </Screen>
    );
  }
  if (live.status === 'waiting') {
    return (
      <Screen nav="matches">
        <Stack.Screen options={{ headerShown: false }} />
        <AppHeader />
        <Empty
          emoji="⏳"
          title={`Match ${code ?? ''} abhi shuru nahi hua`}
          text={
            slow
              ? 'Nothing for a while. Check the 6-letter code, or ask the scorer if scoring has started and they are online.'
              : 'The score appears here as soon as the first ball is scored.'
          }
        />
      </Screen>
    );
  }

  const { state, snapshot } = live;
  const watch = snapshot.watch;
  // Before the first ball, an early viewer gets the pre-start panel (when and where the
  // match starts); the first ball retires it and the normal live view takes over.
  const preStart = preStartDetails(snapshot, now);
  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }} numberOfLines={1}>
          {snapshot.setup.teams[0].short} vs {snapshot.setup.teams[1].short}
        </Text>
      </View>
      {preStart ? (
        <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3), marginBottom: space(4) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="hourglass-outline" size={16} color={c.accent} />
            <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>Match abhi shuru nahi hua</Text>
          </View>
          {preStart.title ? (
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 17 }} numberOfLines={2}>
              {preStart.title}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {([0, 1] as const).map((side) => (
              <View key={side} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {side === 1 ? (
                  <Text style={{ color: c.muted, fontWeight: '800', fontSize: 13 }}>vs</Text>
                ) : null}
                <TeamDot name={snapshot.setup.teams[side].name} colour={snapshot.teamColours[side]} size={34} logoUrl={snapshot.setup.teams[side].logoUrl} />
                <Text style={{ flex: 1, fontWeight: '700', fontSize: 14 }} numberOfLines={2}>
                  {snapshot.setup.teams[side].name}
                </Text>
              </View>
            ))}
          </View>
          {preStart.dayLabel ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="calendar" size={15} color={c.muted} />
              <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }}>{preStart.dayLabel}</Text>
            </View>
          ) : null}
          {preStart.timeText ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="time" size={15} color={c.muted} />
              <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }}>{preStart.timeText}</Text>
            </View>
          ) : null}
          {preStart.venue ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="location" size={15} color={c.muted} />
              <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }} numberOfLines={2}>
                {preStart.venue}
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}
      {/* Crisp stadium behind the live score, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(4) }}>
      {watch && (watch[0] || watch[1]) ? (
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          {watch[0] ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Watch on YouTube" onPress={() => void Linking.openURL(watch[0])} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 999, backgroundColor: '#FF0000', opacity: pressed ? 0.85 : 1 })}>
              <Ionicons name="logo-youtube" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '800' }}>Watch on YouTube</Text>
            </Pressable>
          ) : null}
          {watch[1] ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Watch on Facebook" onPress={() => void Linking.openURL(watch[1])} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 999, backgroundColor: '#1877F2', opacity: pressed ? 0.85 : 1 })}>
              <Ionicons name="logo-facebook" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '800' }}>Watch on Facebook</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* Match-up: both sides face to face, with the state of play */}
      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {state.result ? (
            <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12, letterSpacing: 1.2 }}>RESULT</Text>
          ) : live.connected ? (
            <LiveBadge small />
          ) : (
            <Text style={{ color: c.accent, fontWeight: '700', fontSize: 12 }}>Reconnecting…</Text>
          )}
          <Text style={{ color: c.muted, fontSize: 12 }}>{snapshot.setup.overs} overs</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {[0, 'vs', 1].map((s) => {
            if (s === 'vs') {
              return (
                <Text key="vs" style={{ color: c.muted, fontWeight: '800', fontSize: 13, paddingHorizontal: 6 }}>
                  vs
                </Text>
              );
            }
            const side = s as 0 | 1;
            const team = snapshot.setup.teams[side];
            const inn = state.innings.find((i) => i.batting === side && i.order.length > 0);
            return (
              <View key={side} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <TeamDot name={team.name} colour={snapshot.teamColours[side]} size={52} logoUrl={team.logoUrl} />
                <Text style={{ fontWeight: '700', fontSize: 14, textAlign: 'center' }} numberOfLines={2}>
                  {team.name}
                </Text>
                <Text style={{ fontWeight: '800', fontSize: 18 }}>{inn ? `${String(inn.runs)}/${String(inn.wickets)}` : '—'}</Text>
              </View>
            );
          })}
        </View>
        {tossText(state.setup) ? (
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>
            {tossText(state.setup)}
          </Text>
        ) : null}
      </Card>
      <View style={{ marginTop: space(4), marginBottom: space(2) }}>
        <ScoreBar state={state} designId={snapshot.designId} teamColours={snapshot.teamColours} />
      </View>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'scorecard', label: 'Scorecard' },
          { value: 'commentary', label: 'Commentary' },
        ]}
      />
      <MatchCentre tab={tab} state={state} events={snapshot.events} colours={snapshot.teamColours} />
        </View>
      </View>
    </Screen>
  );
}
