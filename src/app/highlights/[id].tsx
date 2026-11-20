import { Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Share } from 'react-native';
import { highlights, highlightsText } from '@/engine/highlights';
import { HighlightsList } from '@/scoring/Highlights';
import { VideoHighlights } from '@/scoring/VideoHighlights';
import { useMatch } from '@/store/matches';
import { Button, Empty, Screen, Title } from '@/ui/kit';

/** A match's best moments: boundaries, wickets, milestones and the result. Works offline. */
export default function HighlightsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useMatch(id);
  if (!match) return <Screen><Empty emoji="🔎" title="Match nahi mila" text="Shayad delete ho gaya." /></Screen>;
  const send = () =>
    void Share.share({ message: highlightsText(match.setup, highlights(match.setup, match.events)) }).catch(() => undefined);
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Highlights' }} />
      <Title sub="Chauke, chhakke, wickets aur khaas lamhe">{match.setup.title}</Title>
      <VideoHighlights match={match} />
      <Button title="WhatsApp par bhejein" icon={<Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />} onPress={send} />
      <HighlightsList setup={match.setup} events={match.events} />
    </Screen>
  );
}
