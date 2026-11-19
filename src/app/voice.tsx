import { Ionicons } from '@expo/vector-icons';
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
import { radius, space, useColors } from '@/ui/tokens';

/** What each kind is, and a line to say with energy — the commentator can say anything. */
const KINDS: Record<ClipKind, { title: string; say: string }> = {
  six: { title: 'Chhakka', say: 'CHHAKKA! Gend maidan se bahar! Kya zabardast shot hai!' },
  four: { title: 'Chauka', say: 'CHAUKA! Seedha boundary ke paar!' },
  bowled: { title: 'Bowled', say: 'BOWLED! Gilliyan hawa mein! Kya ball thi!' },
  caught: { title: 'Catch out', say: 'Hawa mein… aur CATCH! Out!' },
  runout: { title: 'Run out', say: 'RUN OUT! Crease tak nahi pohanch sake!' },
  lbw: { title: 'LBW', say: 'L B W! Umpire ki ungli utth gayi!' },
  stumped: { title: 'Stumped', say: 'STUMPED! Keeper ne kamaal kar diya!' },
  out: { title: 'Out (baqi)', say: 'OUT! Bara wicket!' },
  noball: { title: 'No-ball', say: 'No-ball! Agli gend free hit!' },
  fifty: { title: 'Fifty', say: 'FIFTY! Shandaar half century!' },
  hundred: { title: 'Hundred', say: 'HUNDRED! Kya innings hai, kya khiladi hai!' },
  partnership: { title: 'Partnership', say: 'Pachaas ki partnership! Dono jam gaye hain!' },
  innings: { title: 'Innings khatam', say: 'Innings khatam! Ab dekhte hain chase kaisi hoti hai!' },
  result: { title: 'Natija', say: 'Aur match khatam! Kya muqabla tha!' },
};

/**
 * The commentator's own voice: record lines for each kind of moment (several per kind play in
 * turn). Players record their names on the Players screen of a match; the app says the name first.
 */
export default function VoiceStudio() {
  const c = useColors();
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
        a.download = 'cricket-aawaz-clips.json';
        a.click();
        setNote('Backup file download ho gayi.');
        return;
      }
      const FS = await import('expo-file-system/legacy');
      const uri = `${FS.cacheDirectory ?? ''}cricket-aawaz-clips.json`;
      await FS.writeAsStringAsync(uri, text);
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Clips ka backup' });
    } catch {
      setNote('Backup nahi ban saka. Dobara koshish karein.');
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
      setNote(n === null ? 'Yeh clips ka backup nahi lagta.' : `${String(n)} clips aa gaye.`);
    } catch {
      setNote('Backup khul nahi saka.');
    }
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Apni aawaz' }} />
      <Title sub={`${String(total)} clips · har qism ke kai clips rakh sakte hain, baari baari chalenge`}>Commentary clips</Title>
      <Card style={{ marginBottom: space(4), backgroundColor: c.accentSoft, borderColor: c.accentSoft }}>
        <Text style={{ color: c.accent, fontWeight: '700' }}>Kaise:</Text>
        <Text style={{ color: c.text, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
          Mic dabayein, josh se bolein, phir "Band karein". Khiladi ka naam mat lein — naam alag se khiladi ki apni aawaz mein chalega (match → … → Players ke naam). Jis qism ka clip nahi, wahan phone ki aawaz bolegi.
        </Text>
      </Card>
      <View style={{ flexDirection: 'row', gap: space(3), marginBottom: space(4) }}>
        <View style={{ flex: 1 }}>
          <Button title="Backup share" tone="secondary" icon={<Ionicons name="share-outline" size={18} color={c.text} />} onPress={() => void doBackup()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Backup se laayein" tone="secondary" icon={<Ionicons name="download-outline" size={18} color={c.text} />} onPress={() => void doRestore()} />
        </View>
      </View>
      {note ? <Text style={{ color: c.primary, fontWeight: '600', marginBottom: space(3) }}>{note}</Text> : null}
      <View style={{ gap: space(3) }}>
        {CLIP_KINDS.map((k) => {
          const list = clips.lines[k] ?? [];
          return (
            <Card key={k} style={{ gap: space(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, flex: 1 }}>{KINDS[k].title}</Text>
                <RecordButton small label={list.length ? 'Aur' : 'Record'} onDone={(uri) => addLine(k, uri)} />
              </View>
              <Text style={{ color: c.muted, fontSize: 13, fontStyle: 'italic' }}>"{KINDS[k].say}"</Text>
              {list.map((uri, i) => (
                <View key={uri} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface2, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Pressable accessibilityLabel="Sunein" onPress={() => void playClip(uri)} hitSlop={6}>
                    <Ionicons name="play-circle" size={26} color={c.primary} />
                  </Pressable>
                  <Text style={{ flex: 1, fontWeight: '600' }}>Clip {i + 1}</Text>
                  <Pressable accessibilityLabel="Hatayein" onPress={() => removeLine(k, uri)} hitSlop={6}>
                    <Ionicons name="trash-outline" size={20} color={c.muted} />
                  </Pressable>
                </View>
              ))}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
