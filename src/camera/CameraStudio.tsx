import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Linking, Modal, PanResponder, PermissionsAndroid, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { noteProblem } from '@/accounts/errors';
import { loadPlan, savePlan, type FbPrivacy, type LivePlan } from '@/accounts/plan';
import { prepareLive } from '@/accounts/prepare';
import type { LiveSession } from '@/accounts/youtubeApi';
import { deliveries, momentFor, scoreModel } from '@/design/scoreModel';
import { liveUrl } from '@/live/links';
import { ScoringPanel, type ScoreActions } from '@/scoring/ScoringPanel';
import { setVoicePrefs, useVoiceCommentary, useVoicePrefs } from '@/scoring/Voice';
import { noteRecording, stateOf, type StoredMatch } from '@/store/matches';
import { loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { joinCode, type CamOrder } from '@/team/protocol';
import { Text } from '@/ui/Text';
import { LiveStudioView, type LiveStatusEvent } from '../../modules/live-studio';
import { failureText } from './failureText';
import { LiveSetup } from './LiveSetup';
import { OverlayCapture, type Graphic } from './OverlayCapture';

type Dest = 'youtube' | 'facebook';
type DestState = LiveStatusEvent['state'] | 'off';
type Way = 'landscape' | 'portrait';

const RED = '#D10F25';
const GREEN = '#1E7A4C';

/**
 * A camera phone joined to someone else's match: the score comes from the owner's phone, balls go
 * back to it, and the stream address comes locked from the owner (it has the accounts).
 */
export interface RemoteCamera {
  actions: ScoreActions;
  cam: CamOrder | null;
  askCam: (ask: 'request' | 'stop') => Promise<string | null>;
  /** The join code this phone used (shown in its settings to pass on). */
  code: string;
}

/**
 * Live + scoring on one phone, no laptop: camera, burned-in scoreboard and two RTMP connections
 * (YouTube and Facebook) all run natively. The video's way round is chosen before going live and
 * the screen locks to it, so the picture fills the screen and the scoreboard fits the video.
 * Everything here except the scoreboard is app UI and never appears in the stream.
 */
export function CameraStudio({ match, remote }: { match: StoredMatch; remote?: RemoteCamera }) {
  const insets = useSafeAreaInsets();
  const state = useMemo(() => stateOf(match), [match]);
  const model = useMemo(() => scoreModel(state, match.designId, match.teamColours), [state, match.designId, match.teamColours]);
  const voice = useVoicePrefs();
  useVoiceCommentary(match.setup, match.events);
  const [granted, setGranted] = useState(Platform.OS !== 'android');
  const [keys, setKeys] = useState<StreamKeys | null>(null);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [title, setTitle] = useState(`${match.setup.teams[0].name} vs ${match.setup.teams[1].name}`);
  const [settings, setSettings] = useState(false);
  const [whereOpen, setWhereOpen] = useState(false);
  // TV graphics on the live video: only when chosen, until removed (or for a few seconds).
  const [graphic, setGraphic] = useState<Graphic | null>(null);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [hideBar, setHideBar] = useState(false);
  // Camera zoom: the native view reports it; the buttons ask for a level.
  const [zoom, setZoom] = useState({ zoom: 1, max: 1 });
  const [zoomTo, setZoomTo] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordOnly, setRecordOnly] = useState(false);
  // Instant replay: the last seconds again, slow, over the picture (screen, live and recording).
  const [replayAsk, setReplayAsk] = useState('');
  const [replayState, setReplayState] = useState<'preparing' | 'playing' | null>(null);
  const [suggest, setSuggest] = useState(false);
  // The last 4 / 6 / wicket: when it was scored and how it looks, for the replay wipe.
  const lastMoment = useRef<{ at: number; label: string; colour: string; accent: string; sub: string } | null>(null);
  const askReplay = () => {
    setSuggest(false);
    const m = lastMoment.current && Date.now() - lastMoment.current.at < 60_000 ? lastMoment.current : null;
    // Ends just before the ball was scored, so the replay shows the shot, not the SIX graphic.
    setReplayAsk(JSON.stringify({ id: Date.now(), seconds: 10, slow: true, endAt: m?.at ?? Date.now(), label: m?.label ?? 'REPLAY', colour: m?.colour ?? '', accent: m?.accent ?? '', sub: m?.sub ?? '' }));
  };
  // Two-finger pinch on the picture: any level between 1x and the camera's most (1.3x, 2.7x…).
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  const pinch = useRef<{ d0: number; z0: number } | null>(null);
  const lastSent = useRef(0);
  const pinchResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (e) => e.nativeEvent.touches.length >= 2,
        onMoveShouldSetPanResponder: (e) => e.nativeEvent.touches.length >= 2,
        onPanResponderMove: (e) => {
          const [a, b] = e.nativeEvent.touches;
          if (!a || !b) return;
          const d = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
          if (!pinch.current) {
            pinch.current = { d0: d, z0: zoomNow.current.zoom };
            return;
          }
          const z = Math.min(Math.max(1, (pinch.current.z0 * d) / Math.max(1, pinch.current.d0)), Math.max(1, zoomNow.current.max));
          const now = Date.now();
          if (now - lastSent.current < 40) return;
          lastSent.current = now;
          setZoomTo(`${z.toFixed(2)}|${String(now)}`);
        },
        onPanResponderRelease: () => {
          pinch.current = null;
        },
        onPanResponderTerminate: () => {
          pinch.current = null;
        },
      }),
    [],
  );
  const graphicTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showGraphic = (g: Graphic | null, seconds?: number) => {
    if (graphicTimer.current) clearTimeout(graphicTimer.current);
    graphicTimer.current = null;
    setGraphic(g);
    if (g && seconds) graphicTimer.current = setTimeout(() => setGraphic(null), seconds * 1000);
  };
  // The addresses the stream is sent to, fixed when "Live" is pressed (accounts make new ones).
  const [liveUrls, setLiveUrls] = useState<[string, string]>(['', '']);
  const [watch, setWatch] = useState<[string, string]>(['', '']);
  const [preparing, setPreparing] = useState(false);
  const sessions = useRef<LiveSession[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [scoring, setScoring] = useState(false);
  const [dest, setDest] = useState<Record<Dest, DestState>>({ youtube: 'off', facebook: 'off' });
  const [message, setMessage] = useState<string | null>(null);
  // The app-drawn scoreboard picture for the stream (null → native painter draws the bar).
  const [overlayImage, setOverlayImage] = useState<string | null>(null);
  const onImage = useCallback((uri: string | null) => setOverlayImage(uri), []);
  const { width: winW, height: winH } = useWindowDimensions();
  const upright = winH > winW;
  const finished = !!state.result;

  const way: Way = plan?.way ?? 'landscape';
  const mic = plan?.mic ?? true;
  const quality = plan?.quality ?? 1080;

  const changePlan = (patch: Partial<LivePlan>) => {
    if (!plan) return;
    const next = { ...plan, ...patch };
    setPlan(next);
    void savePlan(next);
  };

  // The screen follows the chosen way round; the stream is prepared again once it has turned.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void ScreenOrientation.lockAsync(way === 'portrait' ? ScreenOrientation.OrientationLock.PORTRAIT_UP : ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => undefined);
  }, [way]);
  useEffect(
    () => () => {
      void ScreenOrientation.unlockAsync().catch(() => undefined);
    },
    [],
  );

  // A celebration id that changes only when a new 4 / 6 / wicket is added (never on undo).
  const count = deliveries(state);
  const seen = useRef(count);
  const [celebration, setCelebration] = useState('');
  useEffect(() => {
    const forward = count > seen.current;
    seen.current = count;
    const c = forward ? momentFor(state, model.palette) : null;
    if (c) setCelebration(JSON.stringify({ id: `${String(count)}-${String(Date.now())}`, ...c }));
    // A 4, 6 or wicket: offer a replay for a few seconds (only when something is recording).
    if (c) {
      lastMoment.current = { at: Date.now(), label: c.label, colour: c.colour, accent: c.accent, sub: c.sub };
      setSuggest(true);
      const t = setTimeout(() => setSuggest(false), 12_000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [count, state, model.palette]);

  const camOrder = remote?.cam ?? null;
  useEffect(() => {
    if (!camOrder) return;
    if (camOrder.note) setMessage(camOrder.note);
    if (camOrder.watch) setWatch(camOrder.watch);
    if (camOrder.live && (camOrder.urls[0] || camOrder.urls[1])) {
      setPreparing(false);
      setLiveUrls(camOrder.urls);
      setStreaming(true);
    } else if (!camOrder.live) {
      setPreparing(false);
      setStreaming(false);
    }
  }, [camOrder]);

  useEffect(() => {
    void loadStreamKeys().then(async (k) => {
      setKeys(k);
      setPlan(await loadPlan({ youtube: !!k.youtube.trim(), facebook: !!k.facebook.trim() }));
    });
    if (Platform.OS === 'android') {
      void PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.CAMERA, PermissionsAndroid.PERMISSIONS.RECORD_AUDIO]).then((r) =>
        setGranted(Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED)),
      );
      // Separate, so saying no to notifications never blocks the camera. Without it the stream
      // still runs; only the "Live chal raha hai" notice is hidden.
      if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
        void PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => undefined);
      }
    }
  }, []);

  async function goLive() {
    if (preparing || finished) return;
    setMessage(null);
    if (remote) {
      // The owner's phone makes the live with its accounts and sends the address (locked).
      if (remote.cam?.live && (remote.cam.urls[0] || remote.cam.urls[1])) {
        setLiveUrls(remote.cam.urls);
        setStreaming(true);
        return;
      }
      setPreparing(true);
      const problem = await remote.askCam('request');
      if (problem) {
        setPreparing(false);
        setMessage(problem);
      }
      // Otherwise the order arrives (effect above) and starts the stream.
      return;
    }
    if (!plan || !keys) return;
    // A live made earlier and not ended with "Live band" (e.g. it dropped while the app was in the
    // background): carry on with the same one instead of making a new live.
    if (sessions.current.length && (liveUrls[0] || liveUrls[1])) {
      setStreaming(true);
      return;
    }
    if (plan.youtube === 'off' && plan.facebook === 'off') {
      setWhereOpen(true);
      return;
    }
    setPreparing(true);
    const p = await prepareLive(plan, keys, title);
    sessions.current = p.sessions;
    setPreparing(false);
    if (p.problems.length) setMessage(p.problems.join('\n'));
    if (!p.urls[0] && !p.urls[1]) {
      if (!p.problems.length) setWhereOpen(true);
      return;
    }
    setWatch(p.watch);
    setLiveUrls(p.urls);
    setStreaming(true);
  }

  function stop() {
    setStreaming(false);
    if (remote) void remote.askCam('stop');
    const ending = sessions.current;
    sessions.current = [];
    for (const s of ending) void s.end();
  }

  if (!granted) {
    return (
      <Center>
        <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center' }}>Camera and microphone access needed</Text>
        <Text style={{ color: '#AAA', textAlign: 'center', marginTop: 8 }}>Phone Settings → Apps → Cricket with Moosa → Permissions.</Text>
      </Center>
    );
  }

  const anyLive = dest.youtube === 'live' || dest.facebook === 'live';
  const on = (d: Dest) => (remote ? !!(camOrder?.urls[d === 'youtube' ? 0 : 1]) : !!plan && plan[d] !== 'off');
  const dot = (d: Dest) => {
    const s = dest[d];
    return s === 'live' ? '#2EE07A' : s === 'connecting' || s === 'retrying' ? '#FFC93C' : s === 'failed' ? '#FF5A5A' : 'rgba(255,255,255,0.45)';
  };
  const panelSide = !upright;
  const W = winW;
  const H = winH;
  const aspect = upright ? 9 / 16 : 16 / 9;
  const video = W / H > aspect ? { w: H * aspect, h: H, x: (W - H * aspect) / 2, y: 0 } : { w: W, h: W / aspect, x: 0, y: (H - W / aspect) / 2 };

  const Status = ({ vertical }: { vertical?: boolean }) => (
    <View style={{ alignItems: 'center', gap: 6, flexDirection: vertical ? 'column' : 'row', backgroundColor: streaming && anyLive ? RED : 'rgba(255,255,255,0.12)', paddingHorizontal: vertical ? 8 : 12, paddingVertical: vertical ? 8 : 0, height: vertical ? undefined : 36, borderRadius: 18 }}>
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>{streaming ? (anyLive ? '● LIVE' : '…') : finished ? 'Over' : 'Ready'}</Text>
      {recording ? <Text style={{ color: '#FF5A5A', fontWeight: '900', fontSize: 11 }}>● REC</Text> : null}
      {on('youtube') ? <Ionicons name="logo-youtube" size={15} color={dot('youtube')} /> : null}
      {on('facebook') ? <Ionicons name="logo-facebook" size={15} color={dot('facebook')} /> : null}
    </View>
  );

  const LiveButton = () =>
    finished ? (
      <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: '800', textAlign: 'center' }}>MATCH{'\n'}KHATAM</Text>
      </View>
    ) : (
      <Pressable
        accessibilityLabel={streaming ? 'Stop live' : 'Go live'}
        onPress={() => (streaming ? stop() : void goLive())}
        style={({ pressed }) => ({ width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
      >
        <View style={{ width: streaming ? 26 : 52, height: streaming ? 26 : 52, borderRadius: streaming ? 6 : 26, backgroundColor: streaming ? RED : preparing ? '#FFC93C' : GREEN, alignItems: 'center', justifyContent: 'center' }}>
          {streaming ? null : <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 11 }}>{preparing ? '…' : 'LIVE'}</Text>}
        </View>
      </Pressable>
    );

  const RecordButton = () =>
    remote ? null : (
      <Pressable
        accessibilityLabel={recordOnly ? 'Stop recording' : 'Record'}
        onPress={() => setRecordOnly((v) => !v)}
        style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, borderWidth: 2.5, borderColor: recording ? '#FF5A5A' : 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ width: recordOnly ? 16 : 22, height: recordOnly ? 16 : 22, borderRadius: recordOnly ? 4 : 11, backgroundColor: '#FF5A5A' }} />
      </Pressable>
    );

  const ReplayButton = () =>
    recording ? (
      <Pressable
        accessibilityLabel="Show replay"
        disabled={!!replayState}
        onPress={askReplay}
        style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: replayState ? RED : 'rgba(255,255,255,0.14)', opacity: pressed ? 0.7 : 1 })}
      >
        <Ionicons name="play-back" size={20} color="#FFF" />
      </Pressable>
    ) : null;

  const ZoomChip = () =>
    zoom.max > 1.05 ? (
      <Pressable
        accessibilityLabel="Zoom badlein"
        onPress={() => {
          const steps = [1, 2, 3, 5].filter((z) => z <= zoom.max + 0.01);
          const next = steps.find((z) => z > zoom.zoom + 0.05) ?? 1;
          setZoomTo(`${String(next)}|${String(Date.now())}`);
        }}
        style={{ minWidth: 48, height: 36, paddingHorizontal: 8, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: zoom.zoom > 1.05 ? '#FFC93C' : 'rgba(255,255,255,0.12)' }}
      >
        <Text style={{ color: zoom.zoom > 1.05 ? '#111' : '#FFF', fontWeight: '800', fontSize: 13 }}>{zoom.zoom.toFixed(1)}x</Text>
      </Pressable>
    ) : null;
  const teamCode = match.team ? joinCode(match.liveCode, match.team.secret) : '';

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <LiveStudioView
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        urls={liveUrls}
        streaming={streaming}
        facing={facing}
        overlay={JSON.stringify(model)}
        overlayImage={overlayImage ?? ''}
        quality={quality}
        orientation={upright ? 'portrait' : 'landscape'}
        mic={mic}
        celebration={celebration}
        zoomTo={zoomTo}
        record={!remote && (plan?.record ?? true)}
        recordOnly={recordOnly}
        replayAsk={replayAsk}
        onReplay={(e) => {
          const r = e.nativeEvent;
          if (r.state === 'failed') {
            setReplayState(null);
            setMessage(`Replay did not play. ${r.message ?? ''}`.trim());
          } else setReplayState(r.state === 'ended' ? null : r.state);
        }}
        onRecord={(e) => {
          const r = e.nativeEvent;
          setRecording(r.state === 'started');
          if (r.state === 'failed') noteProblem(`recording: ${r.message ?? ''}`);
          else void noteRecording(match.setup.id, r.path, r.at, r.state);
        }}
        onZoom={(e) => setZoom(e.nativeEvent)}
        onStatus={(e) => {
          const s = e.nativeEvent;
          if (s.state !== 'preview') setDest((d) => ({ ...d, [s.destination]: s.state }));
          if (s.state === 'failed' && s.message) {
            noteProblem(`${s.destination} stream: ${s.message}`);
            setMessage(`${s.destination === 'youtube' ? 'YouTube' : 'Facebook'}: ${failureText(s.message)}`);
          }
          if (s.state === 'live') setMessage(null);
        }}
      />

      <OverlayCapture state={state} designId={match.designId} teamColours={match.teamColours} upright={upright} onImage={onImage} quality={quality} size={plan?.barSize ?? 'small'} graphic={graphic} hideBar={hideBar} {...(replayState === 'playing' ? { badge: 'REPLAY' } : {})} />

      {/* The picture's own area (the stream keeps its shape); controls live in the bands around it. */}
      <View {...pinchResponder.panHandlers} style={{ position: 'absolute', left: video.x, top: video.y, width: video.w, height: video.h }} />

      {upright ? (
        <>
          <View style={{ position: 'absolute', top: insets.top + 6, left: insets.left + 10, right: insets.right + 10, height: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Round icon="chevron-back" label="Back" onPress={() => router.back()} />
            <Status />
            <View style={{ flex: 1 }} />
            <ZoomChip />
            <Round icon="camera-reverse" label="Camera badlein" onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} />
            <Round icon={mic ? 'mic' : 'mic-off'} label={mic ? 'Mute microphone' : 'Unmute microphone'} tone={mic ? undefined : RED} onPress={() => changePlan({ mic: !mic })} />
            <Round icon="settings-sharp" label="Settings" onPress={() => setSettings(true)} />
          </View>
          {!scoring ? (
            <View style={{ position: 'absolute', bottom: insets.bottom + 12, left: insets.left + 16, right: insets.right + 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Round icon="easel" label="Graphics" tone={graphic ? RED : undefined} onPress={() => setGraphicsOpen(true)} />
              <RecordButton />
              <LiveButton />
              <ReplayButton />
              <Round icon="create" label="Scoring" onPress={() => setScoring(true)} />
            </View>
          ) : null}
        </>
      ) : (
        <>
          <View style={{ position: 'absolute', left: insets.left + 8, top: insets.top + 10, bottom: insets.bottom + 10, width: Math.max(58, video.x - insets.left - 12), alignItems: 'center', justifyContent: 'space-between' }}>
            <Round icon="chevron-back" label="Back" onPress={() => router.back()} />
            <Status vertical />
            <Round icon={mic ? 'mic' : 'mic-off'} label={mic ? 'Mute microphone' : 'Unmute microphone'} tone={mic ? undefined : RED} onPress={() => changePlan({ mic: !mic })} />
            <Round icon="camera-reverse" label="Camera badlein" onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} />
            <ZoomChip />
          </View>
          {!scoring ? (
            <View style={{ position: 'absolute', right: insets.right + 8, top: insets.top + 10, bottom: insets.bottom + 10, width: Math.max(64, W - video.x - video.w - insets.right - 12), alignItems: 'center', justifyContent: 'space-between' }}>
              <Round icon="settings-sharp" label="Settings" onPress={() => setSettings(true)} />
              <Round icon="easel" label="Graphics" tone={graphic ? RED : undefined} onPress={() => setGraphicsOpen(true)} />
              <RecordButton />
              <LiveButton />
              <ReplayButton />
              <Round icon="create" label="Scoring" onPress={() => setScoring(true)} />
            </View>
          ) : null}
        </>
      )}

      {replayState ? (
        <View style={{ position: 'absolute', top: video.y + 12, left: video.x + video.w / 2 - 90, width: 180, alignItems: 'center', backgroundColor: RED, paddingVertical: 8, borderRadius: 999 }}>
          <Text style={{ color: '#FFF', fontWeight: '900', letterSpacing: 2 }}>{replayState === 'playing' ? '▶ REPLAY' : 'Preparing replay…'}</Text>
        </View>
      ) : suggest && recording ? (
        <Pressable onPress={askReplay} style={({ pressed }) => ({ position: 'absolute', top: video.y + 12, left: video.x + video.w / 2 - 110, width: 220, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.75)', borderWidth: 1.5, borderColor: '#FFC93C', paddingVertical: 10, borderRadius: 999, opacity: pressed ? 0.8 : 1 })}>
          <Ionicons name="play-circle" size={20} color="#FFC93C" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Show replay?</Text>
          <Pressable hitSlop={10} onPress={() => setSuggest(false)}>
            <Ionicons name="close" size={18} color="rgba(255,255,255,0.7)" />
          </Pressable>
        </Pressable>
      ) : null}

      {message ? (
        <Pressable onPress={() => setMessage(null)} style={{ position: 'absolute', top: video.y + 10, left: video.x + 10, width: Math.min(video.w - 20, 520), backgroundColor: 'rgba(194,45,45,0.94)', padding: 12, borderRadius: 14 }}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{message}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 4 }}>Tap to close</Text>
        </Pressable>
      ) : null}

      {scoring ? (
        <View
          style={[
            { position: 'absolute', backgroundColor: 'rgba(14,16,20,0.97)' },
            panelSide
              ? { top: 0, bottom: 0, right: 0, width: '46%', borderTopLeftRadius: 20, borderBottomLeftRadius: 20, paddingTop: insets.top, paddingRight: insets.right }
              : { left: 0, right: 0, bottom: 0, height: '60%', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: insets.bottom },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10 }}>
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 17, flex: 1 }}>Scoring</Text>
            {streaming ? <Text style={{ color: '#2EE07A', fontWeight: '800', marginRight: 10 }}>● LIVE</Text> : null}
            <Round icon={panelSide ? 'chevron-forward' : 'chevron-down'} label="Hide scoring" onPress={() => setScoring(false)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
            <ScoringPanel match={match} state={state} compact {...(remote ? { actions: remote.actions } : {})} />
          </ScrollView>
        </View>
      ) : null}

      {graphic ? (
        <Pressable onPress={() => showGraphic(null)} style={{ position: 'absolute', top: insets.top + 58, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: RED, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
          <Ionicons name="easel" size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Live par: {GRAPHICS.find((g) => g.id === graphic)?.label}  ✕ Hatayein</Text>
        </Pressable>
      ) : null}

      <Modal visible={graphicsOpen} transparent animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setGraphicsOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <Pressable accessibilityLabel="Close" onPress={() => setGraphicsOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '90%', width: '100%', maxWidth: 640, alignSelf: 'center' }}>
            <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 24, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', fontSize: 20, flex: 1 }}>Graphics</Text>
                <Pressable onPress={() => setGraphicsOpen(false)} hitSlop={10} accessibilityLabel="Close">
                  <Ionicons name="close" size={26} color="#6B6B73" />
                </Pressable>
              </View>
              <Text style={{ color: '#6B6B73', fontSize: 13 }}>Shows on the live video in place of the score bar.</Text>
              {GRAPHICS.map((g) => (
                <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: graphic === g.id ? '#FDECEE' : '#F4F2EC' }}>
                  <Ionicons name={g.icon} size={22} color={RED} />
                  <Text style={{ flex: 1, fontWeight: '700' }}>{g.label}</Text>
                  <Pressable onPress={() => { showGraphic(g.id, 10); setGraphicsOpen(false); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: '#E6E4DF', backgroundColor: '#FFF' }}>
                    <Text style={{ fontWeight: '700' }}>10 sec</Text>
                  </Pressable>
                  <Pressable onPress={() => { showGraphic(g.id); setGraphicsOpen(false); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: RED }}>
                    <Text style={{ color: '#FFF', fontWeight: '800' }}>Show</Text>
                  </Pressable>
                </View>
              ))}
              {graphic ? <Action icon="close-circle" label="Hide graphic" onPress={() => { showGraphic(null); setGraphicsOpen(false); }} /> : null}
              {remote ? null : (
                <Group title="Record match" note="For replays and highlights. About 2 GB an hour at 1080p.">
                  <Chips
                    value={(plan?.record ?? true) ? 'on' : 'off'}
                    disabled={streaming}
                    options={[
                      ['on', 'On', 'recording'],
                      ['off', 'Off', 'close-circle-outline'],
                    ]}
                    onChange={(v) => changePlan({ record: v === 'on' })}
                  />
                </Group>
              )}

              <Group title="Score bar">
                <Chips
                  value={hideBar ? 'off' : 'on'}
                  options={[
                    ['on', 'Show', 'eye'],
                    ['off', 'Hide', 'eye-off'],
                  ]}
                  onChange={(v) => setHideBar(v === 'off')}
                />
              </Group>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={settings} transparent animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setSettings(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <Pressable accessibilityLabel="Close" onPress={() => setSettings(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '90%', width: '100%', maxWidth: 640, alignSelf: 'center' }}>
            <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 24, gap: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', fontSize: 20, flex: 1 }}>Live settings</Text>
                <Pressable onPress={() => setSettings(false)} hitSlop={10} accessibilityLabel="Close">
                  <Ionicons name="close" size={26} color="#6B6B73" />
                </Pressable>
              </View>

              <Group title="Orientation" note={streaming ? 'Cannot change while live.' : 'The screen locks this way. Hold the phone the same way.'}>
                <Chips
                  value={way}
                  disabled={streaming}
                  options={[
                    ['landscape', 'Landscape', 'phone-landscape-outline'],
                    ['portrait', 'Portrait', 'phone-portrait-outline'],
                  ]}
                  onChange={(v) => changePlan({ way: v })}
                />
              </Group>

              <Group title="Sound">
                <Chips
                  value={mic ? 'on' : 'off'}
                  options={[
                    ['on', 'Mic on', 'mic'],
                    ['off', 'Mic off', 'mic-off'],
                  ]}
                  onChange={(v) => changePlan({ mic: v === 'on' })}
                />
                <Chips
                  value={voice.on ? 'on' : 'off'}
                  options={[
                    ['on', 'Commentary on', 'megaphone'],
                    ['off', 'Commentary off', 'volume-mute'],
                  ]}
                  onChange={(v) => setVoicePrefs({ on: v === 'on' })}
                />
                {voice.on ? (
                  <Chips
                    value={voice.lang}
                    options={[
                      ['ur', 'Urdu', 'chatbubble'],
                      ['en', 'English', 'chatbubble-outline'],
                    ]}
                    onChange={(v) => setVoicePrefs({ lang: v })}
                  />
                ) : null}
                <Text style={{ color: '#6B6B73', fontSize: 12 }}>Commentary plays on the phone speaker; with the mic on, the live hears it too.</Text>
              </Group>

              <Group title="Score bar">
                <Chips
                  value={plan?.barSize ?? 'small'}
                  options={[
                    ['small', 'Small', 'remove'],
                    ['medium', 'Medium', 'add'],
                  ]}
                  onChange={(v) => changePlan({ barSize: v })}
                />
                <Chips
                  value={String(quality)}
                  disabled={streaming}
                  options={[
                    ['1080', '1080p', 'sparkles'],
                    ['720', '720p (slow net)', 'cellular'],
                  ]}
                  onChange={(v) => changePlan({ quality: v === '720' ? 720 : 1080 })}
                />
              </Group>

              {remote ? (
                <Group title="Going live to" note="The owner’s account. They can change it on their phone." />
              ) : (
                <Group title="Go live to">
                  <Text>{plan ? `YouTube: ${routeText(plan.youtube)} · Facebook: ${routeText(plan.facebook)}` : '…'}</Text>
                  {plan?.facebook === 'account' ? (
                    <Chips<FbPrivacy>
                      value={plan.fbPrivacy ?? 'EVERYONE'}
                      disabled={streaming}
                      options={[
                        ['EVERYONE', 'Public', 'globe-outline'],
                        ['ALL_FRIENDS', 'Friends', 'people-outline'],
                        ['SELF', 'Only me', 'lock-closed-outline'],
                      ]}
                      onChange={(v) => changePlan({ fbPrivacy: v })}
                    />
                  ) : null}
                  <Action icon="options" label={streaming ? 'Cannot change while live' : 'Change: account, stream key, YouTube privacy'} disabled={streaming} onPress={() => setWhereOpen(true)} />
                  <Action icon="help-circle-outline" label="Facebook live is private? Set app visibility to Public" onPress={() => void Linking.openURL('https://www.facebook.com/settings/?tab=business_tools')} />
                </Group>
              )}

              {remote ? null : (
                <Group title="Match">
                  <Action icon="create" label="Edit match: overs, players, any ball" onPress={() => { setSettings(false); router.push(`/edit/${match.setup.id}` as never); }} />
                </Group>
              )}

              <Group title="Share" note="Only you see these, not the live video.">
                {watch[0] ? <Action icon="logo-youtube" label="YouTube live link" onPress={() => void Share.share({ message: watch[0] })} /> : null}
                {watch[1] ? <Action icon="logo-facebook" label="Facebook live link" onPress={() => void Share.share({ message: watch[1] })} /> : null}
                {!watch[0] && !watch[1] ? <Text style={{ color: '#6B6B73', fontSize: 13 }}>YouTube and Facebook links appear here once you are live (account live).</Text> : null}
                <Action icon="stats-chart" label="Live score link (no video)" onPress={() => void Share.share({ message: `${match.setup.title} — live score: ${liveUrl(match.liveCode)}` })} />
                {teamCode && !remote ? (
                  <Action icon="key" label={`Team code: ${teamCode}`} onPress={() => void Share.share({ message: `${match.setup.title}: join with this code (your team only)\n${teamCode}` })} />
                ) : null}
                {remote ? <Action icon="key" label={`Joined code: ${remote.code}`} onPress={() => void Share.share({ message: remote.code })} /> : null}
              </Group>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={whereOpen} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setWhereOpen(false)}>
        {keys && plan ? (
          <LiveSetup
            keys={keys}
            plan={plan}
            title={title}
            onClose={() => setWhereOpen(false)}
            onSave={async (k, pl, name) => {
              await saveStreamKeys(k);
              await savePlan(pl);
              setKeys(k);
              setPlan(pl);
              setTitle(name);
              setWhereOpen(false);
            }}
          />
        ) : null}
      </Modal>
    </View>
  );
}

