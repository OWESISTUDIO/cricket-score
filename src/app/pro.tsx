import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { useProConfig } from '@/pro/config';
import { activate, refreshPro, usePro } from '@/pro/license';
import { AppHeader } from '@/ui/AppHeader';
import { Button, Screen } from '@/ui/kit';
import { Group, Row } from '@/ui/SettingsKit';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

const GOLD = '#FFC93C';

/** Getting Pro: what it unlocks, the price, how to pay, and where the activation code goes. */
export default function ProScreen() {
  const c = useColors();
  const pro = usePro();
  const cfg = useProConfig();
  const [code, setCode] = useState('');
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void refreshPro();
  }, []);

  const until = pro.until ? new Date(pro.until).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const wa = (cfg.pay.whatsapp ?? '').replace(/[^\d]/g, '');
  const message = `Cricket with Moosa Pro\nMy phone code: ${pro.device}`;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Pro</Text>
      </View>

      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, padding: space(5), gap: 6, marginBottom: space(5) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="star" size={24} color="#3A2A00" />
          </View>
          <Text style={{ color: c.text, fontWeight: '900', fontSize: 24 }}>Pro</Text>
        </View>
        <Text style={{ color: c.muted, fontWeight: '700', fontSize: 15 }}>{pro.active ? `Active until ${until}` : 'Go live, replays, highlights and every design'}</Text>
      </View>

      <Group title="What Pro unlocks">
        <Row first icon="radio" colour="#C8102E" title="Live on YouTube and Facebook" />
        <Row icon="play-back" colour="#6A1FB0" title="Instant replays with animations" />
        <Row icon="film" colour="#E08A1E" title="Highlight videos and reels" />
        <Row icon="color-palette" colour="#0D5BB5" title="All 20 scoreboard designs" />
      </Group>

      {pro.active ? null : (
        <>
          <Group title="Plans">
            {cfg.plans.map((p, i) => (
              <Row key={`${String(p.days)}-${p.price}`} first={i === 0} icon="pricetag" colour="#1E7A4C" title={p.label} sub={`${String(p.days)} days`} value={p.price} />
            ))}
          </Group>

          <Group title="How to get it" footer={cfg.note}>
            <Row
              first
              icon="cash-outline"
              colour="#1E7A4C"
              title="1. Pay"
              sub={
                [cfg.pay.jazzcash ? `JazzCash ${cfg.pay.jazzcash}` : '', cfg.pay.easypaisa ? `Easypaisa ${cfg.pay.easypaisa}` : '', cfg.pay.name ? `Name: ${cfg.pay.name}` : ''].filter(Boolean).join(' · ') ||
                'Ask the seller for the payment number.'
              }
            />
            <Row
              icon="phone-portrait-outline"
              colour="#2F6FE4"
              title="2. Send your phone code"
              sub={pro.device || '…'}
              onPress={() => {
                if (wa) void Linking.openURL(`https://wa.me/${wa}?text=${encodeURIComponent(message)}`);
                else void Share.share({ message });
              }}
              right={<Ionicons name={wa ? 'logo-whatsapp' : 'share-outline'} size={22} color={wa ? '#1E7A4C' : c.muted} />}
            />
            <Row icon="key-outline" colour="#B98A1E" title="3. Enter the code you receive" below={
              <View style={{ gap: 10 }}>
                <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="CWM1.…" placeholderTextColor={c.muted} style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.md, padding: 14, fontSize: 15, color: c.text, backgroundColor: c.surface }} />
                <Button
                  title={busy ? 'Checking…' : 'Activate'}
                  disabled={busy || !code.trim()}
                  onPress={async () => {
                    setBusy(true);
                    setNote(null);
                    const err = await activate(code);
                    setNote(err ? { text: err, ok: false } : { text: 'Pro is on. Thank you!', ok: true });
                    setBusy(false);
                  }}
                />
              </View>
            } />
          </Group>
        </>
      )}

      {note ? <Text style={{ color: note.ok ? '#1E7A4C' : c.danger, fontWeight: '700', textAlign: 'center', marginBottom: space(4) }}>{note.text}</Text> : null}
      {pro.revoked ? (
        <Text style={{ color: c.danger, fontWeight: '700', textAlign: 'center', marginBottom: space(4) }}>
          Pro access for this device is currently paused by the owner.
        </Text>
      ) : null}

      {pro.active ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Share phone code" onPress={() => void Share.share({ message })} style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={{ color: c.muted }}>Phone code: {pro.device}</Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}
