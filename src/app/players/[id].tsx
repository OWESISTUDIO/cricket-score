import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { playClip, RecordButton } from '@/scoring/RecordButton';
import { nameKey, removeName, setName, useClips } from '@/store/voiceClips';
import { Text, TextInput } from '@/ui/Text';
import { backfillPlayers, updatePlayers, useMatch } from '@/store/matches';
import { Button, Card, Empty, Screen, Segmented } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the player list, like Home and My Teams. */

/** Fix spellings or add a late arrival without disturbing a single recorded ball. */
export default function Players() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const [team, setTeam] = useState<0 | 1>(0);
  const [rows, setRows] = useState<{ id: string | null; name: string }[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const clips = useClips();
  const matchId = match?.setup.id;
  useEffect(() => {
    if (!matchId) return;
    let live = true;
    void (async () => {
      // A side still showing only the generated "Player 1..N" placeholders (a
      // match made from a tournament fixture before rosters were inherited)
      // takes its saved team's players when this screen opens. The store
      // decides per side and never overwrites a name anyone typed.
      const a = await backfillPlayers(matchId, 0);
      const b = await backfillPlayers(matchId, 1);
      if (live && (a || b)) setNote('Players filled in from My Teams.');
    })();
    return () => {
      live = false;
    };
  }, [matchId]);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!match) return <Screen nav="matches"><Stack.Screen options={{ headerShown: false }} /><Empty emoji="🔎" title="Match not found" text="It may have been deleted." /></Screen>;

  const current = rows ?? match.setup.teams[team].players.map((p) => ({ id: p.id as string | null, name: p.name }));
  const switchTeam = (t: 0 | 1) => {
    setTeam(t);
    setRows(null);
    setMessage(null);
  };

  return (
    <Screen nav="matches">
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Players</Text>
      </View>
      {/* Crisp stadium behind the player list, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <View style={{ gap: space(4) }}>
      <Segmented
        value={String(team)}
        onChange={(v) => switchTeam(v === '1' ? 1 : 0)}
        options={[
          { value: '0', label: match.setup.teams[0].name },
          { value: '1', label: match.setup.teams[1].name },
        ]}
      />
      {note ? <Text style={{ color: c.muted, fontWeight: '600' }}>{note}</Text> : null}
      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(2) }}>
        {current.map((p, i) => (
          <View key={p.id ?? `new-${String(i)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ width: 22, color: c.muted, fontWeight: '700' }}>{i + 1}</Text>
            {p.name.trim() ? (
              clips.names[nameKey(p.name)] ? (
                <Pressable accessibilityLabel="Play name" onPress={() => void playClip(clips.names[nameKey(p.name)] ?? '')} onLongPress={() => removeName(p.name)} hitSlop={6}>
                  <Ionicons name="volume-high" size={22} color={c.primary} />
                </Pressable>
              ) : (
                <RecordButton small label="Name" onDone={(uri) => setName(p.name, uri)} />
              )
            ) : null}
            <TextInput
              value={p.name}
              onChangeText={(t) => setRows(current.map((x, k) => (k === i ? { ...x, name: t } : x)))}
              placeholder="Name"
              placeholderTextColor={c.muted}
              style={{ flex: 1, minWidth: 0, minHeight: 46, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, paddingHorizontal: 12, color: c.text, backgroundColor: c.surface }}
            />
          </View>
        ))}
        <Button title="+ Player" tone="ghost" onPress={() => setRows([...current, { id: null, name: '' }])} />
      </Card>
      {message ? <Text style={{ color: c.danger, fontWeight: '600' }}>{message}</Text> : null}
      <Button
        title="Save"
        onPress={async () => {
          const problem = await updatePlayers(match.setup.id, team, current);
          if (problem) return setMessage(problem);
          router.back();
        }}
      />
        </View>
      </View>
    </Screen>
  );
}
