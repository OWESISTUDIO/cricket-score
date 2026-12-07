import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { CLIP_KINDS, type ClipKind } from '@/engine/voice';
import { playClip, RecordButton } from '@/scoring/RecordButton';
import { addLine, backupText, removeLine, restoreFrom, useClips } from '@/store/voiceClips';
import { Button, Card, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the voice clips, like Home and My Teams. */
const STADIUM = require('../../assets/images/stadium-blue.jpg') as number;

/** What each kind is, and a line to say with energy — the commentator can say anything. */
const KINDS: Record<ClipKind, { title: string; say: string }> = {
  six: { title: 'Six', say: 'SIX!' },
  four: { title: 'Four', say: 'FOUR!' },
  bowled: { title: 'Bowled', say: 'BOWLED!' },
  caught: { title: 'Caught', say: 'CAUGHT!' },
  runout: { title: 'Run out', say: 'RUN OUT!' },
  lbw: { title: 'LBW', say: 'L B W!' },
  stumped: { title: 'Stumped', say: 'STUMPED! Keeper ne kamaal kar diya!' },
  out: { title: 'Out (other)', say: 'OUT!' },
  noball: { title: 'No-ball', say: 'No-ball! Agli gend free hit!' },
  fifty: { title: 'Fifty', say: 'FIFTY! Shandaar half century!' },
  hundred: { title: 'Hundred', say: 'HUNDRED!' },
  partnership: { title: 'Partnership', say: 'FIFTY PARTNERSHIP!' },
  innings: { title: 'Innings over', say: 'INNINGS OVER!' },
  result: { title: 'Result', say: 'MATCH OVER!' },
};

/**
 * The commentator's own voice: record lines for each kind of moment (several per kind play in
 * turn). Players record their names on the Players screen of a match; the app says the name first.
 */
export default function VoiceStudio() {
  const c = useColors();
  const dark = useIsDark();
  const clips = useClips();
  const total = CLIP_KINDS.reduce((n, k) => n + (clips.lines[k]?.length ?? 0), 0);
  const [note, setNote] = useState<string | null>(null);

  const doBackup = async () => {
    setNote(null);
    try {
      const text = await backupText();
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = 'cricket-voice-clips.json';
        a.click();
        setNote('Backup file downloaded.');
        return;
      }
      const FS = await import('expo-file-system/legacy');
      const uri = `${FS.cacheDirectory ?? ''}cricket-aawaz-clips.json`;
      await FS.writeAsStringAsync(uri, text);
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Voice clips backup' });
    } catch {
      setNote('Could not make the backup. Try again.');
    }
  };

  const doRestore = async () => {
    setNote(null);
    try {
      const pick = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
      const file = pick.canceled ? null : pick.assets[0];
      if (!file) return;
      const text = Platform.OS === 'web' ? await (await fetch(file.uri)).text() : await (await import('expo-file-system/legacy')).readAsStringAsync(file.uri);
      const n = await restoreFrom(text);
      setNote(n === null ? 'This is not a voice clips backup.' : `${String(n)} clips added.`);
    } catch {
      setNote('Could not open the backup.');
    }
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: 'My voice' }} />
      <Title sub={`${String(total)} clips · several per moment play in turn`}>Commentary clips</Title>
      {/* Crisp stadium behind the voice clips, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(4) }}>
      <Card style={{ backgroundColor: c.accentSoft, borderColor: c.accentSoft, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
        <Text style={{ color: c.accent, fontWeight: '700' }}>How:</Text>
        <Text style={{ color: c.text, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
          Tap the mic, say it with energy, then tap Stop. Players record their own names (match → … → Players). Where there is no clip, the phone voice speaks.
        </Text>
      </Card>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <View style={{ flex: 1 }}>
          <Button title="Share backup" tone="secondary" icon={<Ionicons name="share-outline" size={18} color={c.text} />} onPress={() => void doBackup()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Restore backup" tone="secondary" icon={<Ionicons name="download-outline" size={18} color={c.text} />} onPress={() => void doRestore()} />
        </View>
      </View>
      {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}
      <View style={{ gap: space(3) }}>
        {CLIP_KINDS.map((k) => {
          const list = clips.lines[k] ?? [];
          return (
            <Card key={k} style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, flex: 1 }}>{KINDS[k].title}</Text>
                <RecordButton small label={list.length ? 'More' : 'Record'} onDone={(uri) => addLine(k, uri)} />
              </View>
              <Text style={{ color: c.muted, fontSize: 13, fontStyle: 'italic' }}>&ldquo;{KINDS[k].say}&rdquo;</Text>
              {list.map((uri, i) => (
                <View key={uri} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface2, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Pressable accessibilityLabel="Play" onPress={() => void playClip(uri)} hitSlop={6}>
                    <Ionicons name="play-circle" size={26} color={c.primary} />
                  </Pressable>
                  <Text style={{ flex: 1, fontWeight: '600' }}>Clip {i + 1}</Text>
                  <Pressable accessibilityLabel="Delete" onPress={() => removeLine(k, uri)} hitSlop={6}>
                    <Ionicons name="trash-outline" size={20} color={c.muted} />
                  </Pressable>
                </View>
              ))}
            </Card>
          );
        })}
      </View>
        </View>
      </View>
    </Screen>
  );
}
