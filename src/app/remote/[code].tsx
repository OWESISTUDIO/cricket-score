import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { CameraStudio } from '@/camera/CameraStudio';
import { ScoreHeader } from '@/scoring/ScoreHeader';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { stateOf } from '@/store/matches';
import { rememberJoin } from '@/team/recent';
import { useHelper } from '@/team/useHelper';
import { Badge, Button, Card, Empty, Loading, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

/**
 * A phone joined to someone else's match with the secret code. Scoring sends each ball to the
 * owner's phone; a camera phone streams to the owner's accounts with the score on it.
 */
export default function RemoteMatch() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code: string }>();
  const h = useHelper(code);
  const state = useMemo(() => (h.match ? stateOf(h.match) : null), [h.match]);
  const [camera, setCamera] = useState(false);
  const [scoreToo, setScoreToo] = useState(false);
  const title = h.match?.setup.title;
  useEffect(() => {
    if (title && code) void rememberJoin(code, title);
  }, [title, code]);

  if (!h.valid) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Judein' }} />
        <Empty emoji="🔑" title="Code sahi nahi" text="Judne ka code 16 harf ka hota hai, maslan K7M3PX-ABCDEFGHJK. Sirf 6 harf wala code dekhne ke liye hai." />
      </Screen>
    );
  }
  if (!h.match || !state) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Judein' }} />
        {h.status === 'waiting' ? (
          <Empty emoji="⏳" title="Match ka intezar" text="Code sahi hai, lekin match banane wale ka score abhi nahi aaya. Us ka app aur net on hona chahiye." />
        ) : (
          <Loading title="Jor raha hai…" text="Match banane wale ke phone se score aa raha hai" />
        )}
      </Screen>
    );
  }

  const remote = { actions: h.actions, cam: h.cam, askCam: h.askCam, code: code ?? '' };
  if (camera && Platform.OS !== 'web') {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <CameraStudio match={h.match} remote={remote} />
      </>
    );
  }

  const canScore = h.role === 'score' || scoreToo;
  return (
    <Screen>
      <Stack.Screen options={{ title: h.match.setup.title }} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
        <Ionicons name={h.role === 'camera' ? 'videocam' : 'create'} size={22} color={c.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800' }}>{h.role === 'camera' ? 'Aap camera phone hain' : 'Aap scorer hain'}</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>Har ball match banane wale ke phone se guzarti hai.</Text>
        </View>
        <Badge text={h.ownerHeard ? 'Juda hua' : 'Jor raha hai'} tone={h.ownerHeard ? 'good' : 'plain'} />
      </Card>

      <ScoreHeader match={h.match} state={state} />

      {h.role === 'camera' ? (
        <View style={{ gap: space(3), marginVertical: space(3) }}>
          {Platform.OS === 'web' ? (
            <Card>
              <Text style={{ color: c.muted }}>Camera se live sirf phone ki app mein hota hai. Yahan scoring kar sakte hain.</Text>
            </Card>
          ) : (
            <Button title="Camera kholein" icon={<Ionicons name="videocam" size={20} color="#FFFFFF" />} onPress={() => setCamera(true)} />
          )}
          {!scoreToo ? <Button title="Is phone se scoring bhi karein" tone="secondary" onPress={() => setScoreToo(true)} /> : null}
        </View>
      ) : null}

      {canScore ? <ScoringPanel match={h.match} state={state} actions={h.actions} /> : null}
    </Screen>
  );
}
