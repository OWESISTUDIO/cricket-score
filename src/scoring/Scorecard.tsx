import { Image } from 'expo-image';
import { View, type TextStyle } from 'react-native';
import Animated, { FlipInYLeft } from 'react-native-reanimated';
import { Text } from '@/ui/Text';
import { readableOn } from '@/design/themes';
import { CONDENSED, TABULAR } from '@/design/type';
import { dismissalText, economy, yetToBat } from '@/engine/cardText';
import { oversText } from '@/engine/replay';
import type { InningsState, MatchState } from '@/engine/types';
import { sanitizeLogoUrl } from '@/team/teamLogo';
import { radius, space, useColors } from '@/ui/tokens';

const sr = (runs: number, balls: number) => (balls > 0 ? ((runs * 100) / balls).toFixed(1) : '-');
const CARD = { ink: '#18243A', muted: '#66758B', line: '#E0E7F0', shade: '#F3F6FA' };

/**
 * One innings, laid out like an international ICC broadcast scorecard:
 * - Broadcast team header with team badge, total, overs and CRR pill
 * - Zebra-striped batting table (R B 4s 6s SR) with not-out indicator & top-scorer highlight
 * - Extras & Total summary bar, Yet to Bat, and Fall of Wickets timeline chips
 * - Broadcast bowling table (O M R W ECON) with best-bowler highlight
 */
