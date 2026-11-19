import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';
import { tossText } from '@/engine/summary';
import { HighlightsList } from '@/scoring/Highlights';
import { PotmCard } from '@/scoring/PotmCard';
import { InningsCard } from '@/scoring/Scorecard';
import { commentary } from '@/engine/commentary';
import { Card, Empty, Screen } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Anyone with the link: works in a browser and inside the app. */
export default function LiveViewer() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const live = useLive(code);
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
      <Stack.Screen options={{ title: snapshot.setup.title }} />
      {!live.connected ? (
        <Text style={{ color: c.accent, fontWeight: '700', marginBottom: space(3) }}>Connection gaya — dobara jor raha hai…</Text>
      ) : (
        <Text style={{ color: c.danger, fontWeight: '800', marginBottom: space(3) }}>● LIVE</Text>
      )}
      <View style={{ marginTop: space(10), marginBottom: space(6) }}>
        <ScoreBar state={state} designId={snapshot.designId} teamColours={snapshot.teamColours} />
        {tossText(state.setup) ? (
          <Text style={{ color: c.muted, fontSize: 13, textAlign: 'center', marginTop: space(3) }}>🪙 {tossText(state.setup)}</Text>
        ) : null}
      </View>
      <PotmCard state={state} />
      <Card style={{ marginBottom: space(4) }}>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16, marginBottom: space(2) }}>Commentary</Text>
        {commentary(state, 10).map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <Text style={{ color: c.muted, width: 34, fontWeight: '700' }}>{l.over}</Text>
            <Text style={{ flex: 1, color: l.kind === 'six' ? c.six : l.kind === 'four' ? c.four : l.kind === 'wicket' ? c.danger : c.text, fontWeight: l.kind === 'dot' || l.kind === 'run' ? '400' : '700' }}>
              {l.text}
            </Text>
          </View>
        ))}
      </Card>
      <Card style={{ marginBottom: space(4) }}>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16, marginBottom: space(2) }}>Highlights</Text>
        <HighlightsList setup={snapshot.setup} events={snapshot.events} limit={6} filters={false} />
      </Card>
      {state.innings.map((inn, i) => (
        <InningsCard key={i} state={state} inn={inn} colour={snapshot.teamColours[inn.batting]} />
      ))}
    </Screen>
  );
}
