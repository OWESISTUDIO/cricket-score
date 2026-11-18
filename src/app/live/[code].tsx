import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScoreBar } from '@/design/ScoreBar';
import { oversText } from '@/engine/replay';
import type { InningsState, MatchState } from '@/engine/types';
import { useLive } from '@/live/useLive';
import { Card, Empty, Screen } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Anyone with the link: works in a browser and inside the app. */
export default function LiveViewer() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const live = useLive(code);

  if (live.status === 'connecting') {
    return (
      <Screen>
        <View style={{ alignItems: 'center', paddingTop: space(16), gap: 12 }}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.muted }}>Live se jor raha hai…</Text>
        </View>
      </Screen>
    );
  }
  if (live.status === 'waiting') {
    return (
      <Screen>
        <Empty emoji="⏳" title={`Match ${code ?? ''} abhi shuru nahi hua`} text="Scorer ke pehli ball likhte hi score yahan khud aa jayega." />
      </Screen>
    );
  }

  const { state, snapshot } = live;
  return (
    <Screen>
      <Stack.Screen options={{ title: snapshot.setup.title }} />
      {!live.connected ? (
        <Text style={{ color: c.accent, fontWeight: '700', marginBottom: space(3) }}>Connection gaya — dobara jor raha hai…</Text>
      ) : (
        <Text style={{ color: c.danger, fontWeight: '800', marginBottom: space(3) }}>● LIVE</Text>
      )}
      <View style={{ marginTop: space(10), marginBottom: space(6) }}>
        <ScoreBar state={state} designId={snapshot.designId} teamColours={snapshot.teamColours} />
      </View>
      {state.innings.map((inn, i) => (
        <InningsCard key={i} state={state} inn={inn} />
      ))}
    </Screen>
  );
}

function InningsCard({ state, inn }: { state: MatchState; inn: InningsState }) {
  const c = useColors();
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bpo = state.setup.rules.ballsPerOver;
  const extras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
  const cell = { color: c.text, width: 40, textAlign: 'right' as const };
  return (
    <Card style={{ marginBottom: space(4) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space(3) }}>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16 }}>{state.setup.teams[inn.batting].name}</Text>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16 }}>
          {inn.runs}/{inn.wickets} ({oversText(inn.legalBalls, bpo)})
        </Text>
      </View>
      {inn.batters.map((b) => (
        <View key={b.player} style={{ flexDirection: 'row', paddingVertical: 4, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: b.out ? '400' : '700' }}>{names.get(b.player)}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>{b.out ? dismissal(b.out.kind, names.get(b.out.bowler)) : 'not out'}</Text>
          </View>
          <Text style={[cell, { fontWeight: '700' }]}>{b.runs}</Text>
          <Text style={[cell, { color: c.muted }]}>{b.balls}</Text>
          <Text style={[cell, { color: c.muted }]}>{b.fours}×4</Text>
          <Text style={[cell, { color: c.muted }]}>{b.sixes}×6</Text>
        </View>
      ))}
      <Text style={{ color: c.muted, marginTop: 8 }}>
        Extras {extras} (wd {inn.extras.wide}, nb {inn.extras.noball}, b {inn.extras.bye}, lb {inn.extras.legbye})
      </Text>
      {inn.bowlers.length ? (
        <View style={{ marginTop: space(3), borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3) }}>
          {inn.bowlers.map((b) => (
            <View key={b.player} style={{ flexDirection: 'row', paddingVertical: 3 }}>
              <Text style={{ color: c.text, flex: 1 }}>{names.get(b.player)}</Text>
              <Text style={{ color: c.muted }}>
                {oversText(b.balls, bpo)}-{b.maidens}-{b.runs}-{b.wickets}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function dismissal(kind: string, bowler: string | undefined): string {
  const b = bowler ?? '';
  switch (kind) {
    case 'bowled':
      return `b ${b}`;
    case 'caught':
      return `c & b ${b}`;
    case 'lbw':
      return `lbw b ${b}`;
    case 'stumped':
      return `st b ${b}`;
    case 'hitwicket':
      return `hit wkt b ${b}`;
    case 'runout':
      return 'run out';
    default:
      return kind;
  }
}
