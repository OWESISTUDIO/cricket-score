import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { joinTarget } from '@/team/joinTarget';
import { useRecentJoins } from '@/team/recent';
import { QrScanner } from '@/team/QrScanner';
import { Button, Card, Screen, Title } from '@/ui/kit';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the join cards, like Home and My Teams. */
const STADIUM = require('../../assets/images/stadium-blue.jpg') as number;

/** The other phone joins a match here: type the code the match maker shared, or scan their QR. */
export default function Join() {
  const c = useColors();
  const dark = useIsDark();
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const recent = useRecentJoins();

  const go = (text: string) => {
    const to = joinTarget(text);
    if (!to) {
      setNote('That code does not look right. A join code has 16 letters, e.g. K7M3PX-ABCDEFGHJK.');
      return;
    }
    router.replace(to as never);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Join' }} />
      <Title sub="Get the code from the match owner">Join a match</Title>
      {/* Crisp stadium behind the join cards, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(3) }}>
      {recent.length ? (
        <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(2) }}>
          <Text style={{ fontWeight: '800' }}>Rejoin</Text>
          {recent.map((r) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Rejoin ${r.title}`} key={r.code} onPress={() => router.replace(`/remote/${r.code}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <Ionicons name="refresh-circle" size={24} color={c.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }}>{r.title}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }}>{new Date(r.at).toLocaleString()}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.muted} />
            </Pressable>
          ))}
        </Card>
      ) : null}
      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3) }}>
        <Text style={{ fontWeight: '800' }}>Enter the code</Text>
        <TextInput
          value={code}
          onChangeText={(t) => {
            setCode(t);
            setNote(null);
          }}
          placeholder="K7M3PX-ABCDEFGHJK"
          placeholderTextColor={c.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.md, padding: 14, fontSize: 18, letterSpacing: 1, color: c.text }}
        />
        <Button title="Join" icon={<Ionicons name="enter" size={20} color="#FFFFFF" />} onPress={() => go(code)} />
      </Card>
      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3) }}>
        <Text style={{ fontWeight: '800' }}>Or scan the QR</Text>
        {scan ? <QrScanner onCode={go} onClose={() => setScan(false)} /> : <Button title="Scan QR" tone="secondary" icon={<Ionicons name="qr-code" size={20} color={c.text} />} onPress={() => setScan(true)} />}
        <Text style={{ color: c.muted, fontSize: 13 }}>The QR is on the owner’s phone: match → ⋯ → Second phone.</Text>
      </Card>
      {note ? (
        <View style={{ backgroundColor: c.primarySoft, borderRadius: radius.md, padding: space(3) }}>
          <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text>
        </View>
      ) : null}
        </View>
      </View>
    </Screen>
  );
}
