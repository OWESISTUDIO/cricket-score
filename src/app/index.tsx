import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { playerStats } from '@/engine/stats';
import { stateOf, useMatches } from '@/store/matches';
import { parseJoinCode } from '@/team/protocol';
import { Button, Screen } from '@/ui/kit';
import { LiveCard, ResultCard } from '@/ui/MatchCards';
import { Rise, Shine, Squish, useCountUp } from '@/ui/Motion';
import { APP_VERSION, installUpdate, useUpdate } from '@/update/useUpdate';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

const GOLD = '#FFC93C';
const NAVY = '#101B3A';
const EMBLEM = require('../../assets/images/intro-emblem.png') as number;

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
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

/** The top of Home: the brand on red, a greeting, your numbers and the one main action. */
function Hero({ totals, liveId }: { totals: { matches: number; sixes: number; wickets: number }; liveId: string | null }) {
  return (
    <LinearGradient colors={['#EC2A45', '#C8102E', '#8E0A1F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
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
      </View>

      <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: space(3) }}>{greeting()}</Text>
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 22, lineHeight: 28, marginTop: 1 }}>{liveId ? 'Your match is live' : 'Ready for today’s match?'}</Text>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: space(3) }}>
        <Stat value={totals.matches} label="Matches" delay={350} />
        <Stat value={totals.sixes} label="Sixes" delay={450} />
        <Stat value={totals.wickets} label="Wickets" delay={550} />
      </View>

      {/* With a live match, its card below carries the actions; here only a new one. */}
      {liveId ? null : (
        <Squish accessibilityRole="button" accessibilityLabel="Start a match" onPress={() => router.push('/new')} style={styles.cta}>
          <Ionicons name="add-circle" size={22} color={NAVY} />
          <Text style={{ color: NAVY, fontWeight: '800', fontSize: 16 }}>Start a match</Text>
          <Shine width={70} />
        </Squish>
      )}
    </LinearGradient>
  );
}

function Section({ title, right, live }: { title: string; right?: ReactNode; live?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: space(3) }}>
      {live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#E5383B' }} /> : null}
      <Text style={{ flex: 1, fontWeight: '800', fontSize: 18 }}>{title}</Text>
      {right}
    </View>
  );
}