const GRAPHICS: Array<{ id: Graphic; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { id: 'card', label: 'Scorecard', icon: 'list' },
  { id: 'summary', label: 'Match summary', icon: 'trophy' },
  { id: 'stats', label: 'Run rate and target', icon: 'stats-chart' },
];

const routeText = (r: LivePlan['youtube']) => (r === 'account' ? 'account' : r === 'key' ? 'stream key' : 'off');

function Center({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 24 }}>{children}</View>;
}

function Round({ icon, label, onPress, tone, big }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; tone?: string; big?: boolean }) {
  const s = big ? 50 : 42;
  return (
    <Pressable accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => ({ width: s, height: s, borderRadius: s / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: tone ?? 'rgba(255,255,255,0.14)', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={big ? 24 : 21} color="#FFF" />
    </Pressable>
  );
}

function Big({ label, bg, onPress, icon }: { label: string; bg: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: bg, paddingHorizontal: 20, height: 52, borderRadius: 26, opacity: pressed ? 0.8 : 1 })}>
      {icon ? <Ionicons name={icon} size={20} color="#FFF" /> : null}
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontWeight: '800', fontSize: 15 }}>{title}</Text>
      {note ? <Text style={{ color: '#6B6B73', fontSize: 13 }}>{note}</Text> : null}
      {children}
    </View>
  );
}

function Chips<T extends string>({ value, options, onChange, disabled }: { value: T; options: Array<[T, string, keyof typeof Ionicons.glyphMap]>; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, opacity: disabled ? 0.5 : 1 }}>
      {options.map(([v, label, icon]) => {
        const sel = v === value;
        return (
          <Pressable key={v} disabled={disabled} onPress={() => onChange(v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, borderColor: sel ? RED : '#E6E4DF', backgroundColor: sel ? '#FDECEE' : '#FFF' }}>
            <Ionicons name={icon} size={16} color={sel ? RED : '#1B1B1F'} />
            <Text style={{ fontWeight: '700', color: sel ? RED : '#1B1B1F' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Action({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#F4F2EC', opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={20} color={RED} />
      <Text style={{ flex: 1, fontWeight: '600' }}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color="#6B6B73" />
    </Pressable>
  );
}
