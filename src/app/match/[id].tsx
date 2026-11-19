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
import { stateOf, useMatch } from '@/store/matches';
import { MatchCentre } from '@/scoring/MatchCentre';
import { useVoiceCommentary, VoiceControls } from '@/scoring/Voice';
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
  const [tab, setTab] = useState<'scoring' | 'scorecard' | 'commentary'>('scoring');
  const [qrOpen, setQrOpen] = useState(false);
  const [obsOpen, setObsOpen] = useState(false);
  const [obsCopied, setObsCopied] = useState(false);
  useVoiceCommentary(match?.setup ?? EMPTY_SETUP, match?.events ?? NO_EVENTS);

  if (!match || !state) {
    return (
      <Screen>
        <Empty emoji="🔎" title="Match nahi mila" text="Shayad delete ho gaya." action={<Button title="Wapas" onPress={() => router.back()} />} />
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
        setNote('Link copy ho gaya — WhatsApp par bhej dein.');
      } else {
        await Share.share({ message: text });
      }
    } catch {
      setNote(`Share nahi ho saka. Code bata dein: ${match.liveCode}`);
    }
  };

  const actions: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }> = [
    { icon: 'videocam', label: 'Live camera', onPress: () => router.push(`/camera/${match.setup.id}`) },
    { icon: 'link', label: 'Live link', onPress: () => void share() },
    { icon: 'qr-code', label: 'QR code', onPress: () => setQrOpen(true) },
    { icon: 'desktop', label: 'OBS / Streamlabs', onPress: () => setObsOpen(true) },
    { icon: 'logo-whatsapp', label: 'WhatsApp', onPress: () => void Share.share({ message: summaryText(state, liveUrl(match.liveCode), match.events) }).catch(() => undefined) },
    { icon: 'star', label: 'Highlights', onPress: () => router.push({ pathname: '/highlights/[id]' as never, params: { id: match.setup.id } }) },
    { icon: 'people', label: 'Players', onPress: () => router.push({ pathname: '/players/[id]', params: { id: match.setup.id } }) },
  ];

  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <Stack.Screen options={{ title: `${match.setup.teams[0].short} vs ${match.setup.teams[1].short}` }} />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3), maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {actions.map((a) => (
            <Pill key={a.label} icon={a.icon} label={a.label} onPress={a.onPress} />
          ))}
        </ScrollView>
        {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}
        {tossText(match.setup) ? <Text style={{ color: c.muted, fontSize: 13 }}>Toss: {tossText(match.setup)}</Text> : null}
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'scoring', label: 'Scoring' },
            { value: 'scorecard', label: 'Scorecard' },
            { value: 'commentary', label: 'Commentary' },
          ]}
        />
        {tab === 'scoring' ? (
          <>
            <VoiceControls />
            <ScoreHeader match={match} state={state} />
            <PotmCard state={state} />
            <ScoringPanel match={match} state={state} />
          </>
        ) : (
          <MatchCentre tab={tab} state={state} events={match.events} colours={match.teamColours} />
        )}
        <Text style={{ color: c.muted, textAlign: 'center', fontSize: 13, marginTop: space(2) }}>
          Live code: <Text style={{ fontWeight: '800', color: c.text }}>{match.liveCode}</Text>
        </Text>
      </ScrollView>
      <Modal visible={obsOpen} transparent animationType="fade" onRequestClose={() => setObsOpen(false)}>
        <Pressable onPress={() => setObsOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), gap: space(3), maxWidth: 460, width: '100%' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>OBS / Streamlabs mein score</Text>
            <Text style={{ color: c.muted }}>Score sirf patti ki shakal mein aayega, baqi sab transparent — camera nahi chhupta. Scoring isi app se hoti rahegi.</Text>
            <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3) }}>
              <Text selectable style={{ fontWeight: '700', fontSize: 13 }}>{overlayUrl(match.liveCode)}</Text>
            </View>
            <Button title={obsCopied ? 'Copy ho gaya' : 'Link copy / share karein'} icon={<Ionicons name="copy" size={18} color="#FFFFFF" />} onPress={() => void copyObs()} />
            <View style={{ gap: 6 }}>
              {[
                '1. OBS / Streamlabs mein + dabayein → "Browser Source"',
                '2. URL mein yeh link paste karein',
                '3. Width 1280, Height 720 rakhein',
                '4. Score upar chahiye to link ke aakhir mein ?pos=top lagayein',
              ].map((s) => (
                <Text key={s} style={{ color: c.text, fontSize: 14 }}>
                  {s}
                </Text>
              ))}
            </View>
            <Pressable onPress={() => setObsOpen(false)} style={{ alignSelf: 'center', padding: 6 }}>
              <Text style={{ color: c.muted, fontWeight: '600' }}>Band karein</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={qrOpen} transparent animationType="fade" onRequestClose={() => setQrOpen(false)}>
        <Pressable onPress={() => setQrOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space(6), alignItems: 'center', gap: space(3), maxWidth: 380, width: '100%' }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Scan karke live dekhein</Text>
            <Text style={{ color: c.muted, textAlign: 'center' }}>Phone ka camera QR par rakhein — score khud khul jayega.</Text>
            <QrCode value={liveUrl(match.liveCode)} size={240} />
            <Text style={{ fontWeight: '800', fontSize: 22, letterSpacing: 3 }}>{match.liveCode}</Text>
            <Button title="Link share karein" icon={<Ionicons name="share-social" size={18} color="#FFFFFF" />} onPress={() => void share()} />
            <Pressable onPress={() => setQrOpen(false)} style={{ padding: 6 }}>
              <Text style={{ color: c.muted, fontWeight: '600' }}>Band karein</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function Pill({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: c.glassEdge,
        backgroundColor: c.glass,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      <Ionicons name={icon} size={16} color={c.primary} />
      <Text style={{ color: c.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
