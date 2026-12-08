import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { watchTournamentDirectory, type TournamentPage } from '@/live/tournamentPage';
import { Empty, Screen } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * The public tournaments directory (item 82): every tournament an organizer
 * has left public, as published pages — name, teams, and whether a match is
 * live on it right now. Opening one shows its table, fixtures and results;
 * its live matches open the live viewer. Read-only, like the rest of the
 * viewer's world.
 */
export default function TournamentDirectory() {
  const c = useColors();
  const [pages, setPages] = useState<TournamentPage[]>([]);
  const [connected, setConnected] = useState(false);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => watchTournamentDirectory(setPages, setConnected), []);

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Tournaments</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 15, marginBottom: space(4), marginLeft: 50 }}>
        {connected ? 'Public tournaments from organizers everywhere' : 'Connecting…'}
      </Text>
      {pages.length ? (
        <View style={{ gap: space(2) }}>
          {pages.map((p) => (
            <Pressable
              key={p.code}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              onPress={() => router.push(`/directory/${p.code}` as never)}
              style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingHorizontal: space(4), paddingVertical: 12, gap: 3 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="trophy" size={17} color="#B8860B" />
                <Text style={{ flex: 1, color: c.text, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
                  {p.name}
                </Text>
                {p.liveCodes.length ? (
                  <View style={{ backgroundColor: '#E5383B', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                    <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>● LIVE</Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>
                {p.teams.length} teams · {p.overs} overs{p.series ? ' · Series' : ''}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                {p.teams.map((tm) => tm.name).join(' · ')}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Empty
          emoji="🏆"
          title={connected ? 'No public tournaments right now' : 'Connecting…'}
          text={
            connected
              ? 'When an organizer runs a public tournament it appears here with its table, fixtures and live matches.'
              : 'Finding the public tournaments…'
          }
        />
      )}
    </Screen>
  );
}