export default function Home() {
  const c = useColors();
  const matches = useMatches();
  const [code, setCode] = useState('');
  const [watchOpen, setWatchOpen] = useState(false);
  const { update, checking, checkForUpdate } = useUpdate();
  // Feedback for a manual check ("You're on the latest version" / "Could not check").
  const [checkNote, setCheckNote] = useState<string | null>(null);
  // True while a tapped update is being downloaded and hash-checked before opening.
  const [installing, setInstalling] = useState(false);

  // Manual re-check, from the same place the update banner lives.
  const onCheckForUpdate = async () => {
    setCheckNote(null);
    const result = await checkForUpdate();
    if (result.status === 'none') setCheckNote(`You're on the latest version · v${APP_VERSION}`);
    else if (result.status === 'error') setCheckNote('Could not check — tap to try again');
  };

  // Tap the banner: without a published checksum the URL opens as before; with one, the
  // APK is downloaded and hashed first, and only opens when the hash matches.
  const onUpdateTap = async () => {
    if (!update || installing) return;
    if (!update.sha256) {
      void Linking.openURL(update.url);
      return;
    }
    setInstalling(true);
    const result = await installUpdate(update);
    setInstalling(false);
    if (result.status === 'blocked') {
      Alert.alert(
        result.reason === 'mismatch' ? 'Update blocked' : 'Could not verify update',
        result.reason === 'mismatch'
          ? 'The downloaded file did not match the published checksum, so it was not installed. Please try again later.'
          : 'The update could not be checked before installing, so it was not opened. Check your connection and try again.',
      );
    }
  };
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const join = parseJoinCode(code);
  const canGo = cleanCode.length === 6 || !!join;
  const live = matches.filter((m) => !stateOf(m).result).sort((a, b) => b.updatedAt - a.updatedAt);
  const done = matches.filter((m) => !!stateOf(m).result).sort((a, b) => b.updatedAt - a.updatedAt);
  const totals = useMemo(() => {
    const all = playerStats(matches.map(stateOf));
    return { matches: matches.length, sixes: all.reduce((n, p) => n + p.sixes, 0), wickets: all.reduce((n, p) => n + p.wickets, 0) };
  }, [matches]);

  // Tools that are not in the bottom bar: each lives in one place only.
  const tools: { icon: keyof typeof Ionicons.glyphMap; label: string; colours: [string, string]; go: () => void }[] = [
    { icon: 'eye', label: 'Watch score', colours: ['#24407E', '#101B3A'], go: () => setWatchOpen(true) },
    { icon: 'qr-code-outline', label: '2nd phone', colours: ['#3A3F4B', '#1C1F26'], go: () => router.push('/join' as never) },
    { icon: 'film', label: 'Highlights', colours: ['#FFD666', '#E0A800'], go: () => router.push('/highlights' as never) },
    { icon: 'videocam', label: 'Go live', colours: ['#EC2A45', '#B00D23'], go: () => router.push(live[0] ? (`/camera/${live[0].setup.id}` as never) : '/new') },
  ];

  return (
    <Screen nav="home">
      {update ? (
        <Squish accessibilityRole="button" accessibilityLabel={`Update available, version ${update.version}`} onPress={() => void onUpdateTap()} style={styles.update}>
          <Ionicons name="arrow-down-circle" size={22} color="#1E7A4C" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800' }}>Update available · {update.version}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
              {installing ? 'Downloading & checking the file…' : update.notes ?? 'Tap to download the new version'}
            </Text>
            {update.sha256 ? null : (
              <Text style={{ color: '#9A6A00', fontSize: 12 }}>Not integrity-checked — no checksum was published for this version.</Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </Squish>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Check for update" onPress={() => void onCheckForUpdate()} style={styles.checkUpdate}>
          <Ionicons name="refresh" size={18} color={c.muted} />
          <Text style={{ color: c.muted, fontWeight: '700', fontSize: 13 }}>{checking ? 'Checking for updates…' : checkNote ?? 'Check for update'}</Text>
        </Pressable>
      )}
      <Rise i={0}>
        <Hero totals={totals} liveId={live[0]?.setup.id ?? null} />
      </Rise>

      <Rise i={1} style={{ flexDirection: 'row', marginTop: space(4), marginBottom: space(4) }}>
        {tools.map((s) => (
          <Squish key={s.label} accessibilityLabel={s.label} onPress={s.go} box={{ flex: 1 }} style={{ alignItems: 'center', gap: 8 }}>
            <LinearGradient colors={s.colours} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tile}>
              <Ionicons name={s.icon} size={26} color="#FFF" />
            </LinearGradient>
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.text }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {s.label}
            </Text>
          </Squish>
        ))}
      </Rise>

      {live[0] ? (
        <View style={{ marginBottom: space(5) }}>
          <Section
            title="Live now"
            live
            right={
              <Pressable accessibilityRole="button" accessibilityLabel="See all live" hitSlop={8} onPress={() => router.replace('/matches?show=live' as never)}>
                <Text style={{ color: c.primary, fontWeight: '700' }}>{live.length > 1 ? `See all live (${String(live.length)})` : 'See all live'}</Text>
              </Pressable>
            }
          />
          <LiveCard m={live[0]} width="100%" compact />
        </View>
      ) : null}

      {live.length ? null : done.length ? (
        <Rise i={3}>
          <Section
            title="Recent results"
            right={
              <Pressable accessibilityRole="button" accessibilityLabel="See all" hitSlop={8} onPress={() => router.replace('/matches' as never)}>
                <Text style={{ color: c.primary, fontWeight: '700' }}>See all</Text>
              </Pressable>
            }
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingRight: space(2), paddingBottom: 6 }}>
            {done.slice(0, 3).map((m) => (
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


      <Modal visible={watchOpen} transparent animationType="fade" onRequestClose={() => setWatchOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.55)', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Close" onPress={() => setWatchOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(5), gap: space(3), maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Watch a match</Text>
            <Text style={{ color: c.muted }}>Enter the 6-letter code from the scorer.</Text>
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
  hero: { borderRadius: 26, padding: space(4), overflow: 'hidden', shadowColor: '#C8102E', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
  beam: { position: 'absolute', top: -60, width: 46, height: 520, backgroundColor: 'rgba(255,255,255,0.05)', transform: [{ rotate: '24deg' }] },
  medal: { width: 46, height: 46, borderRadius: 23, borderWidth: 2.5, borderColor: GOLD, backgroundColor: '#7A0A1C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stat: { flex: 1, paddingVertical: 7, borderRadius: 16, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  statValue: { color: '#FFF', fontWeight: '900', fontSize: 19 },
  statLabel: { color: 'rgba(255,255,255,0.75)', fontWeight: '600', fontSize: 11, letterSpacing: 0.5 },
  cta: { marginTop: space(4), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: GOLD, borderRadius: 999, paddingVertical: 15, overflow: 'hidden' },
  tile: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  update: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#E8F6EE', borderWidth: 1, borderColor: '#BFE6CB', borderRadius: 16, padding: 12, marginBottom: space(3) },
  checkUpdate: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, marginBottom: space(3) },
  howTo: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, paddingVertical: space(4) },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
