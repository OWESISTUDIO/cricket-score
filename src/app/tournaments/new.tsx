import { router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { View } from 'react-native';
import { createTournament } from '@/store/tournaments';
import { Button, Card, Field, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the form, like Home and My Teams. */
const STADIUM = require('../../../assets/images/stadium-blue.jpg') as number;

/**
 * A tournament, made by hand: a name, overs, and one team per line. Fixtures are drawn
 * round-robin and the new tournament opens straight away.
 */
export default function NewTournament() {
  const c = useColors();
  const dark = useIsDark();
  const [name, setName] = useState('');
  const [overs, setOvers] = useState('10');
  const [teams, setTeams] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  return (
    <Screen>
      <Title sub="Leagues and cups with fixtures and a points table">New tournament</Title>
      {/* Crisp stadium behind the form, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
      <View style={{ gap: space(3) }}>
        <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(1) }}>
          <Field label="Tournament name" placeholder="e.g. Ramadan Cup" value={name} onChangeText={(t) => setName(t)} />
        </Card>
        <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(1) }}>
          <Field label="Overs per match" placeholder="10" keyboardType="number-pad" value={overs} onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))} />
        </Card>
        <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(1) }}>
          <Field label="Teams — one name per line" placeholder={'Gurmani Lions\nCity Strikers\nYoung Stars'} multiline style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }} value={teams} onChangeText={(t) => setTeams(t)} />
          <Text style={{ color: c.muted, fontSize: 12 }}>At least two teams. Fixtures are drawn round-robin.</Text>
        </Card>
        {error ? (
          <Text style={{ color: c.danger, fontWeight: '600', textAlign: 'center' }}>{error}</Text>
        ) : null}
        <Button title={busy ? 'Creating…' : 'Create tournament'} onPress={() => void create()} disabled={busy} />
      </View>
      </View>
    </Screen>
  );
}
