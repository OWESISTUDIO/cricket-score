import { View, type TextStyle } from 'react-native';
import { Text } from '@/ui/Text';
import { readableOn } from '@/design/themes';
import { CONDENSED, TABULAR } from '@/design/type';
import { dismissalText, economy, yetToBat } from '@/engine/cardText';
import { oversText } from '@/engine/replay';
import type { InningsState, MatchState } from '@/engine/types';
import { radius, space, useColors } from '@/ui/tokens';

const sr = (runs: number, balls: number) => (balls > 0 ? ((runs * 100) / balls).toFixed(1) : '-');

/**
 * One innings, laid out like an international scorecard: a team band with the total, the batting
 * table (R B 4s 6s SR) with the top scorer marked, extras and total, fall of wickets, who did not
 * bat, and the bowling table (O M R W ECON) with the best bowler marked.
 */
export function InningsCard({ state, inn, colour, part = 'all' }: { state: MatchState; inn: InningsState; colour?: string; part?: 'all' | 'batting' | 'bowling' }) {
  const c = useColors();
  const band = colour ?? c.primary;
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bpo = state.setup.rules.ballsPerOver;
  const name = (id: string | undefined) => names.get(id ?? '') ?? '?';
  const waiting = yetToBat(inn, state.setup);
  const extras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
  const top = Math.max(0, ...inn.batters.map((b) => b.runs));
  const best = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const rr = inn.legalBalls > 0 ? ((inn.runs * bpo) / inn.legalBalls).toFixed(2) : '0.00';

  const cond: TextStyle = { fontFamily: CONDENSED };
  const head: TextStyle = { ...cond, color: c.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1 };
  const num = (w = 38): TextStyle => ({ ...cond, ...TABULAR, width: w, textAlign: 'right', color: c.text, fontSize: 14 });
  const rule = { borderTopWidth: 1, borderTopColor: c.line };

  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden', marginBottom: space(4) }}>
      {/* Team band */}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: band, paddingHorizontal: space(4), paddingVertical: 10 }}>
        <Text style={[cond, { color: readableOn(band), fontWeight: '900', fontSize: 17, letterSpacing: 1, flex: 1 }]} numberOfLines={1}>
          {part === 'bowling' ? `${state.setup.teams[inn.batting === 0 ? 1 : 0].name.toUpperCase()} · BOWLING` : part === 'batting' ? `${state.setup.teams[inn.batting].name.toUpperCase()} · BATTING` : state.setup.teams[inn.batting].name.toUpperCase()}
        </Text>
        {part === 'bowling' ? (
          <Text style={[cond, TABULAR, { color: readableOn(band), fontWeight: '700', fontSize: 13, opacity: 0.9 }]}>
            {state.setup.teams[inn.batting].short} {inn.runs}-{inn.wickets} ({oversText(inn.legalBalls, bpo)})
          </Text>
        ) : (
          <>
            <Text style={[cond, TABULAR, { color: readableOn(band), fontWeight: '900', fontSize: 22 }]}>
              {inn.runs}-{inn.wickets}
            </Text>
            <Text style={[cond, TABULAR, { color: readableOn(band), fontWeight: '700', fontSize: 13, marginLeft: 6, opacity: 0.85 }]}>
              ({oversText(inn.legalBalls, bpo)} OV)
            </Text>
          </>
        )}
      </View>

      <View style={{ paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(4) }}>
        {part !== 'bowling' ? (
        <>
        {/* Batting */}
        <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
          <Text style={[head, { flex: 1 }]}>BATTING</Text>
          {['R', 'B', '4s', '6s', 'SR'].map((h) => (
            <Text key={h} style={[head, { width: h === 'SR' ? 50 : 38, textAlign: 'right' }]}>
              {h}
            </Text>
          ))}
        </View>
        {inn.batters.map((b) => {
          const star = b.runs === top && top > 0;
          return (
            <View key={b.player} style={[rule, { flexDirection: 'row', paddingVertical: 7, alignItems: 'center' }]}>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={[cond, { color: c.text, fontWeight: b.out ? '600' : '900', fontSize: 15, letterSpacing: 0.3 }]} numberOfLines={1}>
                  {name(b.player).toUpperCase()}
                  {b.out ? '' : '*'}
                </Text>
                <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                  {b.out ? dismissalText(b.out, name) : 'not out'}
                </Text>
              </View>
              <Text style={[num(), { fontWeight: '900', fontSize: 16, color: star ? c.primary : c.text }]}>{b.runs}</Text>
              <Text style={[num(), { color: c.muted }]}>{b.balls}</Text>
              <Text style={[num(), { color: c.muted }]}>{b.fours}</Text>
              <Text style={[num(), { color: c.muted }]}>{b.sixes}</Text>
              <Text style={[num(50), { color: c.muted }]}>{sr(b.runs, b.balls)}</Text>
            </View>
          );
        })}
        <View style={[rule, { flexDirection: 'row', paddingVertical: 7 }]}>
          <Text style={[cond, { color: c.text, flex: 1, fontWeight: '700' }]}>EXTRAS</Text>
          <Text style={{ color: c.muted, fontSize: 12, marginRight: 8 }}>
            wd {inn.extras.wide}, nb {inn.extras.noball}, b {inn.extras.bye}, lb {inn.extras.legbye}
          </Text>
          <Text style={[num(), { fontWeight: '800' }]}>{extras}</Text>
        </View>
        <View style={[rule, { flexDirection: 'row', paddingVertical: 8, alignItems: 'baseline' }]}>
          <Text style={[cond, { color: c.text, flex: 1, fontWeight: '900', fontSize: 16, letterSpacing: 1 }]}>TOTAL</Text>
          <Text style={{ color: c.muted, fontSize: 12, marginRight: 8 }}>
            {inn.wickets} wkts · {oversText(inn.legalBalls, bpo)} ov · RR {rr}
          </Text>
          <Text style={[cond, TABULAR, { color: c.text, fontWeight: '900', fontSize: 20 }]}>{inn.runs}</Text>
        </View>

        {inn.order.length > 0 && waiting.length > 0 ? (
          <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>
            <Text style={[cond, { fontWeight: '800', letterSpacing: 0.5 }]}>{inn.closed ? 'DID NOT BAT  ' : 'YET TO BAT  '}</Text>
            {waiting.map((id) => name(id)).join(', ')}
          </Text>
        ) : null}

        {inn.fallOfWickets.length ? (
          <View style={{ marginTop: space(3) }}>
            <Text style={[head, { marginBottom: 6 }]}>FALL OF WICKETS</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {inn.fallOfWickets.map((f) => (
                <View key={f.wicket} style={{ backgroundColor: c.surface2, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 }}>
                  <Text style={[cond, TABULAR, { color: c.text, fontSize: 12, fontWeight: '800' }]}>
                    {f.wicket}-{f.runs}
                    <Text style={{ color: c.muted, fontWeight: '500' }}>
                      {' '}
                      {name(f.player)}, {oversText(f.balls, bpo)}
                    </Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        </>
        ) : null}

        {/* Bowling */}
        {part !== 'batting' && inn.bowlers.length ? (
          <View style={{ marginTop: part === 'bowling' ? 0 : space(4) }}>
            <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
              <Text style={[head, { flex: 1 }]}>BOWLING</Text>
              {['O', 'M', 'R', 'W', 'ECON'].map((h) => (
                <Text key={h} style={[head, { width: h === 'ECON' ? 50 : 34, textAlign: 'right' }]}>
                  {h}
                </Text>
              ))}
            </View>
            {inn.bowlers.map((b) => {
              const star = best?.player === b.player && b.wickets > 0;
              return (
                <View key={b.player} style={[rule, { flexDirection: 'row', paddingVertical: 7, alignItems: 'center' }]}>
                  <Text style={[cond, { color: c.text, flex: 1, fontWeight: star ? '900' : '600', fontSize: 15, letterSpacing: 0.3 }]} numberOfLines={1}>
                    {name(b.player).toUpperCase()}
                  </Text>
                  <Text style={[num(34), { color: c.muted }]}>{oversText(b.balls, bpo)}</Text>
                  <Text style={[num(34), { color: c.muted }]}>{b.maidens}</Text>
                  <Text style={[num(34), { color: c.muted }]}>{b.runs}</Text>
                  <Text style={[num(34), { fontWeight: '900', fontSize: 16, color: star ? c.primary : c.text }]}>{b.wickets}</Text>
                  <Text style={[num(50), { color: c.muted }]}>{economy(b.runs, b.balls, bpo)}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}
