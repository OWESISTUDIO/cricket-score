import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import { AppHeader } from '@/ui/AppHeader';
import { useDirectory } from '@/live/useDirectory';
import type { PublicCard } from '@/live/sync';
import { matchBucket } from '@/home/sections';
import { deleteMatch, stateOf, useMatches } from '@/store/matches';
import { Empty, Screen, Segmented } from '@/ui/kit';
import { MatchListCard, type MatchListBucket } from '@/ui/MatchCards';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

type Filter = 'all' | MatchListBucket;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All Matches' },
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
];

/**
 * My Matches, like the Gemini design: navy header, back + title, filter pills
 * (All Matches / Live / Upcoming / Completed), a search bar, and one card per match
 * with its status badge, score or VS, and a View Details button. The pills ARE the
 * filters — there is no funnel icon. Search only matches team names.
 *
 * The buckets are the old sections, now as filters: upcoming = not a ball bowled yet,
 * live = balls bowled and no result, completed = finished with a result.
 */
export default function Matches() {
  const c = useColors();
  const matches = useMatches();
  const { show: asked } = useLocalSearchParams<{ show?: 'everyone' }>();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [whose, setWhose] = useState<'mine' | 'everyone'>(asked === 'everyone' ? 'everyone' : 'mine');
  const everyone = useDirectory(whose === 'everyone');
  const needle = q.trim().toLowerCase();
  const hit = (title: string, a: string, b: string) => !needle || [title, a, b].some((s) => s.toLowerCase().includes(needle));
  const shown = matches.filter((m) => hit(m.setup.title, m.setup.teams[0].name, m.setup.teams[1].name)).sort((a, b) => b.updatedAt - a.updatedAt);
  // One replay per match, then the bucket: a match with no events is upcoming, one with
  // events and no result is live, one with a result is completed.
  const bucketed = shown.map((m) => {
    const bucket = matchBucket(m.events.length, !!stateOf(m).result, m.startedAt != null);
    return { m, bucket: bucket === 'scheduled' ? 'upcoming' : bucket === 'finished' ? 'completed' : ('live' as MatchListBucket) };
  });
  const visible = filter === 'all' ? bucketed : bucketed.filter((x) => x.bucket === filter);
  // Long press: choose matches (one, several or all) and delete them together.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s ?? []);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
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
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen nav="matches">
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>My Matches</Text>
      </View>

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

      {whose === 'everyone' ? (
        <EveryoneList cards={everyone.cards.filter((x) => hit(x.title, x.teams[0].name, x.teams[1].name))} connected={everyone.connected} />
      ) : (
        <>
          {/* All four pills fit on one row, like the image — no scrolling, no cut-off pill. */}
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: space(3) }}>
            {FILTERS.map((f) => {
              const on = filter === f.value;
              return (
                <Pressable key={f.value} accessibilityRole="tab" accessibilityLabel={f.label} accessibilityState={{ selected: on }} onPress={() => setFilter(f.value)} style={({ pressed }) => ({ alignItems: 'center', paddingHorizontal: 10, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.surface, borderWidth: 1, borderColor: on ? c.primary : c.line, opacity: pressed ? 0.85 : 1 })}>
                  <Text numberOfLines={1} style={{ color: on ? c.onPrimary : c.text, fontWeight: on ? '800' : '600', fontSize: 12.5 }}>{f.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 14, marginBottom: space(3) }}>
            <Ionicons name="search" size={18} color={c.muted} />
            <TextInput placeholder="Search matches..." placeholderTextColor={c.muted} value={q} onChangeText={setQ} style={{ flex: 1, paddingVertical: 12, color: c.text, fontSize: 15 }} />
            {q ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQ('')}>
                <Ionicons name="close-circle" size={18} color={c.muted} />
              </Pressable>
            ) : null}
          </View>

          {picked ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: space(3), backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={{ flex: 1, fontWeight: '800' }}>{picked.size} selected</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Select all" hitSlop={8} onPress={() => setPicked(new Set(visible.map((x) => x.m.setup.id)))}>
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

          {visible.length ? (
            <View style={{ gap: space(3) }}>
              {visible.map(({ m, bucket }) => (
                <SelectWrap key={m.setup.id} on={picked?.has(m.setup.id)} onTap={tap(m.setup.id)}>
                  <MatchListCard m={m} bucket={bucket} selected={picked?.has(m.setup.id)} onLongPress={() => toggle(m.setup.id)} />
                </SelectWrap>
              ))}
            </View>
          ) : (
            <Empty emoji={needle ? '🔍' : '🏏'} title={needle ? 'No match found' : filter === 'all' ? 'No matches yet' : `No ${filter} matches`} text={needle ? 'Try another team name.' : filter === 'all' ? 'Tap NEW on Home to start one.' : 'Try another filter.'} />
          )}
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
