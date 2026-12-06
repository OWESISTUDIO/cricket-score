import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { useDirectory } from '@/live/useDirectory';
import type { PublicCard } from '@/live/sync';
import { deleteMatch, stateOf, useMatches } from '@/store/matches';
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
  const { show: asked } = useLocalSearchParams<{ show?: Show | 'everyone' }>();
  const [show, setShow] = useState<Show>(asked === 'live' || asked === 'done' ? asked : 'all');
  const [q, setQ] = useState('');
  const [whose, setWhose] = useState<'mine' | 'everyone'>(asked === 'everyone' ? 'everyone' : 'mine');
  const everyone = useDirectory(whose === 'everyone');
  const needle = q.trim().toLowerCase();
  const hit = (title: string, a: string, b: string) => !needle || [title, a, b].some((s) => s.toLowerCase().includes(needle));
  const shown = matches.filter((m) => hit(m.setup.title, m.setup.teams[0].name, m.setup.teams[1].name)).sort((a, b) => b.updatedAt - a.updatedAt);
  const live = shown.filter((m) => !stateOf(m).result);
  const done = shown.filter((m) => !!stateOf(m).result);
  const cardW = wide ? 640 : width - space(10);
  // Long press: choose matches (one, several or all) and delete them together.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s ?? []);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const visible = [...(show !== 'done' ? live : []), ...(show !== 'live' ? done : [])];
  const removePicked = () => {
    const ids = [...(picked ?? [])];
    if (!ids.length) return;
    const go = () => {
      for (const id of ids) void deleteMatch(id);
      setPicked(null);
    };
    const text = `Delete ${String(ids.length)} match${ids.length === 1 ? '' : 'es'}? This cannot be undone.`;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(text)) go();
      return;
    }
    Alert.alert('Delete?', text, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };
  const tap = (id: string) => (picked ? () => toggle(id) : undefined);

  return (
    <Screen nav="matches">
      <Title sub={whose === 'mine' ? `${String(matches.length)} on this phone` : 'Live now, from every app user'}>Matches</Title>
      <View style={{ marginBottom: space(3) }}>
        <Segmented<'mine' | 'everyone'>
          value={whose}
          onChange={setWhose}
          options={[
            { value: 'mine', label: 'My matches' },
            { value: 'everyone', label: 'Everyone' },
          ]}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 14, marginBottom: space(3) }}>
        <Ionicons name="search" size={18} color={c.muted} />
        <TextInput placeholder="Search a team" placeholderTextColor={c.muted} value={q} onChangeText={setQ} style={{ flex: 1, paddingVertical: 12, color: c.text, fontSize: 15 }} />
      </View>
      {picked && whose === 'mine' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: space(3), backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text style={{ flex: 1, fontWeight: '800' }}>{picked.size} selected</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Select all" hitSlop={8} onPress={() => setPicked(new Set(visible.map((m) => m.setup.id)))}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>All</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Delete selected" hitSlop={8} onPress={removePicked} style={{ backgroundColor: c.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Delete</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel selection" hitSlop={8} onPress={() => setPicked(null)}>
            <Ionicons name="close" size={20} color={c.muted} />
          </Pressable>
        </View>
      ) : null}
      {whose === 'everyone' ? (
        <EveryoneList cards={everyone.cards.filter((x) => hit(x.title, x.teams[0].name, x.teams[1].name))} connected={everyone.connected} />
      ) : (
      <>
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
          live.map((m) => (
            <SelectWrap key={m.setup.id} on={picked?.has(m.setup.id)} onTap={tap(m.setup.id)}>
              <LiveCard m={m} width={cardW} compact selected={picked?.has(m.setup.id)} onLongPress={() => toggle(m.setup.id)} />
            </SelectWrap>
          ))}
        {show !== 'live' &&
          done.map((m, i) => (
            <Rise key={m.setup.id} i={i + live.length}>
              <SelectWrap on={picked?.has(m.setup.id)} onTap={tap(m.setup.id)}>
                <ResultCard m={m} wide selected={picked?.has(m.setup.id)} onLongPress={() => toggle(m.setup.id)} />
              </SelectWrap>
            </Rise>
          ))}
        {(show === 'live' ? live : show === 'done' ? done : shown).length === 0 ? <Empty emoji={needle ? '🔍' : '🏏'} title={needle ? 'No match found' : 'No matches yet'} text={needle ? 'Try another team name.' : 'Tap + to start one.'} /> : null}
      </View>
      </>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Player rankings" onPress={() => router.push('/stats' as never)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space(5), padding: space(4), borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.surface2 : c.surface })}>
        <Ionicons name="podium" size={20} color={c.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700' }}>Player rankings</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>Top run scorers and wicket takers</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Pressable>
    </Screen>
  );
}

/** Everyone's live matches: who plays whom, the score, where to watch; a tap opens the live score. */
function EveryoneList({ cards, connected }: { cards: PublicCard[]; connected: boolean }) {
  const c = useColors();
  if (!cards.length) {
    return <Empty emoji={connected ? '🏏' : '📡'} title={connected ? 'No live matches right now' : 'Connecting…'} text={connected ? 'Matches show here while someone is scoring them.' : 'Looking for live matches.'} />;
  }
  return (
    <View style={{ gap: space(2), marginTop: space(2) }}>
      {cards.map((x) => (
        <Pressable accessibilityRole="button" accessibilityLabel={`${x.teams[0].name} vs ${x.teams[1].name}`} key={x.code} onPress={() => router.push(`/live/${x.code}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? '#16244A' : '#101B3A', borderRadius: 18, paddingHorizontal: space(4), paddingVertical: 14 })}>
          <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: x.teams[0].colour }} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
              {x.teams[0].name} <Text style={{ color: 'rgba(255,255,255,0.5)', fontWeight: '600' }}>vs</Text> {x.teams[1].name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E5383B', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFF' }} />
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 10, letterSpacing: 1 }}>LIVE</Text>
              </View>
              <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: '600' }}>{x.overs} overs</Text>
              {x.watch?.[0] ? <Ionicons name="logo-youtube" size={15} color="#FF4D4D" /> : null}
              {x.watch?.[1] ? <Ionicons name="logo-facebook" size={15} color="#5B9BFF" /> : null}
            </View>
          </View>
          {x.score ? <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 15 }}>{x.score.replace(/^\S+ /, '')}</Text> : null}
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </Pressable>
      ))}
    </View>
  );
}

/** While choosing, a tap toggles the match instead of opening it; a tick shows it is chosen. */
function SelectWrap({ on, onTap, children }: { on: boolean | undefined; onTap: (() => void) | undefined; children: React.ReactNode }) {
  return (
    <View>
      {children}
      {onTap ? <Pressable accessibilityLabel={on ? 'Unselect' : 'Select'} onPress={onTap} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
      {on ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={16} color="#3A2A00" />
        </View>
      ) : null}
    </View>
  );
}
