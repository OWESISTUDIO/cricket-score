import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { oversText } from '@/engine/replay';
import type { MatchState } from '@/engine/types';
import { deleteMatch, stateOf, useMatches, type StoredMatch } from '@/store/matches';
import { parseJoinCode } from '@/team/protocol';
import { Button, Card, Screen, TeamDot } from '@/ui/kit';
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

const scoreOf = (m: StoredMatch, st: MatchState, side: 0 | 1) => {
  const inn = st.innings.find((i) => i.batting === side && i.order.length > 0);
  return inn ? { runs: `${String(inn.runs)}/${String(inn.wickets)}`, overs: oversText(inn.legalBalls, m.setup.rules.ballsPerOver) } : null;
};

function resultLine(m: StoredMatch, st: MatchState): string {
  const r = st.result;
  if (!r) return '';
  if (r.kind === 'won') return `${m.setup.teams[r.winner].name} ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'} se jeete`;
  return r.kind === 'tie' ? 'Match tie' : 'Natija nahi nikla';
}

/** A live match, broadcast style: the batting side's colour, the score big, who is in, and actions. */
function LiveCard({ m, width }: { m: StoredMatch; width: number }) {
  const st = stateOf(m);
  const inn = st.current;
  const started = inn.order.length > 0;
  const names = new Map(m.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bat = (id?: string | null) => {
    const b = inn.batters.find((x) => x.player === id);
    return b ? `${names.get(b.player) ?? ''} ${String(b.runs)}${b.out ? '' : '*'} (${String(b.balls)})` : '';
  };
  const batters = [bat(inn.striker), bat(inn.nonStriker)].filter(Boolean).join('   ·   ');
  const bpo = m.setup.rules.ballsPerOver;
  const crr = inn.legalBalls ? ((inn.runs * bpo) / inn.legalBalls).toFixed(2) : '0.00';
  const target = st.target;
  const need = target ? target - inn.runs : null;
  const left = m.setup.overs * bpo - inn.legalBalls;
  const sides: Array<0 | 1> = [m.setup.battingFirst, m.setup.battingFirst === 0 ? 1 : 0];

  return (
    <LinearGradient colors={['#101B3A', '#0B1226']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width, borderRadius: 24, overflow: 'hidden' }}>
      <View style={{ height: 4, backgroundColor: m.teamColours[inn.batting] }} />
      <Pressable onPress={() => router.push(`/match/${m.setup.id}`)} style={{ padding: space(5), gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E5383B', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFF' }} />
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11, letterSpacing: 1.5 }}>LIVE</Text>
          </View>
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: '600' }}>{m.setup.overs} overs</Text>
        </View>

        {sides.map((side) => {
          const s = scoreOf(m, st, side);
          const batting = started && inn.batting === side;
          return (
            <View key={side} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <TeamDot name={m.setup.teams[side].name} colour={m.teamColours[side]} size={36} />
              <Text style={{ flex: 1, color: batting ? '#FFF' : 'rgba(255,255,255,0.7)', fontWeight: batting ? '800' : '600', fontSize: 15, letterSpacing: 0.5 }} numberOfLines={1}>
                {m.setup.teams[side].name.toUpperCase()}
              </Text>
              {s ? (
                <Text style={{ color: '#FFF', fontWeight: '900', fontSize: batting ? 26 : 18 }}>
                  {s.runs}
                  <Text style={{ color: 'rgba(255,255,255,0.55)', fontWeight: '600', fontSize: 13 }}> ({s.overs})</Text>
                </Text>
              ) : (
                <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>{started ? 'Baqi' : ''}</Text>
              )}
            </View>
          );
        })}

        <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)' }} />
        {started ? (
          <>
            {batters ? <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }} numberOfLines={1}>{batters}</Text> : null}
            <Text style={{ color: '#FFC93C', fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
              {need !== null && need > 0 ? `${String(left)} balls mein ${String(need)} chahiye` : `CRR ${crr}`}
            </Text>
          </>
        ) : (
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Abhi shuru nahi hua — openers chunein</Text>
        )}

        <View style={{ flexDirection: 'row', gap: space(3), marginTop: space(1) }}>
          <Pressable onPress={() => router.push(`/match/${m.setup.id}`)} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#FFF', paddingVertical: 12, borderRadius: 999, opacity: pressed ? 0.85 : 1 })}>
            <Ionicons name="create" size={18} color="#101B3A" />
            <Text style={{ color: '#101B3A', fontWeight: '800' }}>Score karein</Text>
          </Pressable>
          <Pressable onPress={() => router.push(`/camera/${m.setup.id}`)} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E5383B', paddingVertical: 12, borderRadius: 999, opacity: pressed ? 0.85 : 1 })}>
            <Ionicons name="videocam" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Live camera</Text>
          </Pressable>
        </View>
      </Pressable>
    </LinearGradient>
  );
}

