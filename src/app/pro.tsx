import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { useProConfig } from '@/pro/config';
import { activate, refreshPro, usePro } from '@/pro/license';
import { Button, Screen } from '@/ui/kit';
import { Group, Row } from '@/ui/SettingsKit';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors, useIsDark } from '@/ui/tokens';

const GOLD = '#FFC93C';

/** Sharp light-blue stadium photo behind the Pro content, like Home and My Teams. */
const STADIUM = require('../../assets/images/stadium-blue.jpg') as number;

/** Getting Pro: what it unlocks, the price, how to pay, and where the activation code goes. */
export default function ProScreen() {
  const c = useColors();
  const dark = useIsDark();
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

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Pro' }} />
      {/* Crisp stadium behind the Pro content, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
      <LinearGradient colors={['#FFE08A', GOLD, '#D49A00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: space(5), gap: 6, marginBottom: space(5) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#3A2A00', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="star" size={24} color={GOLD} />
          </View>
          <Text style={{ color: '#2A1E00', fontWeight: '900', fontSize: 24 }}>Pro</Text>
        </View>
        <Text style={{ color: '#3A2A00', fontWeight: '700', fontSize: 15 }}>{pro.active ? `Active until ${until}` : 'Go live, replays, highlights and every design'}</Text>
      </LinearGradient>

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
                <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="CWM1.…" placeholderTextColor={c.muted} style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.md, padding: 12, color: c.text, backgroundColor: c.surface2 }} />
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
      </View>
    </Screen>
  );
}
