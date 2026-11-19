import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { createTournament, useTournaments } from '@/store/tournaments';
import { Button, Card, Empty, Field, Screen, Title } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** All tournaments, and a short form to start one: name, overs, team names (one per line). */
export default function Tournaments() {
  const c = useColors();
  const all = useTournaments();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [overs, setOvers] = useState('10');
  const [teams, setTeams] = useState('');
  const [error, setError] = useState<string | null>(null);

  const teamNames = teams.split('\n').map((t) => t.trim()).filter(Boolean);
  const create = async () => {
    const n = Number(overs);
    if (!name.trim()) return setError('Tournament ka naam likhein.');
    if (!Number.isInteger(n) || n < 1 || n > 50) return setError('1 se 50 over likhein.');
    if (teamNames.length < 2) return setError('Kam az kam 2 teams likhein (har line par ek).');
    if (new Set(teamNames.map((t) => t.toLowerCase())).size !== teamNames.length) return setError('Do teams ka ek hi naam hai.');
    const t = await createTournament(name, n, teamNames);
    router.push({ pathname: '/tournaments/[id]', params: { id: t.id } });
  };

  return (
    <Screen nav="tournaments">
      <Title sub="Fixtures khud banenge, points table khud bharegi.">Tournaments</Title>
      {creating ? (
        <Card style={{ marginBottom: space(5) }}>
          <Field label="Tournament ka naam" placeholder="Maslan: Ramzan Cup" value={name} onChangeText={setName} />
          <Field label="Kitne over" keyboardType="number-pad" value={overs} onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))} />
          <Field
            label={`Teams (har line par ek) — ${String(teamNames.length)} teams`}
            placeholder={'Gurmani Lions\nCity Strikers\nRiver Kings'}
            multiline
            style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }}
            value={teams}
            onChangeText={setTeams}
          />
          {error ? <Text style={{ color: c.danger, marginBottom: space(3) }}>{error}</Text> : null}
          <Button title="Tournament banayein" onPress={create} />
          <Button title="Band karein" tone="ghost" onPress={() => setCreating(false)} style={{ marginTop: space(2) }} />
        </Card>
      ) : all.length ? (
        <Button title="+ Naya tournament" onPress={() => setCreating(true)} style={{ marginBottom: space(5) }} />
      ) : null}
      {creating ? null : all.length === 0 ? (
        <Card>
          <Empty
            emoji="🏆"
            title="Abhi koi tournament nahi"
            text="Teams likhein — har team ka har team se match aur points table khud ban jayenge."
            action={<Button title="Pehla tournament banayein" onPress={() => setCreating(true)} />}
          />
        </Card>
      ) : (
        <View style={{ gap: space(3) }}>
          {all.map((t) => {
            const played = t.fixtures.filter((f) => f.matchId).length;
            return (
              <Pressable key={t.id} onPress={() => router.push({ pathname: '/tournaments/[id]', params: { id: t.id } })}>
                <Card>
                  <Text style={{ color: c.text, fontWeight: '800', fontSize: 16 }}>{t.name}</Text>
                  <Text style={{ color: c.muted, marginTop: 4 }}>
                    {t.teams.length} teams · {t.overs} over · {played}/{t.fixtures.length} matches
                  </Text>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
