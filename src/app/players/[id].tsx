import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { playClip, RecordButton } from '@/scoring/RecordButton';
import { nameKey, removeName, setName, useClips } from '@/store/voiceClips';
import { Text, TextInput } from '@/ui/Text';
import { updatePlayers, useMatch } from '@/store/matches';
import { Button, Card, Empty, Screen, Segmented } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/** Fix spellings or add a late arrival without disturbing a single recorded ball. */
export default function Players() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const match = useMatch(id);
  const [team, setTeam] = useState<0 | 1>(0);
  const [rows, setRows] = useState<Array<{ id: string | null; name: string }> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const clips = useClips();
  if (!match) return <Screen><Empty emoji="🔎" title="Match nahi mila" text="Shayad delete ho gaya." /></Screen>;

  const current = rows ?? match.setup.teams[team].players.map((p) => ({ id: p.id as string | null, name: p.name }));
  const switchTeam = (t: 0 | 1) => {
    setTeam(t);
    setRows(null);
    setMessage(null);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Players' }} />
      <Segmented
        value={String(team)}
        onChange={(v) => switchTeam(v === '1' ? 1 : 0)}
        options={[
          { value: '0', label: match.setup.teams[0].name },
          { value: '1', label: match.setup.teams[1].name },
        ]}
      />
      <Card style={{ marginTop: space(4), gap: space(2) }}>
        {current.map((p, i) => (
          <View key={p.id ?? `new-${String(i)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ width: 22, color: c.muted, fontWeight: '700' }}>{i + 1}</Text>
            {p.name.trim() ? (
              clips.names[nameKey(p.name)] ? (
                <Pressable accessibilityLabel="Naam sunein" onPress={() => void playClip(clips.names[nameKey(p.name)] ?? '')} onLongPress={() => removeName(p.name)} hitSlop={6}>
                  <Ionicons name="volume-high" size={22} color={c.primary} />
                </Pressable>
              ) : (
                <RecordButton small label="Naam" onDone={(uri) => setName(p.name, uri)} />
              )
            ) : null}
            <TextInput
              value={p.name}
              onChangeText={(t) => setRows(current.map((x, k) => (k === i ? { ...x, name: t } : x)))}
              placeholder="Naam"
              placeholderTextColor={c.muted}
              style={{ flex: 1, minHeight: 46, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, paddingHorizontal: 12, color: c.text, backgroundColor: c.surface }}
            />
          </View>
        ))}
        <Button title="+ Player" tone="ghost" onPress={() => setRows([...current, { id: null, name: '' }])} />
      </Card>
      {message ? <Text style={{ color: c.danger, fontWeight: '600', marginTop: space(3) }}>{message}</Text> : null}
      <Button
        title="Mehfooz karein"
        style={{ marginTop: space(4) }}
        onPress={async () => {
          const problem = await updatePlayers(match.setup.id, team, current);
          if (problem) return setMessage(problem);
          router.back();
        }}
      />
    </Screen>
  );
}
