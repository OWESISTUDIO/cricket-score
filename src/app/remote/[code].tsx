import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { CameraStudio } from '@/camera/CameraStudio';
import { ScoreHeader } from '@/scoring/ScoreHeader';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { BroadcastControls } from '@/team/BroadcastControls';
import { stateOf } from '@/store/matches';
import { rememberJoin } from '@/team/recent';
import { useHelper } from '@/team/useHelper';
import { Badge, Button, Card, Empty, Loading, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/** The navy brand band + back row the rest of the app opens sub-pages with. */
function RemoteHeader({ title }: { title: string }) {
  const c = useColors();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(5), marginBottom: space(4) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={goBack} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4, flex: 1 }} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </>
  );
}

const flatCard = { shadowOpacity: 0, elevation: 0, borderRadius: radius.lg } as const;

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
        <Stack.Screen options={{ headerShown: false }} />
        <RemoteHeader title="Join match" />
        <Empty emoji="🔑" title="Wrong code" text="A join code has 16 letters, e.g. K7M3PX-ABCDEFGHJK. A 6-letter code is only for watching." />
      </Screen>
    );
  }
  if (!h.match || !state) {
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: false }} />
        <RemoteHeader title="Join match" />
        {h.status === 'waiting' ? (
          <Empty emoji="⏳" title="Waiting for the match" text="The code is right, but no score yet. The owner’s app must be open and online." />
        ) : (
          <Loading title="Connecting…" text="Getting the score from the owner’s phone" />
        )}
      </Screen>
    );
  }

  const remote = { actions: h.actions, cam: h.cam, askCam: h.askCam, reportAds: h.reportAds, reportSpeed: h.reportSpeed, code: code ?? '', cameraId: h.cameraId, announceCamera: h.announceCamera, reportAngle: h.reportAngle, feederOnly: h.role === 'score' };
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
      <Stack.Screen options={{ headerShown: false }} />
      <RemoteHeader title={h.match.setup.title} />
      <Card style={{ backgroundColor: c.surface, borderColor: c.line, ...flatCard, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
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
            <Card style={{ backgroundColor: c.surface, borderColor: c.line, ...flatCard }}>
              <Text style={{ color: c.muted }}>Camera live works only in the phone app. You can score here.</Text>
            </Card>
          ) : (
            <Button title="Open camera" icon={<Ionicons name="videocam" size={20} color="#FFFFFF" />} onPress={() => setCamera(true)} />
          )}
          {Platform.OS !== 'web' && !scoreToo ? <Button title="Also score from this phone" tone="secondary" onPress={() => setScoreToo(true)} /> : null}
        </View>
      ) : null}

      {h.role === 'score' ? (
        <Card style={{ backgroundColor: c.surface, borderColor: c.line, ...flatCard, marginVertical: space(3), gap: space(2) }}>
          {Platform.OS === 'web' ? (
            <Text style={{ color: c.muted }}>Camera 2 (second angle) works only in the phone app.</Text>
          ) : (
            <Button title="Open camera — Camera 2 (second angle)" icon={<Ionicons name="videocam-outline" size={20} color="#FFFFFF" />} onPress={() => setCamera(true)} />
          )}
          <Text style={{ color: c.muted, fontSize: 12, lineHeight: 17 }}>
            Ye phone sirf dusra angle (Camera 2) banega — is phone se live stream nahi hoga, stream owner ke phone se chalega. Agar is phone se hi stream karna hai, to owner ko match ki Second phone sheet mein “Score only” select karna hoga.
          </Text>
        </Card>
      ) : null}

      {canScore ? (
        <>
          <Card style={{ backgroundColor: c.surface, borderColor: c.line, ...flatCard, marginBottom: space(3) }}>
              <BroadcastControls
                match={h.match}
                pollUi={{
                  poll: h.poll,
                  onStart: (question, options) => h.pollStart(question, options),
                  onEnd: () => {
                    void h.pollEnd();
                  },
                }}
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
