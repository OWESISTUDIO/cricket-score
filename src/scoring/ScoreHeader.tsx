import { Image } from 'expo-image';
import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { chipFor, stripFor } from '@/design/scoreModel';
import { designById, readableOn } from '@/design/themes';
import { CONDENSED, TABULAR } from '@/design/type';
import { oversText } from '@/engine/replay';
import type { MatchState, PlayerId } from '@/engine/types';
import type { StoredMatch } from '@/store/matches';
import { sanitizeLogoUrl } from '@/team/teamLogo';
import { radius, space } from '@/ui/tokens';

/**
 * The scorer's view of the match, dressed like a TV panel in the match's own design: slanted team
 * label, a big condensed score, the information strip, both batters, the bowler and this over.
 */
export function ScoreHeader({ match, state }: { match: StoredMatch; state: MatchState }) {
  const p = designById(match.designId).palette;
  const inn = state.current;
  const team = match.setup.teams[inn.batting];
  const colour = match.teamColours[inn.batting];
  const bpo = match.setup.rules.ballsPerOver;
  const names = new Map(match.setup.teams.flatMap((t) => t.players.map((x) => [x.id, x.name] as const)));
  const name = (id: PlayerId) => (names.get(id) ?? '?').toUpperCase();
  const balls = inn.thisOver.length ? inn.thisOver : (inn.overs[inn.overs.length - 1] ?? []);
  const bowler = inn.bowlers.find((b) => b.player === inn.bowler);
  const strip = stripFor(state);
  const cond = { fontFamily: CONDENSED };

  const batterRow = (id: PlayerId | null, onStrike: boolean) => {
    if (!id) return null;
    const card = inn.batters.find((b) => b.player === id);
    return (
      <View key={id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 8 }}>
        <View style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: onStrike ? p.accent : 'transparent' }} />
        <Text style={[cond, { color: p.text, fontWeight: onStrike ? '800' : '500', flex: 1, fontSize: 16, letterSpacing: 0.4 }]} numberOfLines={1}>
          {name(id)}
        </Text>
        <Text style={[cond, TABULAR, { color: p.text, fontWeight: '900', fontSize: 18 }]}>{card?.runs ?? 0}</Text>
        <Text style={[cond, TABULAR, { color: p.muted, width: 34, textAlign: 'right', fontSize: 14 }]}>{card?.balls ?? 0}</Text>
      </View>
    );
  };

  return (
    <View style={{ backgroundColor: p.bg, borderRadius: radius.lg, overflow: 'hidden' }}>
      <View style={{ height: 4, backgroundColor: colour }} />
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        <View style={{ justifyContent: 'center', paddingLeft: space(4), paddingRight: space(7), paddingVertical: 8 }}>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: -40, right: 0, backgroundColor: colour, transform: [{ skewX: '-14deg' }], transformOrigin: 'bottom' }} />
          {sanitizeLogoUrl(team.logoUrl) ? <Image source={{ uri: sanitizeLogoUrl(team.logoUrl) }} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFF' }} contentFit="contain" /> : <Text style={[cond, { color: readableOn(colour), fontWeight: '900', fontStyle: 'italic', fontSize: 18, letterSpacing: 1 }]} numberOfLines={1}>{team.short.toUpperCase()}</Text>}
        </View>
        <Text style={[cond, { color: p.muted, fontWeight: '700', fontSize: 13, letterSpacing: 1, alignSelf: 'center', flex: 1, paddingLeft: 8 }]} numberOfLines={1}>
          {team.name.toUpperCase()}
          {state.innings.length === 2 ? '  ·  2ND INNINGS' : ''}
        </Text>
      </View>

      <View style={{ paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(4) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={[cond, TABULAR, { color: p.text, fontSize: 56, fontWeight: '900', lineHeight: 60 }]}>
            {inn.runs}
            <Text style={{ color: p.muted, fontSize: 36 }}>-{inn.wickets}</Text>
          </Text>
          <View style={{ alignItems: 'flex-end', paddingBottom: 6 }}>
            <Text style={[cond, TABULAR, { color: p.text, fontSize: 24, fontWeight: '800' }]}>
              {oversText(inn.legalBalls, bpo)}
              <Text style={{ color: p.muted, fontSize: 15, fontWeight: '600' }}> / {match.setup.overs} OV</Text>
            </Text>
          </View>
        </View>

        {strip.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space(2), borderRadius: 4, overflow: 'hidden', alignSelf: 'flex-start', backgroundColor: p.panel }}>
            {strip.map((s) => (
              <View key={s.text} style={{ paddingHorizontal: 10, paddingVertical: 5, backgroundColor: s.hot ? p.accent : 'transparent' }}>
                <Text style={[cond, { color: s.hot ? readableOn(p.accent) : p.text, fontWeight: '800', fontSize: 12, letterSpacing: 1 }]}>{s.text}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {inn.striker || inn.nonStriker || bowler ? (
          <View style={{ marginTop: space(3), backgroundColor: p.panel, borderRadius: radius.md, paddingHorizontal: space(3), paddingVertical: space(2) }}>
            {batterRow(inn.striker, true)}
            {batterRow(inn.nonStriker, false)}
            {bowler ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 6, marginTop: 4, borderTopWidth: 1, borderTopColor: p.bg }}>
                <Text style={[cond, { color: p.muted, flex: 1, fontSize: 14, fontWeight: '700', letterSpacing: 0.4 }]} numberOfLines={1}>
                  {name(bowler.player)}
                </Text>
                <Text style={[cond, TABULAR, { color: p.accent, fontWeight: '900', fontSize: 15 }]}>
                  {bowler.wickets}-{bowler.runs}
                </Text>
                <Text style={[cond, TABULAR, { color: p.muted, fontSize: 13, marginLeft: 6 }]}>({oversText(bowler.balls, bpo)})</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {balls.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: space(3) }}>
            <Text style={[cond, { color: p.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, marginRight: 2 }]}>
              {inn.thisOver.length ? 'THIS OVER' : 'LAST OVER'}
            </Text>
            {balls.map((b, i) => {
              const chip = chipFor(b, p);
              const latest = i === balls.length - 1;
              const size = latest ? 32 : 30;
              return (
                <View
                  key={i}
                  style={{
                    minWidth: size,
                    height: size,
                    paddingHorizontal: 6,
                    borderRadius: size / 2,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: chip.bg,
                    borderWidth: chip.border ? 1.5 : 0,
                    borderColor: chip.border ?? 'transparent',
                  }}
                >
                  <Text style={[cond, { color: chip.fg, fontWeight: '900', fontSize: 13 }]}>{chip.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}
