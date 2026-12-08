import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { useDirectory } from '@/live/useDirectory';
import { Empty, LiveBadge, Screen } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * Viewer mode — Watch (phase 8): the public live directory, read-only.
 * Live matches open the existing live viewer; a finished match's card
 * opens the same page, which shows its final scorecard (the archive).
 * No creation UI anywhere in viewer mode — that is the point of the role.
 */
export default function ViewerWatch() {
  const c = useColors();
  const { cards, connected } = useDirectory(true);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Watch</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 15, marginBottom: space(4), marginLeft: 50 }}>
        {connected ? 'Live matches happening now' : 'Connecting…'}
      </Text>
      {cards.length ? (
        <View style={{ gap: space(2) }}>
          {cards.map((card) => (
            <Pressable
              key={card.code}
              accessibilityRole="button"
              accessibilityLabel={card.title}
              onPress={() => router.push(`/live/${card.code}` as never)}
              style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingHorizontal: space(4), paddingVertical: 12, gap: 3 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, color: c.text, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
                  {card.title}
                </Text>
                <LiveBadge />
              </View>
              <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>
                {card.teams[0]?.name ?? ''} v {card.teams[1]?.name ?? ''}
              </Text>
              <Text style={{ color: c.text, fontWeight: '700', fontSize: 13.5 }}>{card.score}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Empty
          emoji="📺"
          title={connected ? 'No live matches right now' : 'Connecting…'}
          text={
            connected
              ? 'When a match goes live it appears here. Finished matches stay open from their link while the scorer keeps them.'
              : 'Finding the live matches…'
          }
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="I have a match code"
        onPress={() => router.push('/join' as never)}
        style={{ marginTop: space(4), borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingVertical: 12, alignItems: 'center', backgroundColor: c.surface }}
      >
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 14 }}>I have a match code</Text>
      </Pressable>
    </Screen>
  );
}
