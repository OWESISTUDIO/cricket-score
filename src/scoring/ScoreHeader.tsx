import { Text, View } from 'react-native';
import { chipFor } from '@/design/scoreModel';
import { readableOn } from '@/design/themes';
import { chase, oversText, runRate } from '@/engine/replay';
import type { MatchState, PlayerId } from '@/engine/types';
import type { StoredMatch } from '@/store/matches';
import { radius, space, useColors } from '@/ui/tokens';

/** The scorer's view of the match: big score, chase, who is batting and bowling, this over. */
export function ScoreHeader({ match, state }: { match: StoredMatch; state: MatchState }) {
  const c = useColors();
  const inn = state.current;
  const team = match.setup.teams[inn.batting];
  const colour = match.teamColours[inn.batting];
  const bpo = match.setup.rules.ballsPerOver;
  const need = chase(state);
  const names = new Map(match.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const name = (p: PlayerId) => names.get(p) ?? '?';
  const balls = inn.thisOver.length ? inn.thisOver : (inn.overs[inn.overs.length - 1] ?? []);
  // App palette mapped onto the chip colours, so chips read on light and dark app themes.
  const chipPalette = { bg: c.surface, panel: c.surface2, text: c.text, muted: c.muted, accent: c.accent, four: c.four, six: c.six, wicket: c.danger };
  const bowler = inn.bowlers.find((b) => b.player === inn.bowler);

  const batterRow = (p: PlayerId | null, onStrike: boolean) => {
    if (!p) return null;
    const card = inn.batters.find((b) => b.player === p);
    return (
      <View key={p} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, marginRight: 8, backgroundColor: onStrike ? c.primary : 'transparent', borderWidth: onStrike ? 0 : 1.5, borderColor: c.line }} />
        <Text style={{ color: c.text, fontWeight: onStrike ? '800' : '500', flex: 1, fontSize: 15 }} numberOfLines={1}>
          {name(p)}
        </Text>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>{card?.runs ?? 0}</Text>
        <Text style={{ color: c.muted, width: 46, textAlign: 'right' }}>({card?.balls ?? 0})</Text>
      </View>
    );
  };

  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colour, paddingHorizontal: space(4), paddingVertical: 8 }}>
        <Text style={{ color: readableOn(colour), fontWeight: '900', fontSize: 14, letterSpacing: 0.5, flex: 1 }} numberOfLines={1}>
          {team.name.toUpperCase()}
        </Text>
        {state.innings.length === 2 ? <Text style={{ color: readableOn(colour), fontWeight: '700', fontSize: 12 }}>2nd innings</Text> : null}
      </View>
      <View style={{ padding: space(4) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={{ color: c.text, fontSize: 48, fontWeight: '900', letterSpacing: -1.5, lineHeight: 52 }}>
            {inn.runs}
            <Text style={{ color: c.muted, fontSize: 32 }}>/{inn.wickets}</Text>
          </Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>
              {oversText(inn.legalBalls, bpo)}
              <Text style={{ color: c.muted, fontSize: 15, fontWeight: '600' }}> / {match.setup.overs} ov</Text>
            </Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>CRR {runRate(inn.runs, inn.legalBalls, bpo).toFixed(2)}</Text>
          </View>
        </View>

        {need || inn.freeHit ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: space(3), flexWrap: 'wrap' }}>
            {need ? (
              <View style={{ backgroundColor: c.infoSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ color: c.info, fontWeight: '800' }}>
                  {need.runs} chahiye · {need.balls} balls · RRR {need.rate.toFixed(2)}
                </Text>
              </View>
            ) : null}
            {inn.freeHit ? (
              <View style={{ backgroundColor: c.accent, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ color: readableOn(c.accent), fontWeight: '900' }}>FREE HIT</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {inn.striker || inn.nonStriker || bowler ? (
          <View style={{ marginTop: space(4), borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(2) }}>
            {batterRow(inn.striker, true)}
            {batterRow(inn.nonStriker, false)}
            {bowler ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 6, marginTop: 4, borderTopWidth: 1, borderTopColor: c.line, borderStyle: 'dashed' }}>
                <Text style={{ color: c.muted, flex: 1 }} numberOfLines={1}>
                  ⚾ {name(bowler.player)}
                </Text>
                <Text style={{ color: c.muted, fontWeight: '600' }}>
                  {oversText(bowler.balls, bpo)}-{bowler.maidens}-{bowler.runs}-{bowler.wickets}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {balls.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: space(3) }}>
            <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', marginRight: 2 }}>{inn.thisOver.length ? 'Yeh over' : 'Pichla over'}</Text>
            {balls.map((b, i) => {
              const chip = chipFor(b, chipPalette);
              return (
                <View
                  key={i}
                  style={{
                    minWidth: 30,
                    height: 30,
                    paddingHorizontal: 6,
                    borderRadius: 15,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: chip.bg,
                    borderWidth: chip.border ? 1.5 : 0,
                    borderColor: chip.border ?? 'transparent',
                  }}
                >
                  <Text style={{ color: chip.fg, fontWeight: '800', fontSize: 12 }}>{chip.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}
