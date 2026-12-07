import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { tournamentProgress, tournamentStatus } from '@/home/sections';
import { stateOf, useMatches } from '@/store/matches';
import { useTournaments } from '@/store/tournaments';
import { AppHeader } from '@/ui/AppHeader';
import { openCreateSheet } from '@/ui/CreateSheet';
import { Button, Empty, Screen, Section } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';
import { TournamentRow } from '@/ui/TournamentRow';

/**
 * Tournaments in three sections: future (no match played yet), happening now (a match in
 * progress, or some fixtures done and some to play), and past (every fixture finished).
 * A tap opens the tournament; the red NEW card on Home starts a new one.
 */
export default function Tournaments() {
  const c = useColors();
  const tournaments = useTournaments();
  const matches = useMatches();
  const byId = useMemo(() => new Map(matches.map((m) => [m.setup.id, m])), [matches]);
  const stateFor = (mid: string) => {
    const m = byId.get(mid);
    return m ? stateOf(m) : undefined;
  };
  const rows = tournaments.map((t) => ({ t, status: tournamentStatus(t, stateFor), ...tournamentProgress(t, stateFor) }));
  const future = rows.filter((r) => r.status === 'future');
  const happening = rows.filter((r) => r.status === 'happening');
  const past = rows.filter((r) => r.status === 'past');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen nav="tournaments">
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Tournaments</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 15, marginBottom: space(4) }}>{`${String(tournaments.length)} on this phone`}</Text>
      <View style={{ gap: space(5) }}>
        {happening.length ? (
          <View>
            <Section title={`Happening now · ${String(happening.length)}`} />
            <View style={{ gap: space(3) }}>
              {happening.map((r) => (
                <TournamentRow key={r.t.id} t={r.t} status={r.status} played={r.played} total={r.total} />
              ))}
            </View>
          </View>
        ) : null}
        {future.length ? (
          <View>
            <Section title={`Future · ${String(future.length)}`} />
            <View style={{ gap: space(3) }}>
              {future.map((r) => (
                <TournamentRow key={r.t.id} t={r.t} status={r.status} played={r.played} total={r.total} />
              ))}
            </View>
          </View>
        ) : null}
        {past.length ? (
          <View>
            <Section title={`Past · ${String(past.length)}`} />
            <View style={{ gap: space(3) }}>
              {past.map((r) => (
                <TournamentRow key={r.t.id} t={r.t} status={r.status} played={r.played} total={r.total} />
              ))}
            </View>
          </View>
        ) : null}
        {tournaments.length === 0 ? (
          <Empty
            emoji="🏆"
            title="No tournaments yet"
            text="Start one from the red NEW card on Home."
            action={<Button title="New tournament" onPress={() => openCreateSheet()} />}
          />
        ) : null}
      </View>
    </Screen>
  );
}
