import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { rosterNames } from '@/engine/roster';
import { formFromMatch } from '@/store/matchForm';
import { battingFirstAfter } from '@/engine/summary';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Alert, Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { DEFAULT_RULES, type MatchSetup, type TeamSetup } from '@/engine/types';
import { DesignPicker } from '@/design/DesignPicker';
import { readableOn , DESIGNS, TEAM_COLOURS } from '@/design/themes';
import { TossCoin } from '@/scoring/TossCoin';
import { ColorPicker } from '@/ui/ColorPicker';
import { createMatch, setTeam, useMatches } from '@/store/matches';
import { prefillFromTeam, upsertTeam, useTeams } from '@/team/teams';
import { getRandomBytes } from 'expo-crypto';
import { newSecret } from '@/team/protocol';
import { pickTeamLogo } from '@/team/logoPicker';
import { sanitizeLogoUrl } from '@/team/teamLogo';
import { newUid } from '@/live/random';
import { Button, Card, Field, Label, Screen } from '@/ui/kit';
import { Group, Row, Toggle as RowToggle } from '@/ui/SettingsKit';
import { radius, space, useColors } from '@/ui/tokens';

const uid = newUid;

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
  const [logos, setLogos] = useState(['', '']);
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
  // Saved teams: picking one fills its name, players, logo and colour below.
  const savedTeams = useTeams();
  // The toss happens first (coin, or set by hand after a toss on the ground), then bat or bowl.
  const [tossDone, setTossDone] = useState(false);
  const [manualToss, setManualToss] = useState<'off' | 'winner' | 'choice'>('off');
  const [step, setStep] = useState(0);
  // One phone, or two phones and what this one does.
  const [phones, setPhones] = useState<'one' | 'both' | 'score'>('one');
  const [isPublic, setIsPublic] = useState(true);
  const [showPlayers, setShowPlayers] = useState<[boolean, boolean]>([false, false]);
  const last = useMatches()[0];
  const fillFromLast = () => {
    if (!last) return;
    const f = formFromMatch(last);
    setNames(f.names);
    // A legacy last match may carry a pasted remote logo URL: only a local
    // gallery logo is carried forward, anything else starts empty.
    setLogos([sanitizeLogoUrl(last.setup.teams[0].logoUrl) ?? '', sanitizeLogoUrl(last.setup.teams[1].logoUrl) ?? '']);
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
    overs: Number.isInteger(oversNumber) && oversNumber >= 1 && oversNumber <= 100 ? undefined : 'Overs must be 1 to 100.',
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
    teams.forEach((team, i) => { const logoUrl = sanitizeLogoUrl(logos[i]); if (logoUrl) team.logoUrl = logoUrl; });
    const setup: MatchSetup = {
      id: uid(),
      title: `${teams[0].name} vs ${teams[1].name}`,
      teams,
      overs: oversNumber,
      battingFirst,
      toss: { winner: tossWinner, chose: tossChose },
      rules: { ...DEFAULT_RULES, freeHit, lastManStands, wideRuns, noBallRuns: 1 },
    };
    const m = await createMatch(setup, { designId, teamColours: colours, public: isPublic });
    // Both teams are saved into My Teams: a new name is added, a saved team gets the
    // players from this match merged in, so the next match can pick it as-is.
    for (const i of [0, 1] as const) {
      await upsertTeam({
        name: teams[i].name,
        colour: colours[i],
        logoUrl: logos[i] || undefined,
        players: teams[i].players.map((p) => p.name),
      }).catch(() => undefined);
    }
    if (phones !== 'one') await setTeam(m.setup.id, { secret: newSecret(getRandomBytes), ownerRole: phones });
    router.replace(phones === 'one' ? `/match/${m.setup.id}` : (`/match/${m.setup.id}?team=1` as never));
  };

  const teamStep = (i: 0 | 1) => {
    const fallback = i === 0 ? 'Team A' : 'Team B';
    const shown = names[i]?.trim() || fallback;
    // Logos only ever come from the gallery picker, so this is always a local
    // image URI — but a legacy value is still checked before it is shown.
    const logo = sanitizeLogoUrl(logos[i]);
    const pickLogo = async () => {
      const res = await pickTeamLogo();
      if (res.ok) setLogos((all) => all.map((v, k) => (k === i ? res.uri : v)));
      else if (res.reason === 'denied') Alert.alert('Gallery permission', 'Allow gallery access in the phone settings to choose a team logo.');
      else if (res.reason === 'failed') Alert.alert('Could not pick a logo', 'Try again.');
    };
    return (
      <View style={{ gap: space(4) }}>
        {i === 0 && last ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Use same teams as last match" onPress={fillFromLast} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderColor: c.line })}>
            <Ionicons name="refresh" size={16} color={c.primary} />
            <Text style={{ fontWeight: '600', fontSize: 13 }}>
              Same as last match ({last.setup.teams[0].short} vs {last.setup.teams[1].short})
            </Text>
          </Pressable>
        ) : null}
        {/* The team as it will look: its badge in its colour. */}
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space(2) }}>
          <View style={{ width: 92, height: 92, borderRadius: 46, overflow: 'hidden', backgroundColor: colours[i], alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: c.surface, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
            {logo ? <Image source={{ uri: logo }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Text style={{ color: readableOn(colours[i]), fontWeight: '900', fontSize: 28, letterSpacing: 1 }}>{shortName(shown)}</Text>}
          </View>
          <Text style={{ fontWeight: '800', fontSize: 20 }} numberOfLines={1}>
            {shown}
          </Text>
          {/* Logos come from the gallery only — there is no link field anywhere. */}
          <Pressable accessibilityRole="button" accessibilityLabel={`Choose logo for ${shown} from gallery`} onPress={() => void pickLogo()} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderColor: c.line })}>
            <Ionicons name="image-outline" size={16} color={c.primary} />
            <Text style={{ fontWeight: '600', fontSize: 13 }}>{logo ? 'Change logo from gallery' : 'Choose logo from gallery'}</Text>
          </Pressable>
          {logo ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove logo for ${shown}`} onPress={() => setLogos((all) => all.map((v, k) => (k === i ? '' : v)))} hitSlop={8}>
              <Text style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>Remove logo</Text>
            </Pressable>
          ) : (
            <Text style={{ color: c.muted, fontSize: 12 }}>Optional — shows on the score bar and the live stream.</Text>
          )}
        </View>
        <Card style={{ gap: space(1) }}>
          {savedTeams.length ? (
            <View style={{ marginBottom: space(2) }}>
              <Label>Saved teams — tap one to use its players, or type a new team below</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {savedTeams.map((t) => {
                  const on = (names[i] ?? '').trim().toLowerCase() === t.name.toLowerCase();
                  return (
                    <Pressable
                      key={t.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Use saved team ${t.name}`}
                      onPress={() => {
                        const fill = prefillFromTeam(t);
                        setNames((all) => all.map((v, k) => (k === i ? fill.name : v)));
                        setPlayers((all) => all.map((v, k) => (k === i ? fill.playersText : v)));
                        setLogos((all) => all.map((v, k) => (k === i ? fill.logoUrl : v)));
                        setColours((cur) => (i === 0 ? [fill.colour, cur[1]] : [cur[0], fill.colour]));
                      }}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? c.primary : c.line, backgroundColor: on ? c.primarySoft : pressed ? c.surface2 : c.surface })}
                    >
                      <View style={{ width: 22, height: 22, borderRadius: 11, overflow: 'hidden', backgroundColor: t.colour, alignItems: 'center', justifyContent: 'center' }}>
                        {t.logoUrl ? (
                          <Image source={{ uri: t.logoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                        ) : (
                          <Text style={{ color: readableOn(t.colour), fontWeight: '800', fontSize: 9 }}>{t.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')}</Text>
                        )}
                      </View>
                      <Text style={{ fontWeight: on ? '800' : '600', fontSize: 13, color: on ? c.primary : c.text }}>{t.name}</Text>
                      <Text style={{ color: c.muted, fontSize: 12 }}>{`${String(t.players.length)} players`}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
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
          <Pressable accessibilityRole="button" accessibilityLabel={`Players for team ${i + 1}`} onPress={() => setShowPlayers((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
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
  const STEPS = ['Team 1', 'Team 2', 'Match', 'Play', 'Toss', 'Design'];
  const LAST = STEPS.length - 1;
  const next = () => {
    if ((step === 0 && errors.players[0]) || (step === 1 && (errors.team || errors.players[1])) || (step === 2 && errors.overs) || (step === 4 && !tossDone)) {
      setTried(true);
      return;
    }
    setTried(false);
    if (step < LAST) setStep(step + 1);
    else void start();
  };
  const OVERS = ['5', '6', '8', '10', '12', '15', '20', '30', '40', '50'];

  return (
    <View style={{ flex: 1 }}>
      {/* A fresh page per step, so each one opens at its top. */}
      <Screen key={step} scroll={step !== 5}>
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
                      <Pressable accessibilityRole="button" accessibilityLabel={`${o} overs`} key={o} onPress={() => setOvers(o)} style={{ width: 52, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: on ? c.primary : c.surface2 }}>
                        <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '800', fontSize: 16 }}>{o}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Field label="Other" keyboardType="number-pad" value={OVERS.includes(overs) ? '' : overs} placeholder="Type overs" onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))} error={tried ? errors.overs : undefined} />
              </View>
            </Group>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={{ gap: space(2) }}>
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
            <Group title="Who can follow" footer={isPublic ? 'Every app user sees this match in Matches → Everyone: the live score, and the YouTube / Facebook link when you go live.' : 'Only people you send the link or code to.'}>
              <Row first icon="globe-outline" colour="#1E7A4C" title="Show to everyone" right={<RowToggle value={isPublic} onChange={setIsPublic} />} />
            </Group>
          </View>
        ) : null}

        {step === 4 ? (
          <View style={{ gap: space(4) }}>
            {!tossDone ? (
              <>
                <Pressable accessibilityRole="button" accessibilityLabel="Toss the coin" onPress={() => setTossOpen(true)} style={({ pressed }) => ({ alignItems: 'center', gap: 10, paddingVertical: space(5), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                  <LinearGradient colors={['#FFE08A', '#F2B705', '#B8860B']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ width: 132, height: 132, borderRadius: 66, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#FFF3C4', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 5 }}>
                    <Text style={{ color: '#7A5A00', fontWeight: '900', fontSize: 30 }}>TOSS</Text>
                  </LinearGradient>
                  <Text style={{ fontWeight: '800', fontSize: 18 }}>Tap to toss</Text>
                  <Text style={{ color: c.muted, fontSize: 13 }}>The winner then picks bat or bowl</Text>
                </Pressable>
                {manualToss === 'off' ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Set toss manually" onPress={() => setManualToss('winner')} style={{ alignSelf: 'center', padding: 8 }}>
                    <Text style={{ color: c.primary, fontWeight: '700' }}>Toss done on the ground? Set it</Text>
                  </Pressable>
                ) : (
                  <Card style={{ gap: space(3) }}>
                    <Label>{manualToss === 'winner' ? 'Who won the toss?' : `${teamName(tossWinner)} chose to`}</Label>
                    <View style={{ flexDirection: 'row', gap: space(3) }}>
                      {manualToss === 'winner'
                        ? ([0, 1] as const).map((i) => (
                            <Pressable accessibilityRole="button" accessibilityLabel={`Toss winner: ${teamName(i)}`} key={i} onPress={() => { setTossWinner(i); setManualToss('choice'); }} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, padding: space(4), borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.surface2 : c.surface })}>
                              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colours[i], alignItems: 'center', justifyContent: 'center' }}>
                                <Text style={{ color: readableOn(colours[i]), fontWeight: '900' }}>{shortName(teamName(i))}</Text>
                              </View>
                              <Text style={{ fontWeight: '700' }} numberOfLines={1}>
                                {teamName(i)}
                              </Text>
                            </Pressable>
                          ))
                        : (['bat', 'bowl'] as const).map((v) => (
                            <Pressable accessibilityRole="button" accessibilityLabel={v === 'bat' ? 'Bat first' : 'Bowl first'} key={v} onPress={() => { setTossChose(v); setTossDone(true); setManualToss('off'); }} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: space(4), borderRadius: radius.lg, borderWidth: 2, borderColor: colours[tossWinner], backgroundColor: pressed ? c.surface2 : c.surface })}>
                              <Ionicons name={v === 'bat' ? 'baseball' : 'ellipse'} size={22} color={colours[tossWinner]} />
                              <Text style={{ fontWeight: '800' }}>{v === 'bat' ? 'Bat' : 'Bowl'}</Text>
                            </Pressable>
                          ))}
                    </View>
                  </Card>
                )}
                {tried ? <Text style={{ color: c.danger, textAlign: 'center', fontWeight: '600' }}>Do the toss first.</Text> : null}
              </>
            ) : (
              <>
                <LinearGradient colors={[colours[tossWinner], colours[tossWinner]]} style={{ borderRadius: radius.lg, padding: space(5), alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: readableOn(colours[tossWinner]), opacity: 0.85, fontWeight: '800', fontSize: 12, letterSpacing: 2 }}>TOSS</Text>
                  <Text style={{ color: readableOn(colours[tossWinner]), fontWeight: '900', fontSize: 22, textAlign: 'center' }}>
                    {teamName(tossWinner)} won and chose to {tossChose === 'bat' ? 'bat' : 'bowl'}
                  </Text>
                </LinearGradient>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colours[battingFirst] }} />
                  <Text style={{ flex: 1, fontWeight: '700' }}>{teamName(battingFirst)} bat first</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Toss again" onPress={() => { setTossDone(false); setManualToss('off'); }} hitSlop={8}>
                    <Text style={{ color: c.primary, fontWeight: '700' }}>Toss again</Text>
                  </Pressable>
                </Card>
              </>
            )}
          </View>
        ) : null}

        {step === 5 ? (
          <View style={{ flex: 1 }}>
            <DesignPicker designId={designId} onChange={setDesignId} names={[teamName(0), teamName(1)]} shorts={[shortName(teamName(0)), shortName(teamName(1))]} colours={colours} />
          </View>
        ) : null}

        {step === 5 ? null : <View style={{ height: 110 }} />}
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
          setTossDone(true);
          setTossOpen(false);
        }}
      />
    </View>
  );
}
