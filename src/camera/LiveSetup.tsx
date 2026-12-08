import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import {
  connectFacebook,
  connectYouTube,
  disconnectFacebook,
  disconnectYouTube,
  facebookSaved,
  youTubeAccount,
  type LivePlan,
} from '@/accounts/auth';
import { KEY_PAGES } from '@/accounts/config';
import { accountText, AccountError } from '@/accounts/errors';
import { planProblem } from '@/accounts/plan';
import { isFbTargetExpired, type FbTarget } from '@/accounts/facebookApi';
import type { StreamKeys } from '@/store/streamKeys';
import { Choices, Group, Row, RowButton, Toggle } from '@/ui/SettingsKit';
import { Text, TextInput } from '@/ui/Text';
import { useColors } from '@/ui/tokens';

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
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const c = useColors();

  // Save used to fire-and-forget the host's onSave: a rejected write left the sheet sitting
  // there with no word about why, and nothing saved. Now a failure is said out loud here,
  // and a destination that could never stream (key route, no key) is refused with its reason.
  const save = async () => {
    const problem = planProblem(p, { youtube: yt, facebook: fb });
    if (problem) {
      setNote(problem);
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      await onSave({ youtube: yt, facebook: fb }, p, name);
    } catch (e) {
      setNote(`Could not save: ${e instanceof Error ? e.message : 'something went wrong on this phone. Try again.'}`);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    void youTubeAccount().then(setYtEmail);
    void facebookSaved().then((list) => {
      setTargets(list);
      if (list.some(isFbTargetExpired)) setNote(accountText('Facebook', new AccountError('expired')));
    });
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
      const result = await connectFacebook();
      if (result) {
        const list = result.targets;
        setTargets(list);
        const pick = list.find((t) => t.id === p.fbTargetId) ?? list.find((t) => t.kind === 'page') ?? list[0];
        setP((x) => ({ ...x, fbTargetId: pick.id }));
        if (result.pagesError) setNote(accountText('Facebook', result.pagesError));
      }
    } catch (e) {
      setNote(accountText('Facebook', e));
    } finally {
      setBusy(null);
    }
  };

  const fbOn = p.facebook !== 'off';
  const ytOn = p.youtube !== 'off';

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <View style={{ width: '100%', maxWidth: 520, maxHeight: '100%', backgroundColor: c.bg, borderRadius: 24, overflow: 'hidden' }}>
        {/* Header: what this is, and a way out. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.surface }}>
          <Text style={{ flex: 1, fontWeight: '800', fontSize: 19, color: c.text }}>Go live to</Text>
          <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
            <Ionicons name="close" size={20} color={c.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <Group title="Video">
            <Row first icon="text-outline" colour="#2F6FE4" title="Title" below={<TextInput value={name} onChangeText={setName} placeholder="Team A vs Team B" placeholderTextColor={c.muted} style={[input, { color: c.text, borderColor: c.line, backgroundColor: c.surface2 }]} />} />
          </Group>

          <Group title="YouTube">
            <Row first icon="logo-youtube" colour="#FF0000" title="Live on YouTube" right={<Toggle value={ytOn} onChange={(on) => setP({ ...p, youtube: on ? (ytEmail ? 'account' : 'key') : 'off' })} />} />
            {ytOn ? <Row icon="swap-horizontal-outline" colour="#8A8A93" title="Using" right={<Choices compact value={p.youtube === 'key' ? 'key' : 'account'} options={[['account', 'Account'], ['key', 'Key']]} onChange={(v) => setP({ ...p, youtube: v })} />} /> : null}
            {p.youtube === 'account' ? (
              ytEmail ? (
                <>
                  <Row icon="person-circle-outline" colour="#1E7A4C" title={ytEmail} sub="Connected" right={<RowButton tone="plain" label="Remove" onPress={() => void disconnectYouTube().then(() => setYtEmail(null))} />} />
                  <Row icon="eye-outline" colour="#2F6FE4" title="Who can watch" right={<Choices compact value={p.privacy === 'unlisted' ? 'unlisted' : 'public'} options={[['public', 'Public'], ['unlisted', 'Link']]} onChange={(v) => setP({ ...p, privacy: v })} />} />
                </>
              ) : (
                <Row icon="link-outline" colour="#FF0000" title="Connect YouTube" sub="Sign in once, no stream key" right={busy === 'yt' ? <ActivityIndicator color={c.primary} /> : <RowButton label="Connect" onPress={() => void linkYouTube()} />} />
              )
            ) : null}
            {p.youtube === 'key' ? <Row icon="key-outline" colour="#B98A1E" title="Stream key" below={<KeyField value={yt} onChange={setYt} link={KEY_PAGES.youtube} linkLabel="Get it from YouTube Studio" />} /> : null}
          </Group>

          <Group title="Facebook">
            <Row first icon="logo-facebook" colour="#1877F2" title="Live on Facebook" right={<Toggle value={fbOn} onChange={(on) => setP({ ...p, facebook: on ? (targets.length ? 'account' : 'key') : 'off' })} />} />
            {fbOn ? <Row icon="swap-horizontal-outline" colour="#8A8A93" title="Using" right={<Choices compact value={p.facebook === 'key' ? 'key' : 'account'} options={[['account', 'Account'], ['key', 'Key']]} onChange={(v) => setP({ ...p, facebook: v })} />} /> : null}
            {p.facebook === 'account' ? (
              targets.length ? (
                <>
                  {targets.map((t) => {
                    const on = p.fbTargetId === t.id;
                    return (
                      <Row
                        key={t.id}
                        icon={t.kind === 'page' ? 'flag-outline' : 'person-outline'}
                        colour={on ? '#1877F2' : '#B5B5BC'}
                        title={t.name}
                        sub={t.kind === 'page' ? 'Page' : 'Profile — limited live'}
                        onPress={() => setP({ ...p, fbTargetId: t.id })}
                        right={<Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.primary : c.muted} />}
                      />
                    );
                  })}
                  <Row icon="log-out-outline" colour="#8A8A93" title="Remove Facebook" onPress={() => void disconnectFacebook().then(() => setTargets([]))} right={<View />} />
                </>
              ) : (
                <Row icon="link-outline" colour="#1877F2" title="Connect Facebook" sub="Profile or a Page you manage" right={busy === 'fb' ? <ActivityIndicator color={c.primary} /> : <RowButton label="Connect" onPress={() => void linkFacebook()} />} />
              )
            ) : null}
            {p.facebook === 'key' ? <Row icon="key-outline" colour="#B98A1E" title="Stream key" below={<KeyField value={fb} onChange={setFb} link={KEY_PAGES.facebook} linkLabel="Get it from Live Producer" />} /> : null}
          </Group>

          {note ? (
            <View style={{ backgroundColor: c.primarySoft, borderRadius: 12, padding: 12, marginBottom: 12 }}>
              <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text>
            </View>
          ) : null}
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
            Sign-ins and keys stay on this phone.{' '}
            <Text style={{ color: c.muted, fontSize: 12, textDecorationLine: 'underline' }} onPress={() => router.push('/privacy')}>
              Privacy policy
            </Text>
          </Text>
        </ScrollView>

        <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface }}>
          <Pressable disabled={saving} onPress={() => void save()} style={({ pressed }) => ({ backgroundColor: c.primary, paddingVertical: 14, borderRadius: 999, alignItems: 'center', opacity: saving ? 0.6 : pressed ? 0.85 : 1 })}>
            {saving ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16 }}>Saving…</Text>
              </View>
            ) : (
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16 }}>Save</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const input = { borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 } as const;

function KeyField({ value, onChange, link, linkLabel }: { value: string; onChange: (v: string) => void; link: string; linkLabel: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="Paste the stream key" placeholderTextColor={c.muted} style={[input, { color: c.text, borderColor: c.line, backgroundColor: c.surface2 }]} />
      <Pressable onPress={() => void Linking.openURL(link)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} hitSlop={6}>
        <Ionicons name="open-outline" size={16} color={c.primary} />
        <Text style={{ color: c.primary, fontWeight: '700', fontSize: 13 }}>{linkLabel}</Text>
      </Pressable>
    </View>
  );
}
