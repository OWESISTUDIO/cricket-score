import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from '@/ui/Text';
import { watchTeamByName, watchTeamPage, type TeamPage } from '@/live/teamPage';
import { setFollowTeam, setMyName, useViewerPrefs } from '@/store/role';
import { Card, Screen, Section } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * Viewer mode — My Team (phase 8): the followed team's PUBLISHED page.
 * The viewer finds his team by its code (the organizer shares it) or by its
 * exact name; following is stored on this phone only. The page shows the
 * record, results, fixtures, squad and top players the organizer's app
 * published; the viewer can pick his own name from the squad ("Ye main
 * hoon") and see his numbers from the same published data.
 */
export default function ViewerTeam() {
  const c = useColors();
  const prefs = useViewerPrefs();
  // A fetched page, tagged with what fetched it ('code:<CODE>' for the
  // followed team, 'name:<name>' for a search) — the tag is what decides
  // whether it is still the page this screen means to show, so a stale
  // page from a previous follow is never rendered for the new one.
  const [found, setFound] = useState<{ key: string; page: TeamPage } | null>(null);
  const [connected, setConnected] = useState(false);
  const [codeDraft, setCodeDraft] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [searching, setSearching] = useState<string | null>(null);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // Follow the stored team, if any.
  useEffect(() => {
    if (!prefs.followCode) return;
    const key = `code:${prefs.followCode}`;
    return watchTeamPage(prefs.followCode, (p) => setFound({ key, page: p }), setConnected);
  }, [prefs.followCode]);

  // A one-off name search (not a follow until it lands and he taps Follow).
  useEffect(() => {
    if (!searching) return;
    const key = `name:${searching}`;
    return watchTeamByName(searching, (p) => {
      setFound({ key, page: p });
      setSearching(null);
    }, setConnected);
  }, [searching]);

  const page =
    found && (found.key === `code:${prefs.followCode}` || (found.key.startsWith('name:') && prefs.followCode !== found.page.code))
      ? found.page
      : null;

  const mine = page && prefs.myName ? page.players.find((p) => p.name === prefs.myName) : undefined;
  const followingThis = !!page && prefs.followCode === page.code;

  const stat = (label: string, value: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={{ color: c.text, fontWeight: '900', fontSize: 20 }}>{value}</Text>
      <Text style={{ color: c.muted, fontWeight: '700', fontSize: 10.5, letterSpacing: 0.6 }}>{label}</Text>
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>My Team</Text>
      </View>

      {!page ? (
        <View style={{ gap: space(3) }}>
          <Text style={{ color: c.muted, fontSize: 14.5 }}>
            {prefs.followCode
              ? connected
                ? `Looking for your team's page (code ${prefs.followCode})… it appears when the organizer has published it.`
                : 'Connecting…'
              : 'Follow your team: ask your organizer for the team code, or search the exact team name.'}
          </Text>
          <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: space(3) }}>
            <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>Team code</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={codeDraft}
                onChangeText={(v) => setCodeDraft(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                placeholder="e.g. K7QX2M"
                placeholderTextColor={c.muted}
                autoCapitalize="characters"
                style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 10, color: c.text, fontSize: 16, fontWeight: '700', letterSpacing: 2 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Follow this code"
                onPress={() => codeDraft.length >= 4 && void setFollowTeam(codeDraft)}
                style={{ backgroundColor: '#D62828', borderRadius: radius.lg, paddingHorizontal: 16, justifyContent: 'center' }}
              >
                <Text style={{ color: '#FFF', fontWeight: '800' }}>Follow</Text>
              </Pressable>
            </View>
            <Text style={{ color: c.text, fontWeight: '800', fontSize: 15, marginTop: space(2) }}>Or the team name</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Exact team name"
                placeholderTextColor={c.muted}
                style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 10, color: c.text, fontSize: 15 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search this name"
                onPress={() => nameDraft.trim() && setSearching(nameDraft.trim())}
                style={{ backgroundColor: '#101B3A', borderRadius: radius.lg, paddingHorizontal: 16, justifyContent: 'center' }}
              >
                <Text style={{ color: '#FFF', fontWeight: '800' }}>Search</Text>
              </Pressable>
            </View>
            {searching ? <Text style={{ color: c.muted, fontSize: 13 }}>Searching for “{searching}”…</Text> : null}
          </Card>
          {prefs.followCode ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Stop following" onPress={() => void setFollowTeam('')} style={{ alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ color: c.danger, fontWeight: '700', fontSize: 13.5 }}>Stop following this team</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: space(4) }}>
          <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: space(3) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: page.colour }} />
              <Text style={{ flex: 1, color: c.text, fontWeight: '900', fontSize: 20 }} numberOfLines={1}>
                {page.name}
              </Text>
              <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: '700' }}>{page.code}</Text>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {stat('PLAYED', String(page.record.played))}
              {stat('WON', String(page.record.won))}
              {stat('LOST', String(page.record.lost))}
              {stat('TIED', String(page.record.tied))}
              {page.record.noResult ? stat('NO RESULT', String(page.record.noResult)) : null}
            </View>
            {page.topScorer ? (
              <Text style={{ color: c.muted, fontSize: 13 }}>
                Most runs · <Text style={{ color: c.text, fontWeight: '700' }}>{page.topScorer.name}</Text> — {page.topScorer.runs} runs
              </Text>
            ) : null}
            {page.topBowler ? (
              <Text style={{ color: c.muted, fontSize: 13 }}>
                Most wickets · <Text style={{ color: c.text, fontWeight: '700' }}>{page.topBowler.name}</Text> — {page.topBowler.wickets} wickets
              </Text>
            ) : null}
            {followingThis ? (
              <Text style={{ color: '#1E7A4C', fontWeight: '700', fontSize: 12.5 }}>✓ You follow this team</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Follow this team"
                onPress={() => void setFollowTeam(page.code)}
                style={{ backgroundColor: '#D62828', borderRadius: radius.lg, paddingVertical: 10, alignItems: 'center' }}
              >
                <Text style={{ color: '#FFF', fontWeight: '800' }}>Follow this team</Text>
              </Pressable>
            )}
          </Card>

          {mine ? (
            <Card style={{ backgroundColor: '#101B3A', borderColor: '#101B3A', borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: space(2) }}>
              <Text style={{ color: '#FFC93C', fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>MY STATS · {mine.name.toUpperCase()}</Text>
              <Text style={{ color: '#FFF', fontSize: 14.5 }}>
                {mine.matches} matches · {mine.runs} runs · {mine.wickets} wickets · Highest {mine.highest}
                {mine.bestBowling ? ` · Best bowling ${mine.bestBowling}` : ''}
              </Text>
              {mine.form ? <Text style={{ color: '#C9D2E8', fontSize: 13 }}>Last 5 innings: {mine.form}</Text> : null}
            </Card>
          ) : (
            <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: space(2) }}>
              <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>Ye main hoon — pick your name</Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>Tap your name in the squad below and your stats will stay pinned here.</Text>
            </Card>
          )}

          {page.fixtures.length ? (
            <>
              <Section title="Fixtures" />
              <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: 6 }}>
                {page.fixtures.map((f, i) => (
                  <Text key={i} style={{ color: c.text, fontSize: 13.5 }}>
                    {f}
                  </Text>
                ))}
              </Card>
            </>
          ) : null}

          {page.results.length ? (
            <>
              <Section title="Results" />
              <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: 6 }}>
                {page.results.map((r, i) => (
                  <Text key={i} style={{ color: c.text, fontSize: 13.5 }}>
                    {r}
                  </Text>
                ))}
              </Card>
            </>
          ) : null}

          <Section title="Squad" />
          <Card style={{ backgroundColor: c.surface, borderColor: c.line, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0, padding: space(4), gap: 4 }}>
            {page.squad.length ? (
              page.squad.map((name) => (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}${prefs.myName === name ? ', this is me' : ', this is me'}`}
                  onPress={() => void setMyName(prefs.myName === name ? '' : name)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 }}
                >
                  <Text style={{ flex: 1, color: c.text, fontSize: 14.5, fontWeight: prefs.myName === name ? '800' : '500' }}>{name}</Text>
                  {prefs.myName === name ? (
                    <Text style={{ color: '#1E7A4C', fontWeight: '800', fontSize: 12 }}>✓ YE MAIN HOON</Text>
                  ) : (
                    <Text style={{ color: c.muted, fontSize: 11.5 }}>Ye main hoon</Text>
                  )}
                </Pressable>
              ))
            ) : (
              <Text style={{ color: c.muted, fontSize: 13.5 }}>No squad published yet.</Text>
            )}
          </Card>
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
            Page updated by the organizer · {new Date(page.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}{' '}
            {new Date(page.updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
          </Text>
          {followingThis ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Stop following" onPress={() => void setFollowTeam('')} style={{ alignItems: 'center', paddingVertical: 6 }}>
              <Text style={{ color: c.danger, fontWeight: '700', fontSize: 13.5 }}>Stop following this team</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
