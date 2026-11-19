import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import {
  connectFacebook,
  connectYouTube,
  disconnectFacebook,
  disconnectYouTube,
  facebookSaved,
  youTubeAccount,
  type LivePlan,
  type Route,
} from '@/accounts/auth';
import { KEY_PAGES } from '@/accounts/config';
import { accountText } from '@/accounts/errors';
import type { FbTarget } from '@/accounts/facebookApi';
import type { StreamKeys } from '@/store/streamKeys';
import { Text, TextInput } from '@/ui/Text';

const RED = '#D10F25';
const INK = '#1B1B1F';
const MUTED = '#6B6B73';
const LINE = '#E6E4DF';
const SOFT = '#F7F5EF';

/**
 * Where the live goes: for YouTube and Facebook each, off / through the connected account (no
 * stream key) / with a stream key. Accounts connect here and are remembered on the phone.
 */
export function LiveSetup({
  keys,
  plan,
  title,
  onSave,
  onClose,
}: {
  keys: StreamKeys;
  plan: LivePlan;
  title: string;
  onSave: (keys: StreamKeys, plan: LivePlan, title: string) => Promise<void>;
  onClose: () => void;
}) {
  const [p, setP] = useState(plan);
  const [yt, setYt] = useState(keys.youtube);
  const [fb, setFb] = useState(keys.facebook);
  const [name, setName] = useState(title);
  const [ytEmail, setYtEmail] = useState<string | null>(null);
  const [targets, setTargets] = useState<FbTarget[]>([]);
  const [busy, setBusy] = useState<'yt' | 'fb' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void youTubeAccount().then(setYtEmail);
    void facebookSaved().then(setTargets);
  }, []);

  const linkYouTube = async () => {
    setBusy('yt');
    setNote(null);
    try {
      const email = await connectYouTube();
      if (email) setYtEmail(email);
    } catch (e) {
      setNote(accountText('YouTube', e));
    } finally {
      setBusy(null);
    }
  };

  const linkFacebook = async () => {
    setBusy('fb');
    setNote(null);
    try {
      const list = await connectFacebook();
      if (list) {
        setTargets(list);
        const pick = list.find((t) => t.id === p.fbTargetId) ?? list.find((t) => t.kind === 'page') ?? list[0];
        setP((x) => ({ ...x, fbTargetId: pick.id }));
      }
    } catch (e) {
      setNote(accountText('Facebook', e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <ScrollView style={{ width: '100%', maxWidth: 520 }} contentContainerStyle={{ backgroundColor: '#FFF', borderRadius: 20, padding: 18, gap: 16 }}>
        <Text style={{ fontWeight: '800', fontSize: 19, color: INK }}>Live ki jagah</Text>

        <View style={{ gap: 6 }}>
          <Text style={{ fontWeight: '700', color: INK }}>Video quality</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip on={(p.quality ?? 1080) === 1080} label="Full HD 1080p (tez net)" onPress={() => setP({ ...p, quality: 1080 })} />
            <Chip on={p.quality === 720} label="HD 720p (kamzor net)" onPress={() => setP({ ...p, quality: 720 })} />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={{ fontWeight: '700', color: INK }}>Live ka naam</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Team A vs Team B" style={input} />
        </View>

        <Platform icon="logo-youtube" colour="#FF0000" name="YouTube" route={p.youtube} onRoute={(r) => setP({ ...p, youtube: r })}>
          {p.youtube === 'account' ? (
            <View style={{ gap: 10 }}>
              {ytEmail ? (
                <Connected label={ytEmail} onRemove={() => void disconnectYouTube().then(() => setYtEmail(null))} />
              ) : (
                <ConnectButton label="YouTube connect karein" busy={busy === 'yt'} onPress={() => void linkYouTube()} />
              )}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip on={p.privacy === 'public'} label="Public" onPress={() => setP({ ...p, privacy: 'public' })} />
                <Chip on={p.privacy === 'unlisted'} label="Unlisted (sirf link wale)" onPress={() => setP({ ...p, privacy: 'unlisted' })} />
              </View>
            </View>
          ) : null}
          {p.youtube === 'key' ? <KeyField value={yt} onChange={setYt} link={KEY_PAGES.youtube} linkLabel="YouTube Studio se key lein" /> : null}
        </Platform>

        <Platform icon="logo-facebook" colour="#1877F2" name="Facebook" route={p.facebook} onRoute={(r) => setP({ ...p, facebook: r })}>
          {p.facebook === 'account' ? (
            targets.length ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: MUTED, fontSize: 13 }}>Kahan live karein?</Text>
                {targets.map((t) => (
                  <Pressable
                    key={t.id}
                    onPress={() => setP({ ...p, fbTargetId: t.id })}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: p.fbTargetId === t.id ? RED : LINE, backgroundColor: p.fbTargetId === t.id ? '#FDECEE' : '#FFF' }}
                  >
                    <Ionicons name={p.fbTargetId === t.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={p.fbTargetId === t.id ? RED : MUTED} />
                    <Ionicons name={t.kind === 'page' ? 'flag-outline' : 'person-outline'} size={18} color={INK} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '700', color: INK }} numberOfLines={1}>
                        {t.name}
                      </Text>
                      <Text style={{ color: MUTED, fontSize: 12 }}>{t.kind === 'page' ? 'Page' : 'Meri profile'}</Text>
                    </View>
                  </Pressable>
                ))}
                <Pressable onPress={() => void disconnectFacebook().then(() => setTargets([]))} hitSlop={6}>
                  <Text style={{ color: MUTED, fontSize: 13, textDecorationLine: 'underline' }}>Facebook hatayein</Text>
                </Pressable>
              </View>
            ) : (
              <ConnectButton label="Facebook connect karein" busy={busy === 'fb'} onPress={() => void linkFacebook()} />
            )
          ) : null}
          {p.facebook === 'key' ? <KeyField value={fb} onChange={setFb} link={KEY_PAGES.facebook} linkLabel="Facebook Live Producer se key lein" /> : null}
        </Platform>

        {note ? (
          <View style={{ backgroundColor: '#FDECEE', borderRadius: 12, padding: 12 }}>
            <Text style={{ color: RED, fontWeight: '600' }}>{note}</Text>
          </View>
        ) : null}
        <Text style={{ color: MUTED, fontSize: 12 }}>
          Login aur keys sirf is phone mein rehti hain.{' '}
          <Text style={{ color: MUTED, fontSize: 12, textDecorationLine: 'underline' }} onPress={() => router.push('/privacy')}>
            Privacy policy
          </Text>
        </Text>

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
          <Pressable onPress={onClose} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Text style={{ fontWeight: '700', color: INK }}>Rehne dein</Text>
          </Pressable>
          <Pressable onPress={() => void onSave({ youtube: yt, facebook: fb }, p, name)} style={{ backgroundColor: RED, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 }}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Mehfooz karein</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const input = { borderWidth: 1, borderColor: LINE, borderRadius: 12, padding: 12, color: INK, backgroundColor: SOFT } as const;

