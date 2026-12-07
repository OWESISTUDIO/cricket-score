import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';
import { PollCard } from '@/live/PollCard';
import { loadMyVote, saveMyVote, usePollVoteSender, useVoterId } from '@/live/poll';
import { preStartDetails } from '@/live/preStart';
import { tossText } from '@/engine/summary';
import { MatchCentre, type CentreTab } from '@/scoring/MatchCentre';
import { Card, Empty, LiveBadge, Loading, Screen, Segmented, TeamDot } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/** The app's navy (AppHeader, MatchCards) — the pre-start panel's header band. */
const NAVY = '#101B3A';

/** One team in the pre-start face-off: ringed badge in the team's colour, name under it. */
function PreStartTeam({ name, colour, logoUrl }: { name: string; colour: string; logoUrl?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 7 }}>
      <View style={{ borderWidth: 3, borderColor: colour, borderRadius: 999, padding: 3 }}>
        <TeamDot name={name} colour={colour} size={58} logoUrl={logoUrl} />
      </View>
      <Text style={{ fontWeight: '700', fontSize: 14, textAlign: 'center' }} numberOfLines={2}>
        {name}
      </Text>
    </View>
  );
}

/** One labelled row (DAY / TIME / VENUE) in the pre-start details box. */
function DetailRow({
  icon,
  label,
  value,
  first,
}: {
  icon: 'calendar' | 'time' | 'location';
  label: string;
  value: string;
  first: boolean;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        paddingVertical: space(3),
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.line,
      }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={16} color={c.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }}>{label}</Text>
        <Text style={{ color: c.text, fontSize: 14, fontWeight: '700', marginTop: 1 }} numberOfLines={2}>
          {value}
        </Text>
      </View>
    </View>
  );
}

