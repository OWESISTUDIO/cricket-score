import type { ReactNode } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import { Text } from '@/ui/Text';
import { readableOn, shadeHex } from '@/design/themes';
import { CONDENSED, TABULAR } from '@/design/type';
import { dismissalText, economy, yetToBat } from '@/engine/cardText';
import { oversText } from '@/engine/replay';
import type { InningsState, MatchState, TeamSetup } from '@/engine/types';
import { radius, space, useColors } from '@/ui/tokens';
import { ChromePanel, NOT_OUT_RED, SILVER_INK, SilverBand, SilverCap, TeamLogoDisc } from './BroadcastPanel';

/** The plain app palette for the sections that live under the panel (chase strip, fall of wickets). */
const PLAIN = { ink: '#18243A', muted: '#66758B', line: '#E0E7F0', shade: '#F3F6FA' };

const cond: TextStyle = { fontFamily: CONDENSED };

/**
 * One innings as a TV broadcast graphic: a chrome-framed panel floating over the
 * picture, the team's own colour carried ONLY by the header band (FAISAL, 2026-12-07,
 * from the Australia/NZ summary: the colour must not drench the whole card) over a
 * white body — batters run down in white and pale grey rows with the not-out pair on
 * a solid red band; a silver footer carries EXTRAS · OVERS · TOTAL. The team badge
 * sits in a disc overlapping the panel's top-left corner. Fall of wickets and the
 * chase line stay under the panel. The arrangement and content are unchanged.
 */