export function InningsCard({ state, inn, colour, part = 'all', animate = true }: { state: MatchState; inn: InningsState; colour?: string; part?: 'all' | 'batting' | 'bowling'; animate?: boolean }) {
  const c = useColors();
  const band = colour ?? c.primary;
  const bandText = readableOn(band);
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const bpo = state.setup.rules.ballsPerOver;
  const name = (id: string | undefined) => names.get(id ?? '') ?? '?';
  const waiting = yetToBat(inn, state.setup);
  const extras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
  const top = Math.max(0, ...inn.batters.map((b) => b.runs));
  const best = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const rr = inn.legalBalls > 0 ? ((inn.runs * bpo) / inn.legalBalls).toFixed(2) : '0.00';

  const cond: TextStyle = { fontFamily: CONDENSED };
  const head: TextStyle = { ...cond, color: CARD.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1 };
  const num = (w = 34): TextStyle => ({ ...cond, ...TABULAR, width: w, textAlign: 'right', color: CARD.ink, fontSize: 13.5 });

  const batTeam = state.setup.teams[inn.batting];
  const bowlTeam = state.setup.teams[inn.batting === 0 ? 1 : 0];
  const activeTeam = part === 'bowling' ? bowlTeam : batTeam;
  const maxOvers = state.setup.overs;
  const chase = state.innings[1]?.batting === inn.batting ? state.target : null;

  return (
    <Animated.View entering={animate ? FlipInYLeft.duration(650) : undefined}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: CARD.line,
        overflow: 'hidden',
        marginBottom: space(4),
        shadowColor: '#000',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
      }}
    >
      {/* ICC-style top accent strip */}
      <View style={{ height: 4, backgroundColor: band }} />

      {/* Broadcast team header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#F4F7FB', borderBottomWidth: 1, borderBottomColor: CARD.line, paddingHorizontal: space(4), paddingVertical: 12, gap: 10 }}>
        {sanitizeLogoUrl(activeTeam.logoUrl) ? <Image source={{ uri: sanitizeLogoUrl(activeTeam.logoUrl) }} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : <View style={{ backgroundColor: band, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
          <Text style={[cond, { color: bandText, fontWeight: '900', fontSize: 12, letterSpacing: 1 }]}>{activeTeam.short.toUpperCase()}</Text>
        </View>}
        <View style={{ flex: 1 }}>
          <Text style={[cond, { color: CARD.ink, fontWeight: '900', fontSize: 17, letterSpacing: 0.8 }]} numberOfLines={1}>
            {activeTeam.name.toUpperCase()}
          </Text>
          <Text style={[cond, { color: CARD.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1 }]}>
            {part === 'bowling' ? 'BOWLING CARD' : part === 'batting' ? 'BATTING CARD' : `INNINGS · CRR ${rr}`}
          </Text>
        </View>
        {part === 'bowling' ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[cond, TABULAR, { color: CARD.ink, fontWeight: '800', fontSize: 15 }]}>
              {batTeam.short} {inn.runs}/{inn.wickets}
            </Text>
            <Text style={[cond, TABULAR, { color: CARD.muted, fontWeight: '700', fontSize: 11 }]}>
              {oversText(inn.legalBalls, bpo)} / {maxOvers} OV
            </Text>
          </View>
        ) : (
          <View style={{ alignItems: 'flex-end' }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text style={[cond, TABULAR, { color: band, fontWeight: '900', fontSize: 24 }]}>
                {inn.runs}/{inn.wickets}
              </Text>
              <Text style={[cond, TABULAR, { color: CARD.muted, fontWeight: '700', fontSize: 13 }]}>
                ({oversText(inn.legalBalls, bpo)}/{maxOvers})
              </Text>
            </View>
          </View>
        )}
      </View>

      {chase !== null && part !== 'bowling' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space(4), paddingVertical: 8, backgroundColor: CARD.shade }}>
          <Text style={[head, { color: CARD.ink }]}>TARGET {chase}</Text>
          {!state.result ? (
            <Text style={{ color: CARD.muted, flex: 1, fontSize: 12 }}>
              {Math.max(0, chase - inn.runs)} needed from {Math.max(0, maxOvers * bpo - inn.legalBalls)} balls
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={{ paddingHorizontal: space(3), paddingTop: space(3), paddingBottom: space(4) }}>
        {part !== 'bowling' ? (
          <>
            {/* Batting table header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: CARD.shade, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, marginBottom: 4 }}>
              <Text style={[head, { flex: 1 }]}>BATTER</Text>
              {['R', 'B', '4s', '6s', 'SR'].map((h) => (
                <Text key={h} style={[head, { width: h === 'SR' ? 48 : 34, textAlign: 'right' }]}>
                  {h}
                </Text>
              ))}
            </View>

            {inn.batters.map((b, idx) => {
              const star = b.runs === top && top > 0;
              const srNum = b.balls > 0 ? (b.runs * 100) / b.balls : 0;
              return (
                <View
                  key={b.player}
                  style={{
                    flexDirection: 'row',
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    alignItems: 'center',
                    borderRadius: radius.sm,
                    backgroundColor: idx % 2 === 1 ? 'rgba(0,0,0,0.025)' : 'transparent',
                    borderLeftWidth: !b.out ? 3 : 0,
                    borderLeftColor: !b.out ? c.good : 'transparent',
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text style={[cond, { color: CARD.ink, fontWeight: b.out ? '700' : '900', fontSize: 14.5, letterSpacing: 0.3 }]} numberOfLines={1}>
                        {name(b.player).toUpperCase()}
                        {b.out ? '' : '*'}
                      </Text>
                      {star ? (
                        <View style={{ backgroundColor: '#FFC93C', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                          <Text style={[cond, { color: '#2A1E00', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 }]}>TOP</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ color: !b.out ? c.good : CARD.muted, fontSize: 11.5, fontWeight: !b.out ? '700' : '400' }} numberOfLines={1}>
                      {b.out ? dismissalText(b.out, name) : 'not out'}
                    </Text>
                  </View>
                  <Text style={[num(), { fontWeight: '900', fontSize: 16, color: star ? band : CARD.ink }]}>{b.runs}</Text>
              <Text style={[num(), { color: CARD.muted }]}>{b.balls}</Text>
                  <Text style={[num(), { color: b.fours > 0 ? c.four : CARD.muted, fontWeight: b.fours > 0 ? '800' : '500' }]}>{b.fours}</Text>
                  <Text style={[num(), { color: b.sixes > 0 ? c.six : CARD.muted, fontWeight: b.sixes > 0 ? '800' : '500' }]}>{b.sixes}</Text>
                  <Text style={[num(48), { color: srNum >= 150 ? c.good : CARD.muted, fontWeight: srNum >= 150 ? '800' : '500' }]}>{sr(b.runs, b.balls)}</Text>
                </View>
              );
            })}

            {/* Extras & Total broadcast summary bar */}
            <View style={{ marginTop: 6, backgroundColor: CARD.shade, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[cond, { color: CARD.ink, flex: 1, fontWeight: '800', fontSize: 13, letterSpacing: 0.5 }]}>EXTRAS</Text>
                <Text style={{ color: CARD.muted, fontSize: 11.5, marginRight: 10 }}>
                  wd {inn.extras.wide} · nb {inn.extras.noball} · b {inn.extras.bye} · lb {inn.extras.legbye}
                </Text>
                <Text style={[cond, TABULAR, { color: CARD.ink, fontWeight: '900', fontSize: 15 }]}>{extras}</Text>
              </View>
              <View style={{ height: 1, backgroundColor: CARD.line }} />
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={[cond, { color: CARD.ink, flex: 1, fontWeight: '900', fontSize: 15, letterSpacing: 1 }]}>TOTAL</Text>
                <Text style={{ color: CARD.muted, fontSize: 12, marginRight: 10 }}>
                  {inn.wickets} wkts · {oversText(inn.legalBalls, bpo)} ov · RR {rr}
                </Text>
                <Text style={[cond, TABULAR, { color: band, fontWeight: '900', fontSize: 20 }]}>
                  {inn.runs}/{inn.wickets}
                </Text>
              </View>
            </View>

            {inn.order.length > 0 && waiting.length > 0 ? (
              <Text style={{ color: CARD.muted, fontSize: 12, marginTop: space(2.5), paddingHorizontal: 4, lineHeight: 18 }}>
                <Text style={[cond, { fontWeight: '800', letterSpacing: 0.5, color: CARD.ink }]}>{inn.closed ? 'DID NOT BAT: ' : 'YET TO BAT: '}</Text>
                {waiting.map((id) => name(id)).join(', ')}
              </Text>
            ) : null}

            {inn.fallOfWickets.length ? (
              <View style={{ marginTop: space(3), paddingHorizontal: 4 }}>
                <Text style={[head, { marginBottom: 6 }]}>FALL OF WICKETS</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {inn.fallOfWickets.map((f) => (
                    <View key={f.wicket} style={{ backgroundColor: CARD.shade, borderWidth: 1, borderColor: CARD.line, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 }}>
                      <Text style={[cond, TABULAR, { color: CARD.ink, fontSize: 12, fontWeight: '900' }]}>
                        {f.wicket}-{f.runs}
                        <Text style={{ color: CARD.muted, fontWeight: '500' }}>
                          {' '}
                          {name(f.player)} ({oversText(f.balls, bpo)})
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
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: CARD.shade, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, marginBottom: 4 }}>
              <Text style={[head, { flex: 1 }]}>BOWLING</Text>
              {['O', 'M', 'R', 'W', 'ECON'].map((h) => (
                <Text key={h} style={[head, { width: h === 'ECON' ? 48 : 34, textAlign: 'right' }]}>
                  {h}
                </Text>
              ))}
            </View>
            {inn.bowlers.map((b, idx) => {
              const star = best?.player === b.player && b.wickets > 0;
              return (
                <View
                  key={b.player}
                  style={{
                    flexDirection: 'row',
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    alignItems: 'center',
                    borderRadius: radius.sm,
                    backgroundColor: idx % 2 === 1 ? 'rgba(0,0,0,0.025)' : 'transparent',
                    borderLeftWidth: star ? 3 : 0,
                    borderLeftColor: star ? '#FFC93C' : 'transparent',
                  }}
                >
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 6 }}>
                      <Text style={[cond, { color: CARD.ink, fontWeight: star ? '900' : '700', fontSize: 14.5, letterSpacing: 0.3 }]} numberOfLines={1}>
                      {name(b.player).toUpperCase()}
                    </Text>
                    {star ? (
                      <View style={{ backgroundColor: '#FFC93C', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                        <Text style={[cond, { color: '#2A1E00', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 }]}>BEST</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[num(34), { color: CARD.muted }]}>{oversText(b.balls, bpo)}</Text>
                  <Text style={[num(34), { color: CARD.muted }]}>{b.maidens}</Text>
                  <Text style={[num(34), { color: CARD.muted }]}>{b.runs}</Text>
                  <Text style={[num(34), { fontWeight: '900', fontSize: 16, color: star ? band : CARD.ink }]}>{b.wickets}</Text>
                  <Text style={[num(48), { color: CARD.muted }]}>{economy(b.runs, b.balls, bpo)}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}
