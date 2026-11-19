import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/ui/Text';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';
import { tossText } from '@/engine/summary';
import { MatchCentre, type CentreTab } from '@/scoring/MatchCentre';
import { Empty, LiveBadge, Screen, Segmented } from '@/ui/kit';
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
        <View style={{ alignItems: 'center', paddingTop: space(16), gap: 12 }}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.muted }}>Live se jor raha hai…</Text>
        </View>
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
              ? 'Kaafi der se kuch nahi aaya. Code dobara dekh lein (6 harf), ya scorer se poochein ke scoring shuru hui hai aur unka internet chal raha hai.'
              : 'Scorer ke pehli ball likhte hi score yahan khud aa jayega.'
          }
        />
      </Screen>
    );
  }

  const { state, snapshot } = live;
  return (
    <Screen>
      <Stack.Screen options={{ title: `${snapshot.setup.teams[0].short} vs ${snapshot.setup.teams[1].short}` }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
        {live.connected ? <LiveBadge /> : <Text style={{ color: c.accent, fontWeight: '700' }}>Connection gaya — dobara jor raha hai…</Text>}
        <Text style={{ color: c.muted, fontSize: 13, flex: 1, textAlign: 'right' }} numberOfLines={1}>
          {snapshot.setup.overs} overs{tossText(state.setup) ? ` · 🪙 ${tossText(state.setup) ?? ''}` : ''}
        </Text>
      </View>
      <View style={{ marginTop: space(10), marginBottom: space(5) }}>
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