export function InningsCard({
  state,
  inn,
  colour,
  colours,
  part = 'all',
}: {
  state: MatchState;
  inn: InningsState;
  colour?: string;
  colours?: [string, string];
  part?: 'all' | 'batting' | 'bowling';
  animate?: boolean;
}) {
  const c = useColors();
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const name = (id: string | undefined) => names.get(id ?? '') ?? '?';
  const bpo = state.setup.rules.ballsPerOver;
  const batTeam = state.setup.teams[inn.batting];
  const bowlTeam = state.setup.teams[inn.batting === 0 ? 1 : 0];
  const batColour = colours ? colours[inn.batting] : (colour ?? c.primary);
  const bowlColour = colours ? colours[inn.batting === 0 ? 1 : 0] : (colour ?? c.primary);
  const waiting = yetToBat(inn, state.setup);
  const extras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
  const chase = state.innings[1]?.batting === inn.batting ? state.target : null;
  const title = `${state.setup.title.toUpperCase()}${inn.superOver ? ' · SUPER OVER' : ''}`;

  const head: TextStyle = { ...cond, color: PLAIN.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1 };

  return (
    <View style={{ marginBottom: space(4) }}>
      {part !== 'bowling' ? (
        <TvPanel team={batTeam} colour={batColour}>
          <SubBand colour={batColour} title={title}>
            <Text style={[colHead(batColour, 42)]}>RUNS</Text>
            <Text style={[colHead(batColour, 42)]}>BALLS</Text>
          </SubBand>
          {inn.batters.map((b, idx) => {
            const notOut = !b.out;
            const bg = notOut ? NOT_OUT_RED : idx % 2 === 0 ? '#FFFFFF' : '#F1F4F8';
            const ink = notOut ? '#FFFFFF' : PLAIN.ink;
            return (
              <View
                key={b.player}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: bg,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: notOut ? 'rgba(255,255,255,0.25)' : PLAIN.line,
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[cond, { color: ink, fontWeight: '900', fontSize: 14.5, letterSpacing: 0.4 }]} numberOfLines={1}>
                    {name(b.player).toUpperCase()}
                    {notOut && b.player === inn.striker ? ' *' : ''}
                  </Text>
                  <Text style={{ color: ink, opacity: notOut ? 1 : 0.72, fontSize: notOut ? 11.5 : 11, fontWeight: notOut ? '800' : '500', letterSpacing: notOut ? 1.8 : 0 }} numberOfLines={1}>
                    {notOut ? 'NOT OUT' : dismissalText(b.out!, name)}
                  </Text>
                </View>
                <Text style={[cond, TABULAR, { width: 42, textAlign: 'right', color: ink, fontWeight: '900', fontSize: 16.5 }]}>{b.runs}</Text>
                <Text style={[cond, TABULAR, { width: 42, textAlign: 'right', color: ink, fontWeight: '700', fontSize: 13.5, opacity: 0.9 }]}>{b.balls}</Text>
              </View>
            );
          })}
          {inn.order.length > 0 && waiting.length > 0
            ? [
                <View key="ytb-head" style={{ backgroundColor: '#E8EDF3', paddingHorizontal: 12, paddingTop: 7, paddingBottom: 1 }}>
                  <Text style={[cond, { color: PLAIN.muted, fontWeight: '800', fontSize: 10, letterSpacing: 1.8 }]}>YET TO BAT</Text>
                </View>,
                ...waiting.map((id, i) => (
                  <View key={id} style={{ backgroundColor: '#E8EDF3', paddingHorizontal: 12, paddingTop: 3.5, paddingBottom: i === waiting.length - 1 ? 8 : 3.5 }}>
                    <Text style={[cond, { color: PLAIN.ink, opacity: 0.85, fontWeight: '700', fontSize: 13.5, letterSpacing: 0.4 }]} numberOfLines={1}>
                      {name(id).toUpperCase()}
                    </Text>
                  </View>
                )),
              ]
            : null}
          <TotalsFooter inn={inn} extras={extras} bpo={bpo} />
        </TvPanel>
      ) : null}

      {chase !== null && part !== 'bowling' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space(3), paddingHorizontal: 12, paddingVertical: 8, backgroundColor: PLAIN.shade, borderRadius: radius.md }}>
          <Text style={[head, { color: PLAIN.ink }]}>TARGET {chase}</Text>
          {!state.result ? (
            <Text style={{ color: PLAIN.muted, flex: 1, fontSize: 12 }}>
              {Math.max(0, chase - inn.runs)} needed from {Math.max(0, state.setup.overs * bpo - inn.legalBalls)} balls
            </Text>
          ) : null}
        </View>
      ) : null}

      {part !== 'bowling' && inn.fallOfWickets.length ? (
        <View style={{ marginTop: space(3), paddingHorizontal: 4 }}>
          <Text style={[head, { marginBottom: 6 }]}>FALL OF WICKETS</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {inn.fallOfWickets.map((f) => (
              <View key={f.wicket} style={{ backgroundColor: PLAIN.shade, borderWidth: 1, borderColor: PLAIN.line, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 }}>
                <Text style={[cond, TABULAR, { color: PLAIN.ink, fontSize: 12, fontWeight: '900' }]}>
                  {f.wicket}-{f.runs}
                  <Text style={{ color: PLAIN.muted, fontWeight: '500' }}>
                    {' '}
                    {name(f.player)} ({oversText(f.balls, bpo)})
                  </Text>
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {part !== 'batting' && inn.bowlers.length ? (
        <TvPanel team={bowlTeam} colour={bowlColour}>
          <SubBand colour={bowlColour} title={title}>
            {(['O', 'M', 'R', 'W', 'ECON'] as const).map((h) => (
              <Text key={h} style={[colHead(bowlColour, h === 'ECON' ? 46 : 32)]}>
                {h}
              </Text>
            ))}
          </SubBand>
          {inn.bowlers.map((b, idx) => {
            const bg = idx % 2 === 0 ? '#FFFFFF' : '#F1F4F8';
            const ink = PLAIN.ink;
            const num: TextStyle = { ...cond, ...TABULAR, textAlign: 'right', color: ink, fontWeight: '600', fontSize: 13.5, opacity: 0.9 };
            return (
              <View
                key={b.player}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: bg,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: PLAIN.line,
                }}
              >
                <Text style={[cond, { flex: 1, paddingRight: 8, color: ink, fontWeight: '800', fontSize: 14.5, letterSpacing: 0.4 }]} numberOfLines={1}>
                  {name(b.player).toUpperCase()}
                </Text>
                <Text style={[num, { width: 32 }]}>{oversText(b.balls, bpo)}</Text>
                <Text style={[num, { width: 32 }]}>{b.maidens}</Text>
                <Text style={[num, { width: 32 }]}>{b.runs}</Text>
                <Text style={[cond, TABULAR, { width: 32, textAlign: 'right', color: ink, fontWeight: '900', fontSize: 16.5 }]}>{b.wickets}</Text>
                <Text style={[num, { width: 46 }]}>{economy(b.runs, b.balls, bpo)}</Text>
              </View>
            );
          })}
          <TotalsFooter inn={inn} extras={extras} bpo={bpo} />
        </TvPanel>
      ) : null}
    </View>
  );
}

/** The framed panel with its colour header band and the badge disc overlapping the corner. */
function TvPanel({ team, colour, children }: { team: TeamSetup; colour: string; children: ReactNode }) {
  const headBg = shadeHex(colour, -0.15);
  return (
    <View style={{ position: 'relative', marginTop: 18 }}>
      <ChromePanel>
        <SilverCap />
        <View style={{ backgroundColor: headBg, paddingLeft: 94, paddingRight: 14, paddingVertical: 10 }}>
          <Text style={[cond, { color: readableOn(headBg), fontWeight: '900', fontSize: 20, letterSpacing: 0.3 }]} numberOfLines={1}>
            {team.name.toUpperCase()}
          </Text>
        </View>
        {children}
      </ChromePanel>
      <View style={{ position: 'absolute', top: -18, left: 12 }}>
        <TeamLogoDisc team={team} colour={colour} size={64} />
      </View>
    </View>
  );
}

/** The strip under the header: white like the body, the match title and the table's
 * column heads in dark ink, closed by a rule in the team's colour — the colour as an
 * accent line, not a fill. */
function SubBand({ colour, title, children }: { colour: string; title: string; children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderBottomWidth: 2.5,
        borderBottomColor: colour,
      }}
    >
      <Text style={[cond, { flex: 1, paddingRight: 8, color: PLAIN.muted, fontWeight: '700', fontSize: 11, letterSpacing: 1.2 }]} numberOfLines={1}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const colHead = (_colour: string, width: number): TextStyle => ({
  ...cond,
  width,
  textAlign: 'right',
  color: PLAIN.muted,
  fontWeight: '800',
  fontSize: 10.5,
  letterSpacing: 1,
});

/** The silver footer of the TV card: EXTRAS (with the breakdown) · OVERS · TOTAL, in three cells split by hairlines. */
function TotalsFooter({ inn, extras, bpo }: { inn: InningsState; extras: number; bpo: number }) {
  const label: TextStyle = { ...cond, color: SILVER_INK, opacity: 0.65, fontWeight: '800', fontSize: 10.5, letterSpacing: 1.2 };
  const value: TextStyle = { ...cond, ...TABULAR, color: SILVER_INK, fontWeight: '900', fontSize: 16 };
  const rule = <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: SILVER_INK, opacity: 0.18, marginHorizontal: 13 }} />;
  return (
    <SilverBand>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
          <Text style={label}>EXTRAS</Text>
          <Text style={value}>{extras}</Text>
        </View>
        <Text style={{ color: SILVER_INK, opacity: 0.6, fontSize: 9.5 }}>
          wd{inn.extras.wide} nb{inn.extras.noball} b{inn.extras.bye} lb{inn.extras.legbye}
        </Text>
      </View>
      {rule}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
        <Text style={label}>OVERS</Text>
        <Text style={value}>{oversText(inn.legalBalls, bpo)}</Text>
      </View>
      {rule}
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 7, justifyContent: 'flex-end' }}>
        <Text style={label}>TOTAL</Text>
        <Text style={[value, { fontSize: 22 }]}>
          {inn.runs}/{inn.wickets}
        </Text>
      </View>
    </SilverBand>
  );
}
