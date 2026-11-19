import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { rosterNames } from '@/engine/roster';
import { formFromMatch } from '@/store/matchForm';
import { battingFirstAfter } from '@/engine/summary';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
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
import { Button, Card, Choice, Field, Label, Screen, Title } from '@/ui/kit';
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
    overs: Number.isInteger(oversNumber) && oversNumber >= 1 && oversNumber <= 50 ? undefined : '1 se 50 over likhein.',
    players: [0, 1].map((i) => {
      const n = lineCount(i as 0 | 1);
      return n === 1 ? 'Kam az kam 2 players likhein, ya khaali chhor dein.' : undefined;
    }),
    // Two sides with one name read the same on the score bar; nobody could tell who is batting.
    team:
      (names[0] ?? '').trim() && (names[0] ?? '').trim().toLowerCase() === (names[1] ?? '').trim().toLowerCase()
        ? 'Dono teams ka naam alag rakhein.'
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

  const team = (i: 0 | 1) => (
    <Card style={{ gap: space(1) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colours[i], alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: readableOn(colours[i]), fontWeight: '800', fontSize: 13 }}>{i === 0 ? 'A' : 'B'}</Text>
        </View>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 17 }}>{i === 0 ? 'Pehli team' : 'Doosri team'}</Text>
      </View>
      <Field
        label="Team ka naam"
        placeholder={i === 0 ? 'Maslan: Gurmani Lions' : 'Maslan: City Strikers'}
        value={names[i]}
        onChangeText={(t) => setNames((all) => all.map((v, k) => (k === i ? t : v)))}
        error={tried && i === 1 ? errors.team : undefined}
      />
      <Label>Team ka rang</Label>
      <ColorPicker value={colours[i]} presets={TEAM_COLOURS} onChange={(col) => setColours((cur) => (i === 0 ? [col, cur[1]] : [cur[0], col]))} />
      <Pressable
        onPress={() => setShowPlayers((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space(4), paddingVertical: 6 }}
      >
        <Ionicons name={showPlayers[i] ? 'chevron-down' : 'chevron-forward'} size={18} color={c.primary} />
        <Text style={{ color: c.primary, fontWeight: '700' }}>Players ke naam {lineCount(i) ? `(${String(lineCount(i))})` : '(zaroori nahi)'}</Text>
      </Pressable>
      {showPlayers[i] ? (
        <Field
          label="Har line par ek naam"
          placeholder={'Moosa\nAli\nUsman'}
          multiline
          style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }}
          value={players[i]}
          onChangeText={(t) => setPlayers((all) => all.map((v, k) => (k === i ? t : v)))}
          error={tried ? errors.players[i] : undefined}
        />
      ) : null}
    </Card>
  );

  const STEPS = ['Teams', 'Match', 'Design'];
  const next = () => {
    if (step === 0 && errors.team) {
      setTried(true);
      return;
    }
    if (step === 1 && errors.overs) {
      setTried(true);
      return;
    }
    if (step < 2) setStep(step + 1);
    else void start();
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        {/* Progress: three labelled steps */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: space(5) }}>
          {STEPS.map((label, k) => (
            <Pressable key={label} onPress={() => k < step && setStep(k)} style={{ flex: 1, gap: 6 }}>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: k <= step ? c.primary : c.line }} />
              <Text style={{ color: k === step ? c.text : c.muted, fontWeight: k === step ? '700' : '500', fontSize: 12 }}>
                {String(k + 1)}. {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {step === 0 ? (
          <View style={{ gap: space(4) }}>
            <Title sub="Dono teams ke naam aur rang">Teams</Title>
            {last ? (
              <Pressable onPress={fillFromLast} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
                <Ionicons name="refresh" size={16} color={c.primary} />
                <Text style={{ fontWeight: '600', fontSize: 13 }}>
                  Pichle match jaisa ({last.setup.teams[0].short} vs {last.setup.teams[1].short})
                </Text>
              </Pressable>
            ) : null}
            {team(0)}
            {team(1)}
          </View>
        ) : null}

        {step === 1 ? (
          <View style={{ gap: space(4) }}>
            <Title sub="Overs, khiladi aur toss">Match</Title>
            <Card>
              <Label>Kitne over</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space(3) }}>
                {['5', '6', '8', '10', '12', '15', '20'].map((o) => {
                  const on = overs === o;
                  return (
                    <Pressable key={o} onPress={() => setOvers(o)} style={{ minWidth: 52, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: on ? c.primary : c.surface2 }}>
                      <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '700' }}>{o}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Field label="Ya apne over likhein" keyboardType="number-pad" value={overs} onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))} error={tried ? errors.overs : undefined} />
              <Label>Har team mein kitne khiladi</Label>
              <Choice value={count} onChange={setCount} options={[6, 8, 11].map((n) => ({ value: n, label: String(n) }))} />
            </Card>

            <Card style={{ gap: space(3) }}>
              <Text style={{ fontWeight: '800', fontSize: 17 }}>Kaise khelna hai?</Text>
              {(
                [
                  ['one', 'phone-portrait', 'Ek phone', 'Isi phone se live (camera) aur scoring'],
                  ['both', 'videocam', 'Do phone: yeh live + scoring', 'Doosra phone sirf scoring karega'],
                  ['score', 'create', 'Do phone: yeh sirf scoring', 'Doosra phone camera se live karega (aap ke account par)'],
                ] as const
              ).map(([v, icon, label, sub]) => {
                const on = phones === v;
                return (
                  <Pressable key={v} onPress={() => setPhones(v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space(3), borderRadius: radius.lg, borderWidth: 2, borderColor: on ? c.primary : c.line, backgroundColor: on ? c.primarySoft : c.surface }}>
                    <Ionicons name={icon} size={22} color={on ? c.primary : c.text} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '800', color: on ? c.primary : c.text }}>{label}</Text>
                      <Text style={{ color: c.muted, fontSize: 13 }}>{sub}</Text>
                    </View>
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? c.primary : c.muted} />
                  </Pressable>
                );
              })}
              {phones !== 'one' ? <Text style={{ color: c.muted, fontSize: 13 }}>Match bante hi ek code milega. Doosre phone par Home → "Code se judein" → code likhein ya QR scan karein.</Text> : null}
            </Card>

            <Card style={{ gap: space(3) }}>
              <Text style={{ fontWeight: '800', fontSize: 17 }}>Toss</Text>
              <Pressable
                onPress={() => setTossOpen(true)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: c.accentSoft, transform: [{ scale: pressed ? 0.98 : 1 }] })}
              >
                <Ionicons name="sync-circle" size={20} color={c.accent} />
                <Text style={{ color: c.accent, fontWeight: '700' }}>Sikka uchhalein</Text>
              </Pressable>
              <Text style={{ color: c.muted, fontSize: 13, textAlign: 'center' }}>ya khud chunein</Text>
              <Choice value={tossWinner} onChange={setTossWinner} options={[{ value: 0, label: names[0]?.trim() || 'Team A' }, { value: 1, label: names[1]?.trim() || 'Team B' }]} />
              <Choice value={tossChose} onChange={setTossChose} options={[{ value: 'bat', label: 'Batting' }, { value: 'bowl', label: 'Bowling' }]} />
              <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3) }}>
                <Text style={{ fontWeight: '600' }}>
                  Pehle batting: <Text style={{ color: c.primary, fontWeight: '800' }}>{names[battingFirst]?.trim() || (battingFirst === 0 ? 'Team A' : 'Team B')}</Text>
                </Text>
              </View>
            </Card>

            <Card>
              <Pressable onPress={() => setShowRules((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontWeight: '800', fontSize: 17, flex: 1 }}>Aur qawaid</Text>
                <Ionicons name={showRules ? 'chevron-up' : 'chevron-down'} size={20} color={c.muted} />
              </Pressable>
              {showRules ? (
                <View style={{ marginTop: space(4) }}>
                  <Toggle label="No-ball ke baad free hit" value={freeHit} onChange={setFreeHit} />
                  <Toggle label="Aakhri batter akela khel sake" value={lastManStands} onChange={setLastManStands} />
                  <Label>Wide ka run</Label>
                  <Choice value={wideRuns} onChange={setWideRuns} options={[{ value: 1, label: '1 run' }, { value: 0, label: 'Koi run nahi' }]} />
                </View>
              ) : (
                <Text style={{ color: c.muted, fontSize: 13, marginTop: 4 }}>
                  Free hit {freeHit ? 'on' : 'off'} · Wide {wideRuns ? '1 run' : '0 run'}
                </Text>
              )}
            </Card>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={{ gap: space(4) }}>
            <Title sub="Live video aur link par score aisa dikhega">Design</Title>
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
            <DesignPreview
              designId={designId}
              names={[names[0]?.trim() || 'Team A', names[1]?.trim() || 'Team B']}
              shorts={[shortName(names[0]?.trim() || 'Team A'), shortName(names[1]?.trim() || 'Team B')]}
              colours={colours}
            />
          </View>
        ) : null}

        <View style={{ height: 110 }} />
      </Screen>

      {/* Sticky footer: back and next / start */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space(5), paddingTop: space(3), paddingBottom: space(6), backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line, flexDirection: 'row', gap: space(3) }}>
        {step > 0 ? (
          <View style={{ flex: 1 }}>
            <Button title="Wapas" tone="secondary" onPress={() => setStep(step - 1)} />
          </View>
        ) : null}
        <View style={{ flex: 2 }}>
          <Button title={step < 2 ? 'Aage' : 'Match shuru karein'} onPress={next} />
        </View>
      </View>

      <TossCoin
        open={tossOpen}
        names={[names[0]?.trim() || 'Team A', names[1]?.trim() || 'Team B']}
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

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space(4) }}>
      <Text style={{ color: c.text, fontSize: 15, flex: 1 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.line }} />
    </View>
  );
}
