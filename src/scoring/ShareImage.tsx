import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { readableOn } from '@/design/themes';
import { playerOfTheMatch } from '@/engine/potm';
import { oversText } from '@/engine/replay';
import { topBatters, topBowlers } from '@/engine/top';
import type { MatchState } from '@/engine/types';
import { TeamDot } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

const W = 360;

/**
 * The scorecard as a picture for WhatsApp groups: brand band, both teams with their scores, the
 * result, top batters and bowlers, player of the match and the live link. Drawn at 360 wide and
 * captured at three times that, so it is sharp on any phone.
 */
export function ScoreImage({ state, colours, link }: { state: MatchState; colours: [string, string]; link?: string }) {
  const c = useColors();
  const bpo = state.setup.rules.ballsPerOver;
  const r = state.result;
  const potm = playerOfTheMatch(state, 1)[0];
  const bats = topBatters(state, 3);
  const bowls = topBowlers(state, 3);
  const resultText = r
    ? r.kind === 'won'
      ? `${state.setup.teams[r.winner].name} jeet gaye — ${String(r.margin)} ${r.by === 'runs' ? 'run' : 'wicket'} se`
      : r.kind === 'tie'
        ? 'Match tie'
        : 'Natija nahi nikla'
    : 'Match jaari hai';

  return (
    <View style={{ width: W, backgroundColor: '#F7F5EF', borderRadius: 22, overflow: 'hidden' }}>
      <LinearGradient colors={[c.primaryTop, c.primaryBottom]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MaterialCommunityIcons name="cricket" size={20} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 15, flex: 1 }}>Cricket with Moosa</Text>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 11, letterSpacing: 1 }}>{r ? 'RESULT' : 'LIVE'}</Text>
        </View>
      </LinearGradient>

      <View style={{ padding: 18, gap: 12 }}>
        {[state.setup.battingFirst, state.setup.battingFirst === 0 ? 1 : 0].map((side) => {
          const s = side as 0 | 1;
          const inn = state.innings.find((i) => i.batting === s && i.order.length > 0);
          const team = state.setup.teams[s];
          return (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}>
              <TeamDot name={team.name} colour={colours[s]} size={42} />
              <Text style={{ flex: 1, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
                {team.name}
              </Text>
              {inn ? (
                <Text style={{ fontWeight: '800', fontSize: 22 }}>
                  {inn.runs}/{inn.wickets}
                  <Text style={{ color: c.muted, fontWeight: '500', fontSize: 13 }}> ({oversText(inn.legalBalls, bpo)})</Text>
                </Text>
              ) : (
                <Text style={{ color: c.muted }}>Batting baqi</Text>
              )}
            </View>
          );
        })}

        <View style={{ backgroundColor: r ? c.primary : c.slate, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{resultText}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            { title: 'TOP BATTERS', rows: bats.map((b) => ({ name: b.name, team: b.team, val: `${String(b.runs)}${b.out ? '' : '*'}`, sub: `(${String(b.balls)})` })) },
            { title: 'TOP BOWLERS', rows: bowls.map((b) => ({ name: b.name, team: b.team, val: `${String(b.wickets)}/${String(b.runs)}`, sub: `(${b.overs})` })) },
          ].map((col) => (
            <View key={col.title} style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}>
              <Text style={{ color: c.muted, fontWeight: '700', fontSize: 10, letterSpacing: 1, marginBottom: 6 }}>{col.title}</Text>
              {col.rows.length === 0 ? <Text style={{ color: c.muted, fontSize: 12 }}>—</Text> : null}
              {col.rows.map((row, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
                  <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: colours[row.team] }} />
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <Text style={{ fontSize: 13, fontWeight: '800' }}>
                    {row.val}
                    <Text style={{ color: c.muted, fontSize: 10, fontWeight: '500' }}> {row.sub}</Text>
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>

        {potm ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.accentSoft, borderRadius: 16, padding: 12 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="medal" size={20} color={readableOn(c.accent)} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.accent, fontWeight: '700', fontSize: 10, letterSpacing: 1 }}>PLAYER OF THE MATCH</Text>
              <Text style={{ fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
                {potm.name}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                {potm.reason}
              </Text>
            </View>
          </View>
        ) : null}

        {link ? (
          <Text style={{ color: c.muted, fontSize: 11, textAlign: 'center' }} numberOfLines={1}>
            Live score: {link}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** A button that shows the picture, then shares it (phone) or downloads it (web). */
export function ShareImageButton({ state, colours, link, label = 'Scorecard image share karein' }: { state: MatchState; colours: [string, string]; link?: string; label?: string }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const card = useRef<ComponentRef<typeof View>>(null);
  // view-shot types predate React 19's ref shapes; the ref is a plain host view.
  const target = card as unknown as Parameters<typeof captureRef>[0];

  const share = async () => {
    setBusy(true);
    setMsg(null);
    try {
      if (Platform.OS === 'web') {
        const uri = await captureRef(target, { format: 'png', quality: 1, result: 'data-uri' });
        const a = document.createElement('a');
        a.href = uri;
        a.download = `${state.setup.title.replace(/[^\w -]+/g, '')}-scorecard.png`;
        a.click();
        setMsg('Image download ho gayi — ab WhatsApp par bhej dein.');
      } else {
        const uri = await captureRef(target, { format: 'png', quality: 1, result: 'tmpfile', width: W * 3 });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Scorecard share karein' });
        else setMsg('Is phone par share ka option nahi mila.');
      }
    } catch {
      setMsg('Image nahi ban saki. Dobara koshish karein.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: radius.pill, overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }] })}
      >
        <LinearGradient pointerEvents="none" colors={[c.primaryTop, c.primaryBottom]} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
        <Ionicons name="image" size={20} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>{label}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.75)' }}>
          <ScrollView contentContainerStyle={{ alignItems: 'center', padding: space(5), gap: space(4) }}>
            <View ref={card} collapsable={false}>
              <ScoreImage state={state} colours={colours} {...(link ? { link } : {})} />
            </View>
            {msg ? <Text style={{ color: '#FFFFFF', textAlign: 'center' }}>{msg}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, width: W }}>
              <Pressable onPress={() => setOpen(false)} style={{ flex: 1, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Band karein</Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={() => void share()}
                style={{ flex: 1, flexDirection: 'row', gap: 8, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
              >
                <Ionicons name={Platform.OS === 'web' ? 'download' : 'logo-whatsapp'} size={18} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{busy ? 'Ban rahi hai…' : Platform.OS === 'web' ? 'Download' : 'Share'}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
