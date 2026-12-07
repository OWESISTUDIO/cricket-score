import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { createTournament } from '@/store/tournaments';
import { AppHeader } from '@/ui/AppHeader';
import { Button, Card, Field, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * A tournament, made by hand: a name, overs, and one team per line. Fixtures are drawn
 * round-robin and the new tournament opens straight away.
 */
export default function NewTournament() {
  const c = useColors();
  const [name, setName] = useState('');
  const [overs, setOvers] = useState('10');
  const [teams, setTeams] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/tournaments' as never));

  const create = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const t = await createTournament(name, Number(overs), teams.split('\n'));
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
      <AppHeader />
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
