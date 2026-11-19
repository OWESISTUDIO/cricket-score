import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { Text } from '@/ui/Text';
import { summaryText, tossText } from '@/engine/summary';
import { liveUrl } from '@/live/links';
import { PotmCard } from '@/scoring/PotmCard';
import { ScoreHeader } from '@/scoring/ScoreHeader';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { stateOf, useMatch } from '@/store/matches';
import { Button, Empty, Screen } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/** Scoring only: the full keypad with no camera. "Live camera" switches to live + scoring. */
export default function Scoring() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const state = useMemo(() => (match ? stateOf(match) : null), [match]);
  const [note, setNote] = useState<string | null>(null);

  if (!match || !state) {
    return (
      <Screen>
        <Empty emoji="🔎" title="Match nahi mila" text="Shayad delete ho gaya." action={<Button title="Wapas" onPress={() => router.back()} />} />
      </Screen>
    );
  }

  const share = async () => {
    const url = liveUrl(match.liveCode);
    const text = `${match.setup.title} — live score: ${url}`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setNote('Link copy ho gaya — WhatsApp par bhej dein.');
      } else {
        await Share.share({ message: text });
      }
    } catch {
      setNote(`Share nahi ho saka. Code bata dein: ${match.liveCode}`);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: `${match.setup.teams[0].short} vs ${match.setup.teams[1].short}` }} />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3), maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        {tossText(match.setup) ? <Text style={{ color: c.muted, fontSize: 13 }}>🪙 {tossText(match.setup)}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill label="📡 Live link" onPress={() => void share()} />
          <Pill label="📹 Live camera" onPress={() => router.push(`/camera/${match.setup.id}`)} />
          <Pill label="📋 Scorecard" onPress={() => router.push({ pathname: "/scorecard/[id]", params: { id: match.setup.id } })} />
          <Pill label="⭐ Highlights" onPress={() => router.push({ pathname: '/highlights/[id]' as never, params: { id: match.setup.id } })} />
          <Pill label="✏️ Players" onPress={() => router.push({ pathname: '/players/[id]', params: { id: match.setup.id } })} />
          <Pill
            label="💬 WhatsApp"
            onPress={() => void Share.share({ message: summaryText(state, liveUrl(match.liveCode), match.events) }).catch(() => undefined)}
          />
        </View>
        {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}
        <ScoreHeader match={match} state={state} />
        <PotmCard state={state} />
        <ScoringPanel match={match} state={state} />
        <Text style={{ color: c.muted, textAlign: 'center', fontSize: 13, marginTop: space(2) }}>
          Live code: <Text style={{ fontWeight: '800', color: c.text }}>{match.liveCode}</Text>
        </Text>
      </ScrollView>
    </View>
  );
}

function Pill({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: '45%',
        paddingVertical: 10,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: pressed ? c.surface2 : c.surface,
        alignItems: 'center',
      })}
    >
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
