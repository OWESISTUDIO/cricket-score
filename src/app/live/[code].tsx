import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';
import { InningsCard } from '@/scoring/Scorecard';
import { Card, Empty, Screen } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Anyone with the link: works in a browser and inside the app. */
export default function LiveViewer() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const live = useLive(code);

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
        <Empty emoji="⏳" title={`Match ${code ?? ''} abhi shuru nahi hua`} text="Scorer ke pehli ball likhte hi score yahan khud aa jayega." />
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
      </View>
      {state.innings.map((inn, i) => (
        <InningsCard key={i} state={state} inn={inn} />
      ))}
    </Screen>
  );
}
