import { Ionicons } from '@expo/vector-icons';
import { getRandomBytes } from 'expo-crypto';
import { Modal, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { webBase } from '@/live/links';
import { setTeam, type StoredMatch } from '@/store/matches';
import { Text } from '@/ui/Text';
import { QrCode } from '@/ui/QrCode';
import { radius, space, useColors } from '@/ui/tokens';
import { useCamState } from './host';
import { OwnerLivePanel } from './OwnerLivePanel';
import { joinCode, newSecret, type OwnerRole } from './protocol';

const ROLES: Array<{ role: OwnerRole; icon: keyof typeof Ionicons.glyphMap; title: string; mine: string; theirs: string }> = [
  { role: 'both', icon: 'videocam', title: 'Live + Scoring', mine: 'Is phone se camera live aur scoring', theirs: 'Code wala phone sirf scoring karega' },
  { role: 'score', icon: 'create', title: 'Sirf Scoring', mine: 'Is phone se sirf scoring', theirs: 'Code wala phone camera se live karega (aap ke account par), scoring bhi kar sakta hai' },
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
  const seen = cam.seenAt ? Math.round((Date.now() - cam.seenAt) / 1000) : null;

  const choose = (role: OwnerRole) => void setTeam(match.setup.id, { secret: team?.secret ?? newSecret(getRandomBytes), ownerRole: role });

  const share = async () => {
    const text = `${match.setup.title}: is code se judein (khufia, sirf apni team ko dein)\n${code}\n${link}`;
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
        <Pressable accessibilityLabel="Band karein" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '92%' }}>
          <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: insets.bottom + space(10), gap: space(4) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontWeight: '800', fontSize: 20, flex: 1 }}>Doosra phone jorein</Text>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={24} color={c.muted} />
              </Pressable>
            </View>
            <Text style={{ color: c.muted }}>Is phone ka kaam chunein. Doosra phone ek code se judega.</Text>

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
                <Text style={{ color: c.muted, fontSize: 13 }}>Judne ka code (khufia, sirf apni team ko dein)</Text>
                <Text selectable style={{ fontWeight: '900', fontSize: 26, letterSpacing: 2, textAlign: 'center' }}>
                  {code}
                </Text>
                <QrCode value={link} size={180} />
                <Pressable onPress={() => void share()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: radius.pill }}>
                  <Ionicons name="share-social" size={18} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{Platform.OS === 'web' ? 'Code copy karein' : 'Code bhejein'}</Text>
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: seen !== null && seen < 120 ? c.good : c.muted }} />
                  <Text style={{ color: c.muted, fontSize: 13 }}>{seen === null ? 'Doosra phone abhi nahi juda' : `Doosra phone juda hua (${String(seen)} sec pehle)`}</Text>
                </View>
                <View style={{ alignSelf: 'stretch', backgroundColor: c.surface2, borderRadius: radius.lg, padding: space(4), gap: 6 }}>
                  <Text style={{ fontWeight: '800' }}>Doosre phone par kya karein</Text>
                  <Text>1. Cricket with Moosa app kholein (ya website owesistudio.github.io/cricket-live)</Text>
                  <Text>2. Home par "Code se judein" dabayein</Text>
                  <Text>3. Upar wala code likhein, ya "QR scan" se is phone ka QR scan karein</Text>
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>Dono phone internet se ek doosre se baat karte hain (koi alag server nahi). Is phone ki app khuli aur net on rakhein: har ball yahin se guzarti hai.</Text>
                </View>
              </View>
            ) : null}

            {team?.ownerRole === 'score' ? <OwnerLivePanel matchId={match.setup.id} /> : null}

            {team ? (
              <Pressable onPress={() => void setTeam(match.setup.id, null)} style={{ alignSelf: 'center', padding: 8 }}>
                <Text style={{ color: c.danger, fontWeight: '700' }}>Doosra phone band karein (code khatam)</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
