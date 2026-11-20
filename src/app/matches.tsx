import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { stateOf, useMatches } from '@/store/matches';
import { Empty, Screen, Segmented, Title } from '@/ui/kit';
import { LiveCard, ResultCard } from '@/ui/MatchCards';
import { Rise } from '@/ui/Motion';
import { useWide } from '@/ui/Nav';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

type Show = 'all' | 'live' | 'done';

/** Every match on this phone in one place: live ones first, then finished; search by team. */
export default function Matches() {
  const c = useColors();
  const wide = useWide();
  const { width } = useWindowDimensions();
  const matches = useMatches();
  const { show: asked } = useLocalSearchParams<{ show?: Show }>();
  const [show, setShow] = useState<Show>(asked === 'live' || asked === 'done' ? asked : 'all');
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const hit = (title: string, a: string, b: string) => !needle || [title, a, b].some((s) => s.toLowerCase().includes(needle));
  const shown = matches.filter((m) => hit(m.setup.title, m.setup.teams[0].name, m.setup.teams[1].name)).sort((a, b) => b.updatedAt - a.updatedAt);
  const live = shown.filter((m) => !stateOf(m).result);
  const done = shown.filter((m) => !!stateOf(m).result);
  const cardW = wide ? 640 : width - space(10);

  return (
    <Screen nav="matches">
      <Title sub={`${String(matches.length)} on this phone`}>Matches</Title>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 14, marginBottom: space(3) }}>
        <Ionicons name="search" size={18} color={c.muted} />
        <TextInput placeholder="Search a team" placeholderTextColor={c.muted} value={q} onChangeText={setQ} style={{ flex: 1, paddingVertical: 12, color: c.text, fontSize: 15 }} />
      </View>
      <Segmented<Show>
        value={show}
        onChange={setShow}
        options={[
          { value: 'all', label: 'All' },
          { value: 'live', label: `Live ${String(live.length)}` },
          { value: 'done', label: `Finished ${String(done.length)}` },
        ]}
      />
      <View style={{ gap: space(3), marginTop: space(4) }}>
        {show !== 'done' &&
          live.map((m) => <LiveCard key={m.setup.id} m={m} width={cardW} compact />)}
        {show !== 'live' &&
          done.map((m, i) => (
            <Rise key={m.setup.id} i={i + live.length}>
              <ResultCard m={m} wide />
            </Rise>
          ))}
        {(show === 'live' ? live : show === 'done' ? done : shown).length === 0 ? <Empty emoji={needle ? '🔍' : '🏏'} title={needle ? 'No match found' : 'No matches yet'} text={needle ? 'Try another team name.' : 'Tap + to start one.'} /> : null}
      </View>
      <Pressable onPress={() => router.push('/stats' as never)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space(5), padding: space(4), borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.surface2 : c.surface })}>
        <Ionicons name="podium" size={20} color={c.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700' }}>Player rankings</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>Top run scorers and wicket takers</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Pressable>
      <View style={{ height: 110 }} />
    </Screen>
  );
}
