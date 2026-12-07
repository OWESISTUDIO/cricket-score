import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { DESIGNS, TEAM_COLOURS, readableOn } from '@/design/themes';
import { pointsTable, tournamentLeaders, type Fixture, type Tournament } from '@/engine/tournament';
import { DEFAULT_RULES, type MatchSetup } from '@/engine/types';
import { createMatch, stateOf, useMatches } from '@/store/matches';
import { linkFixture, useTournament } from '@/store/tournaments';
import { AppHeader } from '@/ui/AppHeader';
import { Card, Empty, Screen, Segmented } from '@/ui/kit';
import { newUid } from '@/live/random';
import { radius, space, useColors } from '@/ui/tokens';

const uid = newUid;

/** Each team keeps one colour across the whole tournament. */
const colourOf = (t: Tournament, tid: string) => TEAM_COLOURS[(Math.max(0, t.teams.findIndex((x) => x.id === tid)) * 5) % TEAM_COLOURS.length] ?? '#D62828';

type Tab = 'matches' | 'table' | 'stats';

/**
 * A tournament's own world: its banner, then its matches round by round (each opens its match,
 * with everything a match has), the points table, and its top players.
 */
export default function TournamentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const t = useTournament(id);
  const matches = useMatches();
  const [tab, setTab] = useState<Tab>('matches');
  const byId = useMemo(() => new Map(matches.map((m) => [m.setup.id, m])), [matches]);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/tournaments' as never));
  const header = (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Tournament</Text>
      </View>
    </>
  );
  if (!t) {
    return (
      <Screen nav="tournaments">
        {header}
        <Empty emoji="🔎" title="Tournament not found" text="It may have been deleted." />
      </Screen>
    );
  }

  const stateFor = (mid: string) => {
    const m = byId.get(mid);
    return m ? stateOf(m) : undefined;
  };
  const table = pointsTable(t, stateFor);
  const leaders = tournamentLeaders(t, stateFor);
  const rounds = [...new Set(t.fixtures.map((f) => f.round))];
  const team = (tid: string) => t.teams.find((x) => x.id === tid);
  const played = t.fixtures.filter((f) => (f.matchId ? stateFor(f.matchId)?.result : false)).length;
  const top = table[0];

  return (
    <Screen nav="tournaments">
      {header}
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, padding: space(5), gap: space(3), marginBottom: space(4) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="trophy" size={22} color="#3A2A00" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: '900', fontSize: 22 }} numberOfLines={1}>
              {t.name}
            </Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>
              {t.teams.length} teams · {t.overs} overs · {played}/{t.fixtures.length} played
            </Text>
          </View>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }}>
          <View style={{ width: `${String(t.fixtures.length ? Math.round((played / t.fixtures.length) * 100) : 0)}%`, height: 6, backgroundColor: '#FFC93C' }} />
        </View>
        {top && top.played > 0 ? (
          <Text style={{ color: c.muted, fontWeight: '700' }}>
            Top of the table: <Text style={{ color: c.text }}>{top.team.name}</Text> · {top.points} pts
          </Text>
        ) : null}
      </View>

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'matches', label: 'Matches' },
          { value: 'table', label: 'Table' },
          { value: 'stats', label: 'Stats' },
        ]}
      />

      {tab === 'matches'
        ? rounds.map((round) => (
            <View key={round} style={{ marginTop: space(4) }}>
              <Text style={{ color: c.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1, marginBottom: space(2) }}>ROUND {round}</Text>
              <View style={{ gap: space(2) }}>
                {t.fixtures
                  .filter((f) => f.round === round)
                  .map((f) => {
                    const m = f.matchId ? byId.get(f.matchId) : undefined;
                    const st = m ? stateOf(m) : undefined;
                    const r = st?.result;
                    const pill = !m
                      ? { text: 'Start', bg: c.primary, fg: c.onPrimary }
                      : r
                        ? { text: r.kind === 'won' ? `${st.setup.teams[r.winner].short} won` : r.kind === 'tie' ? 'Tied' : 'No result', bg: c.surface2, fg: c.text }
                        : { text: '● LIVE', bg: '#E5383B', fg: '#FFF' };
                    const side = (tid: string) => (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colourOf(t, tid), alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: readableOn(colourOf(t, tid)), fontWeight: '800', fontSize: 10 }}>{team(tid)?.short ?? '?'}</Text>
                        </View>
                        <Text style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                          {team(tid)?.name ?? '?'}
                        </Text>
                      </View>
                    );
                    return (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${team(f.home)?.name ?? ""} vs ${team(f.away)?.name ?? ""}`} key={f.id} onPress={() => void openFixture(t, f, m?.setup.id)} style={({ pressed }) => ({ backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, padding: space(3), gap: 8 })}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          {side(f.home)}
                          <Text style={{ color: c.muted, fontWeight: '700', fontSize: 12 }}>vs</Text>
                          {side(f.away)}
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={{ flex: 1, color: c.muted, fontSize: 12 }}>{!m ? 'Not started' : r ? 'Scorecard, players and clips inside' : 'In progress'}</Text>
                          <View style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: pill.bg }}>
                            <Text style={{ color: pill.fg, fontWeight: '800', fontSize: 12 }}>{pill.text}</Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
              </View>
            </View>
          ))
        : null}

      {tab === 'table' ? (
        <Card style={{ padding: 0, overflow: 'hidden', marginTop: space(4), backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0 }}>
          <View style={{ flexDirection: 'row', paddingHorizontal: space(4), paddingVertical: space(3), backgroundColor: c.surface2 }}>
            <Text style={{ flex: 1, color: c.muted, fontWeight: '700', fontSize: 12 }}>TEAM</Text>
            {['M', 'W', 'L', 'PTS', 'NRR'].map((h) => (
              <Text key={h} style={{ width: h === 'NRR' ? 56 : 34, textAlign: 'right', color: c.muted, fontWeight: '700', fontSize: 12 }}>
                {h}
              </Text>
            ))}
          </View>
          {table.map((r, i) => (
            <View key={r.team.id} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: c.line, backgroundColor: i === 0 && r.points > 0 ? c.accentSoft : 'transparent' }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ width: 18, color: c.muted, fontWeight: '800' }}>{i + 1}</Text>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colourOf(t, r.team.id) }} />
                <Text style={{ flex: 1, color: c.text, fontWeight: i === 0 && r.points > 0 ? '900' : '600' }} numberOfLines={1}>
                  {r.team.name}
                </Text>
              </View>
              {[r.played, r.won, r.lost].map((v, k) => (
                <Text key={k} style={{ width: 34, textAlign: 'right', color: c.muted }}>
                  {v}
                </Text>
              ))}
              <Text style={{ width: 34, textAlign: 'right', color: c.text, fontWeight: '900' }}>{r.points}</Text>
              <Text style={{ width: 56, textAlign: 'right', color: r.nrr >= 0 ? c.primary : c.danger, fontWeight: '600' }}>
                {r.nrr >= 0 ? '+' : ''}
                {r.nrr.toFixed(2)}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {tab === 'stats' ? (
        leaders.batters.length || leaders.bowlers.length ? (
          <View style={{ gap: space(3), marginTop: space(4) }}>
            {leaders.series ? (
              <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, padding: space(4), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="star" size={20} color="#3A2A00" />
                </View>
                <View>
                  <Text style={{ color: c.muted, fontWeight: '700', fontSize: 12 }}>PLAYER OF THE SERIES</Text>
                  <Text style={{ color: c.text, fontWeight: '900', fontSize: 18 }}>{leaders.series.name}</Text>
                </View>
              </View>
            ) : null}
            {(
              [
                ['MOST RUNS', leaders.batters.map((b) => [b.name, `${String(b.runs)}`, `(${String(b.balls)})`] as const)],
                ['MOST WICKETS', leaders.bowlers.map((b) => [b.name, `${String(b.wickets)}`, `(${String(b.runs)} runs)`] as const)],
              ] as const
            ).map(([title, rows]) => (
              <Card key={title} style={{ padding: 0, overflow: 'hidden', backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0 }}>
                <Text style={{ color: c.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1, paddingHorizontal: space(4), paddingVertical: space(3), backgroundColor: c.surface2 }}>{title}</Text>
                {rows.map(([n, big, small], i) => (
                  <Pressable accessibilityRole="button" accessibilityLabel={n} key={n} onPress={() => router.push(`/player/${encodeURIComponent(n)}` as never)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
                    <Text style={{ width: 22, color: i === 0 ? c.accent : c.muted, fontWeight: '900' }}>{i + 1}</Text>
                    <Text style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                      {n}
                    </Text>
                    <Text style={{ fontWeight: '900', fontSize: 16 }}>{big}</Text>
                    <Text style={{ color: c.muted, fontSize: 12, marginLeft: 6 }}>{small}</Text>
                  </Pressable>
                ))}
              </Card>
            ))}
          </View>
        ) : (
          <Empty emoji="📊" title="No stats yet" text="Runs and wickets show here once matches are played." />
        )
      ) : null}
      <View style={{ height: space(10) }} />
    </Screen>
  );
}

/** Opens the fixture's match, or creates it from the tournament's teams and settings. */
async function openFixture(t: Tournament, f: Fixture, matchId: string | undefined): Promise<void> {
  if (matchId) {
    router.push(`/match/${matchId}`);
    return;
  }
  const team = (tid: string) => {
    const x = t.teams.find((y) => y.id === tid);
    return {
      name: x?.name ?? 'Team',
      short: x?.short ?? 'T',
      players: Array.from({ length: 11 }, (_, i) => ({ id: uid(), name: `Player ${String(i + 1)}` })),
    };
  };
  const setup: MatchSetup = {
    id: uid(),
    title: `${team(f.home).name} vs ${team(f.away).name}`,
    teams: [team(f.home), team(f.away)],
    overs: t.overs,
    battingFirst: 0,
    rules: DEFAULT_RULES,
  };
  const m = await createMatch(setup, { designId: DESIGNS[0]?.id ?? 'broadcast', teamColours: [colourOf(t, f.home), colourOf(t, f.away)] });
  await linkFixture(t.id, f.id, m.setup.id);
  router.push({ pathname: '/players/[id]', params: { id: m.setup.id } });
}