/** Anyone with the link: works in a browser and inside the app. */
export default function LiveViewer() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const live = useLive(code);
  const [tab, setTab] = useState<CentreTab>('overview');
  // Captured once per mount (lazy init) for the pre-start panel's Aaj/Kal day label.
  const [now] = useState(() => Date.now());
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Viewer poll: this device's voter id, its remembered vote on the current poll,
  // and the way back to the host with a new vote.
  const voterId = useVoterId();
  const voteSender = usePollVoteSender(code);
  const pollId = live.status === 'live' ? live.snapshot.poll?.id : undefined;
  const [myVote, setMyVote] = useState<number | null>(null);
  // A new poll means a new vote: forget the old one while rendering (the documented
  // replacement for resetting it in an effect), then load this poll's remembered vote.
  const [prevPollId, setPrevPollId] = useState(pollId);
  if (prevPollId !== pollId) {
    setPrevPollId(pollId);
    setMyVote(null);
  }
  useEffect(() => {
    if (!code || !pollId) return;
    let alive = true;
    void loadMyVote(code, pollId).then((v) => {
      if (alive) setMyVote(v);
    });
    return () => {
      alive = false;
    };
  }, [code, pollId]);
  const castVote = (option: number) => {
    if (!code || !pollId || !voterId || myVote !== null) return;
    setMyVote(option);
    void saveMyVote(code, pollId, option);
    voteSender.castVote(pollId, option, voterId);
  };
  // Nothing for two minutes usually means a mistyped code or a scorer who has not started.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 120_000);
    return () => clearTimeout(t);
  }, [code]);

  if (live.status === 'connecting') {
    return (
      <Screen nav="matches">
        <Stack.Screen options={{ headerShown: false }} />
        <Loading title="Connecting…" text={`Getting the score for ${code ?? ''}`} />
      </Screen>
    );
  }
  if (live.status === 'waiting') {
    return (
      <Screen nav="matches">
        <Stack.Screen options={{ headerShown: false }} />
        <Empty
          emoji="⏳"
          title={`Match ${code ?? ''} abhi shuru nahi hua`}
          text={
            slow
              ? 'Nothing for a while. Check the 6-letter code, or ask the scorer if scoring has started and they are online.'
              : 'The score appears here as soon as the first ball is scored.'
          }
        />
      </Screen>
    );
  }

  const { state, snapshot } = live;
  const watch = snapshot.watch;
  // Before the first ball, an early viewer gets the pre-start panel (when and where the
  // match starts); the first ball retires it and the normal live view takes over.
  const preStart = preStartDetails(snapshot, now);
  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }} numberOfLines={1}>
          {snapshot.setup.teams[0].short} vs {snapshot.setup.teams[1].short}
        </Text>
      </View>
      {preStart ? (
        <View
          style={{
            backgroundColor: c.glass,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: c.glassEdge,
            overflow: 'hidden',
            shadowColor: c.shadow,
            shadowOpacity: 1,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
            elevation: 2,
            marginBottom: space(4),
          }}
        >
          {/* Navy band: what state the match is in, and its format. */}
          <View style={{ backgroundColor: NAVY, paddingHorizontal: space(4), paddingVertical: space(3), gap: space(2) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="hourglass-outline" size={18} color="#FFF" />
              </View>
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16 }}>Match abhi shuru nahi hua</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, flex: 1 }}>Pehli ball parte hi score yahin live hoga</Text>
              <View style={{ borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>{preStart.formatText}</Text>
              </View>
            </View>
          </View>
          <View style={{ padding: space(4), gap: space(4) }}>
            {preStart.title ? (
              <Text style={{ color: c.text, fontWeight: '800', fontSize: 18, textAlign: 'center' }} numberOfLines={2}>
                {preStart.title}
              </Text>
            ) : null}
            {/* Face-off: both teams, ringed in their own colours, VS between them. */}
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <PreStartTeam name={snapshot.setup.teams[0].name} colour={snapshot.teamColours[0]} logoUrl={snapshot.setup.teams[0].logoUrl} />
              <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', marginTop: 16 }}>
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>VS</Text>
              </View>
              <PreStartTeam name={snapshot.setup.teams[1].name} colour={snapshot.teamColours[1]} logoUrl={snapshot.setup.teams[1].logoUrl} />
            </View>
            {/* When and where, one labelled row each — only what was actually planned. */}
            {preStart.dayText || preStart.timeText || preStart.venue ? (
              <View style={{ backgroundColor: c.surface2, borderRadius: radius.lg, paddingHorizontal: space(4) }}>
                {preStart.dayText ? <DetailRow icon="calendar" label="DAY" value={preStart.dayText} first /> : null}
                {preStart.timeText ? <DetailRow icon="time" label="TIME" value={preStart.timeText} first={!preStart.dayText} /> : null}
                {preStart.venue ? <DetailRow icon="location" label="VENUE" value={preStart.venue} first={!preStart.dayText && !preStart.timeText} /> : null}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {/* Before the first ball, the pre-start panel above is the whole screen (FAISAL:
          "ooper wala kafi hai") — the empty live card, score bar and match centre stay
          hidden until play begins, then everything below appears as usual. */}
      {!preStart ? (
      <View style={{ marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <View style={{ gap: space(4) }}>
      {watch && (watch[0] || watch[1]) ? (
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          {watch[0] ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Watch on YouTube" onPress={() => void Linking.openURL(watch[0])} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 999, backgroundColor: '#FF0000', opacity: pressed ? 0.85 : 1 })}>
              <Ionicons name="logo-youtube" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '800' }}>Watch on YouTube</Text>
            </Pressable>
          ) : null}
          {watch[1] ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Watch on Facebook" onPress={() => void Linking.openURL(watch[1])} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 999, backgroundColor: '#1877F2', opacity: pressed ? 0.85 : 1 })}>
              <Ionicons name="logo-facebook" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '800' }}>Watch on Facebook</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* Viewer poll, when the host is running one: vote once, then live results. */}
      {snapshot.poll ? <PollCard poll={snapshot.poll} myVote={myVote} onVote={castVote} /> : null}
      {/* Match-up: both sides face to face, with the state of play */}
      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {state.result ? (
            <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12, letterSpacing: 1.2 }}>RESULT</Text>
          ) : live.connected ? (
            <LiveBadge small />
          ) : (
            <Text style={{ color: c.accent, fontWeight: '700', fontSize: 12 }}>Reconnecting…</Text>
          )}
          <Text style={{ color: c.muted, fontSize: 12 }}>{snapshot.setup.overs} overs</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {[0, 'vs', 1].map((s) => {
            if (s === 'vs') {
              return (
                <Text key="vs" style={{ color: c.muted, fontWeight: '800', fontSize: 13, paddingHorizontal: 6 }}>
                  vs
                </Text>
              );
            }
            const side = s as 0 | 1;
            const team = snapshot.setup.teams[side];
            const inn = state.innings.find((i) => i.batting === side && i.order.length > 0);
            return (
              <View key={side} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <TeamDot name={team.name} colour={snapshot.teamColours[side]} size={52} logoUrl={team.logoUrl} />
                <Text style={{ fontWeight: '700', fontSize: 14, textAlign: 'center' }} numberOfLines={2}>
                  {team.name}
                </Text>
                <Text style={{ fontWeight: '800', fontSize: 18 }}>{inn ? `${String(inn.runs)}/${String(inn.wickets)}` : '—'}</Text>
              </View>
            );
          })}
        </View>
        {tossText(state.setup) ? (
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>
            {tossText(state.setup)}
          </Text>
        ) : null}
      </Card>
      <View style={{ marginTop: space(4), marginBottom: space(2) }}>
        <ScoreBar state={state} designId={snapshot.designId} teamColours={snapshot.teamColours} venue={snapshot.venue ?? null} />
      </View>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'scorecard', label: 'Scorecard' },
          { value: 'commentary', label: 'Commentary' },
        ]}
      />
      <MatchCentre tab={tab} state={state} events={snapshot.events} colours={snapshot.teamColours} />
        </View>
      </View>
      ) : null}
    </Screen>
  );
}
