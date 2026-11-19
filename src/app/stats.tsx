import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { battingAverage, economy, playerStats, strikeRate } from '@/engine/stats';
import { stateOf, useMatches } from '@/store/matches';
import { Card, Choice, Empty, Screen, Title } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Leaderboards built from every match on this phone. */
export default function Stats() {
  const c = useColors();
  const matches = useMatches();
  const [tab, setTab] = useState<'bat' | 'bowl'>('bat');
  const stats = useMemo(() => playerStats(matches.map(stateOf)), [matches]);
  const rows =
    tab === 'bat'
      ? stats.filter((s) => s.innings > 0).sort((a, b) => b.runs - a.runs || strikeRate(b) - strikeRate(a))
      : stats.filter((s) => s.ballsBowled > 0).sort((a, b) => b.wickets - a.wickets || economy(a) - economy(b));

  return (
    <Screen nav="players">
      <Title sub="Is phone ke saare matches mila kar">Players</Title>
      <Choice
        value={tab}
        onChange={setTab}
        options={[
          { value: 'bat', label: '🏏 Batting' },
          { value: 'bowl', label: '⚾ Bowling' },
        ]}
      />
      <View style={{ height: space(4) }} />
      {rows.length === 0 ? (
        <Card>
          <Empty emoji="📊" title="Abhi koi record nahi" text="Match score karte hi har player ke runs aur wickets yahan jama hote jayenge." />
        </Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', paddingHorizontal: space(4), paddingVertical: space(3), backgroundColor: c.surface2 }}>
            <Text style={{ width: 24 }} />
            <Text style={{ flex: 1, color: c.muted, fontWeight: '700', fontSize: 12 }}>PLAYER</Text>
            {(tab === 'bat' ? ['M', 'RUNS', 'AVG', 'SR', 'HS'] : ['M', 'WKT', 'ECO', 'BEST']).map((h) => (
              <Text key={h} style={{ width: 48, textAlign: 'right', color: c.muted, fontWeight: '700', fontSize: 12 }}>
                {h}
              </Text>
            ))}
          </View>
          {rows.map((s, i) => (
            <View
              key={s.name}
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: c.line }}
            >
              <Text style={{ width: 24, color: i < 3 ? c.accent : c.muted, fontWeight: '800' }}>{i + 1}</Text>
              <Text style={{ flex: 1, color: c.text, fontWeight: '700' }} numberOfLines={1}>
                {s.name}
              </Text>
              {(tab === 'bat'
                ? [s.matches, s.runs, battingAverage(s).toFixed(1), strikeRate(s).toFixed(0), `${String(s.highest)}${s.highestNotOut ? '*' : ''}`]
                : [s.matches, s.wickets, economy(s).toFixed(1), s.bestRuns < 0 ? '-' : `${String(s.bestWickets)}/${String(s.bestRuns)}`]
              ).map((v, k) => (
                <Text key={k} style={{ width: 48, textAlign: 'right', color: k === 1 ? c.text : c.muted, fontWeight: k === 1 ? '800' : '500' }}>
                  {String(v)}
                </Text>
              ))}
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
