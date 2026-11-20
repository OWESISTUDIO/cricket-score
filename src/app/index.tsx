import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { scoreModel } from '@/design/scoreModel';
import { oversText } from '@/engine/replay';
import { playerStats } from '@/engine/stats';
import type { MatchState } from '@/engine/types';
import { deleteMatch, stateOf, useMatches, type StoredMatch } from '@/store/matches';
import { parseJoinCode } from '@/team/protocol';
import { Button, Screen, TeamDot } from '@/ui/kit';
import { useWide } from '@/ui/Nav';
import { Pulse, Rise, Shine, Squish, useCountUp } from '@/ui/Motion';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

const GOLD = '#FFC93C';
const NAVY = '#101B3A';
const EMBLEM = require('../../assets/images/intro-emblem.png') as number;

/** Delete needs a confirmation; on the web the browser's own confirm box is used. */
function askDelete(id: string, title: string): void {
  const go = () => void deleteMatch(id);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`Delete "${title}"? This cannot be undone.`)) go();
    return;
  }
  Alert.alert('Delete match?', `"${title}" and its score will be deleted for good.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: go },
  ]);
}

const scoreOf = (m: StoredMatch, st: MatchState, side: 0 | 1) => {
  const inn = st.innings.find((i) => i.batting === side && i.order.length > 0);
  return inn ? { runs: `${String(inn.runs)}/${String(inn.wickets)}`, overs: oversText(inn.legalBalls, m.setup.rules.ballsPerOver) } : null;
};

function resultLine(m: StoredMatch, st: MatchState): string {
  const r = st.result;
  if (!r) return '';
  if (r.kind === 'won') return `${m.setup.teams[r.winner].name} won by ${String(r.margin)} ${r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets'}`;
  return r.kind === 'tie' ? 'Match tied' : 'No result';
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** A round glass button for the hero. */
function GlassButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Squish accessibilityLabel={label} onPress={onPress} style={styles.glassBtn}>
      <Ionicons name={icon} size={20} color="#FFF" />
    </Squish>
  );
}

function Stat({ value, label, delay }: { value: number; label: string; delay: number }) {
  const n = useCountUp(value, delay);
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{n}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** The top of Home: the brand on red with light, a greeting, your numbers and the main action. */
function Hero({ totals, hasLive, onSearch }: { totals: { matches: number; sixes: number; wickets: number }; hasLive: boolean; onSearch: () => void }) {
  return (
    <LinearGradient colors={['#EC2A45', '#C8102E', '#8E0A1F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      {/* Stadium light: a soft glow and faint beams. */}
      <View style={styles.heroGlow} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.beam, { left: `${String(18 + i * 30)}%` }]} />
      ))}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={styles.medal}>
          <Image source={EMBLEM} style={{ width: 34, height: 34 }} />
        </View>
        <Text style={{ flex: 1, color: '#FFF', fontWeight: '800', fontSize: 16 }} numberOfLines={1}>
          Cricket <Text style={{ color: GOLD, fontWeight: '800' }}>with Moosa</Text>
        </Text>
        <GlassButton icon="search" label="Find a match by code" onPress={onSearch} />
        <GlassButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings' as never)} />
      </View>

      <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: space(5) }}>{greeting()}</Text>
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 27, lineHeight: 34, marginTop: 2 }}>{hasLive ? 'Your match is live' : 'Ready for today’s match?'}</Text>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: space(4) }}>
        <Stat value={totals.matches} label="Matches" delay={350} />
        <Stat value={totals.sixes} label="Sixes" delay={450} />
        <Stat value={totals.wickets} label="Wickets" delay={550} />
      </View>

      <Squish onPress={() => router.push('/new')} style={styles.cta}>
        <Ionicons name="add-circle" size={22} color={NAVY} />
        <Text style={{ color: NAVY, fontWeight: '800', fontSize: 16 }}>Start a match</Text>
        <Shine width={70} />
      </Squish>
    </LinearGradient>
  );
}

