import { Text, View } from 'react-native';
import { oversText } from '@/engine/replay';
import type { InningsState, MatchState } from '@/engine/types';
import { Card } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** One innings: batters with how they got out, extras, bowling figures. */
export function InningsCard({ state, inn }: { state: MatchState; inn: InningsState }) {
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
