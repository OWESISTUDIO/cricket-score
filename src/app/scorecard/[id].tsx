import { Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Share, View } from 'react-native';
import { Text } from '@/ui/Text';
import { summaryText, tossText } from '@/engine/summary';
import { PotmCard } from '@/scoring/PotmCard';
import { CommentaryFeed } from '@/scoring/CommentaryFeed';
import { Manhattan } from '@/scoring/Manhattan';
import { InningsCard } from '@/scoring/Scorecard';
import { ShareImageButton } from '@/scoring/ShareImage';
import { liveUrl } from '@/live/links';
import { stateOf, useMatch } from '@/store/matches';
import { Button, Empty, Screen, Title } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Full scorecard from the phone's own record — works without internet. */
export default function Scorecard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const state = useMemo(() => (match ? stateOf(match) : null), [match]);
  if (!match || !state) return <Screen><Empty emoji="🔎" title="Match nahi mila" text="Shayad delete ho gaya." /></Screen>;
  const r = state.result;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Scorecard' }} />
      <Title sub={r ? (r.kind === 'won' ? `${state.setup.teams[r.winner].name} jeet gaye — ${String(r.margin)} ${r.by === 'runs' ? 'run' : 'wicket'} se` : r.kind === 'tie' ? 'Match tie' : 'Match roka gaya') : 'Match jaari hai'}>
        {state.setup.title}
      </Title>
      {tossText(state.setup) ? (
        <Text style={{ color: c.muted, marginBottom: space(3) }}>Toss: {tossText(state.setup)}</Text>
      ) : null}
      <PotmCard state={state} />
      {state.innings.filter((i) => i.order.length > 0).map((inn, i) => (
        <InningsCard key={i} state={state} inn={inn} colour={match.teamColours[inn.batting]} />
      ))}
      <Manhattan state={state} colours={match.teamColours} />
      <CommentaryFeed setup={match.setup} events={match.events} />
      {state.innings[0]?.order.length ? null : <Text style={{ color: c.muted, marginBottom: space(4) }}>Abhi koi ball nahi hui.</Text>}
      <View style={{ gap: space(3) }}>
        <ShareImageButton state={state} colours={match.teamColours} link={liveUrl(match.liveCode)} />
        <Button title="Text mein bhejein" tone="secondary" icon={<Ionicons name="logo-whatsapp" size={20} color={c.text} />} onPress={() => void Share.share({ message: summaryText(state) }).catch(() => undefined)} />
      </View>
    </Screen>
  );
}
