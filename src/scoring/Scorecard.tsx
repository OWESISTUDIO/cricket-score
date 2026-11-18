import { Text, View } from 'react-native';
import { dismissalText, economy, fallOfWickets, yetToBat } from '@/engine/cardText';
import { oversText } from '@/engine/replay';
import type { InningsState, MatchState } from '@/engine/types';
import { Card } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** One innings: batters with how they got out, extras, bowling figures. */
export function InningsCard({ state, inn }: { state: MatchState; inn: InningsState }) {
  const c = useColors();
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bpo = state.setup.rules.ballsPerOver;
  const name = (id: string | undefined) => names.get(id ?? '') ?? '?';
  const waiting = yetToBat(inn, state.setup);
  const fow = fallOfWickets(inn, state.setup, name);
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
            <Text style={{ color: c.muted, fontSize: 12 }}>{b.out ? dismissalText(b.out, name) : 'not out'}</Text>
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
      {fow ? (
        <Text style={{ color: c.muted, marginTop: 4, fontSize: 12 }}>
          <Text style={{ fontWeight: '700' }}>Wickets gire: </Text>
          {fow}
        </Text>
      ) : null}
      {inn.order.length > 0 && waiting.length > 0 && !inn.closed ? (
        <Text style={{ color: c.muted, marginTop: 4, fontSize: 12 }}>
          <Text style={{ fontWeight: '700' }}>Baqi batter: </Text>
          {waiting.map((id) => name(id)).join(', ')}
        </Text>
      ) : null}
      {inn.bowlers.length ? (
        <View style={{ marginTop: space(3), borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3) }}>
          {inn.bowlers.map((b) => (
            <View key={b.player} style={{ flexDirection: 'row', paddingVertical: 3 }}>
              <Text style={{ color: c.text, flex: 1 }}>{names.get(b.player)}</Text>
              <Text style={{ color: c.muted }}>
                {oversText(b.balls, bpo)}-{b.maidens}-{b.runs}-{b.wickets} · eco {economy(b.runs, b.balls, bpo)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

