import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { CONDENSED } from '@/design/type';
import { runsPerOver } from '@/engine/charts';
import type { MatchState } from '@/engine/types';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * Manhattan: runs in each over as bars, both innings side by side in their team colours, a red
 * dot above the bar for every wicket in that over.
 */
export function Manhattan({ state, colours }: { state: MatchState; colours: [string, string] }) {
  const c = useColors();
  const played = state.innings.filter((i) => i.order.length > 0);
  const series = played.map((inn) => ({ inn, bars: runsPerOver(inn, state.setup.rules) }));
  const overs = Math.max(0, ...series.map((s) => s.bars.length));
  if (overs === 0) return null;
  const highest = Math.max(0, ...series.flatMap((s) => s.bars.map((b) => b.runs)));
  // Scale never below 6, so a quiet innings does not draw towering bars.
  const max = Math.max(6, highest);
  const H = 140;
  const label = (i: number) => overs <= 12 || (i + 1) % 5 === 0 || i === 0;

  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: space(4), marginBottom: space(4) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space(3), gap: 12 }}>
        <Text style={{ fontFamily: CONDENSED, color: c.text, fontWeight: '900', fontSize: 16, letterSpacing: 1, flex: 1 }}>MANHATTAN</Text>
        {series.map((s) => {
          const col = colours[s.inn.batting];
          return (
            <View key={s.inn.batting} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: col }} />
              <Text style={{ fontFamily: CONDENSED, color: c.muted, fontWeight: '800', fontSize: 12 }}>{state.setup.teams[s.inn.batting].short.toUpperCase()}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: H + 18, gap: 3 }}>
        {Array.from({ length: overs }, (_, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 1, height: H }}>
              {series.map((s) => {
                const bar = s.bars[i];
                const col = colours[s.inn.batting];
                const h = bar ? Math.max(2, (bar.runs / max) * (H - 16)) : 0;
                return (
                  <View key={s.inn.batting} style={{ alignItems: 'center', justifyContent: 'flex-end', height: H }}>
                    {bar && bar.wickets > 0 ? (
                      <View style={{ marginBottom: 3, gap: 2 }}>
                        {Array.from({ length: bar.wickets }, (_, w) => (
                          <View key={w} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.danger }} />
                        ))}
                      </View>
                    ) : null}
                    <View style={{ width: series.length > 1 ? 7 : 12, height: h, backgroundColor: col, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
                  </View>
                );
              })}
            </View>
            <Text style={{ fontFamily: CONDENSED, color: c.muted, fontSize: 10, marginTop: 4, height: 14 }}>{label(i) ? String(i + 1) : ''}</Text>
          </View>
        ))}
      </View>
      <Text style={{ color: c.muted, fontSize: 11, marginTop: 6 }}>
        Har bar ek over ke runs · <Text style={{ color: c.danger }}>●</Text> wicket · sab se bara over {highest} runs
      </Text>
    </View>
  );
}
