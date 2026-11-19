import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { DESIGNS, TEAM_COLOURS } from '@/design/themes';
import { pointsTable, tournamentLeaders, type Fixture, type Tournament } from '@/engine/tournament';
import { DEFAULT_RULES, type MatchSetup } from '@/engine/types';
import { createMatch, stateOf, useMatches } from '@/store/matches';
import { linkFixture, useTournament } from '@/store/tournaments';
import { Card, Empty, Screen, Title } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Points table on top, fixtures by round below; a fixture opens its match or starts one. */
export default function TournamentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const t = useTournament(id);
  const matches = useMatches();
  const byId = useMemo(() => new Map(matches.map((m) => [m.setup.id, m])), [matches]);
  if (!t) return <Screen><Empty emoji="🔎" title="Tournament nahi mila" text="Shayad delete ho gaya." /></Screen>;

  const table = pointsTable(t, (mid) => {
    const m = byId.get(mid);
    return m ? stateOf(m) : undefined;
  });
  const leaders = tournamentLeaders(t, (mid) => {
    const m = byId.get(mid);
    return m ? stateOf(m) : undefined;
  });
  const rounds = [...new Set(t.fixtures.map((f) => f.round))];
  const teamName = (tid: string) => t.teams.find((x) => x.id === tid)?.name ?? '?';

  return (
    <Screen>
      <Stack.Screen options={{ title: t.name }} />
      <Title sub={`${String(t.teams.length)} teams · ${String(t.overs)} over`}>{t.name}</Title>

      <Card style={{ padding: 0, overflow: 'hidden', marginBottom: space(6) }}>
        <View style={{ flexDirection: 'row', paddingHorizontal: space(4), paddingVertical: space(3), backgroundColor: c.surface2 }}>
          <Text style={{ flex: 1, color: c.muted, fontWeight: '700', fontSize: 12 }}>TEAM</Text>
          {['M', 'W', 'L', 'T', 'NR', 'PTS', 'NRR'].map((h) => (
            <Text key={h} style={{ width: h === 'NRR' ? 56 : 34, textAlign: 'right', color: c.muted, fontWeight: '700', fontSize: 12 }}>{h}</Text>
          ))}
        </View>
        {table.map((r, i) => (
          <View key={r.team.id} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: c.line }}>
            <Text style={{ flex: 1, color: c.text, fontWeight: i === 0 && r.points > 0 ? '900' : '600' }} numberOfLines={1}>
              {i + 1}. {r.team.name}
            </Text>
            {[r.played, r.won, r.lost, r.tied, r.noResult].map((v, k) => (
              <Text key={k} style={{ width: 34, textAlign: 'right', color: c.muted }}>{v}</Text>
            ))}
            <Text style={{ width: 34, textAlign: 'right', color: c.text, fontWeight: '900' }}>{r.points}</Text>
            <Text style={{ width: 56, textAlign: 'right', color: r.nrr >= 0 ? c.primary : c.danger, fontWeight: '600' }}>
              {r.nrr >= 0 ? '+' : ''}{r.nrr.toFixed(2)}
            </Text>
          </View>
        ))}
      </Card>

      {leaders.batters.length > 0 || leaders.bowlers.length > 0 ? (
        <Card style={{ marginBottom: space(4) }}>
          {leaders.series ? (
            <Text style={{ color: c.accent, fontWeight: '800', marginBottom: space(3) }}>
              🏅 Player of the series: <Text style={{ color: c.text }}>{leaders.series.name}</Text>
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space(4) }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.muted, fontWeight: '700', fontSize: 12, marginBottom: space(2) }}>SAB SE ZYADA RUN</Text>
              {leaders.batters.map((b) => (
                <Text key={b.name} style={{ color: c.text, paddingVertical: 2 }} numberOfLines={1}>
                  {b.name} <Text style={{ fontWeight: '800' }}>{b.runs}</Text>
                  <Text style={{ color: c.muted }}> ({b.balls})</Text>
                </Text>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.muted, fontWeight: '700', fontSize: 12, marginBottom: space(2) }}>SAB SE ZYADA WICKET</Text>
              {leaders.bowlers.map((b) => (
                <Text key={b.name} style={{ color: c.text, paddingVertical: 2 }} numberOfLines={1}>
                  {b.name} <Text style={{ fontWeight: '800' }}>{b.wickets}</Text>
                  <Text style={{ color: c.muted }}> ({b.runs} run)</Text>
                </Text>
              ))}
            </View>
          </View>
        </Card>
      ) : null}

      {rounds.map((round) => (
        <View key={round} style={{ marginBottom: space(4) }}>
          <Text style={{ color: c.muted, fontWeight: '700', fontSize: 12, marginBottom: space(2) }}>ROUND {round}</Text>
          <View style={{ gap: space(2) }}>
            {t.fixtures.filter((f) => f.round === round).map((f) => {
              const m = f.matchId ? byId.get(f.matchId) : undefined;
              const st = m ? stateOf(m) : undefined;
              const status = !m ? 'Shuru karein ›' : st?.result ? (st.result.kind === 'won' ? `${st.setup.teams[st.result.winner].short} jeeta` : 'Tie') : '● LIVE';
              return (
                <Pressable key={f.id} onPress={() => void openFixture(t, f, m?.setup.id)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, padding: space(3) }}>
                    <Text style={{ flex: 1, color: c.text, fontWeight: '700' }} numberOfLines={1}>
                      {teamName(f.home)} <Text style={{ color: c.muted }}>vs</Text> {teamName(f.away)}
                    </Text>
                    <Text style={{ color: !m ? c.primary : st?.result ? c.muted : c.danger, fontWeight: '800', fontSize: 13 }}>{status}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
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
  const index = t.teams.findIndex((x) => x.id === f.home);
  const setup: MatchSetup = {
    id: uid(),
    title: `${team(f.home).name} vs ${team(f.away).name}`,
    teams: [team(f.home), team(f.away)],
    overs: t.overs,
    battingFirst: 0,
    rules: DEFAULT_RULES,
  };
  const m = await createMatch(setup, {
    designId: DESIGNS[0]?.id ?? 'stadium',
    teamColours: [TEAM_COLOURS[(index * 2) % TEAM_COLOURS.length] ?? '#D62828', TEAM_COLOURS[(index * 2 + 5) % TEAM_COLOURS.length] ?? '#118AB2'],
  });
  await linkFixture(t.id, f.id, m.setup.id);
  router.push({ pathname: '/players/[id]', params: { id: m.setup.id } });
}
