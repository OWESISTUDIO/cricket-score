import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { oversText } from '@/engine/replay';
import { stateOf, useMatches } from '@/store/matches';
import { Button, Card, Empty, Field, Screen, Title } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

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
          {matches.map((m) => {
            const st = stateOf(m);
            const [a, b] = m.setup.teams;
            const line = st.innings
              .map((i) => `${m.setup.teams[i.batting].short} ${String(i.runs)}/${String(i.wickets)} (${oversText(i.legalBalls, m.setup.rules.ballsPerOver)})`)
              .join('  ·  ');
            return (
              <Pressable key={m.setup.id} onPress={() => router.push(`/match/${m.setup.id}`)}>
                <Card style={{ borderLeftWidth: 5, borderLeftColor: m.teamColours[st.current.batting] }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: c.text, fontWeight: '700', fontSize: 16, flex: 1 }} numberOfLines={1}>
                      {a.name} vs {b.name}
                    </Text>
                    <Text style={{ color: st.result ? c.muted : c.danger, fontWeight: '700', fontSize: 12 }}>
                      {st.result ? 'KHATAM' : '● LIVE'}
                    </Text>
                  </View>
                  <Text style={{ color: c.muted, marginTop: 6 }}>{line || 'Abhi shuru nahi hua'}</Text>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