function Platform({ icon, colour, name, route, onRoute, children }: { icon: 'logo-youtube' | 'logo-facebook'; colour: string; name: string; route: Route; onRoute: (r: Route) => void; children: ReactNode }) {
  return (
    <View style={{ borderWidth: 1, borderColor: LINE, borderRadius: 16, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={icon} size={22} color={colour} />
        <Text style={{ fontWeight: '800', fontSize: 16, color: INK }}>{name}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, backgroundColor: SOFT, borderRadius: 999, padding: 4 }}>
        {(
          [
            ['off', 'Band'],
            ['account', 'Account se'],
            ['key', 'Stream key'],
          ] as Array<[Route, string]>
        ).map(([r, label]) => (
          <Pressable key={r} onPress={() => onRoute(r)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999, backgroundColor: route === r ? '#FFF' : 'transparent' }}>
            <Text style={{ fontWeight: route === r ? '800' : '600', color: route === r ? RED : MUTED, fontSize: 13 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {children}
    </View>
  );
}

function ConnectButton({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable disabled={busy} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, backgroundColor: RED, borderRadius: 999, paddingVertical: 12, opacity: pressed || busy ? 0.75 : 1 })}>
      {busy ? <ActivityIndicator color="#FFF" /> : <Ionicons name="link-outline" size={18} color="#FFF" />}
      <Text style={{ color: '#FFF', fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

function Connected({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E8F6EE', borderRadius: 12, padding: 12 }}>
      <Ionicons name="checkmark-circle" size={20} color="#1E7A4C" />
      <Text style={{ flex: 1, fontWeight: '700', color: INK }} numberOfLines={1}>
        {label}
      </Text>
      <Pressable onPress={onRemove} hitSlop={6}>
        <Text style={{ color: MUTED, fontSize: 13, textDecorationLine: 'underline' }}>Hatayein</Text>
      </Pressable>
    </View>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1.5, borderColor: on ? RED : LINE, backgroundColor: on ? '#FDECEE' : '#FFF' }}>
      <Text style={{ color: on ? RED : INK, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function KeyField({ value, onChange, link, linkLabel }: { value: string; onChange: (v: string) => void; link: string; linkLabel: string }) {
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="Stream key paste karein" style={input} />
      <Pressable onPress={() => void Linking.openURL(link)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} hitSlop={6}>
        <Ionicons name="open-outline" size={16} color={RED} />
        <Text style={{ color: RED, fontWeight: '700', fontSize: 13 }}>{linkLabel}</Text>
      </Pressable>
    </View>
  );
}
