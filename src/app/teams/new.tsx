import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { cleanPlayers, createTeam, getTeam, updateTeam } from '@/team/teams';
import { pickTeamLogo } from '@/team/logoPicker';
import { sanitizeLogoUrl } from '@/team/teamLogo';
import { TEAM_COLOURS } from '@/design/themes';
import { Button, Card, Choice, Field, Label, Screen, TeamDot } from '@/ui/kit';
import { ColorPicker } from '@/ui/ColorPicker';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * Create a team — or edit one (`?id=`). Name is required; logo is optional and comes
 * from the gallery only (there is no link field anywhere); players are one name per
 * line; captain and wicket keeper are optional picks from the team's own players.
 */
export default function TeamForm() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = id ? getTeam(id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [logo, setLogo] = useState(existing?.logoUrl ?? '');
  const [playersText, setPlayersText] = useState(existing?.players.join('\n') ?? '');
  const [colour, setColour] = useState(existing?.colour ?? TEAM_COLOURS[0] ?? '#D62828');
  const [captain, setCaptain] = useState(existing?.captain ?? '');
  const [wicketKeeper, setWicketKeeper] = useState(existing?.wicketKeeper ?? '');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The players as typed, so captain / keeper are always picked from this list.
  const players = useMemo(() => cleanPlayers(playersText.split('\n')), [playersText]);
  const shown = name.trim() || 'Team';
  const logoUrl = sanitizeLogoUrl(logo);

  const pickLogo = async () => {
    const res = await pickTeamLogo();
    if (res.ok) setLogo(res.uri);
    else if (res.reason === 'denied') Alert.alert('Gallery permission', 'Allow gallery access in the phone settings to choose a team logo.');
    else if (res.reason === 'failed') Alert.alert('Could not pick a logo', 'Try again.');
  };

  const save = async () => {
    setError(null);
    if (!name.trim()) {
      setTried(true);
      return;
    }
    const input = {
      name: name.trim(),
      colour,
      logoUrl: logoUrl ?? undefined,
      players,
      captain: captain || undefined,
      wicketKeeper: wicketKeeper || undefined,
    };
    try {
      if (existing) await updateTeam(existing.id, input);
      else await createTeam(input);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the team.');
    }
  };

  const pickRow = (label: string, value: string, onChange: (v: string) => void) => (
    <View>
      <Label>{label} (optional)</Label>
      {players.length ? (
        <Choice
          options={[{ value: '', label: 'None' }, ...players.map((p) => ({ value: p, label: p }))]}
          value={value}
          onChange={onChange}
        />
      ) : (
        <Text style={{ color: c.muted, fontSize: 13 }}>Add players above first.</Text>
      )}
    </View>
  );

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: space(2), marginBottom: space(2) }}>
        <TeamDot name={shown} colour={colour} size={92} logoUrl={logoUrl} />
        <Text style={{ fontWeight: '800', fontSize: 20 }} numberOfLines={1}>
          {shown}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={logoUrl ? 'Change logo from gallery' : 'Choose logo from gallery'} onPress={() => void pickLogo()} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderColor: c.line })}>
          <Ionicons name="image-outline" size={16} color={c.primary} />
          <Text style={{ fontWeight: '600', fontSize: 13 }}>{logoUrl ? 'Change logo from gallery' : 'Choose logo from gallery'}</Text>
        </Pressable>
        {logoUrl ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove logo" onPress={() => setLogo('')} hitSlop={8}>
            <Text style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>Remove logo</Text>
          </Pressable>
        ) : (
          <Text style={{ color: c.muted, fontSize: 12 }}>Optional — gallery only, no link. Shows on the score bar and the live stream.</Text>
        )}
      </View>

      <Card style={{ gap: space(1) }}>
        <Field label="Team name" placeholder="e.g. Royal XI" value={name} onChangeText={setName} error={tried && !name.trim() ? 'A name is needed.' : undefined} />
        <Label>Colour</Label>
        <ColorPicker value={colour} presets={TEAM_COLOURS} onChange={setColour} />
      </Card>

      <View style={{ height: space(4) }} />
      <Card style={{ gap: space(3) }}>
        <Field
          label="Players — one name per line"
          placeholder={'Moosa\nAli\nUsman'}
          multiline
          style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }}
          value={playersText}
          onChangeText={setPlayersText}
        />
        {pickRow('Captain', captain, setCaptain)}
        {pickRow('Wicket keeper', wicketKeeper, setWicketKeeper)}
      </Card>

      {error ? <Text style={{ color: c.danger, fontWeight: '600', marginTop: space(3), textAlign: 'center' }}>{error}</Text> : null}
      <View style={{ height: space(4) }} />
      <Button title={existing ? 'Save team' : 'Create team'} onPress={() => void save()} />
      <View style={{ height: space(3) }} />
      <Button title="Cancel" tone="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
