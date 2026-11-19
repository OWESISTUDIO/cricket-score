import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { oversText } from '@/engine/replay';
import { deleteMatch, stateOf, useMatches } from '@/store/matches';
import { Button, Card, Empty, Field, Screen, Title } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Delete needs a confirmation; on the web the browser's own confirm box is used. */
function askDelete(id: string, title: string): void {
  const go = () => void deleteMatch(id);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`"${title}" delete karein? Yeh wapas nahi aayega.`)) go();
    return;
  }
  Alert.alert('Match delete karein?', `"${title}" aur us ka saara score hamesha ke liye mit jayega.`, [
    { text: 'Nahi', style: 'cancel' },
    { text: 'Haan, mita dein', style: 'destructive', onPress: go },
  ]);
}

export default function Home() {
  const c = useColors();
  const matches = useMatches();
  const [code, setCode] = useState('');
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    <Screen>
      <Title sub="Score karein, live dikhayein, aur share karein.">Assalam-o-alaikum</Title>

      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Button title="+ Naya match" style={{ flex: 2 }} onPress={() => router.push('/new')} />
        <Button title="📊 Players" tone="secondary" style={{ flex: 1 }} onPress={() => router.push('/stats')} />
      </View>
      <Button title="🏆 Tournaments" tone="secondary" style={{ marginTop: space(3) }} onPress={() => router.push('/tournaments' as never)} />

      <Card style={{ marginTop: space(5) }}>
        <Text style={{ color: c.text, fontWeight: '700', fontSize: 16, marginBottom: space(3) }}>Live match dekhein</Text>
        <Field
          label="Match code"
          placeholder="Maslan: K7PQ2M"
          autoCapitalize="characters"
          value={code}
          onChangeText={setCode}
          maxLength={8}
        />
        <Button
          title="Dekhein"
          tone="secondary"
          disabled={cleanCode.length !== 6}
          onPress={() => router.push(`/live/${cleanCode}`)}
        />
      </Card>

      <Text style={{ color: c.text, fontWeight: '800', fontSize: 18, marginTop: space(8), marginBottom: space(3) }}>
        Mere matches
      </Text>
      {matches.length === 0 ? (
        <Card>
          <Empty emoji="🏏" title="Abhi koi match nahi" text="Naya match banayein — teams, overs, aur toss. Phir ball by ball score karein." />
        </Card>
      ) : (
        <View style={{ gap: space(3) }}>
          {(['live', 'done'] as const).map((group) => {
            const items = matches.filter((m) => (stateOf(m).result ? 'done' : 'live') === group);
            if (items.length === 0) return null;
            return (
              <View key={group} style={{ gap: space(3) }}>
                <Text style={{ color: c.muted, fontWeight: '700', fontSize: 12, marginTop: group === 'done' ? space(3) : 0 }}>
                  {group === 'live' ? 'JAARI' : 'KHATAM'} ({items.length})
                </Text>
                {items.map((m) => {
                  const st = stateOf(m);
                  const [a, b] = m.setup.teams;
                  const line = st.innings
                    .filter((i) => i.order.length > 0)
                    .map((i) => `${m.setup.teams[i.batting].short} ${String(i.runs)}/${String(i.wickets)} (${oversText(i.legalBalls, m.setup.rules.ballsPerOver)})`)
                    .join('  ·  ');
                  const r = st.result;
                  return (
                    <Pressable key={m.setup.id} onPress={() => router.push(`/match/${m.setup.id}`)} onLongPress={() => askDelete(m.setup.id, m.setup.title)}>
                      <Card style={{ borderLeftWidth: 5, borderLeftColor: m.teamColours[st.current.batting] }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                          <Text style={{ color: c.text, fontWeight: '700', fontSize: 16, flex: 1 }} numberOfLines={1}>
                            {a.name} vs {b.name}
                          </Text>
                          {!r ? <Text style={{ color: c.danger, fontWeight: '700', fontSize: 12 }}>● LIVE</Text> : null}
                        </View>
                        <Text style={{ color: c.muted, marginTop: 6 }}>{line || 'Abhi shuru nahi hua'}</Text>
                        {r?.kind === 'won' ? (
                          <Text style={{ color: c.primary, fontWeight: '700', marginTop: 4 }}>
                            🏆 {m.setup.teams[r.winner].name} · {r.margin} {r.by === 'runs' ? 'run' : 'wicket'} se
                          </Text>
                        ) : null}
                      </Card>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>Match delete karne ke liye us par der tak dabayein.</Text>
        </View>
      )}
    </Screen>
  );
}
