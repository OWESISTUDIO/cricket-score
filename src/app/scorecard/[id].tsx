import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Share, View } from 'react-native';
import { summaryText, tossText } from '@/engine/summary';
import { liveUrl } from '@/live/links';
import { MatchCentre, type CentreTab } from '@/scoring/MatchCentre';
import { ShareImageButton } from '@/scoring/ShareImage';
import { stateOf, useMatch } from '@/store/matches';
import { Button, Card, Empty, Screen, Segmented } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

/** Full scorecard from the phone's own record — works without internet. */
export default function Scorecard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const state = useMemo(() => (match ? stateOf(match) : null), [match]);
  const [tab, setTab] = useState<CentreTab>('scorecard');
  if (!match || !state) {
    return (
      <Screen>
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
    <Screen>
      <Stack.Screen options={{ title: 'Scorecard' }} />
      <Card style={{ marginBottom: space(4), gap: 4 }}>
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
        <Button
          title="Send as text"
          tone="secondary"
          icon={<Ionicons name="logo-whatsapp" size={20} color={c.text} />}
          onPress={() => void Share.share({ message: summaryText(state) }).catch(() => undefined)}
        />
      </View>
    </Screen>
  );
}
