import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { rosterNames } from '@/engine/roster';
import { formFromMatch } from '@/store/matchForm';
import { battingFirstAfter } from '@/engine/summary';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { DEFAULT_RULES, type MatchSetup, type TeamSetup } from '@/engine/types';
import { DesignPreview } from '@/design/DesignPreview';
import { readableOn } from '@/design/themes';
import { DesignThumb } from '@/design/DesignThumb';
import { DESIGNS, TEAM_COLOURS } from '@/design/themes';
import { TossCoin } from '@/scoring/TossCoin';
import { ColorPicker } from '@/ui/ColorPicker';
import { createMatch, setTeam, useMatches } from '@/store/matches';
import { getRandomBytes } from 'expo-crypto';
import { newSecret } from '@/team/protocol';
import { Button, Card, Field, Label, Screen, Title } from '@/ui/kit';
import { Choices, Group, Row, Toggle as RowToggle } from '@/ui/SettingsKit';
import { radius, space, useColors } from '@/ui/tokens';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** "Lahore Qalandars" → "LQ"; one word → first three letters. */
function shortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.slice(0, 3).map((w) => w[0]?.toUpperCase() ?? '').join('');
  return (words[0] ?? 'T').slice(0, 3).toUpperCase();
}

function buildTeam(name: string, playersText: string, count: number, fallback: string): TeamSetup {
  const names = rosterNames(playersText.split('\n'), count);
  const teamName = name.trim() || fallback;
  return {
    name: teamName,
    short: shortName(teamName),
    players: names.map((n) => ({ id: uid(), name: n })),
  };
}

