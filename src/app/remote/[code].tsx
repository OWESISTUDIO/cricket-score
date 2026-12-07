import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { CameraStudio } from '@/camera/CameraStudio';
import { ScoreHeader } from '@/scoring/ScoreHeader';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { BroadcastControls } from '@/team/BroadcastControls';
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
  const { loadCameraCatalog, ownerHeard } = h;
  const state = useMemo(() => (h.match ? stateOf(h.match) : null), [h.match]);
  const [camera, setCamera] = useState(false);
  const [scoreToo, setScoreToo] = useState(false);
  const [cameraCatalog, setCameraCatalog] = useState<Awaited<ReturnType<typeof h.loadCameraCatalog>>>(null);
  const [cameraStatus, setCameraStatus] = useState<string | null>(null);
  // A browser cannot stream camera video, so the shared web page must expose scorer controls.
  const canScore = h.role === 'score' || scoreToo || Platform.OS === 'web';
  const title = h.match?.setup.title;
  useEffect(() => {
    if (title && code) void rememberJoin(code, title);
  }, [title, code]);

  useEffect(() => {
    if (!canScore || !ownerHeard) return;
    let active = true;
    const refresh = () => {
      void loadCameraCatalog().then((catalog) => {
        if (!active) return;
        setCameraCatalog(catalog);
        setCameraStatus(catalog ? 'Camera phone se connected' : 'Live camera owner ke phone par kholen');
      });
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [canScore, loadCameraCatalog, ownerHeard]);

  if (!h.valid) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Join' }} />
        <Empty emoji="🔑" title="Wrong code" text="A join code has 16 letters, e.g. K7M3PX-ABCDEFGHJK. A 6-letter code is only for watching." />
      </Screen>
    );
  }
  if (!h.match || !state) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Join' }} />
        {h.status === 'waiting' ? (
          <Empty emoji="⏳" title="Waiting for the match" text="The code is right, but no score yet. The owner’s app must be open and online." />
        ) : (
          <Loading title="Connecting…" text="Getting the score from the owner’s phone" />
        )}
      </Screen>
    );
  }

  const remote = { actions: h.actions, cam: h.cam, askCam: h.askCam, reportAds: h.reportAds, reportSpeed: h.reportSpeed, code: code ?? '', cameraId: h.cameraId, announceCamera: h.announceCamera, reportAngle: h.reportAngle };
  if (camera && Platform.OS !== 'web') {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <CameraStudio match={h.match} remote={remote} />
      </>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: h.match.setup.title }} />
      <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
        <Ionicons name={h.role === 'camera' ? 'videocam' : 'create'} size={22} color={c.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800' }}>{Platform.OS === 'web' ? 'Web scorer & broadcast controls' : h.role === 'camera' ? 'You are the camera phone' : 'You are the scorer'}</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>Every ball goes through the owner’s phone.</Text>
        </View>
        <Badge text={h.ownerHeard ? 'Connected' : 'Connecting'} tone={h.ownerHeard ? 'good' : 'plain'} />
      </Card>

      <ScoreHeader match={h.match} state={state} />

      {h.role === 'camera' ? (
        <View style={{ gap: space(3), marginVertical: space(3) }}>
          {Platform.OS === 'web' ? (
            <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
              <Text style={{ color: c.muted }}>Camera live works only in the phone app. You can score here.</Text>
            </Card>
          ) : (
            <Button title="Open camera" icon={<Ionicons name="videocam" size={20} color="#FFFFFF" />} onPress={() => setCamera(true)} />
          )}
          {Platform.OS !== 'web' && !scoreToo ? <Button title="Also score from this phone" tone="secondary" onPress={() => setScoreToo(true)} /> : null}
        </View>
      ) : null}

      {canScore ? (
        <>
          <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, marginBottom: space(3) }}>
              <BroadcastControls
                match={h.match}
                catalog={cameraCatalog}
                send={(control) => {
                  setCameraStatus('Camera phone ko control bhej rahe hain…');
                  void h.controlCamera(control).then((problem) => setCameraStatus(problem ?? 'Camera phone updated'));
                }}
                refreshCatalog={loadCameraCatalog}
                connected={ownerHeard}
                status={cameraStatus}
                cameras={h.cam?.cameras}
                angle={h.cam?.angle}
                onAngle={(angle) => {
                  setCameraStatus('Camera angle badal rahe hain…');
                  void h.controlCamera({ angle }).then((problem) => setCameraStatus(problem ?? 'Camera angle updated'));
                }}
              />
          </Card>
          <ScoringPanel match={h.match} state={state} actions={h.actions} />
        </>
      ) : null}
    </Screen>
  );
}
