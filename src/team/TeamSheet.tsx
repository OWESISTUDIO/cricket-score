import { Ionicons } from '@expo/vector-icons';
import { getRandomBytes } from 'expo-crypto';
import { Modal, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TWO_CAMERAS_HELP } from '@/live/cameraAngles';
import { webBase } from '@/live/links';
import { setTeam, type StoredMatch } from '@/store/matches';
import { Text } from '@/ui/Text';
import { QrCode } from '@/ui/QrCode';
import { radius, space, useColors } from '@/ui/tokens';
import { useCamState } from './host';
import { OwnerLivePanel } from './OwnerLivePanel';
import { joinCode, newSecret, type OwnerRole } from './protocol';

const ROLES: { role: OwnerRole; icon: keyof typeof Ionicons.glyphMap; title: string; mine: string; theirs: string }[] = [
  { role: 'both', icon: 'videocam', title: 'Stream + score', mine: 'This phone streams and scores', theirs: 'The other phone scores — and can be Camera 2 (second angle). It never streams' },
  { role: 'score', icon: 'create', title: 'Score only', mine: 'This phone only scores', theirs: 'The other phone streams (on your account) and can score too' },
];

/**
 * The owner's "second phone" sheet: choose what this phone does, then share the one join code.
 * The code is secret (it can score); viewers get the plain live link instead.
 */
export function TeamSheet({ match, visible, onClose }: { match: StoredMatch; visible: boolean; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const cam = useCamState(match.setup.id);
  const team = match.team;
  const code = team ? joinCode(match.liveCode, team.secret) : '';
  const link = code ? `${webBase()}/remote/${code}` : '';
  // "Seen X seconds ago": a wall-clock freshness display, re-evaluated when the sheet
  // re-renders on store updates.
  // eslint-disable-next-line react-hooks/purity -- Date.now() here is a freshness display, not render output that must be deterministic.
  const seen = cam.seenAt ? Math.round((Date.now() - cam.seenAt) / 1000) : null;

  const choose = (role: OwnerRole) => void setTeam(match.setup.id, { secret: team?.secret ?? newSecret(getRandomBytes), ownerRole: role });

  const share = async () => {
    const text = `${match.setup.title}: join with this code (your team only)\n${code}\n${link}`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) await navigator.clipboard.writeText(text);
      else await Share.share({ message: text });
    } catch {
      // the code is on screen anyway
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.55)', justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '92%' }}>
          <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: insets.bottom + space(10), gap: space(4) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontWeight: '800', fontSize: 20, flex: 1 }}>Second phone</Text>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={24} color={c.muted} />
              </Pressable>
            </View>
            <Text style={{ color: c.muted }}>Choose this phone’s job. The other phone joins with a code.</Text>

            {ROLES.map((r) => {
              const on = team?.ownerRole === r.role;
              return (
                <Pressable key={r.role} onPress={() => choose(r.role)} style={{ flexDirection: 'row', gap: 12, padding: space(4), borderRadius: radius.lg, borderWidth: 2, borderColor: on ? c.primary : c.line, backgroundColor: on ? c.primarySoft : c.surface }}>
                  <Ionicons name={r.icon} size={26} color={on ? c.primary : c.text} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontWeight: '800', fontSize: 16, color: on ? c.primary : c.text }}>{r.title}</Text>
                    <Text style={{ fontSize: 13 }}>{r.mine}</Text>
                    <Text style={{ fontSize: 13, color: c.muted }}>{r.theirs}</Text>
                  </View>
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.primary : c.muted} />
                </Pressable>
              );
            })}

            {team ? (
              <View style={{ gap: space(3), alignItems: 'center' }}>
                <Text style={{ color: c.muted, fontSize: 13 }}>Join code (private: your team only)</Text>
                <Text selectable style={{ fontWeight: '900', fontSize: 26, letterSpacing: 2, textAlign: 'center' }}>
                  {code}
                </Text>
                <QrCode value={link} size={180} />
                <Pressable onPress={() => void share()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: radius.pill }}>
                  <Ionicons name="share-social" size={18} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{Platform.OS === 'web' ? 'Copy code' : 'Send code'}</Text>
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: seen !== null && seen < 120 ? c.good : c.muted }} />
                  <Text style={{ color: c.muted, fontSize: 13 }}>{seen === null ? 'Second phone not joined yet' : `Second phone joined (${String(seen)} s ago)`}</Text>
                </View>
                <View style={{ alignSelf: 'stretch', backgroundColor: c.surface2, borderRadius: radius.lg, padding: space(4), gap: 6 }}>
                  <Text style={{ fontWeight: '800' }}>On the other phone</Text>
                  <Text>1. Open the app (or owesistudio.github.io/cricket-live)</Text>
                  <Text>2. On Home, tap Join</Text>
                  <Text>3. Enter the code above, or scan this QR</Text>
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>Keep this app open and online: every ball goes through this phone.</Text>
                </View>
                <View style={{ alignSelf: 'stretch', backgroundColor: c.surface2, borderRadius: radius.lg, padding: space(4), gap: 6 }}>
                  <Text style={{ fontWeight: '800' }}>Two cameras</Text>
                  <Text style={{ fontSize: 13, lineHeight: 19 }}>{TWO_CAMERAS_HELP}</Text>
                </View>
              </View>
            ) : null}

            {team?.ownerRole === 'score' ? <OwnerLivePanel matchId={match.setup.id} /> : null}

            {team ? (
              <Pressable onPress={() => void setTeam(match.setup.id, null)} style={{ alignSelf: 'center', padding: 8 }}>
                <Text style={{ color: c.danger, fontWeight: '700' }}>Turn off second phone (ends the code)</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
