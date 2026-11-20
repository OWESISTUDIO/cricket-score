import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { battingAverage, economy, playerStats, strikeRate } from '@/engine/stats';
import { PlayerVideos } from '@/scoring/PlayerVideos';
import { stateOf, useMatches } from '@/store/matches';
import { Empty, Screen, Segmented } from '@/ui/kit';
import { Rise } from '@/ui/Motion';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** One player across every match on this phone: their numbers, then their videos. */
export default function Player() {
  const { name: raw, match: fromMatch } = useLocalSearchParams<{ name: string; match?: string }>();
  const name = decodeURIComponent(raw ?? '');
  const all = useMatches();
  // Opened from a match: that match first, with a switch to every match.
  const [scope, setScope] = useState<'match' | 'all'>(fromMatch ? 'match' : 'all');
  const matchId = scope === 'match' ? fromMatch : undefined;
  const matches = useMemo(() => (matchId ? all.filter((m) => m.setup.id === matchId) : all), [all, matchId]);
  const s = useMemo(() => playerStats(matches.map(stateOf)).find((p) => same(p.name, name)), [matches, name]);

  if (!s) {
    return (
      <Screen>
        <Stack.Screen options={{ title: name || 'Player' }} />
        <Empty emoji="🏏" title="Player not found" text="They may have been renamed or deleted." />
      </Screen>
    );
  }

  const bat = [
    ['RUNS', String(s.runs)],
    ['SR', s.balls ? strikeRate(s).toFixed(0) : '-'],
    ['AVG', s.outs ? battingAverage(s).toFixed(1) : '-'],
    ['4s / 6s', `${String(s.fours)} / ${String(s.sixes)}`],
  ];
  const bowl = [
    ['WKTS', String(s.wickets)],
    ['ECO', s.ballsBowled ? economy(s).toFixed(1) : '-'],
    ['BEST', s.bestRuns < 0 ? '-' : `${String(s.bestWickets)}/${String(s.bestRuns)}`],
  ];

  return (
    <Screen>
      <Stack.Screen options={{ title: s.name }} />
      {fromMatch ? (
        <View style={{ marginBottom: space(3) }}>
          <Segmented<'match' | 'all'>
            value={scope}
            onChange={setScope}
            options={[
              { value: 'match', label: 'This match' },
              { value: 'all', label: 'All matches' },
            ]}
          />
        </View>
      ) : null}
      <Rise i={0}>
        <LinearGradient colors={['#EC2A45', '#C8102E', '#8E0A1F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: space(5), gap: space(3), marginBottom: space(4) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 2.5, borderColor: '#FFC93C', backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 22 }}>{s.name.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 22 }} numberOfLines={1}>
                {s.name}
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.8)' }}>
                {s.matches} match{s.matches === 1 ? '' : 'es'}
              </Text>
            </View>
          </View>
          {[bat, bowl].map((row, r) => (
            <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
              {row.map(([k, v]) => (
                <View key={k} style={{ flex: 1, paddingVertical: 8, borderRadius: 14, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.16)' }}>
                  <Text style={{ color: '#FFC93C', fontWeight: '900', fontSize: 17 }}>{v}</Text>
                  <Text style={{ color: 'rgba(255,255,255,0.8)', fontWeight: '600', fontSize: 10, letterSpacing: 0.5 }}>{k}</Text>
                </View>
              ))}
            </View>
          ))}
        </LinearGradient>
      </Rise>
      <Rise i={1}>
        <PlayerVideos name={s.name} {...(matchId ? { matchId } : {})} />
      </Rise>
    </Screen>
  );
}
