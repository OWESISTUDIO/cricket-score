import { Ionicons } from '@expo/vector-icons';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cutPlan, inOpenPiece, playerClips, recorded, reelPick, type PlayerClip } from '@/engine/clips';
import { highlightsFailureText, openPieceNote } from '@/camera/failureText';
import { stateOf, useMatches } from '@/store/matches';
import { Card, Segmented } from '@/ui/kit';
import { usePro } from '@/pro/license';
import { router } from 'expo-router';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { makeHighlightsMany } from '../../modules/live-studio';

type Side = 'bat' | 'bowl';

function label(c: PlayerClip, side: Side): string {
  const m = c.moment;
  if (side === 'bowl') return 'Wicket';
  if (m.kind === 'six') return 'Six';
  if (m.kind === 'four') return 'Four';
  return m.how ? `Out (${m.how === 'runout' ? 'run out' : m.how === 'hitwicket' ? 'hit wicket' : m.how})` : 'Out';
}

/**
 * One player's videos from every match recorded on this phone: batting (their 4s, 6s and how
 * they got out) or bowling (wickets they took), each as a clip, all as highlights, or a reel.
 */
export function PlayerVideos({ name, matchId }: { name: string; matchId?: string }) {
  const c = useColors();
  const all = useMatches();
  const matches = useMemo(() => (matchId ? all.filter((m) => m.setup.id === matchId) : all), [all, matchId]);
  const [side, setSide] = useState<Side>('bat');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const recs = useMemo(() => new Map(matches.map((m) => [m.setup.id, m.recordings ?? []] as const)), [matches]);
  const clips = useMemo(() => playerClips(matches, name, side), [matches, name, side]);
  const usable = clips.filter((x) => recorded(x.moment, recs.get(x.matchId) ?? []));

  const pro = usePro();
  const make = async (key: string, chosen: PlayerClip[], file: string) => {
    if (!pro.active) {
      router.push('/pro' as never);
      return;
    }
    if (busy) return;
    setBusy(key);
    setNote(null);
    try {
      // Each match's pieces from that match's recordings, all joined into one video.
      // Moments in a piece still being written are not cuttable yet (see cutPlan): they are
      // left out and the scorer is told, instead of the cutter failing on the open file.
      const plan = [...new Set(chosen.map((x) => x.matchId))].flatMap((id) =>
        cutPlan(
          chosen.filter((x) => x.matchId === id).map((x) => x.moment),
          recs.get(id) ?? [],
        ),
      );
      const stillRecording = chosen.some((x) => inOpenPiece(x.moment, recs.get(x.matchId) ?? []));
      // All of these moments' matches over: a piece with no end never finished (the camera was
      // closed long ago), so "close the camera" would be a dead end. Any match still going may
      // genuinely still be recording.
      const ended = chosen.every((x) => {
        const m = matches.find((mm) => mm.setup.id === x.matchId);
        return m ? !!stateOf(m).result : false;
      });
      if (!plan.length) {
        setNote(stillRecording ? openPieceNote(ended, false) : 'These moments were not recorded on this phone.');
        return;
      }
      const first = plan[0]?.path ?? '';
      const dir = first.slice(0, first.lastIndexOf('/'));
      const safe = name.replace(/[^A-Za-z0-9]+/g, '-');
      // eslint-disable-next-line react-hooks/purity -- Event handler: the timestamp makes the saved file name unique.
      const video = await makeHighlightsMany(plan, `${dir}/${safe}-${file}-${String(Date.now())}.mp4`);
      const perm = await MediaLibrary.requestPermissionsAsync(true).catch(() => null);
      // saveToLibraryAsync was removed from the main entry in expo-media-library 58 (it throws);
      // Asset.create is the replacement.
      if (perm?.granted) await MediaLibrary.Asset.create(`file://${video}`).catch(() => undefined);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(`file://${video}`, { mimeType: 'video/mp4', dialogTitle: 'Share video' });
      setNote((perm?.granted ? 'Video saved to the gallery.' : 'Video ready.') + (stillRecording ? ` ${openPieceNote(ended, true)}` : ''));
    } catch (e) {
      console.warn('highlights failed', e);
      setNote(highlightsFailureText(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(null);
    }
  };

  const big = (key: string, icon: keyof typeof Ionicons.glyphMap, text: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={text} disabled={!!busy || !usable.length} onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: c.primary, opacity: !usable.length || (busy && busy !== key) ? 0.45 : pressed ? 0.85 : 1 })}>
      {busy === key ? <ActivityIndicator color="#FFF" /> : <Ionicons name={icon} size={18} color="#FFF" />}
      <Text style={{ color: '#FFF', fontWeight: '800' }}>{text}</Text>
    </Pressable>
  );

  return (
    <Card style={{ gap: space(3) }}>
      <Text style={{ fontWeight: '800', fontSize: 18 }}>Videos</Text>
      <Segmented<Side>
        value={side}
        onChange={setSide}
        options={[
          { value: 'bat', label: 'Batting' },
          { value: 'bowl', label: 'Bowling' },
        ]}
      />
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        {big('all', 'film', side === 'bat' ? 'Batting highlights' : 'Bowling highlights', () => void make('all', usable, side === 'bat' ? 'batting' : 'bowling'))}
      </View>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        {big(
          'reel',
          'phone-landscape-outline',
          'Reel (best 5)',
          () => {
            const pick = new Set(reelPick(usable.map((x) => x.moment), 5));
            void make('reel', usable.filter((x) => pick.has(x.moment)), 'reel');
          },
        )}
      </View>
      {note ? <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text> : null}

      {clips.length === 0 ? (
        <Text style={{ color: c.muted }}>{side === 'bat' ? `No 4s, 6s or dismissals for ${name} yet.` : `No wickets for ${name} yet.`}</Text>
      ) : (
        clips.map((x) => {
          const ok = recorded(x.moment, recs.get(x.matchId) ?? []);
          const key = `${x.matchId}-${String(x.moment.index)}`;
          const k = x.moment.kind;
          return (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.line }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: k === 'six' ? c.six : k === 'four' ? c.four : c.danger }}>
                <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>{k === 'six' ? '6' : k === 'four' ? '4' : 'W'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }}>{label(x, side)}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                  {x.title} · over {x.moment.over}
                </Text>
              </View>
              {ok ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Clip for over ${x.moment.over}`} disabled={!!busy} onPress={() => void make(key, [x], `clip-${x.moment.over}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface2, opacity: busy ? 0.6 : 1 }}>
                  {busy === key ? <ActivityIndicator color={c.primary} size="small" /> : <Ionicons name="play-circle" size={18} color={c.primary} />}
                  <Text style={{ fontWeight: '700' }}>Clip</Text>
                </Pressable>
              ) : (
                <Text style={{ color: c.muted, fontSize: 12 }}>Not recorded</Text>
              )}
            </View>
          );
        })
      )}
    </Card>
  );
}
