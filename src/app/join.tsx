import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { parseJoinCode } from '@/team/protocol';
import { useRecentJoins } from '@/team/recent';
import { QrScanner } from '@/team/QrScanner';
import { Button, Card, Screen, Title } from '@/ui/kit';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/** "…/remote/K7M3PX-ABCDEFGHJK", a bare code, or a 6-letter watch code → where to go. */
function target(text: string): string | null {
  const fromLink = /\/remote\/([A-Za-z0-9-]+)/.exec(text)?.[1];
  const join = parseJoinCode(fromLink ?? text);
  if (join) return `/remote/${join.liveCode}-${join.secret}`;
  const watch = /\/live\/([A-Za-z0-9]{6})/.exec(text)?.[1] ?? text.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return watch.length === 6 ? `/live/${watch}` : null;
}

/**
 * The other phone joins a match here: type the code the match maker shared, or scan their QR.
 * The long (16) code joins the team; a 6-letter code only watches.
 */
export default function Join() {
  const c = useColors();
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const recent = useRecentJoins();

  const go = (text: string) => {
    const to = target(text);
    if (!to) {
      setNote('Yeh code sahi nahi lagta. Judne ka code 16 harf ka hota hai, maslan K7M3PX-ABCDEFGHJK.');
      return;
    }
    router.replace(to as never);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Code se judein' }} />
      <Title sub="Match banane wale se code lein">Doosra phone jorein</Title>
      {recent.length ? (
        <Card style={{ gap: space(2), marginBottom: space(3) }}>
          <Text style={{ fontWeight: '800' }}>Wapas judein</Text>
          {recent.map((r) => (
            <Pressable key={r.code} onPress={() => router.replace(`/remote/${r.code}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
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
      <Card style={{ gap: space(3) }}>
        <Text style={{ fontWeight: '800' }}>1. Code likhein</Text>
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
        <Button title="Judein" icon={<Ionicons name="enter" size={20} color="#FFFFFF" />} onPress={() => go(code)} />
      </Card>
      <Card style={{ gap: space(3), marginTop: space(3) }}>
        <Text style={{ fontWeight: '800' }}>2. Ya QR scan karein</Text>
        {scan ? <QrScanner onCode={go} onClose={() => setScan(false)} /> : <Button title="QR scan karein" tone="secondary" icon={<Ionicons name="qr-code" size={20} color={c.text} />} onPress={() => setScan(true)} />}
        <Text style={{ color: c.muted, fontSize: 13 }}>QR match banane wale ke phone par hai: match → ⋯ → "Doosra phone jorein".</Text>
      </Card>
      {note ? (
        <View style={{ backgroundColor: c.primarySoft, borderRadius: radius.md, padding: space(3), marginTop: space(3) }}>
          <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text>
        </View>
      ) : null}
    </Screen>
  );
}
