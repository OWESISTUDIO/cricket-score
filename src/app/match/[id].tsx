import { Ionicons } from '@expo/vector-icons';
import { Choices, Group, Row, Toggle as RowToggle } from '@/ui/SettingsKit';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { Text } from '@/ui/Text';
import { summaryText, tossText } from '@/engine/summary';
import { liveUrl, overlayUrl } from '@/live/links';
import { PotmCard } from '@/scoring/PotmCard';
import { ScoreHeader } from '@/scoring/ScoreHeader';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { ShareImages } from '@/scoring/ShareImage';
import { TeamSheet } from '@/team/TeamSheet';
import { record, setLiveSession, stateOf, useMatch } from '@/store/matches';
import { youTubeToken } from '@/accounts/auth';
import { serializeSessions } from '@/accounts/prepare';
import { scheduleYouTube, streamTitle } from '@/accounts/youtubeApi';
import { MatchCentre } from '@/scoring/MatchCentre';
import { MatchPlayers } from '@/scoring/MatchPlayers';
import { setVoicePrefs, useVoiceCommentary, useVoicePrefs } from '@/scoring/Voice';
import { QrCode } from '@/ui/QrCode';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '@/engine/types';
import { Backdrop, Button, Empty, Screen, Segmented } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

const NO_EVENTS: MatchEvent[] = [];
const EMPTY_SETUP: MatchSetup = { id: '', title: '', overs: 1, battingFirst: 0, rules: DEFAULT_RULES, teams: [{ name: '', short: '', players: [] }, { name: '', short: '', players: [] }] };