/** A live match, broadcast style: the batting side's colour, the score big, this over, actions. */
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
  const chips = started ? scoreModel(st, m.designId, m.teamColours).chips : [];

  return (
    <LinearGradient colors={['#14224A', '#0B1226']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width, borderRadius: 24, overflow: 'hidden' }}>
      <LinearGradient colors={[m.teamColours[sides[0]], m.teamColours[sides[1]]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 5 }} />
      <Pressable onPress={() => router.push(`/match/${m.setup.id}`)} style={{ padding: space(5), gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={styles.livePill}>
            <Pulse size={7} />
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
                <Text style={{ color: '#FFF', fontWeight: '900', fontSize: batting ? 28 : 18 }}>
                  {s.runs}
                  <Text style={{ color: 'rgba(255,255,255,0.55)', fontWeight: '600', fontSize: 13 }}> ({s.overs})</Text>
                </Text>
              ) : (
                <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>{started ? 'Yet to bat' : ''}</Text>
              )}
            </View>
          );
        })}

        {chips.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11, fontWeight: '700', letterSpacing: 1, marginRight: 2 }}>THIS OVER</Text>
            {chips.slice(-6).map((ch, i) => (
              <View key={i} style={{ minWidth: 26, height: 26, paddingHorizontal: 5, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: ch.bg, borderWidth: ch.border ? 1 : 0, borderColor: ch.border ?? 'transparent' }}>
                <Text style={{ color: ch.fg, fontWeight: '800', fontSize: 12 }}>{ch.label}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)' }} />
        {started ? (
          <>
            {batters ? <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }} numberOfLines={1}>{batters}</Text> : null}
            <Text style={{ color: GOLD, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
              {need !== null && need > 0 ? `Need ${String(need)} off ${String(left)} balls` : `CRR ${crr}`}
            </Text>
          </>
        ) : (
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Not started yet: choose the openers</Text>
        )}

        <View style={{ flexDirection: 'row', gap: space(3), marginTop: space(1) }}>
          <Squish onPress={() => router.push(`/match/${m.setup.id}`)} box={{ flex: 1 }} style={[styles.cardBtn, { backgroundColor: '#FFF' }]}>
            <Ionicons name="create" size={18} color={NAVY} />
            <Text style={{ color: NAVY, fontWeight: '800' }}>Score</Text>
          </Squish>
          <Squish onPress={() => router.push(`/camera/${m.setup.id}`)} box={{ flex: 1 }} style={[styles.cardBtn, { backgroundColor: '#E5383B' }]}>
            <Ionicons name="videocam" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Live camera</Text>
          </Squish>
        </View>
      </Pressable>
    </LinearGradient>
  );
}

/** A finished match as a card in the results row: team colours on top, the winner in gold. */
function ResultCard({ m }: { m: StoredMatch }) {
  const c = useColors();
  const st = stateOf(m);
  const r = st.result;
  const winner = r?.kind === 'won' ? r.winner : null;
  const sides: Array<0 | 1> = [m.setup.battingFirst, m.setup.battingFirst === 0 ? 1 : 0];
  const when = new Date(m.updatedAt);
  return (
    <Squish onPress={() => router.push(`/match/${m.setup.id}`)} scaleTo={0.97} style={[styles.result, { backgroundColor: c.surface, borderColor: c.line }]}>
      <LinearGradient colors={[m.teamColours[sides[0]], m.teamColours[sides[1]]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 5 }} />
      <View style={{ padding: space(4), gap: space(2) }}>
        {sides.map((side) => {
          const s = scoreOf(m, st, side);
          const won = winner === side;
          return (
            <View key={side} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TeamDot name={m.setup.teams[side].name} colour={m.teamColours[side]} size={26} />
              <Text style={{ flex: 1, fontWeight: won ? '800' : '500', color: won ? c.text : c.muted }} numberOfLines={1}>
                {m.setup.teams[side].name}
              </Text>
              {won ? <Ionicons name="trophy" size={14} color="#E0A800" /> : null}
              <Text style={{ fontWeight: won ? '800' : '600', color: won ? c.text : c.muted }}>{s ? s.runs : '—'}</Text>
            </View>
          );
        })}
        <Text style={{ color: c.primary, fontWeight: '700', fontSize: 13, marginTop: 2 }} numberOfLines={1}>
          {resultLine(m, st)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, color: c.muted, fontSize: 12 }}>{when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Text>
          <Pressable hitSlop={10} accessibilityLabel="Delete" onPress={() => askDelete(m.setup.id, m.setup.title)}>
            <Ionicons name="trash-outline" size={17} color={c.muted} />
          </Pressable>
        </View>
      </View>
    </Squish>
  );
}

const SHORTCUTS: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; colours: [string, string]; go: () => void }> = [
  { icon: 'add', label: 'New match', colours: ['#EC2A45', '#B00D23'], go: () => router.push('/new') },
  { icon: 'qr-code-outline', label: 'Join', colours: ['#24407E', '#101B3A'], go: () => router.push('/join' as never) },
  { icon: 'trophy', label: 'Tournament', colours: ['#FFD666', '#E0A800'], go: () => router.replace('/tournaments' as never) },
  { icon: 'stats-chart', label: 'Players', colours: ['#3A3F4B', '#1C1F26'], go: () => router.replace('/stats' as never) },
];

