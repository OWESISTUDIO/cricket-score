import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { problemWith, replay } from '@/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '@/engine/types';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { ScoreBar } from './ScoreBar';

const PLAYERS = [
  ['Ali', 'Usman', 'Hamza', 'Saad', 'Zain', 'Fahad', 'Bilal', 'Asad', 'Imran', 'Kashif', 'Tariq'],
  ['Moosa', 'Rizwan', 'Waseem', 'Shan', 'Hasan', 'Nabeel', 'Arif', 'Junaid', 'Faisal', 'Omer', 'Danish'],
] as const;

const BASE: MatchEvent[] = [
  { type: 'openers', striker: 'a0', nonStriker: 'a1', bowler: 'b0' },
  { type: 'ball', runs: 1 },
  { type: 'ball', runs: 4, boundary: true },
  { type: 'ball', runs: 0 },
  { type: 'ball', runs: 2 },
];

/**
 * A live sample of the score bar in the chosen design and team colours, with the real team
 * names. "Animation dekhein" plays the next big moment (six, four, wicket) so the sweep can be
 * seen before the match.
 */
export function DesignPreview({ designId, names, shorts, colours }: { designId: string; names: [string, string]; shorts: [string, string]; colours: [string, string] }) {
  const c = useColors();
  const [extra, setExtra] = useState(0);
  const setup: MatchSetup = useMemo(
    () => ({
      id: 'demo',
      title: 'Demo',
      overs: 10,
      battingFirst: 0,
      rules: DEFAULT_RULES,
      teams: [0, 1].map((t) => ({
        name: names[t as 0 | 1],
        short: shorts[t as 0 | 1],
        players: PLAYERS[t as 0 | 1].map((n, i) => ({ id: `${t === 0 ? 'a' : 'b'}${String(i)}`, name: n })),
      })) as MatchSetup['teams'],
    }),
    [names, shorts],
  );
  const events = useMemo(() => {
    // Each tap adds the next moment; the engine's own check keeps the sample a valid match
    // (the striker is the one out, a new batter walks in, a new over gets a new bowler).
    const out = [...BASE];
    let used = 2;
    for (let i = 0; i < extra; i++) {
      let st = replay(setup, out);
      if (st.current.needs === 'batter') {
        out.push({ type: 'batter', player: `a${String(used++)}`, onStrike: true });
        st = replay(setup, out);
      }
      if (st.current.needs === 'bowler') {
        const next = st.current.lastOverBowler === 'b0' ? 'b1' : 'b0';
        out.push({ type: 'bowler', player: next });
        st = replay(setup, out);
      }
      const kind = i % 3;
      const e: MatchEvent =
        kind === 0
          ? { type: 'ball', runs: 6, boundary: true }
          : kind === 1
            ? { type: 'ball', runs: 4, boundary: true }
            : { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: st.current.striker ?? 'a0' } };
      if (!problemWith(st, e)) out.push(e);
    }
    return out;
  }, [extra, setup]);
  const state = useMemo(() => replay(setup, events), [setup, events]);

  return (
    <View style={{ marginTop: space(4) }}>
      <View style={{ backgroundColor: '#1D2A22', borderRadius: radius.lg, paddingTop: 110, paddingBottom: space(4), paddingHorizontal: space(3), overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '60%', backgroundColor: '#2F4A35' }} />
        <ScoreBar state={state} designId={designId} teamColours={colours} />
      </View>
      <Pressable
        onPress={() => setExtra((n) => (n >= 8 ? 0 : n + 1))}
        style={({ pressed }) => ({ flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, marginTop: space(3), paddingVertical: 9, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: c.primarySoft, transform: [{ scale: pressed ? 0.96 : 1 }] })}
      >
        <Ionicons name="play" size={16} color={c.primary} />
        <Text style={{ color: c.primary, fontWeight: '700' }}>Animation dekhein</Text>
      </Pressable>
    </View>
  );
}
