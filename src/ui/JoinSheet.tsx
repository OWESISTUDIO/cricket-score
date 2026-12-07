import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { QrScanner } from '@/team/QrScanner';
import { joinTarget } from '@/team/joinTarget';
import { Button } from './kit';
import { BottomSheet } from './Sheet';
import { Text, TextInput } from './Text';
import { radius, space, useColors } from './tokens';

const EMBLEM = require('../../assets/images/intro-emblem.png') as number;

type Mode = 'menu' | 'scan' | 'code';

/**
 * "Join Match for Scoring": the other phone joins the match running on this one — scan
 * its QR or type its code. The same destination logic as the Join screen.
 */
export function JoinSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const [mode, setMode] = useState<Mode>('menu');
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string | null>(null);
  // Closing always resets the sheet, so it opens on the two choices every time.
  const close = () => {
    setMode('menu');
    setCode('');
    setNote(null);
    onClose();
  };

  const go = (text: string) => {
    const to = joinTarget(text);
    if (!to) {
      setNote('That code does not look right. A join code has 16 letters, e.g. K7M3PX-ABCDEFGHJK.');
      setMode('code');
      return;
    }
    close();
    router.replace(to as never);
  };

  const row = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface2, borderRadius: radius.md, padding: space(4) }}>
      <Ionicons name={icon} size={24} color={c.text} />
      <Text style={{ flex: 1, fontWeight: '700', fontSize: 16 }}>{label}</Text>
      <Ionicons name="chevron-forward" size={20} color={c.muted} />
    </Pressable>
  );

  return (
    <BottomSheet visible={visible} onClose={close}>
      <View style={{ gap: space(4) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, textAlign: 'center', fontWeight: '800', fontSize: 20 }}>Join Match for Scoring</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={10} style={{ position: 'absolute', right: 0 }}>
            <Ionicons name="close" size={24} color={c.text} />
          </Pressable>
        </View>
        {mode === 'menu' ? (
          <>
            <View style={{ alignItems: 'center' }}>
              <Image source={EMBLEM} style={{ width: 56, height: 56 }} contentFit="contain" />
              <Text style={{ color: c.muted, textAlign: 'center', marginTop: space(2) }}>Connect with the match running on another device</Text>
            </View>
            {row('scan-outline', 'Scan QR Code', () => setMode('scan'))}
            {row('keypad-outline', 'Enter Match Code', () => setMode('code'))}
          </>
        ) : mode === 'scan' ? (
          <>
            <QrScanner onCode={go} onClose={() => setMode('menu')} />
            {note ? (
              <Text style={{ color: c.primary, fontWeight: '600', textAlign: 'center' }}>{note}</Text>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setMode('menu')} style={{ alignSelf: 'center', padding: 8 }}>
              <Text style={{ color: c.primary, fontWeight: '700' }}>Back</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={{ color: c.muted, textAlign: 'center' }}>Enter the code from the match owner.</Text>
            <TextInput
              placeholder="K7M3PX-ABCDEFGHJK"
              placeholderTextColor={c.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              value={code}
              onChangeText={(t) => {
                setCode(t);
                setNote(null);
              }}
              maxLength={20}
              style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.md, color: c.text, fontSize: 17, padding: 14, letterSpacing: 1 }}
            />
            {note ? (
              <Text style={{ color: c.primary, fontWeight: '600', textAlign: 'center' }}>{note}</Text>
            ) : null}
            <Button title="Join" onPress={() => go(code)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setMode('menu')} style={{ alignSelf: 'center', padding: 8 }}>
              <Text style={{ color: c.primary, fontWeight: '700' }}>Back</Text>
            </Pressable>
          </>
        )}
      </View>
    </BottomSheet>
  );
}