function Section({ title, right, live }: { title: string; right?: ReactNode; live?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: space(3) }}>
      {live ? <Pulse size={8} colour="#E5383B" /> : null}
      <Text style={{ flex: 1, fontWeight: '800', fontSize: 18 }}>{title}</Text>
      {right}
    </View>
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
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const join = parseJoinCode(code);
  const canGo = cleanCode.length === 6 || !!join;
  const live = matches.filter((m) => !stateOf(m).result);
  const done = matches.filter((m) => !!stateOf(m).result).sort((a, b) => b.updatedAt - a.updatedAt);
  const cardW = wide ? 380 : Math.min(width - space(10), 460);
  const totals = useMemo(() => {
    const all = playerStats(matches.map(stateOf));
    return { matches: matches.length, sixes: all.reduce((n, p) => n + p.sixes, 0), wickets: all.reduce((n, p) => n + p.wickets, 0) };
  }, [matches]);

  return (
    <Screen nav="home">
      <Rise i={0}>
        <Hero totals={totals} hasLive={live.length > 0} onSearch={() => setWatchOpen(true)} />
      </Rise>

      {/* Shortcuts. */}
      <Rise i={1} style={{ flexDirection: 'row', marginTop: space(5), marginBottom: space(6) }}>
        {SHORTCUTS.map((s) => (
          <Squish key={s.label} accessibilityLabel={s.label} onPress={s.go} box={{ flex: 1 }} style={{ alignItems: 'center', gap: 8 }}>
            <LinearGradient colors={s.colours} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tile}>
              <Ionicons name={s.icon} size={26} color="#FFF" />
            </LinearGradient>
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.text }} numberOfLines={1}>
              {s.label}
            </Text>
          </Squish>
        ))}
      </Rise>

      {/* Live now. */}
      {live.length ? (
        <Rise i={2} style={{ marginBottom: space(6) }}>
          <Section title="Live now" live />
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
        </Rise>
      ) : null}

      {/* Recent results, a swipeable row. */}
      {done.length ? (
        <Rise i={3}>
          <Section title="Recent results" right={<Text style={{ color: c.muted, fontWeight: '700' }}>{done.length}</Text>} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingRight: space(2), paddingBottom: 6 }}>
            {done.map((m) => (
              <ResultCard key={m.setup.id} m={m} />
            ))}
          </ScrollView>
        </Rise>
      ) : (
        <Rise i={3}>
          <View style={[styles.howTo, { backgroundColor: c.surface, borderColor: c.line }]}>
            {[
              ['people', 'Add teams'],
              ['baseball', 'Score each ball'],
              ['radio', 'Go live'],
            ].map(([icon, label], i) => (
              <View key={label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <View style={[styles.step, { backgroundColor: c.primarySoft }]}>
                  <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={c.primary} />
                </View>
                <Text style={{ fontSize: 12, fontWeight: '700', color: c.text }}>{`${String(i + 1)}. ${label}`}</Text>
              </View>
            ))}
          </View>
        </Rise>
      )}

      {/* Room for the bottom bar, so it never covers the last card. */}
      <View style={{ height: 110 }} />

      <Modal visible={watchOpen} transparent animationType="fade" onRequestClose={() => setWatchOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.55)', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Close" onPress={() => setWatchOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(5), gap: space(3), maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Open by code</Text>
            <Text style={{ color: c.muted }}>6 letters: watch the score. 16 letters: join as the team’s second phone.</Text>
            <TextInput
              placeholder="e.g. K7PQ2M"
              placeholderTextColor={c.muted}
              autoCapitalize="characters"
              value={code}
              onChangeText={setCode}
              maxLength={20}
              style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.md, color: c.text, fontSize: 17, padding: 14, letterSpacing: 1 }}
            />
            <Button
              title={join ? 'Join' : 'Watch'}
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

const styles = StyleSheet.create({
  hero: { borderRadius: 28, padding: space(5), overflow: 'hidden', shadowColor: '#C8102E', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
  heroGlow: { position: 'absolute', width: 380, height: 380, borderRadius: 190, top: -200, right: -120, backgroundColor: 'rgba(255,255,255,0.12)' },
  beam: { position: 'absolute', top: -60, width: 46, height: 520, backgroundColor: 'rgba(255,255,255,0.05)', transform: [{ rotate: '24deg' }] },
  medal: { width: 46, height: 46, borderRadius: 23, borderWidth: 2.5, borderColor: GOLD, backgroundColor: '#7A0A1C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glassBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  stat: { flex: 1, paddingVertical: 10, borderRadius: 16, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  statValue: { color: '#FFF', fontWeight: '900', fontSize: 22 },
  statLabel: { color: 'rgba(255,255,255,0.75)', fontWeight: '600', fontSize: 11, letterSpacing: 0.5 },
  cta: { marginTop: space(4), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: GOLD, borderRadius: 999, paddingVertical: 15, overflow: 'hidden' },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E5383B', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  cardBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 999 },
  tile: { width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  result: { width: 250, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  howTo: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, paddingVertical: space(4) },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
