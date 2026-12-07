import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { feed } from '@/engine/feed';
import type { DismissalKind, Extra, MatchEvent } from '@/engine/types';
import { editEvent, setOvers, useMatch } from '@/store/matches';
import { Button, Card, Choice, Empty, Label, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the edit cards, like Home and My Teams. */
const STADIUM = require('../../../assets/images/stadium-blue.jpg') as number;

type BallEvent = Extract<MatchEvent, { type: 'ball' }>;
type ExtraChoice = 'none' | Extra;
type OutChoice = 'none' | Extract<DismissalKind, 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped'>;

/**
 * Fix a match while it is on: overs, players' names, and any ball already scored (change it or
 * remove it). Every change is checked against the rest of the match before it is kept.
 */
export default function EditMatch() {
  const c = useColors();
  const dark = useIsDark();
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useMatch(id);
  const [overs, setOversText] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ index: number; ev: BallEvent; over: string; batter?: string } | null>(null);

  const balls = useMemo(() => (match ? feed(match.setup, match.events, 'en').filter((it) => it.kind === 'ball').reverse() : []), [match]);

  if (!match) {
    return (
      <Screen>
        <Empty emoji="🔎" title="Match not found" text="It may have been deleted." />
      </Screen>
    );
  }
  const shownOvers = overs ?? match.setup.overs;
  const names = new Map(match.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Edit match' }} />
      <Title sub="Each change is checked against the whole match">Edit match</Title>
      {/* Crisp stadium behind the edit cards, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(3) }}>

      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3) }}>
        <Text style={{ fontWeight: '800', fontSize: 17 }}>Overs</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(4) }}>
          <Pressable accessibilityLabel="Fewer" onPress={() => setOversText(Math.max(1, shownOvers - 1))} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
            <Ionicons name="remove" size={24} color={c.text} />
          </Pressable>
          <Text style={{ fontSize: 30, fontWeight: '900', minWidth: 60, textAlign: 'center' }}>{shownOvers}</Text>
          <Pressable accessibilityLabel="More" onPress={() => setOversText(Math.min(100, shownOvers + 1))} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
            <Ionicons name="add" size={24} color={c.text} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {shownOvers !== match.setup.overs ? (
            <Button
              title="Save"
              onPress={async () => {
                const why = await setOvers(match.setup.id, shownOvers);
                setNote(why ?? `Overs are now ${String(shownOvers)}.`);
                if (!why) setOversText(null);
              }}
            />
          ) : null}
        </View>
      </Card>

      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Players" onPress={() => router.push({ pathname: '/players/[id]', params: { id: match.setup.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="people" size={22} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', fontSize: 17 }}>Players</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>Fix a name or add a player</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={c.muted} />
        </Pressable>
      </Card>

      {note ? (
        <View style={{ backgroundColor: c.primarySoft, borderRadius: radius.md, padding: space(3) }}>
          <Text style={{ color: c.primary, fontWeight: '600' }}>{note}</Text>
        </View>
      ) : null}

      <Text style={{ fontWeight: '800', fontSize: 17 }}>Balls (newest first): tap to change</Text>
      {balls.length === 0 ? <Text style={{ color: c.muted }}>No balls yet.</Text> : null}
      <View style={{ gap: 8 }}>
        {balls.map((b) => {
          const index = Number(b.id.split('-')[1]) - 1;
          const ev = match.events[index];
          if (!ev || ev.type !== 'ball') return null;
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit ball ${b.over}`} key={b.id} onPress={() => setEditing({ index, ev, over: b.over, ...(b.mark.batter ? { batter: b.mark.batter } : {}) })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.7 : 1, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2 })}>
              <Text style={{ fontWeight: '800', width: 44, color: c.muted }}>{b.over}</Text>
              <View style={{ minWidth: 40, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: b.mark.kind === 'wicket' ? c.danger : b.mark.kind === 'six' || b.mark.kind === 'four' ? c.primary : c.surface2, alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', color: b.mark.kind === 'wicket' || b.mark.kind === 'six' || b.mark.kind === 'four' ? '#FFF' : c.text }}>{b.mark.label}</Text>
              </View>
              <Text style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>
                {names.get(b.mark.batter ?? '') ?? ''} · {b.score}
              </Text>
              <Ionicons name="create-outline" size={20} color={c.muted} />
            </Pressable>
          );
        })}
      </View>
        </View>
      </View>

      {editing ? (
        <BallEditor
          key={editing.index}
          over={editing.over}
          ev={editing.ev}
          onClose={() => setEditing(null)}
          onSave={async (next) => {
            const fixed = next && next.wicket && !next.wicket.out ? { ...next, wicket: { ...next.wicket, out: editing.batter ?? '' } } : next;
            const why = await editEvent(match.setup.id, editing.index, fixed);
            if (why) return why;
            setNote(next ? `Ball ${editing.over} changed.` : `Ball ${editing.over} deleted.`);
            setEditing(null);
            return null;
          }}
        />
      ) : null}
    </Screen>
  );
}

function BallEditor({ over, ev, onClose, onSave }: { over: string; ev: BallEvent; onClose: () => void; onSave: (next: BallEvent | null) => Promise<string | null> }) {
  const c = useColors();
  const [runs, setRuns] = useState(ev.runs);
  const [extra, setExtra] = useState<ExtraChoice>(ev.extra ?? 'none');
  const [out, setOut] = useState<OutChoice>((ev.wicket?.kind as OutChoice | undefined) ?? 'none');
  const [why, setWhy] = useState<string | null>(null);

  const build = (): BallEvent => {
    const next: BallEvent = { type: 'ball', runs };
    if (extra !== 'none') next.extra = extra;
    if (ev.noBallRunsFrom && extra === 'noball') next.noBallRunsFrom = ev.noBallRunsFrom;
    if ((runs === 4 || runs === 6) && (extra === 'none' || extra === 'bye' || extra === 'legbye' || extra === 'noball')) next.boundary = true;
    if (out !== 'none') next.wicket = { kind: out, out: ev.wicket?.out ?? '', ...(ev.wicket?.fielder && ev.wicket.kind === out ? { fielder: ev.wicket.fielder } : {}) };
    return next;
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(10,10,12,0.5)', justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%' }}>
          <ScrollView contentContainerStyle={{ padding: space(5), gap: space(3), paddingBottom: space(10) }}>
            <Text style={{ fontWeight: '800', fontSize: 20 }}>Change ball {over}</Text>
            <Label>Runs</Label>
            <Choice value={runs} onChange={setRuns} options={[0, 1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
            <Label>Extra</Label>
            <Choice<ExtraChoice>
              value={extra}
              onChange={setExtra}
              options={[
                { value: 'none', label: 'None' },
                { value: 'wide', label: 'Wide' },
                { value: 'noball', label: 'No-ball' },
                { value: 'bye', label: 'Bye' },
                { value: 'legbye', label: 'Leg-bye' },
              ]}
            />
            <Label>Out</Label>
            <Choice<OutChoice>
              value={out}
              onChange={setOut}
              options={[
                { value: 'none', label: 'Not out' },
                { value: 'bowled', label: 'Bowled' },
                { value: 'caught', label: 'Catch' },
                { value: 'lbw', label: 'LBW' },
                { value: 'runout', label: 'Run out' },
                { value: 'stumped', label: 'Stumped' },
              ]}
            />
            {why ? <Text style={{ color: c.danger, fontWeight: '600' }}>{why}</Text> : null}
            <Button title="Save" onPress={async () => setWhy(await onSave(build()))} />
            <Button title="Delete this ball" tone="secondary" onPress={async () => setWhy(await onSave(null))} />
            <Button title="Cancel" tone="secondary" onPress={onClose} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