/** Scoring only: the full keypad with no camera. "Live camera" switches to live + scoring. */
export default function Scoring() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const state = useMemo(() => (match ? stateOf(match) : null), [match]);
  const [note, setNote] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  // No Balls/commentary tab here (FAISAL, 2026-12-07: alongside scoring and
  // the scorecard it earned nothing) — commentary still lives on the live
  // viewer page, where the audience reads it.
  const [tab, setTab] = useState<'scoring' | 'scorecard' | 'players'>('scoring');
  const [qrOpen, setQrOpen] = useState(false);
  const [obsOpen, setObsOpen] = useState(false);
  const [obsCopied, setObsCopied] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [imagesOpen, setImagesOpen] = useState(false);
  const params = useLocalSearchParams<{ team?: string }>();
  const [teamOpen, setTeamOpen] = useState(params.team === '1');
  const voice = useVoicePrefs();
  useVoiceCommentary(match?.setup ?? EMPTY_SETUP, match?.events ?? NO_EVENTS);

  if (!match || !state) {
    return (
      <Screen>
        <Empty emoji="🔎" title="Match not found" text="It may have been deleted." action={<Button title="Back" onPress={() => router.back()} />} />
      </Screen>
    );
  }

  const copyObs = async () => {
    const url = overlayUrl(match.liveCode);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setObsCopied(true);
      } else {
        await Share.share({ message: url });
      }
    } catch {
      setNote(`Link: ${url}`);
    }
  };

  const share = async () => {
    const url = liveUrl(match.liveCode);
    const text = `${match.setup.title} — live score: ${url}`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setNote('Link copied. Send it on WhatsApp.');
      } else {
        await Share.share({ message: text });
      }
    } catch {
      setNote(`Could not share. The code is ${match.liveCode}`);
    }
  };

  // Schedule the YouTube stream ahead of time (item 66): the broadcast is
  // created now with the planned start, viewers can set a reminder on the
  // watch link, and going live later resumes THIS broadcast (the camera's
  // existing resume path reads the saved session). Needs the planned day —
  // without it there is no honest start time to give YouTube.
  const scheduleStream = async () => {
    if (scheduling) return;
    if (match.scheduledDay == null) {
      setNote('Pehle is match ka din aur time set karen (Edit match) — phir stream schedule hoga.');
      setMoreOpen(false);
      return;
    }
    setScheduling(true);
    try {
      const day = new Date(match.scheduledDay);
      const [hh, mm] = (match.scheduledTime ?? '15:00').split(':').map((x) => parseInt(x, 10) || 0);
      day.setHours(hh, mm, 0, 0);
      const session = await scheduleYouTube(await youTubeToken(), {
        title: streamTitle(match.setup),
        privacy: 'public',
        startTime: day.toISOString(),
      });
      await setLiveSession(match.setup.id, serializeSessions([session]));
      setNote(`YouTube stream schedule ho gaya ✓ Watch link: ${session.watchUrl} — viewers reminder set kar sakte hain.`);
    } catch {
      setNote('YouTube stream schedule nahi ho saka — YouTube account connected hai? Live streaming enabled hai? Phir try karen.');
    } finally {
      setScheduling(false);
      setMoreOpen(false);
    }
  };

  const endMatch = () => {
    if (state.result) return;
    const go = () => void record(match.setup.id, { type: 'end-innings', reason: 'abandoned' });
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('End this match now with no result?')) go();
      return;
    }
    Alert.alert('End match?', 'The match stops now with no result.', [{ text: 'Cancel', style: 'cancel' }, { text: 'End match', style: 'destructive', onPress: go }]);
  };

  const sheetRows: { key: string; icon: keyof typeof Ionicons.glyphMap; colour: string; label: string; sub: string; onPress: () => void }[] = [
    { key: 'link', icon: 'link', colour: '#2F6FE4', label: 'Live score link', sub: 'Anyone can follow the score', onPress: () => void share() },
    { key: 'qr', icon: 'qr-code', colour: '#101B3A', label: 'QR code', sub: 'Scan to follow the score', onPress: () => setQrOpen(true) },
    ...(match.events.every((e) => e.type !== 'ball') && !state.result
      ? [
          match.liveSession?.yt
            ? {
                key: 'ytsched',
                icon: 'logo-youtube' as const,
                colour: '#FF0000',
                label: 'YouTube stream scheduled ✓',
                sub: 'Tap to share the watch link — viewers can set a reminder',
                onPress: () => void Share.share({ message: `Watch live: ${match.liveSession?.yt?.watchUrl ?? ''}` }).catch(() => undefined),
              }
            : {
                key: 'ytsched',
                icon: 'logo-youtube' as const,
                colour: '#FF0000',
                label: 'Schedule YouTube stream',
                sub: 'Create the broadcast now — viewers set reminders, you go live on it later',
                onPress: () => void scheduleStream(),
              },
        ]
      : []),
    { key: 'obs', icon: 'desktop', colour: '#6C4BD8', label: 'OBS / Streamlabs', sub: 'Score overlay for a computer stream', onPress: () => setObsOpen(true) },
    { key: 'images', icon: 'images', colour: '#E08A1E', label: 'Scorecard images', sub: 'Summary and both innings', onPress: () => setImagesOpen(true) },
    { key: 'text', icon: 'logo-whatsapp', colour: '#1E7A4C', label: 'Text summary', sub: 'Score and key moments as text', onPress: () => void Share.share({ message: summaryText(state, liveUrl(match.liveCode), match.events) }).catch(() => undefined) },
    { key: 'highlights', icon: 'star', colour: '#D4A017', label: 'Highlights', sub: 'Fours, sixes, wickets, videos', onPress: () => router.push({ pathname: '/highlights/[id]' as never, params: { id: match.setup.id } }) },
    { key: 'edit', icon: 'create', colour: c.primary, label: 'Edit match', sub: 'Overs, player names, any ball', onPress: () => router.push(`/edit/${match.setup.id}` as never) },
    { key: 'players', icon: 'people', colour: '#2F6FE4', label: 'Players', sub: 'Rename or add', onPress: () => router.push({ pathname: '/players/[id]', params: { id: match.setup.id } }) },
    { key: 'end', icon: 'stop-circle', colour: '#8A8A93', label: 'End match', sub: 'Stop it with no result (started by mistake)', onPress: () => endMatch() },
    { key: 'phone', icon: 'phone-portrait', colour: '#101B3A', label: 'Second phone', sub: match.team ? 'On: code and camera' : 'One phone films, one scores', onPress: () => setTeamOpen(true) },
  ];

  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <Stack.Screen
        options={{
          title: `${match.setup.teams[0].short} vs ${match.setup.teams[1].short}`,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {state.result ? null : <HeaderIcon name="videocam" label="Live camera" onPress={() => router.push(`/camera/${match.setup.id}`)} />}
              <HeaderIcon name="ellipsis-horizontal" label="More" onPress={() => setMoreOpen(true)} />
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4), maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'scoring', label: 'Scoring' },
            { value: 'scorecard', label: 'Scorecard' },
            { value: 'players', label: 'Players' },
          ]}
        />
        {tab === 'scoring' ? (
          <>
            <ScoreHeader match={match} state={state} />
            <PotmCard state={state} />
            <ScoringPanel match={match} state={state} />
          </>
        ) : tab === 'players' ? (
          <MatchPlayers match={match} state={state} />
        ) : (
          <MatchCentre tab={tab} state={state} events={match.events} colours={match.teamColours} />
        )}
        <Text style={{ color: c.muted, textAlign: 'center', fontSize: 12, marginTop: space(2) }}>
          {tossText(match.setup) ? `${tossText(match.setup) ?? ''} · ` : ''}Live code {match.liveCode}
        </Text>
      </ScrollView>
      <Modal visible={moreOpen} transparent animationType="slide" onRequestClose={() => setMoreOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.5)', justifyContent: 'flex-end' }}>
          <Pressable accessibilityLabel="Close" onPress={() => setMoreOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%', maxWidth: 720, width: '100%', alignSelf: 'center', overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(2) }}>
              <Text style={{ fontWeight: '800', fontSize: 19, flex: 1 }}>Match</Text>
              <Pressable onPress={() => setMoreOpen(false)} hitSlop={10} accessibilityLabel="Close">
                <Ionicons name="close" size={26} color={c.muted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), paddingTop: space(2) }}>
              {/* Grouped like Settings: share, pictures and text, the match itself, the voice. */}
              {SHEET_GROUPS.map((g) => (
                <Group key={g.title} title={g.title}>
                  {g.keys.map((k, i) => {
                    const r = sheetRows.find((x) => x.key === k);
                    if (!r) return null;
                    return (
                      <Row
                        key={r.key}
                        first={i === 0}
                        icon={r.icon}
                        colour={r.colour}
                        title={r.label}
                        sub={r.sub}
                        onPress={() => {
                          setMoreOpen(false);
                          r.onPress();
                        }}
                      />
                    );
                  })}
                </Group>
              ))}
              <Group title="Voice commentary">
                <Row first icon="megaphone-outline" colour="#E08A1E" title="Commentary" right={<RowToggle value={voice.on} onChange={(v) => setVoicePrefs({ on: v })} />} />
                {voice.on ? (
                  <>
                    <Row icon="language-outline" colour="#2F6FE4" title="Language" right={<Choices compact value={voice.lang} options={[['ur', 'Urdu'], ['en', 'English']]} onChange={(v) => setVoicePrefs({ lang: v })} />} />
                    <Row icon="chatbubbles-outline" colour="#E08A1E" title="Style" sub={voice.style === 'short' ? 'One word: Six! Out!' : 'Lively lines with names'} right={<Choices compact value={voice.style === 'short' ? 'short' : 'full'} options={[['full', 'Full'], ['short', 'Short']]} onChange={(v) => setVoicePrefs({ style: v })} />} />
                    <Row icon="repeat-outline" colour="#6C4BD8" title="Every ball" sub="Off: only 4s, 6s and wickets" right={<RowToggle value={voice.everyBall} onChange={(v) => setVoicePrefs({ everyBall: v })} />} />
                    <Row icon="people-outline" colour="#1E7A4C" title="Crowd cheer" right={<RowToggle value={voice.crowd} onChange={(v) => setVoicePrefs({ crowd: v })} />} />
                  </>
                ) : null}
                <Row icon="mic-outline" colour={c.primary} title="Record my voice" sub="Your own words for each moment" onPress={() => { setMoreOpen(false); router.push('/voice' as never); }} />
              </Group>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={obsOpen} transparent animationType="fade" onRequestClose={() => setObsOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Close" onPress={() => setObsOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), gap: space(3), maxWidth: 460, width: '100%', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Score in OBS / Streamlabs</Text>
            <Text style={{ color: c.muted }}>Only the score bar shows; the rest is transparent. Keep scoring in this app.</Text>
            <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3) }}>
              <Text selectable style={{ fontWeight: '700', fontSize: 13 }}>{overlayUrl(match.liveCode)}</Text>
            </View>
            <Button title={obsCopied ? 'Copied' : 'Copy / share link'} icon={<Ionicons name="copy" size={18} color="#FFFFFF" />} onPress={() => void copyObs()} />
            <View style={{ gap: 6 }}>
              {[
                '1. In OBS / Streamlabs press + → "Browser Source"',
                '2. Paste this link as the URL',
                '3. Set width 1280, height 720',
                '4. For the score at the top, add ?pos=top to the link',
              ].map((s) => (
                <Text key={s} style={{ color: c.text, fontSize: 14 }}>
                  {s}
                </Text>
              ))}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setObsOpen(false)} style={{ alignSelf: 'center', padding: 6 }}>
              <Text style={{ color: c.muted, fontWeight: '600' }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <TeamSheet match={match} visible={teamOpen} onClose={() => setTeamOpen(false)} />
      <ShareImages visible={imagesOpen} onClose={() => setImagesOpen(false)} state={state} colours={match.teamColours} link={liveUrl(match.liveCode)} />
      <Modal visible={qrOpen} transparent animationType="fade" onRequestClose={() => setQrOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Close" onPress={() => setQrOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), alignItems: 'center', gap: space(3), maxWidth: 380, width: '100%', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Scan to follow live</Text>
            <Text style={{ color: c.muted, textAlign: 'center' }}>Point a phone camera at the QR to open the score.</Text>
            <QrCode value={liveUrl(match.liveCode)} size={240} />
            <Text style={{ fontWeight: '800', fontSize: 22, letterSpacing: 3 }}>{match.liveCode}</Text>
            <Button title="Share link" icon={<Ionicons name="share-social" size={18} color="#FFFFFF" />} onPress={() => void share()} />
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setQrOpen(false)} style={{ padding: 6 }}>
              <Text style={{ color: c.muted, fontWeight: '600' }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const SHEET_GROUPS = [
  { title: 'Share', keys: ['link', 'qr', 'obs'] },
  { title: 'Pictures and text', keys: ['images', 'text', 'highlights'] },
  { title: 'Match', keys: ['edit', 'players', 'phone', 'end'] },
];

function HeaderIcon({ name, label, onPress, active }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; active?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.primarySoft : pressed ? c.surface2 : 'transparent' })}
    >
      <Ionicons name={name} size={22} color={active ? c.primary : c.text} />
    </Pressable>
  );
}
