import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Alert, Platform, Pressable, View } from 'react-native';
import { deleteTeam, useTeam } from '@/team/teams';
import { stateOf, useMatches } from '@/store/matches';
import { AppHeader } from '@/ui/AppHeader';
import { Badge, Button, Empty, Screen, Section, TeamDot } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/** A saved team: its players (captain and keeper badged) and the matches it played. */
export default function TeamDetail() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const team = useTeam(id);
  const matches = useMatches();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/teams' as never));
  const header = (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }} numberOfLines={1}>
          {team?.name ?? 'Team'}
        </Text>
      </View>
    </>
  );
  if (!team) {
    return (
      <Screen nav="teams">
        {header}
        <Empty emoji="🔎" title="Team not found" text="It may have been deleted." action={<Button title="My Teams" onPress={() => router.replace('/teams' as never)} />} />
      </Screen>
    );
  }
  const played = matches
    .filter((m) => m.setup.teams.some((t) => t.name.trim().toLowerCase() === team.name.trim().toLowerCase()))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const remove = () => {
    const go = () => {
      void deleteTeam(team.id).then(() => router.replace('/teams' as never));
    };
    const text = `Delete ${team.name}? Its players are removed from My Teams. Matches it played stay as they are.`;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(text)) go();
      return;
    }
    Alert.alert('Delete team?', text, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  };
  return (
    <Screen nav="teams">
      {header}
      <View style={{ alignItems: 'center', gap: 8, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingVertical: space(5), paddingHorizontal: space(4) }}>
        <View style={{ borderRadius: 52, borderWidth: 3, borderColor: team.colour, padding: 3 }}>
          <TeamDot name={team.name} colour={team.colour} size={92} logoUrl={team.logoUrl} />
        </View>
        <Text style={{ fontWeight: '800', fontSize: 22, textAlign: 'center' }}>{team.name}</Text>
        <Text style={{ color: c.muted, fontSize: 13 }}>
          {`${String(team.players.length)} ${team.players.length === 1 ? 'player' : 'players'} · ${String(played.length)} ${played.length === 1 ? 'match' : 'matches'}`}
        </Text>
      </View>

      <Section title="Players" action={<Button title="Edit team" tone="secondary" onPress={() => router.push(`/teams/new?id=${team.id}` as never)} />} />
      {team.players.length ? (
        <View style={{ gap: space(2) }}>
          {team.players.map((p) => (
            <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Player ${p}`} onPress={() => router.push(`/player/${encodeURIComponent(p)}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, paddingHorizontal: space(4), paddingVertical: 12 }}>
              <Ionicons name="person" size={18} color={c.muted} />
              <Text style={{ flex: 1, fontWeight: '700' }}>{p}</Text>
              {team.captain === p ? <Badge text="Captain" tone="gold" /> : null}
              {team.wicketKeeper === p ? <Badge text="WK" tone="dark" /> : null}
              <Ionicons name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={{ color: c.muted, fontSize: 13 }}>No players added yet — edit the team to add some.</Text>
      )}

      <Section title="Matches" />
      {played.length ? (
        <View style={{ gap: space(2) }}>
          {played.map((m) => {
            const other = m.setup.teams[0]?.name.toLowerCase() === team.name.toLowerCase() ? m.setup.teams[1] : m.setup.teams[0];
            const live = !stateOf(m).result;
            return (
              <Pressable key={m.setup.id} accessibilityRole="button" accessibilityLabel={`Match vs ${other?.name ?? ''}`} onPress={() => router.push(`/live/${m.liveCode}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, paddingHorizontal: space(4), paddingVertical: 12 }}>
                <Ionicons name={live ? 'radio' : 'baseball-outline'} size={18} color={live ? c.primary : c.muted} />
                <Text style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>
                  vs {other?.name ?? '—'}
                </Text>
                <Text style={{ color: live ? c.primary : c.muted, fontSize: 12, fontWeight: '700' }}>{live ? 'LIVE' : new Date(m.updatedAt).toLocaleDateString()}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text style={{ color: c.muted, fontSize: 13 }}>No matches with this team yet.</Text>
      )}

      <View style={{ height: space(6) }} />
      <Button title="Delete team" tone="danger" onPress={remove} />
    </Screen>
  );
}
