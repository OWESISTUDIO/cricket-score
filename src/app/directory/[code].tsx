import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { watchTournamentPage, type TournamentPage } from '@/live/tournamentPage';
import { Card, Empty, LiveBadge, Screen, Section } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * One published tournament (item 82): its points table (per group when it
 * has groups), fixtures and results as the organizer published them, and
 * its matches in progress — a tap opens the existing live viewer, where
 * the score itself is fresh by the second.
 */
export default function DirectoryTournament() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [page, setPage] = useState<TournamentPage | null>(null);
  const [connected, setConnected] = useState(false);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/directory'));

  useEffect(() => {
    if (!code) return;
    return watchTournamentPage(code, setPage, setConnected);
  }, [code]);

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }} numberOfLines={1}>
          {page?.name ?? 'Tournament'}
        </Text>
      </View>

      {!page ? (
        <Empty
          emoji="🏆"
          title={connected ? 'Tournament not found' : 'Connecting…'}
          text={
            connected
              ? 'This tournament is not in the public directory — its organizer may have taken it private, or the code is wrong.'
              : 'Looking for the tournament…'
          }
        />
      ) : (
        <View style={{ gap: space(4) }}>
          <Text style={{ color: c.muted, fontSize: 13.5, marginLeft: 50 }}>
            {page.teams.length} teams · {page.overs} overs{page.series ? ' · Series' : ''} · Page updated by the organizer{' '}
            {new Date(page.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </Text>

          {page.liveCodes.length ? (
            <>
              <Section title="Live now" />
              <View style={{ gap: space(2) }}>
                {page.liveCodes.map((liveCode) => (
                  <Pressable
                    key={liveCode}
                    accessibilityRole="button"
                    accessibilityLabel={`Watch live match ${liveCode}`}
                    onPress={() => router.push(`/live/${liveCode}` as never)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingHorizontal: space(4), paddingVertical: 12 }}
                  >
                    <Text style={{ flex: 1, color: c.text, fontWeight: '700', fontSize: 14.5 }}>Watch the live match</Text>
                    <LiveBadge />
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {page.tables.map((tb, ti) => (
            <View key={ti} style={{ gap: space(2) }}>
              <Section title={tb.group ? `Points table · Group ${tb.group}` : 'Points table'} />
              <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: 0, overflow: 'hidden' }}>
                <View style={{ flexDirection: 'row', paddingHorizontal: space(4), paddingVertical: space(3), backgroundColor: c.surface2 }}>
                  <Text style={{ flex: 1, color: c.muted, fontWeight: '700', fontSize: 12 }}>TEAM</Text>
                  {['P', 'W', 'L', 'PTS', 'NRR'].map((h) => (
                    <Text key={h} style={{ width: h === 'NRR' ? 52 : 30, textAlign: 'right', color: c.muted, fontWeight: '700', fontSize: 12 }}>
                      {h}
                    </Text>
                  ))}
                </View>
                {tb.rows.map((r, i) => (
                  <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: c.line }}>
                    <Text style={{ width: 18, color: c.muted, fontWeight: '800' }}>{i + 1}</Text>
                    <Text style={{ flex: 1, color: c.text, fontWeight: '600' }} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={{ width: 30, textAlign: 'right', color: c.muted }}>{r.played}</Text>
                    <Text style={{ width: 30, textAlign: 'right', color: c.muted }}>{r.won}</Text>
                    <Text style={{ width: 30, textAlign: 'right', color: c.muted }}>{r.lost}</Text>
                    <Text style={{ width: 30, textAlign: 'right', color: c.text, fontWeight: '900' }}>{r.points}</Text>
                    <Text style={{ width: 52, textAlign: 'right', color: r.nrr >= 0 ? c.primary : c.danger, fontWeight: '600' }}>
                      {r.nrr >= 0 ? '+' : ''}
                      {r.nrr.toFixed(2)}
                    </Text>
                  </View>
                ))}
              </Card>
            </View>
          ))}

          {page.results.length ? (
            <>
              <Section title="Results" />
              <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: 6 }}>
                {page.results.map((r, i) => (
                  <Text key={i} style={{ color: c.text, fontSize: 13.5 }}>
                    {r}
                  </Text>
                ))}
              </Card>
            </>
          ) : null}

          {page.fixtures.length ? (
            <>
              <Section title="Fixtures" />
              <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: 6 }}>
                {page.fixtures.map((f, i) => (
                  <Text key={i} style={{ color: c.text, fontSize: 13.5 }}>
                    {f}
                  </Text>
                ))}
              </Card>
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
