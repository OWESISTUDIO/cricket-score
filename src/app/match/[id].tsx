import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { Text } from '@/ui/Text';
import { summaryText, tossText } from '@/engine/summary';
import { liveUrl, overlayUrl } from '@/live/links';
import { PotmCard } from '@/scoring/PotmCard';
import { ScoreHeader } from '@/scoring/ScoreHeader';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { ShareImages } from '@/scoring/ShareImage';
import { TeamSheet } from '@/team/TeamSheet';
import { stateOf, useMatch } from '@/store/matches';
import { MatchCentre } from '@/scoring/MatchCentre';
import { MatchPlayers } from '@/scoring/MatchPlayers';
import { setVoicePrefs, useVoiceCommentary, useVoicePrefs, VoiceControls } from '@/scoring/Voice';
import { QrCode } from '@/ui/QrCode';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '@/engine/types';

const NO_EVENTS: MatchEvent[] = [];
const EMPTY_SETUP: MatchSetup = { id: '', title: '', overs: 1, battingFirst: 0, rules: DEFAULT_RULES, teams: [{ name: '', short: '', players: [] }, { name: '', short: '', players: [] }] };
import { Backdrop, Button, Empty, Screen, Segmented } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/** Scoring only: the full keypad with no camera. "Live camera" switches to live + scoring. */
export default function Scoring() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const state = useMemo(() => (match ? stateOf(match) : null), [match]);
  const [note, setNote] = useState<string | null>(null);
  const [tab, setTab] = useState<'scoring' | 'scorecard' | 'players' | 'commentary'>('scoring');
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

  const sheetRows: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; sub: string; onPress: () => void }> = [
    { icon: 'create', label: 'Match edit', sub: 'Overs, player names, any ball', onPress: () => router.push(`/edit/${match.setup.id}` as never) },
    { icon: 'phone-portrait', label: 'Second phone', sub: match.team ? 'On: code and camera' : 'One phone streams, one scores', onPress: () => setTeamOpen(true) },
    { icon: 'link', label: 'Share live link', sub: 'Anyone can follow the score', onPress: () => void share() },
    { icon: 'qr-code', label: 'QR code', sub: 'Scan to follow the score', onPress: () => setQrOpen(true) },
    { icon: 'desktop', label: 'OBS / Streamlabs', sub: 'Score overlay link', onPress: () => setObsOpen(true) },
    { icon: 'images', label: 'Scorecard images', sub: 'Summary and both innings', onPress: () => setImagesOpen(true) },
    { icon: 'logo-whatsapp', label: 'Text summary', sub: 'Score and key moments as text', onPress: () => void Share.share({ message: summaryText(state, liveUrl(match.liveCode), match.events) }).catch(() => undefined) },
    { icon: 'star', label: 'Highlights', sub: 'Fours, sixes, wickets, videos', onPress: () => router.push({ pathname: '/highlights/[id]' as never, params: { id: match.setup.id } }) },
    { icon: 'people', label: 'Players', sub: 'Rename or add', onPress: () => router.push({ pathname: '/players/[id]', params: { id: match.setup.id } }) },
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
              <HeaderIcon name={voice.on ? 'volume-high' : 'volume-mute'} label="Commentary" active={voice.on} onPress={() => setVoicePrefs({ on: !voice.on })} />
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
            { value: 'commentary', label: 'Balls' },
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
          <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '85%', maxWidth: 720, width: '100%', alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(2) }}>
              <Text style={{ fontWeight: '800', fontSize: 18, flex: 1 }}>Match options</Text>
              <Pressable onPress={() => setMoreOpen(false)} hitSlop={10} accessibilityLabel="Close">
                <Ionicons name="close" size={26} color={c.muted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingBottom: space(10) }}>
            {sheetRows.map((r) => (
              <Pressable
                key={r.label}
                onPress={() => {
                  setMoreOpen(false);
                  r.onPress();
                }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={r.icon} size={20} color={c.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', fontSize: 15 }}>{r.label}</Text>
                  <Text style={{ color: c.muted, fontSize: 12 }}>{r.sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.muted} />
              </Pressable>
            ))}
            <View style={{ height: 1, backgroundColor: c.line, marginVertical: space(3) }} />
            <Text style={{ fontWeight: '700', marginBottom: space(2) }}>Voice commentary</Text>
            <VoiceControls />
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={obsOpen} transparent animationType="fade" onRequestClose={() => setObsOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
          <Pressable accessibilityLabel="Close" onPress={() => setObsOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), gap: space(3), maxWidth: 460, width: '100%' }}>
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
            <Pressable onPress={() => setObsOpen(false)} style={{ alignSelf: 'center', padding: 6 }}>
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
          <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), alignItems: 'center', gap: space(3), maxWidth: 380, width: '100%' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Scan to follow live</Text>
            <Text style={{ color: c.muted, textAlign: 'center' }}>Point a phone camera at the QR to open the score.</Text>
            <QrCode value={liveUrl(match.liveCode)} size={240} />
            <Text style={{ fontWeight: '800', fontSize: 22, letterSpacing: 3 }}>{match.liveCode}</Text>
            <Button title="Share link" icon={<Ionicons name="share-social" size={18} color="#FFFFFF" />} onPress={() => void share()} />
            <Pressable onPress={() => setQrOpen(false)} style={{ padding: 6 }}>
              <Text style={{ color: c.muted, fontWeight: '600' }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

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
