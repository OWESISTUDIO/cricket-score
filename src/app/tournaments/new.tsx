import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { createTournament } from '@/store/tournaments';
import { useTeams } from '@/team/teams';
import { Button, Card, Field, Screen, TeamDot } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * A tournament, made by hand: a name, overs, and its teams — picked from My Teams
 * with a tap, or typed one per line (or both; the two lists are merged and a name
 * given twice counts once). Fixtures are drawn round-robin and the new tournament
 * opens straight away.
 */
export default function NewTournament() {
  const c = useColors();
  const savedTeams = useTeams();
  const [name, setName] = useState('');
  const [overs, setOvers] = useState('10');
  const [teams, setTeams] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/tournaments' as never));

  const togglePicked = (teamName: string) =>
    setPicked((cur) => (cur.some((n) => n.toLowerCase() === teamName.toLowerCase()) ? cur.filter((n) => n.toLowerCase() !== teamName.toLowerCase()) : [...cur, teamName]));

  const create = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      // Picked saved teams + typed lines, merged; a name appearing in both counts once.
      const seen = new Set<string>();
      const all: string[] = [];
      for (const n of [...picked, ...teams.split('\n')]) {
        const k = n.trim().toLowerCase();
        if (k && !seen.has(k)) {
          seen.add(k);
          all.push(n);
        }
      }
      const t = await createTournament(name, Number(overs), all);
      router.replace(`/tournaments/${t.id}` as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the tournament.');
    } finally {
      setBusy(false);
    }
  };

  const card = { backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, gap: space(1) } as const;

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>New tournament</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 15, marginBottom: space(5), marginLeft: 50 }}>Leagues and cups with fixtures and a points table</Text>
      <View style={{ gap: space(3) }}>
        <Card style={card}>
          <Field label="Tournament name" placeholder="e.g. Ramadan Cup" value={name} onChangeText={(t) => setName(t)} />
        </Card>
        <Card style={card}>
          <Field label="Overs per match" placeholder="10" keyboardType="number-pad" value={overs} onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))} />
        </Card>
        {savedTeams.length ? (
          <Card style={card}>
            <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>Pick from My Teams</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space(2) }}>
              {savedTeams.map((t) => {
                const on = picked.some((n) => n.toLowerCase() === t.name.toLowerCase());
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={t.name}
                    accessibilityState={{ checked: on }}
                    onPress={() => togglePicked(t.name)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 7,
                      paddingVertical: 5,
                      paddingLeft: 5,
                      paddingRight: 11,
                      borderRadius: radius.pill,
                      borderWidth: 1.5,
                      borderColor: on ? c.primary : c.line,
                      backgroundColor: on ? c.primarySoft : c.surface,
                      opacity: pressed ? 0.85 : 1,
                    })}
                  >
                    <TeamDot name={t.name} colour={t.colour} size={24} logoUrl={t.logoUrl} />
                    <Text style={{ fontSize: 13.5, fontWeight: on ? '800' : '600', color: on ? c.primary : c.text }}>{t.name}</Text>
                    {on ? <Ionicons name="checkmark-circle" size={16} color={c.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ color: c.muted, fontSize: 12, marginTop: space(2) }}>
              {picked.length ? `${String(picked.length)} picked — or type more below.` : 'Tap a team to add it, or type names below.'}
            </Text>
          </Card>
        ) : null}
        <Card style={card}>
          <Field label="Teams — one name per line" placeholder={'Gurmani Lions\nCity Strikers\nYoung Stars'} multiline style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }} value={teams} onChangeText={(t) => setTeams(t)} />
          <Text style={{ color: c.muted, fontSize: 12 }}>At least two teams. Fixtures are drawn round-robin.</Text>
        </Card>
        {error ? (
          <Text style={{ color: c.danger, fontWeight: '600', textAlign: 'center' }}>{error}</Text>
        ) : null}
        <Button title={busy ? 'Creating…' : 'Create tournament'} onPress={() => void create()} disabled={busy} />
      </View>
    </Screen>
  );
}