export default function NewMatch() {
  const c = useColors();
  const [names, setNames] = useState(['', '']);
  const [players, setPlayers] = useState(['', '']);
  const [count, setCount] = useState(11);
  const [overs, setOvers] = useState('10');
  const [tossWinner, setTossWinner] = useState<0 | 1>(0);
  const [tossChose, setTossChose] = useState<'bat' | 'bowl'>('bat');
  const battingFirst = battingFirstAfter({ winner: tossWinner, chose: tossChose });
  const [freeHit, setFreeHit] = useState(true);
  const [lastManStands, setLastManStands] = useState(false);
  const [wideRuns, setWideRuns] = useState<0 | 1>(1);
  const [designId, setDesignId] = useState(DESIGNS[0]?.id ?? 'stadium');
  const [colours, setColours] = useState<[string, string]>([TEAM_COLOURS[0] ?? '#D62828', TEAM_COLOURS[4] ?? '#118AB2']);
  const [tried, setTried] = useState(false);
  const [tossOpen, setTossOpen] = useState(false);
  const [step, setStep] = useState(0);
  // One phone, or two phones and what this one does.
  const [phones, setPhones] = useState<'one' | 'both' | 'score'>('one');
  const [showPlayers, setShowPlayers] = useState<[boolean, boolean]>([false, false]);
  const [showRules, setShowRules] = useState(false);
  const last = useMatches()[0];
  const fillFromLast = () => {
    if (!last) return;
    const f = formFromMatch(last);
    setNames(f.names);
    setPlayers(f.players);
    setCount(f.count);
    setOvers(f.overs);
    setFreeHit(f.freeHit);
    setLastManStands(f.lastManStands);
    setWideRuns(f.wideRuns);
    setDesignId(f.designId);
    setColours(f.colours);
  };

  const oversNumber = Number(overs);
  const lineCount = (i: 0 | 1) => players[i]?.split('\n').filter((l) => l.trim()).length ?? 0;
  const errors = {
    overs: Number.isInteger(oversNumber) && oversNumber >= 1 && oversNumber <= 50 ? undefined : 'Overs must be 1 to 50.',
    players: [0, 1].map((i) => {
      const n = lineCount(i as 0 | 1);
      return n === 1 ? 'Add at least 2 players, or leave it empty.' : undefined;
    }),
    // Two sides with one name read the same on the score bar; nobody could tell who is batting.
    team:
      (names[0] ?? '').trim() && (names[0] ?? '').trim().toLowerCase() === (names[1] ?? '').trim().toLowerCase()
        ? 'The two teams need different names.'
        : undefined,
  };

  const start = async () => {
    if (errors.overs || errors.team || errors.players.some(Boolean)) {
      setTried(true);
      return;
    }
    const teams: [TeamSetup, TeamSetup] = [
      buildTeam(names[0] ?? '', players[0] ?? '', count, 'Team A'),
      buildTeam(names[1] ?? '', players[1] ?? '', count, 'Team B'),
    ];
    const setup: MatchSetup = {
      id: uid(),
      title: `${teams[0].name} vs ${teams[1].name}`,
      teams,
      overs: oversNumber,
      battingFirst,
      toss: { winner: tossWinner, chose: tossChose },
      rules: { ...DEFAULT_RULES, freeHit, lastManStands, wideRuns, noBallRuns: 1 },
    };
    const m = await createMatch(setup, { designId, teamColours: colours });
    if (phones !== 'one') await setTeam(m.setup.id, { secret: newSecret(getRandomBytes), ownerRole: phones });
    router.replace(phones === 'one' ? `/match/${m.setup.id}` : (`/match/${m.setup.id}?team=1` as never));
  };

  const teamStep = (i: 0 | 1) => {
    const fallback = i === 0 ? 'Team A' : 'Team B';
    const shown = names[i]?.trim() || fallback;
    return (
      <View style={{ gap: space(4) }}>
        {i === 0 && last ? (
          <Pressable onPress={fillFromLast} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderColor: c.line })}>
            <Ionicons name="refresh" size={16} color={c.primary} />
            <Text style={{ fontWeight: '600', fontSize: 13 }}>
              Same as last match ({last.setup.teams[0].short} vs {last.setup.teams[1].short})
            </Text>
          </Pressable>
        ) : null}
        {/* The team as it will look: its badge in its colour. */}
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space(2) }}>
          <View style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: colours[i], alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: c.surface, shadowColor: colours[i], shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 }}>
            <Text style={{ color: readableOn(colours[i]), fontWeight: '900', fontSize: 28, letterSpacing: 1 }}>{shortName(shown)}</Text>
          </View>
          <Text style={{ fontWeight: '800', fontSize: 20 }} numberOfLines={1}>
            {shown}
          </Text>
        </View>
        <Card style={{ gap: space(1) }}>
          <Field
            label="Team name"
            placeholder={i === 0 ? 'e.g. Gurmani Lions' : 'e.g. City Strikers'}
            value={names[i]}
            onChangeText={(t) => setNames((all) => all.map((v, k) => (k === i ? t : v)))}
            error={tried && i === 1 ? errors.team : undefined}
          />
          <Label>Colour</Label>
          <ColorPicker value={colours[i]} presets={TEAM_COLOURS} onChange={(col) => setColours((cur) => (i === 0 ? [col, cur[1]] : [cur[0], col]))} />
        </Card>
        <Card style={{ gap: space(2) }}>
          <Pressable onPress={() => setShowPlayers((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="people" size={20} color={c.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>Players</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>{lineCount(i) ? `${String(lineCount(i))} added` : 'Optional: Player 1, 2… if left empty'}</Text>
            </View>
            <Ionicons name={showPlayers[i] ? 'chevron-up' : 'chevron-down'} size={20} color={c.muted} />
          </Pressable>
          {showPlayers[i] ? (
            <Field
              label="One name per line"
              placeholder={'Moosa\nAli\nUsman'}
              multiline
              style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }}
              value={players[i]}
              onChangeText={(t) => setPlayers((all) => all.map((v, k) => (k === i ? t : v)))}
              error={tried ? errors.players[i] : undefined}
            />
          ) : null}
        </Card>
      </View>
    );
  };

  const teamName = (i: 0 | 1) => names[i]?.trim() || (i === 0 ? 'Team A' : 'Team B');
  const STEPS = ['Team 1', 'Team 2', 'Match', 'Toss', 'Design'];
  const LAST = STEPS.length - 1;
  const next = () => {
    if ((step === 0 && errors.players[0]) || (step === 1 && (errors.team || errors.players[1])) || (step === 2 && errors.overs)) {
      setTried(true);
      return;
    }
    setTried(false);
    if (step < LAST) setStep(step + 1);
    else void start();
  };
  const OVERS = ['5', '6', '8', '10', '12', '15', '20'];

  return (
    <View style={{ flex: 1 }}>
      {/* A fresh page per step, so each one opens at its top. */}
      <Screen key={step}>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: space(2) }}>
          {STEPS.map((label, k) => (
            <Pressable key={label} accessibilityLabel={label} onPress={() => k < step && setStep(k)} style={{ flex: 1 }}>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: k <= step ? c.primary : c.line }} />
            </Pressable>
          ))}
        </View>
        <Text style={{ color: c.muted, fontSize: 12, fontWeight: '700', marginBottom: space(4) }}>
          STEP {step + 1} OF {STEPS.length} · {STEPS[step]?.toUpperCase()}
        </Text>

        {step === 0 ? teamStep(0) : null}
        {step === 1 ? teamStep(1) : null}

        {step === 2 ? (
          <View style={{ gap: space(2) }}>
            <Group title="Overs">
              <View style={{ padding: space(4), gap: space(3) }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {OVERS.map((o) => {
                    const on = overs === o;
                    return (
                      <Pressable key={o} onPress={() => setOvers(o)} style={{ width: 52, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: on ? c.primary : c.surface2 }}>
                        <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '800', fontSize: 16 }}>{o}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Field label="Other" keyboardType="number-pad" value={OVERS.includes(overs) ? '' : overs} placeholder="Type overs" onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))} error={tried ? errors.overs : undefined} />
              </View>
            </Group>
            <Group title="Team size">
              <Row first icon="people-outline" colour="#2F6FE4" title="Players per team" right={<Choices compact value={String(count)} options={[['6', '6'], ['8', '8'], ['11', '11']]} onChange={(v) => setCount(Number(v))} />} />
            </Group>
            <Group title="How will you play?" footer={phones !== 'one' ? 'You get a code. On the other phone: Home → Join → the code or the QR.' : undefined}>
              {(
                [
                  ['one', 'phone-portrait-outline', 'One phone', 'Films and scores'],
                  ['both', 'videocam-outline', 'Two phones: this one films', 'The other scores'],
                  ['score', 'create-outline', 'Two phones: this one scores', 'The other films, on your account'],
                ] as const
              ).map(([v, icon, label, sub], k) => (
                <Row key={v} first={k === 0} icon={icon} colour={phones === v ? c.primary : '#8A8A93'} title={label} sub={sub} onPress={() => setPhones(v)} right={<Ionicons name={phones === v ? 'radio-button-on' : 'radio-button-off'} size={22} color={phones === v ? c.primary : c.muted} />} />
              ))}
            </Group>
            <Group title="Rules">
              <Row first icon="flash-outline" colour="#E08A1E" title="Free hit after a no-ball" right={<RowToggle value={freeHit} onChange={setFreeHit} />} />
              <Row icon="person-outline" colour="#6C4BD8" title="Last batter bats alone" right={<RowToggle value={lastManStands} onChange={setLastManStands} />} />
              <Row icon="swap-horizontal-outline" colour="#1E7A4C" title="Run for a wide" right={<Choices compact value={String(wideRuns)} options={[['1', '1 run'], ['0', 'None']]} onChange={(v) => setWideRuns(v === '1' ? 1 : 0)} />} />
            </Group>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={{ gap: space(4) }}>
            <Pressable onPress={() => setTossOpen(true)} style={({ pressed }) => ({ alignItems: 'center', gap: 10, paddingVertical: space(5), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
              <LinearGradient colors={['#FFE08A', '#F2B705', '#B8860B']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#FFF3C4', shadowColor: '#B8860B', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}>
                <Text style={{ color: '#7A5A00', fontWeight: '900', fontSize: 30 }}>TOSS</Text>
              </LinearGradient>
              <Text style={{ fontWeight: '800', fontSize: 18 }}>Flip the coin</Text>
            </Pressable>
            <Text style={{ color: c.muted, textAlign: 'center', fontSize: 13 }}>or set it yourself</Text>
            <Label>Who won the toss?</Label>
            <View style={{ flexDirection: 'row', gap: space(3) }}>
              {([0, 1] as const).map((i) => {
                const on = tossWinner === i;
                return (
                  <Pressable key={i} onPress={() => setTossWinner(i)} style={{ flex: 1, alignItems: 'center', gap: 8, padding: space(4), borderRadius: radius.lg, borderWidth: 2, borderColor: on ? colours[i] : c.line, backgroundColor: c.surface }}>
                    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colours[i], alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: readableOn(colours[i]), fontWeight: '900' }}>{shortName(teamName(i))}</Text>
                    </View>
                    <Text style={{ fontWeight: on ? '800' : '600' }} numberOfLines={1}>
                      {teamName(i)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Label>They chose to</Label>
            <View style={{ flexDirection: 'row', gap: space(3) }}>
              {(
                [
                  ['bat', 'Bat', 'baseball-outline'],
                  ['bowl', 'Bowl', 'ellipse-outline'],
                ] as const
              ).map(([v, label, icon]) => {
                const on = tossChose === v;
                return (
                  <Pressable key={v} onPress={() => setTossChose(v)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.surface, borderWidth: 1, borderColor: on ? c.primary : c.line }}>
                    <Ionicons name={icon} size={18} color={on ? c.onPrimary : c.text} />
                    <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '800' }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <LinearGradient colors={[colours[battingFirst], '#101B3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.lg, padding: space(4), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="baseball" size={22} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16, flex: 1 }}>{teamName(battingFirst)} bat first</Text>
            </LinearGradient>
          </View>
        ) : null}

        {step === 4 ? (
          <View style={{ gap: space(4) }}>
            <Title sub="How the score looks on the live video">Design</Title>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {DESIGNS.map((d) => {
                const on = d.id === designId;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => setDesignId(d.id)}
                    style={{ flexBasis: '47%', flexGrow: 1, borderRadius: radius.lg, overflow: 'hidden', borderWidth: on ? 2.5 : 1, borderColor: on ? c.primary : c.line, backgroundColor: c.surface }}
                  >
                    <DesignThumb d={d} team={colours[0]} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', padding: 10, gap: 6 }}>
                      <Text style={{ fontSize: 13, fontWeight: on ? '700' : '500', flex: 1 }}>{d.name}</Text>
                      {on ? <Ionicons name="checkmark-circle" size={18} color={c.primary} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <DesignPreview designId={designId} names={[teamName(0), teamName(1)]} shorts={[shortName(teamName(0)), shortName(teamName(1))]} colours={colours} />
          </View>
        ) : null}

        <View style={{ height: 110 }} />
      </Screen>

      {/* Sticky footer: back and next / start */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space(5), paddingTop: space(3), paddingBottom: space(6), backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line, flexDirection: 'row', gap: space(3) }}>
        {step > 0 ? (
          <View style={{ flex: 1 }}>
            <Button title="Back" tone="secondary" onPress={() => setStep(step - 1)} />
          </View>
        ) : null}
        <View style={{ flex: 2 }}>
          <Button title={step < LAST ? 'Next' : 'Start match'} onPress={next} />
        </View>
      </View>

      <TossCoin
        open={tossOpen}
        names={[teamName(0), teamName(1)]}
        colours={colours}
        onClose={() => setTossOpen(false)}
        onDone={(w, chose) => {
          setTossWinner(w);
          setTossChose(chose);
          setTossOpen(false);
        }}
      />
    </View>
  );
}
