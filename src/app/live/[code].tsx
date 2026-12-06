import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';
import { tossText } from '@/engine/summary';
import { MatchCentre, type CentreTab } from '@/scoring/MatchCentre';
import { Card, Empty, LiveBadge, Loading, Screen, Segmented, TeamDot } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Anyone with the link: works in a browser and inside the app. */
export default function LiveViewer() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const live = useLive(code);
  const [tab, setTab] = useState<CentreTab>('overview');
  // Nothing for two minutes usually means a mistyped code or a scorer who has not started.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 120_000);
    return () => clearTimeout(t);
  }, [code]);

  if (live.status === 'connecting') {
    return (
      <Screen>
        <Loading title="Connecting…" text={`Getting the score for ${code ?? ''}`} />
      </Screen>
    );
  }
  if (live.status === 'waiting') {
    return (
      <Screen>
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
  return (
    <Screen>
      <Stack.Screen options={{ title: `${snapshot.setup.teams[0].short} vs ${snapshot.setup.teams[1].short}` }} />
      {watch && (watch[0] || watch[1]) ? (
        <View style={{ flexDirection: 'row', gap: space(2), marginBottom: space(3) }}>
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
      <Card style={{ gap: space(3) }}>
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
      <View style={{ marginTop: space(12), marginBottom: space(5) }}>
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
    </Screen>
  );
}
