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
import { DESIGNS, TEAM_COLOURS } from '@/design/themes';
import { TossCoin } from '@/scoring/TossCoin';
import { ColorPicker } from '@/ui/ColorPicker';
import { createMatch, useMatches } from '@/store/matches';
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
    router.replace(`/match/${m.setup.id}`);
  };

  const team = (i: 0 | 1) => (
    <Card style={{ marginBottom: space(4) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
        <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colours[i] }} />
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16 }}>Team {i === 0 ? 'A' : 'B'}</Text>
      </View>
      <Field
        label="Team ka naam"
        placeholder={i === 0 ? 'Maslan: Gurmani Lions' : 'Maslan: City Strikers'}
        value={names[i]}
        onChangeText={(t) => setNames((all) => all.map((v, k) => (k === i ? t : v)))}
        error={tried && i === 1 ? errors.team : undefined}
      />
      <Field
        label="Players (har line par ek naam — zaroori nahi)"
        placeholder={'Moosa\nAli\nUsman'}
        multiline
        style={{ minHeight: 110, paddingTop: 12, textAlignVertical: 'top' }}
        value={players[i]}
        onChangeText={(t) => setPlayers((all) => all.map((v, k) => (k === i ? t : v)))}
        error={tried ? errors.players[i] : undefined}
      />
      <Label>Team ka rang</Label>
      <ColorPicker value={colours[i]} presets={TEAM_COLOURS} onChange={(col) => setColours((cur) => (i === 0 ? [col, cur[1]] : [cur[0], col]))} />
    </Card>
  );

  return (
    <Screen>
      <Title sub="Sirf zaroori cheezein. Baqi sab default par theek hai.">Naya match</Title>
      {last ? (
        <Button
          title={`↺ Pichle match jaisa (${last.setup.teams[0].short} vs ${last.setup.teams[1].short})`}
          tone="secondary"
          onPress={fillFromLast}
        />
      ) : null}
      {team(0)}
      {team(1)}

      <Card style={{ marginBottom: space(4) }}>
        <Field
          label="Kitne over"
          keyboardType="number-pad"
          value={overs}
          onChangeText={(t) => setOvers(t.replace(/[^\d]/g, ''))}
          error={tried ? errors.overs : undefined}
        />
        <Label>Players har team mein (agar naam nahi likhe)</Label>
        <Choice
          value={count}
          onChange={setCount}
          options={[6, 8, 11].map((n) => ({ value: n, label: String(n) }))}
        />
        <View style={{ height: space(4) }} />
        <Pressable
          onPress={() => setTossOpen(true)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: radius.pill, backgroundColor: c.accentSoft, marginBottom: space(4), transform: [{ scale: pressed ? 0.98 : 1 }] })}
        >
          <Ionicons name="sync-circle" size={20} color={c.accent} />
          <Text style={{ color: c.accent, fontWeight: '700' }}>Sikka uchhal kar toss karein</Text>
        </Pressable>
        <Label>Toss kis ne jeeta</Label>
        <Choice
          value={tossWinner}
          onChange={setTossWinner}
          options={[
            { value: 0, label: names[0]?.trim() || 'Team A' },
            { value: 1, label: names[1]?.trim() || 'Team B' },
          ]}
        />
        <View style={{ height: space(3) }} />
        <Label>Kya chuna</Label>
        <Choice
          value={tossChose}
          onChange={setTossChose}
          options={[
            { value: 'bat', label: 'Batting' },
            { value: 'bowl', label: 'Bowling' },
          ]}
        />
        <Text style={{ color: c.muted, marginTop: space(2) }}>
          Pehle batting: {names[battingFirst]?.trim() || (battingFirst === 0 ? 'Team A' : 'Team B')}
        </Text>
      </Card>

      <Card style={{ marginBottom: space(4) }}>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16, marginBottom: space(3) }}>Qawaid</Text>
        <Toggle label="No-ball ke baad free hit" value={freeHit} onChange={setFreeHit} />
        <Toggle label="Aakhri batter akela khel sake" value={lastManStands} onChange={setLastManStands} />
        <Label>Wide ka run</Label>
        <Choice
          value={wideRuns}
          onChange={setWideRuns}
          options={[
            { value: 1, label: '1 run' },
            { value: 0, label: 'Koi run nahi (sirf ball dobara)' },
          ]}
        />
      </Card>

      <Card style={{ marginBottom: space(6) }}>
        <Text style={{ color: c.text, fontWeight: '800', fontSize: 16, marginBottom: space(3) }}>Scoreboard ka design</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {DESIGNS.map((d) => {
            const on = d.id === designId;
            return (
              <Pressable
                key={d.id}
                onPress={() => setDesignId(d.id)}
                style={{
                  width: 104,
                  borderRadius: radius.md,
                  overflow: 'hidden',
                  borderWidth: on ? 3 : 1,
                  borderColor: on ? c.primary : c.line,
                }}
              >
                <View style={{ height: 44, backgroundColor: d.palette.bg, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 4 }}>
                  <View style={{ width: 18, height: 8, borderRadius: 4, backgroundColor: d.palette.accent }} />
                  <View style={{ width: 10, height: 8, borderRadius: 4, backgroundColor: d.palette.four }} />
                  <View style={{ width: 10, height: 8, borderRadius: 4, backgroundColor: d.palette.six }} />
                </View>
                <Text style={{ color: c.text, fontSize: 12, fontWeight: on ? '800' : '500', padding: 6, textAlign: 'center', backgroundColor: c.surface }}>
                  {d.name}
                </Text>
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
      </Card>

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

      <Button title="Match shuru karein" onPress={start} />
    </Screen>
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
