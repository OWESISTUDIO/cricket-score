import { Ionicons } from '@expo/vector-icons';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cutPlan, inOpenPiece, moments, recorded, reelPick, type Moment } from '@/engine/clips';
import { highlightsFailureText, openPieceNote } from '@/camera/failureText';
import { stateOf, type StoredMatch } from '@/store/matches';
import { Card } from '@/ui/kit';
import { usePro } from '@/pro/license';
import { router } from 'expo-router';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { makeHighlightsMany } from '../../modules/live-studio';

const KIND: Record<Moment['kind'], string> = { six: 'Six', four: 'Four', wicket: 'Wicket' };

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

  const pro = usePro();
  const make = async (key: string, chosen: Moment[], name: string) => {
    if (!pro.active) {
      router.push('/pro' as never);
      return;
    }
    if (busy) return;
    setBusy(key);
    setNote(null);
    try {
      // Moments in a piece still being written are not cuttable yet (see cutPlan): they are
      // left out and the scorer is told, instead of the cutter failing on the open file.
      const plan = cutPlan(chosen, recordings);
      const stillRecording = chosen.some((m) => inOpenPiece(m, recordings));
      // The match is over: a piece with no end never finished (the camera was closed long ago),
      // so "close the camera" would be a dead end. While it is still going the recorder may
      // genuinely still be running.
      const ended = !!stateOf(match).result;
      if (!plan.length) {
        setNote(stillRecording ? openPieceNote(ended, false) : 'No recording for these moments (recording must be on).');
        return;
      }
      // All pieces of the recording (the match is recorded in pieces) into one video.
      const first = plan[0]?.path ?? '';
      const dir = first.slice(0, first.lastIndexOf('/'));
      // eslint-disable-next-line react-hooks/purity -- Event handler: the timestamp makes the saved file name unique.
      const made = [await makeHighlightsMany(plan, `${dir}/${name}-${String(Date.now())}.mp4`)];
      const perm = await MediaLibrary.requestPermissionsAsync(true).catch(() => null);
      // saveToLibraryAsync was removed from the main entry in expo-media-library 58 (it throws);
      // Asset.create is the replacement.
      if (perm?.granted) for (const f of made) await MediaLibrary.Asset.create(`file://${f}`).catch(() => undefined);
      const video = made[0];
      if (video && (await Sharing.isAvailableAsync())) await Sharing.shareAsync(`file://${video}`, { mimeType: 'video/mp4', dialogTitle: 'Share video' });
      setNote((perm?.granted ? 'Video saved to the gallery.' : 'Video ready.') + (stillRecording ? ` ${openPieceNote(ended, true)}` : ''));
    } catch (e) {
      console.warn('highlights failed', e);
      setNote(highlightsFailureText(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(null);
    }
  };

  if (!recordings.length) {
    return (
      <Card style={{ gap: 6, marginBottom: space(4) }}>
        <Text style={{ fontWeight: '800', fontSize: 16 }}>Highlights video</Text>
        <Text style={{ color: c.muted, fontSize: 13 }}>
          This match was not recorded on this phone. In the camera, tap ⏺ Record (or go live) and the 4s, 6s and wickets become a video and a reel here.
        </Text>
      </Card>
    );
  }

  const button = (key: string, icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!!busy} onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: c.primary, opacity: busy && busy !== key ? 0.5 : pressed ? 0.85 : 1 })}>
      {busy === key ? <ActivityIndicator color="#FFF" /> : <Ionicons name={icon} size={18} color="#FFF" />}
      <Text style={{ color: '#FFF', fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );

  return (
    <Card style={{ gap: space(3), marginBottom: space(4) }}>
      <Text style={{ fontWeight: '800', fontSize: 16 }}>Highlights video</Text>
      {/* Both teams' moments; an innings that was not recorded says so. */}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {([0, 1] as const).map((t) => {
          const all = list.filter((m) => m.team === t);
          const got = all.filter((m) => recorded(m, recordings)).length;
          return (
            <View key={t} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: c.surface2 }}>
              <Text style={{ fontWeight: '700', fontSize: 13, color: all.length && !got ? c.danger : c.text }}>
                {match.setup.teams[t].name}: {all.length ? (got ? `${String(got)} moments` : 'not recorded') : 'no moments'}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={{ color: c.muted, fontSize: 12 }}>About 13 s per moment. Reels are cut from the landscape recording.</Text>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        {button('all', 'film', 'Full highlights', () => void make('all', list, 'highlights'))}
        {button('reel', 'phone-landscape-outline', 'Reel (1 min)', () => void make('reel', reelPick(list, 5), 'reel'))}
      </View>
      {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}
      {list.length ? <Text style={{ fontWeight: '700', marginTop: space(2) }}>Replay clips</Text> : null}
      {list.map((m) => (
        <View key={m.index} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <Text style={{ width: 44, color: c.muted, fontWeight: '700' }}>{m.over}</Text>
          <Text style={{ flex: 1, fontWeight: '700' }}>{KIND[m.kind]}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Clip for over ${m.over}`} disabled={!!busy} onPress={() => void make(`m${String(m.index)}`, [m], `clip-${m.over}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface2, opacity: busy ? 0.6 : 1 }}>
            {busy === `m${String(m.index)}` ? <ActivityIndicator color={c.primary} size="small" /> : <Ionicons name="play-circle" size={18} color={c.primary} />}
            <Text style={{ fontWeight: '700' }}>Clip</Text>
          </Pressable>
        </View>
      ))}
    </Card>
  );
}