/** A finished match: both teams on their own lines (nothing cut short), the result, the date. */
function ResultCard({ m }: { m: StoredMatch }) {
  const c = useColors();
  const st = stateOf(m);
  const r = st.result;
  const winner = r?.kind === 'won' ? r.winner : null;
  const sides: Array<0 | 1> = [m.setup.battingFirst, m.setup.battingFirst === 0 ? 1 : 0];
  const when = new Date(m.updatedAt);
  return (
    <Pressable onPress={() => router.push(`/match/${m.setup.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card style={{ gap: space(2) }}>
        {sides.map((side) => {
          const s = scoreOf(m, st, side);
          const won = winner === side;
          return (
            <View key={side} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TeamDot name={m.setup.teams[side].name} colour={m.teamColours[side]} size={28} />
              <Text style={{ flex: 1, fontWeight: won ? '800' : '500', color: won ? c.text : c.muted }} numberOfLines={1}>
                {m.setup.teams[side].name}
              </Text>
              <Text style={{ fontWeight: won ? '800' : '600', color: won ? c.text : c.muted }}>
                {s ? `${s.runs} ` : '—'}
                {s ? <Text style={{ color: c.muted, fontWeight: '500', fontSize: 12 }}>({s.overs})</Text> : null}
              </Text>
            </View>
          );
        })}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space(1) }}>
          <Ionicons name="trophy" size={15} color={c.primary} />
          <Text style={{ flex: 1, color: c.primary, fontWeight: '700', fontSize: 13 }}>{resultLine(m, st)}</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>{when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Text>
          <Pressable hitSlop={10} accessibilityLabel="Aur options" onPress={() => askDelete(m.setup.id, m.setup.title)} style={{ paddingLeft: 6 }}>
            <Ionicons name="trash-outline" size={18} color={c.muted} />
          </Pressable>
        </View>
      </Card>
    </Pressable>
  );
}

/** A small round shortcut with its name under it. */
function Shortcut({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color={c.primary} />
      </View>
      <Text style={{ fontSize: 12, fontWeight: '600', color: c.text }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function Home() {
  const c = useColors();
  const wide = useWide();
  const { width } = useWindowDimensions();
  const matches = useMatches();
  const [code, setCode] = useState('');
  const [watchOpen, setWatchOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [allResults, setAllResults] = useState(false);
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const join = parseJoinCode(code);
  const canGo = cleanCode.length === 6 || !!join;
  const live = matches.filter((m) => !stateOf(m).result);
  const done = matches.filter((m) => !!stateOf(m).result).sort((a, b) => b.updatedAt - a.updatedAt);
  const cardW = wide ? 380 : Math.min(width - space(10), 460);
  const shownResults = allResults ? done : done.slice(0, 4);

  return (
    <Screen nav="home">
      {/* Header: the brand, then watch-by-code and settings. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space(5) }}>
        <View style={{ flex: 1 }}>{wide ? <Text style={{ fontWeight: '800', fontSize: 28 }}>Assalam-o-alaikum</Text> : <Brand small />}</View>
        <Pressable accessibilityLabel="Live code se match dekhein" onPress={() => setWatchOpen(true)} style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, marginRight: 8 }}>
          <Ionicons name="search" size={20} color={c.text} />
        </Pressable>
        <Pressable accessibilityLabel="Settings" onPress={() => router.push('/settings' as never)} style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
          <Ionicons name="settings-outline" size={20} color={c.text} />
        </Pressable>
      </View>

      {/* Live now. */}
      {live.length === 0 ? (
        <LinearGradient colors={['#101B3A', '#0B1226']} style={{ borderRadius: 24, padding: space(6), gap: space(3) }}>
          <Ionicons name="baseball-outline" size={30} color="#FFC93C" />
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 22 }}>{matches.length ? 'Abhi koi match nahi chal raha' : 'Pehla match banayein'}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.75)', lineHeight: 20 }}>Teams, overs aur toss — teen chhote qadam. Phir ball by ball score karein aur YouTube/Facebook par live dikhayein.</Text>
          <Pressable onPress={() => router.push('/new')} style={({ pressed }) => ({ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E5383B', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999, opacity: pressed ? 0.85 : 1 })}>
            <Ionicons name="add" size={20} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Naya match</Text>
          </Pressable>
        </LinearGradient>
      ) : (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + space(3)}
            decelerationRate="fast"
            contentContainerStyle={{ gap: space(3) }}
            onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (cardW + space(3))))}
            scrollEventThrottle={32}
          >
            {live.map((m) => (
              <LiveCard key={m.setup.id} m={m} width={cardW} />
            ))}
          </ScrollView>
          {live.length > 1 ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: space(3) }}>
              {live.map((m, i) => (
                <View key={m.setup.id} style={{ width: i === page ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i === page ? c.primary : c.line }} />
              ))}
            </View>
          ) : null}
        </View>
      )}

      {/* Shortcuts. */}
      <View style={{ flexDirection: 'row', marginTop: space(6), marginBottom: space(6) }}>
        <Shortcut icon="add-circle-outline" label="Naya match" onPress={() => router.push('/new')} />
        <Shortcut icon="people-outline" label="Code se judein" onPress={() => router.push('/join' as never)} />
        <Shortcut icon="trophy-outline" label="Tournament" onPress={() => router.replace('/tournaments' as never)} />
        <Shortcut icon="stats-chart-outline" label="Players" onPress={() => router.replace('/stats' as never)} />
      </View>

      {/* Recent results. */}
      {done.length ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space(3) }}>
            <Text style={{ flex: 1, fontWeight: '800', fontSize: 18 }}>Haal ke natije</Text>
            {done.length > 4 ? (
              <Pressable onPress={() => setAllResults((v) => !v)} hitSlop={8}>
                <Text style={{ color: c.primary, fontWeight: '700' }}>{allResults ? 'Kam dikhayein' : `Sab (${String(done.length)})`}</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={{ gap: space(3) }}>
            {shownResults.map((m) => (
              <ResultCard key={m.setup.id} m={m} />
            ))}
          </View>
        </>
      ) : null}

      {/* Room for the bottom bar, so it never covers the last card. */}
      <View style={{ height: 110 }} />

      <Modal visible={watchOpen} transparent animationType="fade" onRequestClose={() => setWatchOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.55)', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Band karein" onPress={() => setWatchOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(5), gap: space(3), maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Code se match kholein</Text>
            <Text style={{ color: c.muted }}>6 harf ka code: score dekhein. Lamba (16 harf) code: team ka doosra phone ban kar judein.</Text>
            <TextInput
              placeholder="Maslan K7PQ2M"
              placeholderTextColor={c.muted}
              autoCapitalize="characters"
              value={code}
              onChangeText={setCode}
              maxLength={20}
              style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.md, color: c.text, fontSize: 17, padding: 14, letterSpacing: 1 }}
            />
            <Button
              title={join ? 'Judein' : 'Dekhein'}
              disabled={!canGo}
              onPress={() => {
                setWatchOpen(false);
                if (join) router.push(`/remote/${join.liveCode}-${join.secret}` as never);
                else router.push(`/live/${cleanCode}`);
              }}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
