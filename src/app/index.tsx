import { Ionicons } from '@expo/vector-icons';
import { parseJoinCode } from '@/team/protocol';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { oversText } from '@/engine/replay';
import type { MatchState } from '@/engine/types';
import { deleteMatch, stateOf, useMatches, type StoredMatch } from '@/store/matches';
import { Card, Empty, LiveBadge, Screen, Section, TeamDot } from '@/ui/kit';
import { Brand, useWide } from '@/ui/Nav';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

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

/** One side's line on a match card: badge, name, score if it has batted. */
function TeamLine({ m, st, side }: { m: StoredMatch; st: MatchState; side: 0 | 1 }) {
  const c = useColors();
  const team = m.setup.teams[side];
  const inn = st.innings.find((i) => i.batting === side && i.order.length > 0);
  const batting = !st.result && st.current.batting === side && st.current.order.length > 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <TeamDot name={team.name} colour={m.teamColours[side]} size={38} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontWeight: batting ? '700' : '500', fontSize: 15, letterSpacing: 0.3 }} numberOfLines={1}>
          {team.name.toUpperCase()}
        </Text>
        {inn ? (
          <Text style={{ color: c.text, fontWeight: '800', fontSize: 20 }}>
            {inn.runs}/{inn.wickets}{' '}
            <Text style={{ color: c.muted, fontWeight: '500', fontSize: 14 }}>({oversText(inn.legalBalls, m.setup.rules.ballsPerOver)} ov)</Text>
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function resultLine(m: StoredMatch, st: MatchState): string {
  const r = st.result;
  if (!r) return m.setup.title;
  if (r.kind === 'won') return `${m.setup.teams[r.winner].name} jeet gaye · ${String(r.margin)} ${r.by === 'runs' ? 'run' : 'wicket'} se`;
  return r.kind === 'tie' ? 'Match tie' : 'Natija nahi nikla';
}

function MatchCard({ m, width }: { m: StoredMatch; width?: number }) {
  const c = useColors();
  const st = stateOf(m);
  const live = !st.result;
  return (
    <Pressable
      onPress={() => router.push(`/match/${m.setup.id}`)}
      onLongPress={() => askDelete(m.setup.id, m.setup.title)}
      style={({ pressed }) => ({ width, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <Card style={{ gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {live ? <LiveBadge small /> : <Text style={{ color: c.muted, fontWeight: '700', fontSize: 11, letterSpacing: 1.2 }}>KHATAM</Text>}
          <Text style={{ color: c.muted, fontSize: 12 }}>{m.setup.overs} overs</Text>
        </View>
        <TeamLine m={m} st={st} side={m.setup.battingFirst} />
        <TeamLine m={m} st={st} side={m.setup.battingFirst === 0 ? 1 : 0} />
        <Text style={{ color: live ? c.muted : c.primary, fontWeight: live ? '500' : '700', fontSize: 13 }} numberOfLines={1}>
          {live
            ? st.current.order.length
              ? `${m.setup.teams[st.current.batting].short} batting · ${oversText(st.current.legalBalls, m.setup.rules.ballsPerOver)} ov`
              : 'Abhi shuru nahi hua'
            : resultLine(m, st)}
        </Text>
      </Card>
    </Pressable>
  );
}

/** A finished match as one calm row: both team dots, the result, both scores. */
function DoneRow({ m }: { m: StoredMatch }) {
  const c = useColors();
  const st = stateOf(m);
  const bpo = m.setup.rules.ballsPerOver;
  const scores = st.innings
    .filter((i) => i.order.length > 0)
    .map((i) => `${m.setup.teams[i.batting].short} ${String(i.runs)}/${String(i.wickets)} (${oversText(i.legalBalls, bpo)})`)
    .join('  ·  ');
  return (
    <Pressable
      onPress={() => router.push(`/match/${m.setup.id}`)}
      onLongPress={() => askDelete(m.setup.id, m.setup.title)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 52, height: 34 }}>
        <View style={{ position: 'absolute', left: 0 }}>
          <TeamDot name={m.setup.teams[0].name} colour={m.teamColours[0]} size={34} />
        </View>
        <View style={{ position: 'absolute', left: 18, borderRadius: 18, borderWidth: 2, borderColor: c.surface }}>
          <TeamDot name={m.setup.teams[1].name} colour={m.teamColours[1]} size={32} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
          {resultLine(m, st)}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
          {scores}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.muted} />
    </Pressable>
  );
}

/** A big tappable tile: New Match, Tournament. */
function Tile({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <Card style={{ alignItems: 'flex-start', gap: 14, paddingVertical: space(5) }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={24} color={c.primary} />
        </View>
        <Text style={{ color: c.text, fontWeight: '700', fontSize: 16 }}>{label}</Text>
      </Card>
    </Pressable>
  );
}

export default function Home() {
  const c = useColors();
  const wide = useWide();
  const matches = useMatches();
  const [code, setCode] = useState('');
  const [watchOpen, setWatchOpen] = useState(false);
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const join = parseJoinCode(code);
  const canGo = cleanCode.length === 6 || !!join;
  const live = matches.filter((m) => !stateOf(m).result);
  const done = matches.filter((m) => !!stateOf(m).result);

  return (
    <Screen nav="home">
      {/* Header: brand pill and actions pill */}
      {!wide ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), marginBottom: space(5) }}>
          <View style={{ flex: 1, backgroundColor: c.glass, borderColor: c.glassEdge, borderWidth: 1, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 14 }}>
            <Brand small />
          </View>
          <View style={{ flexDirection: 'row', gap: 4, backgroundColor: c.glass, borderColor: c.glassEdge, borderWidth: 1, borderRadius: radius.pill, padding: 4 }}>
            <Pressable accessibilityLabel="Live match dekhein" onPress={() => setWatchOpen(true)} style={{ padding: 8 }}>
              <Ionicons name="radio-outline" size={23} color={c.live} />
            </Pressable>
            <Pressable accessibilityLabel="Players" onPress={() => router.replace('/stats' as never)} style={{ padding: 8 }}>
              <Ionicons name="stats-chart-outline" size={22} color={c.text} />
            </Pressable>
          </View>
        </View>
      ) : (
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 30, marginBottom: space(2) }}>Assalam-o-alaikum</Text>
      )}

      <Modal visible={watchOpen} transparent animationType="fade" onRequestClose={() => setWatchOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.55)', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Band karein" onPress={() => setWatchOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(5), gap: space(3), maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Live match dekhein</Text>
            <Text style={{ color: c.muted }}>6 harf ka code: score dekhein. Lamba (16 harf) code: team ka doosra phone ban kar judein.</Text>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <Ionicons name="radio-outline" size={22} color={c.live} />
        <TextInput
          placeholder="Live code daalein — maslan K7PQ2M"
          placeholderTextColor={c.muted}
          autoCapitalize="characters"
          value={code}
          onChangeText={setCode}
          maxLength={20}
          style={{ flex: 1, color: c.text, fontSize: 15, paddingVertical: 8 }}
        />
        <Pressable
          disabled={!canGo}
          onPress={() => (join ? router.push(`/remote/${join.liveCode}-${join.secret}` as never) : router.push(`/live/${cleanCode}`))}
          style={{ backgroundColor: canGo ? c.live : c.surface2, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 9 }}
        >
          <Text style={{ color: canGo ? '#FFFFFF' : c.muted, fontWeight: '700' }}>{join ? 'Judein' : 'Dekhein'}</Text>
        </Pressable>
      </Card>
          </View>
        </View>
      </Modal>

      <View style={{ flexDirection: 'row', gap: space(3), marginBottom: space(2) }}>
        <Pressable
          accessibilityLabel="Code se judein"
          onPress={() => router.push('/join' as never)}
          style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: space(4), borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="people" size={22} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800' }}>Code se judein</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>Doosre phone se scoring / camera</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings' as never)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, padding: space(4), borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="settings-sharp" size={22} color={c.text} />
          <Text style={{ fontWeight: '800' }}>Settings</Text>
        </Pressable>
      </View>

      <Section title="Live Matches" />
      {live.length === 0 ? (
        <Card>
          <Empty emoji="🏏" title="Abhi koi match nahi chal raha" text="Naya match banayein — teams, overs aur toss. Phir ball by ball score karein aur live dikhayein." />
        </Card>
      ) : wide ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(4) }}>
          {live.map((m) => (
            <MatchCard key={m.setup.id} m={m} width={320} />
          ))}
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingRight: space(4) }} style={{ marginHorizontal: -space(5), paddingLeft: space(5) }}>
          {live.map((m) => (
            <MatchCard key={m.setup.id} m={m} width={300} />
          ))}
        </ScrollView>
      )}

      <View style={{ flexDirection: 'row', gap: space(3), marginTop: space(5) }}>
        <Tile icon="add-circle-outline" label="Naya Match" onPress={() => router.push('/new')} />
        <Tile icon="trophy-outline" label="Tournament" onPress={() => router.replace('/tournaments' as never)} />
      </View>

      {done.length ? (
        <>
          <Section title="Khatam Hue Matches" />
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {done.map((m, i) => (
              <View key={m.setup.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <DoneRow m={m} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      {matches.length ? (
        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: space(4) }}>Match delete karne ke liye us par der tak dabayein.</Text>
      ) : null}
    </Screen>
  );
}
