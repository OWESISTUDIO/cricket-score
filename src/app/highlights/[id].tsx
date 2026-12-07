import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Share, View } from 'react-native';
import { AppHeader } from '@/ui/AppHeader';
import { highlights, highlightsText } from '@/engine/highlights';
import { HighlightsList } from '@/scoring/Highlights';
import { VideoHighlights } from '@/scoring/VideoHighlights';
import { useMatch } from '@/store/matches';
import { Button, Empty, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the highlights, like Home and My Teams. */

/** A match's best moments: boundaries, wickets, milestones and the result. Works offline. */
export default function HighlightsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!match) return <Screen nav="matches"><Stack.Screen options={{ headerShown: false }} /><AppHeader /><Empty emoji="🔎" title="Match not found" text="It may have been deleted." /></Screen>;
  const send = () =>
    void Share.share({ message: highlightsText(match.setup, highlights(match.setup, match.events)) }).catch(() => undefined);
  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }} numberOfLines={1}>
          Highlights
        </Text>
      </View>
      {/* Crisp stadium behind the highlights, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <View style={{ gap: space(4) }}>
          <Title sub="Fours, sixes, wickets and key moments">{match.setup.title}</Title>
          <VideoHighlights match={match} />
          <Button title="Send on WhatsApp" icon={<Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />} onPress={send} />
          <HighlightsList setup={match.setup} events={match.events} />
        </View>
      </View>
    </Screen>
  );
}
