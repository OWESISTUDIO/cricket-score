import { Ionicons } from '@expo/vector-icons';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cutPlan, moments, reelPick, type Moment } from '@/engine/clips';
import type { StoredMatch } from '@/store/matches';
import { Card } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { makeHighlights } from '../../modules/live-studio';

const KIND: Record<Moment['kind'], string> = { six: 'Chhakka', four: 'Chauka', wicket: 'Wicket' };

/**
 * Videos from the match recorded on this phone while live: all the 4s, 6s and wickets in one
 * video, a one-minute reel of the best, or one moment as a clip. Saved to the gallery and shared.
 */
export function VideoHighlights({ match }: { match: StoredMatch }) {
  const c = useColors();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const list = useMemo(() => moments(match.setup, match.events, match.times), [match]);
  const recordings = match.recordings ?? [];

  const make = async (key: string, chosen: Moment[], name: string) => {
    if (busy) return;
    setBusy(key);
    setNote(null);
    try {
      const plan = cutPlan(chosen, recordings);
      if (!plan.length) {
        setNote('In lamhon ki recording nahi mili (live ke dauran recording on honi chahiye).');
        return;
      }
      const made: string[] = [];
      for (const [i, p] of plan.entries()) {
        const dir = p.path.slice(0, p.path.lastIndexOf('/'));
        const out = `${dir}/${name}-${String(Date.now())}-${String(i)}.mp4`;
        made.push(await makeHighlights(p.path, p.segments, out));
      }
      const perm = await MediaLibrary.requestPermissionsAsync(true).catch(() => null);
      if (perm?.granted) for (const f of made) await MediaLibrary.saveToLibraryAsync(`file://${f}`).catch(() => undefined);
      const first = made[0];
      if (first && (await Sharing.isAvailableAsync())) await Sharing.shareAsync(`file://${first}`, { mimeType: 'video/mp4', dialogTitle: 'Video bhejein' });
      setNote(`${perm?.granted ? 'Gallery mein save ho gayi. ' : ''}${made.length > 1 ? `${String(made.length)} videos bani (live beech mein ruka tha).` : ''}`.trim() || 'Video ban gayi.');
    } catch {
      setNote('Video nahi ban saki. Recording poori hone dein (Live band karke) aur dobara koshish karein.');
    } finally {
      setBusy(null);
    }
  };

  if (!recordings.length) {
    return (
      <Card style={{ gap: 6, marginBottom: space(4) }}>
        <Text style={{ fontWeight: '800', fontSize: 16 }}>Highlights video</Text>
        <Text style={{ color: c.muted, fontSize: 13 }}>
          Is match ki recording is phone par nahi. Agli dafa live karte waqt camera ⚙ → "Recording" on rakhein — phir yahan se chauke, chhakke aur wickets ki video aur reel ban jayegi.
        </Text>
      </Card>
    );
  }

  const button = (key: string, icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
    <Pressable disabled={!!busy} onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: c.primary, opacity: busy && busy !== key ? 0.5 : pressed ? 0.85 : 1 })}>
      {busy === key ? <ActivityIndicator color="#FFF" /> : <Ionicons name={icon} size={18} color="#FFF" />}
      <Text style={{ color: '#FFF', fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );

  return (
    <Card style={{ gap: space(3), marginBottom: space(4) }}>
      <Text style={{ fontWeight: '800', fontSize: 16 }}>Highlights video</Text>
      <Text style={{ color: c.muted, fontSize: 13 }}>
        {list.length} lamhe recording mein · har lamha ~13 second. Vertical reel ke liye live Vertical mein karein.
      </Text>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        {button('all', 'film', 'Poori highlights', () => void make('all', list, 'highlights'))}
        {button('reel', 'phone-portrait', 'Reel (1 min)', () => void make('reel', reelPick(list, 5), 'reel'))}
      </View>
      {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}
      {list.length ? <Text style={{ fontWeight: '700', marginTop: space(2) }}>Replay clips</Text> : null}
      {list.map((m) => (
        <View key={m.index} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <Text style={{ width: 44, color: c.muted, fontWeight: '700' }}>{m.over}</Text>
          <Text style={{ flex: 1, fontWeight: '700' }}>{KIND[m.kind]}</Text>
          <Pressable disabled={!!busy} onPress={() => void make(`m${String(m.index)}`, [m], `clip-${m.over}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface2, opacity: busy ? 0.6 : 1 }}>
            {busy === `m${String(m.index)}` ? <ActivityIndicator color={c.primary} size="small" /> : <Ionicons name="play-circle" size={18} color={c.primary} />}
            <Text style={{ fontWeight: '700' }}>Clip</Text>
          </Pressable>
        </View>
      ))}
    </Card>
  );
}
