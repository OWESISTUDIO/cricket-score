import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppHeader } from '@/ui/AppHeader';
import { battingAverage, economy, playerStats, strikeRate } from '@/engine/stats';
import { PlayerVideos } from '@/scoring/PlayerVideos';
import { stateOf, useMatches } from '@/store/matches';
import { Empty, Screen, Segmented } from '@/ui/kit';
import { Rise } from '@/ui/Motion';
import { Text } from '@/ui/Text';
import { space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the player hero, like Home and My Teams. */
const STADIUM = require('../../../assets/images/stadium-blue.jpg') as number;

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** One player across every match on this phone: their numbers, then their videos. */
export default function Player() {
  const { name: raw, match: fromMatch } = useLocalSearchParams<{ name: string; match?: string }>();
  const name = decodeURIComponent(raw ?? '');
  const c = useColors();
  const dark = useIsDark();
  const all = useMatches();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Opened from a match: that match first, with a switch to every match.
  const [scope, setScope] = useState<'match' | 'all'>(fromMatch ? 'match' : 'all');
  const matchId = scope === 'match' ? fromMatch : undefined;
  const matches = useMemo(() => (matchId ? all.filter((m) => m.setup.id === matchId) : all), [all, matchId]);
  const s = useMemo(() => playerStats(matches.map(stateOf)).find((p) => same(p.name, name)), [matches, name]);

  if (!s) {
    return (
      <Screen nav="matches">
        <Stack.Screen options={{ headerShown: false }} />
        <AppHeader />
        <Empty emoji="🏏" title="Player not found" text="They may have been renamed or deleted." />
      </Screen>
    );
  }

  const bat = [
    ['RUNS', String(s.runs)],
    ['SR', s.balls ? strikeRate(s).toFixed(0) : '-'],
    ['AVG', battingAverage(s)?.toFixed(1) ?? '-'],
    ['4s / 6s', `${String(s.fours)} / ${String(s.sixes)}`],
  ];
  const bowl = [
    ['WKTS', String(s.wickets)],
    ['ECO', s.ballsBowled ? economy(s).toFixed(1) : '-'],
    ['BEST', s.bestRuns < 0 ? '-' : `${String(s.bestWickets)}/${String(s.bestRuns)}`],
  ];

  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }} numberOfLines={1}>
          {s.name}
        </Text>
      </View>
      {/* Crisp stadium behind the player hero, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(4) }}>
          {fromMatch ? (
            <Segmented<'match' | 'all'>
              value={scope}
              onChange={setScope}
              options={[
                { value: 'match', label: 'This match' },
                { value: 'all', label: 'All matches' },
              ]}
            />
          ) : null}
          <Rise i={0}>
            <LinearGradient colors={['#EC2A45', '#C8102E', '#8E0A1F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: space(5), gap: space(3) }}>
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
        </View>
      </View>
    </Screen>
  );
}
