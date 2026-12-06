import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import * as MediaLibrary from 'expo-media-library';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, Modal, PanResponder, PermissionsAndroid, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { noteProblem } from '@/accounts/errors';
import { loadPlan, savePlan, type FbPrivacy, type LivePlan } from '@/accounts/plan';
import { prepareLive, resumePrepared, serializeSessions } from '@/accounts/prepare';
import type { LiveSession } from '@/accounts/youtubeApi';
import { deliveries, momentFor, scoreModel } from '@/design/scoreModel';
import { liveUrl } from '@/live/links';
import { useTeamChat } from '@/live/teamChat';
import { ScoringPanel, type ScoreActions } from '@/scoring/ScoringPanel';
import { setVoicePrefs, useVoiceCommentary, useVoicePrefs } from '@/scoring/Voice';
import { usePro } from '@/pro/license';
import { addBroadcastAd, loadBroadcastAds, removeBroadcastAd, setActiveBroadcastAd, setBreakSlate, setTicker, useBroadcastAds } from '@/store/broadcastAds';
import { getMatch, noteRecording, setLiveSession, setWatch as saveWatch, stateOf, type StoredMatch } from '@/store/matches';
import { loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { joinCode, type CamOrder, type CameraAdCatalog } from '@/team/protocol';
import { registerLocalCamera, useCamState } from '@/team/host';
import { TeamChatPanel } from '@/team/TeamChatPanel';
import { Choices, Group, Row, RowButton, Toggle } from '@/ui/SettingsKit';
import { Text, TextInput } from '@/ui/Text';
import { useColors } from '@/ui/tokens';
import { LiveStudioView, makeHighlightsMany, type LiveStatusEvent } from '../../modules/live-studio';
import { failureText } from './failureText';
import { LiveSetup } from './LiveSetup';
import { graphicsFor } from './Graphics';
import { OverlayCapture, type Graphic } from './OverlayCapture';

type Dest = 'youtube' | 'facebook';
type DestState = LiveStatusEvent['state'] | 'off';
type Way = 'landscape' | 'portrait';

function connectingDestinations(urls: [string, string]): Record<Dest, DestState> {
  return { youtube: urls[0] ? 'connecting' : 'off', facebook: urls[1] ? 'connecting' : 'off' };
}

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
  reportAds: (catalog: CameraAdCatalog) => Promise<boolean>;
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
  const adsState = useBroadcastAds();
  const [brightness, setBrightness] = useState(1.0);
  const [exposure, setExposure] = useState(0);
  const [exposureRange, setExposureRange] = useState({ min: 0, max: 0 });
  const [exposureLock, setExposureLock] = useState(false);
  const [adjustExposure, setAdjustExposure] = useState(false);
  const [brightBar, setBrightBar] = useState(false);
  const [focusAt, setFocusAt] = useState('');
  const [focusRing, setFocusRing] = useState<{ x: number; y: number } | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoRef = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const [resumeAsk, setResumeAsk] = useState(false);
  const [stopAsk, setStopAsk] = useState(false);
  const lastRemoteReplay = useRef(0);
  const lastRemoteAd = useRef(0);
  const lastRemoteTransport = useRef('');
  const reportAds = remote?.reportAds;
  useEffect(() => {
    void loadBroadcastAds();
  }, []);
  useEffect(() => {
    if (!reportAds) return;
    const catalog: CameraAdCatalog = {
      ads: adsState.ads.slice(0, 50).map(({ id, name, kind }) => ({ id, name: name.slice(0, 96), kind })),
      active: adsState.activeAdId,
    };
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const publish = async () => {
      const ok = await reportAds(catalog).catch(() => false);
      if (!cancelled && !ok) timer = setTimeout(() => void publish(), 5000);
    };
    void publish();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [reportAds, adsState.ads, adsState.activeAdId]);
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
  // Instant replay: the last seconds again, slow, over the picture (screen, live and recording).
  const [replayAsk, setReplayAsk] = useState('');
  const [replayState, setReplayState] = useState<'preparing' | 'playing' | null>(null);
  const [suggest, setSuggest] = useState(false);
  // The last 4 / 6 / wicket: when it was scored and how it looks, for the replay wipe.
  const lastMoment = useRef<{ at: number; label: string; colour: string; accent: string; sub: string; how: string } | null>(null);
  const pro = usePro();
  // Private team chat with the scorer: its own MQTT topic, never on the stream.
  const chat = useTeamChat(match.liveCode, 'camera');
  const { markRead } = chat;
  const [chatOpen, setChatOpen] = useState(false);
  useEffect(() => {
    if (chatOpen) markRead();
  }, [chatOpen, markRead]);
  const askReplay = () => {
    if (!remote && !pro.active) {
      router.push('/pro' as never);
      return;
    }
    setSuggest(false);
    const m = lastMoment.current && Date.now() - lastMoment.current.at < 60_000 ? lastMoment.current : null;
    // Ends just before the ball was scored, so the replay shows the shot, not the SIX graphic.
    setReplayAsk(JSON.stringify({ id: Date.now(), seconds: 10, slow: true, endAt: m?.at ?? Date.now(), label: m?.label ?? 'REPLAY', colour: m?.colour ?? '', accent: m?.accent ?? '', sub: m?.sub ?? '', how: m?.how ?? '' }));
  };
  const stopReplay = () => setReplayAsk(JSON.stringify({ id: Date.now(), stop: true }));
  useEffect(() => () => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);
  // Two-finger pinch on the picture: any level between 1x and the camera's most (1.3x, 2.7x…).
  const zoomNow = useRef(zoom);
  // The pinch handler reads the latest zoom through this ref; sync it after render.
  useEffect(() => {
    zoomNow.current = zoom;
  }, [zoom]);
  const pinch = useRef<{ d0: number; z0: number } | null>(null);
  const lastSent = useRef(0);
  // The handlers below only run on touch (pinch / tap); the useMemo factory only creates them
  // once. The ref reads and Date.now() calls inside are event-time, never render-time. The
  // manual memoization is intentional — the responder must be created once — and the compiler
  // cannot preserve it because the handlers legitimately close over refs.
  /* eslint-disable react-hooks/refs, react-hooks/purity, react-hooks/preserve-manual-memoization */
  const pinchResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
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
        onPanResponderRelease: (e, gs) => {
          const wasPinch = !!pinch.current;
          pinch.current = null;
          const v = videoRef.current;
          if (!wasPinch && Math.hypot(gs.dx, gs.dy) < 10 && v.w > 0 && v.h > 0) {
            const lx = e.nativeEvent.locationX;
            const ly = e.nativeEvent.locationY;
            const nx = Math.min(1, Math.max(0, lx / v.w));
            const ny = Math.min(1, Math.max(0, ly / v.h));
            setFocusAt(`${nx.toFixed(3)},${ny.toFixed(3)}|${String(Date.now())}`);
            setFocusRing({ x: v.x + lx, y: v.y + ly });
            if (focusTimer.current) clearTimeout(focusTimer.current);
            focusTimer.current = setTimeout(() => setFocusRing(null), 1100);
          }
        },
        onPanResponderTerminate: () => {
          pinch.current = null;
        },
      }),
    [],
  );
  /* eslint-enable react-hooks/refs, react-hooks/purity, react-hooks/preserve-manual-memoization */
  const graphicTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showGraphic = (g: Graphic | null, seconds?: number) => {
    if (graphicTimer.current) clearTimeout(graphicTimer.current);
    graphicTimer.current = null;
    setGraphic(g);
    if (g && seconds) graphicTimer.current = setTimeout(() => setGraphic(null), seconds * 1000);
  };
  const localControl = useCamState(match.setup.id).localControl;
  const localCameraMatch = !remote && match.team?.ownerRole === 'both' ? match.setup.id : null;
  useEffect(() => {
    if (localCameraMatch) return registerLocalCamera(localCameraMatch);
  }, [localCameraMatch]);
  // Each local-control delivery is a new command; applying it (replay, graphic, ad, slate,
  // ticker) is intentional sync of external state, once per delivery.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!localCameraMatch || !localControl) return;
    if (localControl.replayStopAt) stopReplay();
    if (localControl.replayAt) askReplay();
    if (localControl.graphic !== undefined) showGraphic(localControl.graphic as Graphic | null);
    if (localControl.adPick) {
      if (localControl.adPick.id) setBreakSlate(false);
      setActiveBroadcastAd(localControl.adPick.id);
    }
    if (localControl.breakSlate !== undefined) {
      if (localControl.breakSlate) setActiveBroadcastAd(null);
      setBreakSlate(localControl.breakSlate);
    }
    if (localControl.ticker) {
      const { on, text, pos } = localControl.ticker;
      setTicker({ tickerOn: on, tickerText: text, tickerPos: pos });
    }
  // Each delivery is a new command. A score render must not replay it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localCameraMatch, localControl]);
  /* eslint-enable react-hooks/set-state-in-effect */
  // Remote controls sent from the owner's "sirf scoring" phone (replay, scorecard/graphics, break slate, ticker).
  // Each cam object is a new command; applying it is intentional sync of external state, once
  // per delivery. The helpers (askReplay and friends) are recreated every render by design, so
  // they stay out of the dependency array — adding them would re-apply the commands on each render.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const cam = remote?.cam;
    if (!cam) return;
    const replayAt = Math.max(cam.replayAt ?? 0, cam.replayStopAt ?? 0);
    if (replayAt > lastRemoteReplay.current) {
      lastRemoteReplay.current = replayAt;
      if (Math.abs(Date.now() - replayAt) < 20_000) {
        if (replayAt === cam.replayStopAt) stopReplay();
        else askReplay();
      }
    }
    if (cam.adPick && cam.adPick.at > lastRemoteAd.current) {
      if (cam.adPick.id === null || adsState.ads.some((ad) => ad.id === cam.adPick?.id)) {
        lastRemoteAd.current = cam.adPick.at;
        if (cam.adPick.id) setBreakSlate(false);
        setActiveBroadcastAd(cam.adPick.id);
      }
    }
    if (cam.graphic !== undefined) {
      setGraphic(cam.graphic === 'scorecard' ? 'card' : (cam.graphic as Graphic | null));
    }
    if (cam.breakSlate !== undefined) {
      setBreakSlate(cam.breakSlate);
    }
    if (cam.ticker) {
      setTicker({ tickerOn: cam.ticker.on, tickerText: cam.ticker.text, tickerPos: cam.ticker.pos });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- askReplay is intentionally not a dep (see above).
  }, [remote?.cam, adsState.ads]);
  /* eslint-enable react-hooks/set-state-in-effect */
  // The addresses the stream is sent to, fixed when "Live" is pressed (accounts make new ones).
  const [liveUrls, setLiveUrls] = useState<[string, string]>(['', '']);
  const [watch, setWatch] = useState<[string, string]>(['', '']);
  const [preparing, setPreparing] = useState(false);
  const sessions = useRef<LiveSession[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [resumeBreak, setResumeBreak] = useState(false);
  const connectedOnce = useRef(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [scoring, setScoring] = useState(false);
  const [dest, setDest] = useState<Record<Dest, DestState>>({ youtube: 'off', facebook: 'off' });
  const streamStates = useRef<Record<Dest, DestState>>({ youtube: 'off', facebook: 'off' });
  const [message, setMessage] = useState<string | null>(null);
  // Plain function, not useCallback: the compiler cannot preserve a manual memoization here,
  // and it auto-memoizes the handler itself when it compiles this component.
  const onAdImageError = () => {
    setActiveBroadcastAd(null);
    setMessage('Could not load this sponsor image.');
  };

  function updateDestinations(next: Record<Dest, DestState>) {
    streamStates.current = next;
    setDest(next);
  }
  // The app-drawn scoreboard picture for the stream (null → native painter draws the bar).
  const [overlayImage, setOverlayImage] = useState<string | null>(null);
  const onImage = useCallback((uri: string | null) => setOverlayImage(uri), []);
  // The native fallback scoreboard only if the chosen design's picture has not come within 3 s,
  // so the bar opens in the chosen design instead of flashing the default one first.
  const [fallbackBar, setFallbackBar] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFallbackBar(true), 3000);
    return () => clearTimeout(t);
  }, []);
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
  // The camera starts only once the screen has really turned the chosen way (it used to start
  // mid-turn and stay the wrong shape); if a phone will not turn, it starts anyway after a moment.
  const [waited, setWaited] = useState(false);
  // When the way round changes, the camera waits again for the screen to turn. Adjusted while
  // rendering on the way change; the effect below only runs the timer.
  const [prevWay, setPrevWay] = useState(way);
  if (prevWay !== way) {
    setPrevWay(way);
    setWaited(false);
  }
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, [way]);
  const settled = !!plan && (waited || (way === 'portrait') === upright);

  // The camera mends itself: no picture within 4 s → open it again (twice); Settings → Restart camera.
  const [camKey, setCamKey] = useState(0);
  const [previewOk, setPreviewOk] = useState(false);
  const tries = useRef(0);
  const restartCamera = useCallback(() => {
    setPreviewOk(false);
    setCamKey((k) => k + 1);
  }, []);
  useEffect(() => {
    if (!settled || previewOk || streaming) return undefined;
    const t = setTimeout(() => {
      if (tries.current < 2) {
        tries.current += 1;
        restartCamera();
      }
    }, 4000);
    return () => clearTimeout(t);
  }, [settled, previewOk, streaming, camKey, restartCamera]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && !streaming) {
        tries.current = 0;
        restartCamera();
      }
    });
    return () => sub.remove();
  }, [streaming, restartCamera]);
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
      lastMoment.current = { at: Date.now(), label: c.label, colour: c.colour, accent: c.accent, sub: c.sub, how: c.how ?? '' };
      setSuggest(true);
      const t = setTimeout(() => setSuggest(false), 12_000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [count, state, model.palette]);

  const camOrder = remote?.cam ?? null;
  // Orders from the owner's phone (go live / stop, stream addresses, notes). Applying each
  // new transport is intentional sync of external state, once per delivery.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!camOrder) return;
    const transport = JSON.stringify([camOrder.transportAt, camOrder.live, camOrder.urls]);
    if (transport === lastRemoteTransport.current) return;
    lastRemoteTransport.current = transport;
    if (camOrder.note) setMessage(camOrder.note);
    if (camOrder.watch) setWatch(camOrder.watch);
    if (camOrder.live && (camOrder.urls[0] || camOrder.urls[1])) {
      setPreparing(false);
      setLiveUrls(camOrder.urls);
      if (!streaming) updateDestinations(connectingDestinations(camOrder.urls));
      setStreaming(true);
    } else if (!camOrder.live) {
      setPreparing(false);
      setResumeBreak(false);
      connectedOnce.current = false;
      setStreaming(false);
    }
  }, [camOrder, streaming]);
  /* eslint-enable react-hooks/set-state-in-effect */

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

  async function startFreshOrResumed(mode: 'auto' | 'resume' | 'new') {
    if (!plan || !keys || preparing) return;
    if (plan.youtube === 'off' && plan.facebook === 'off') {
      setWhereOpen(true);
      return;
    }
    const saved = getMatch(match.setup.id)?.liveSession;
    if (mode === 'auto' && saved && (saved.yt || saved.fb)) {
      setResumeAsk(true);
      return;
    }
    setPreparing(true);
    try {
      const p = mode === 'resume' && saved ? await resumePrepared(saved, plan, keys) : await prepareLive(plan, keys, title);
      if (p.problems.length) setMessage(p.problems.join('\n'));
      if (!p.urls[0] && !p.urls[1]) {
        if (!p.problems.length) setWhereOpen(true);
        else if (mode === 'resume') setResumeAsk(true);
        return;
      }
      sessions.current = p.sessions;
      const serialized = serializeSessions(p.sessions);
      if (serialized || mode === 'new') {
        await setLiveSession(match.setup.id, mode === 'resume' ? { ...saved, ...serialized } : serialized ?? null);
      }
      await saveWatch(match.setup.id, p.watch);
      setWatch(p.watch);
      setResumeBreak(mode === 'resume' || (mode !== 'new' && resumeBreak));
      connectedOnce.current = false;
      setLiveUrls(p.urls);
      updateDestinations(connectingDestinations(p.urls));
      setStreaming(true);
    } catch {
      setMessage('Could not prepare the live. Check the connection and try again.');
    } finally {
      setPreparing(false);
    }
  }

  async function goLive() {
    // Going live is Pro (a joined camera phone follows the owner's phone, which checks it).
    if (!remote && !pro.active) {
      router.push('/pro' as never);
      return;
    }
    if (preparing || finished) return;
    setMessage(null);
    if (remote) {
      // The owner's phone makes the live with its accounts and sends the address (locked).
      if (remote.cam?.live && (remote.cam.urls[0] || remote.cam.urls[1])) {
        setResumeBreak(true);
        setLiveUrls(remote.cam.urls);
        updateDestinations(connectingDestinations(remote.cam.urls));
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
    await startFreshOrResumed(sessions.current.length ? 'resume' : 'auto');
  }

  function toggleLiveBreak(paused: boolean) {
    setBreakSlate(paused);
    if (paused) setActiveBroadcastAd(null);
  }

  function finishLive() {
    setBreakSlate(false);
    setResumeBreak(false);
    connectedOnce.current = false;
    setStreaming(false);
    if (!remote) void saveWatch(match.setup.id, ['', '']);
    if (remote) {
      void remote.askCam('stop');
      return;
    }
    const ending = sessions.current;
    sessions.current = [];
    for (const s of ending) void s.end();
    void setLiveSession(match.setup.id, null);
    setLiveUrls(['', '']);
  }

  function stop() {
    setStopAsk(true);
  }

  // When the live really started, for the clock on screen.
  const [liveSince, setLiveSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const isLive = streaming && (dest.youtube === 'live' || dest.facebook === 'live');
  // The live clock starts when the stream goes live and resets when it stops. The setState
  // calls run only on the isLive flip, not on every render — and the start time has to come
  // from Date.now() at that moment, so it cannot be adjusted while rendering instead.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isLive) {
      setLiveSince(null);
      return undefined;
    }
    setLiveSince((s) => s ?? Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [isLive]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Leaving the camera: the whole match into the gallery, when that is switched on.
  const saveFullRef = useRef(false);
  useEffect(() => {
    saveFullRef.current = !!plan?.saveFull && !remote;
  }, [plan?.saveFull, remote]);
  useEffect(() => {
    const id = match.setup.id;
    return () => {
      // A moment for the recorder to close its last piece first.
      if (saveFullRef.current) setTimeout(() => void saveFullVideo(id).catch(() => undefined), 2500);
    };
  }, [match.setup.id]);

  // The video frame on screen, from the window size and the chosen way round. The tap handler
  // reads it through videoRef; this has to live above the early return so the sync effect is
  // not called conditionally.
  const W = winW;
  const H = winH;
  const aspect = upright ? 9 / 16 : 16 / 9;
  const video = useMemo(() => (W / H > aspect ? { w: H * aspect, h: H, x: (W - H * aspect) / 2, y: 0 } : { w: W, h: W / aspect, x: 0, y: (H - W / aspect) / 2 }), [W, H, aspect]);
  // The tap handler reads the video frame through this ref; sync it after render.
  useEffect(() => {
    videoRef.current = video;
  }, [video]);

  if (!granted) {
    return (
      <Center>
        <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center' }}>Camera and microphone access needed</Text>
        <Text style={{ color: '#AAA', textAlign: 'center', marginTop: 8 }}>Phone Settings → Apps → Cricket with Moosa → Permissions.</Text>
      </Center>
    );
  }

  const anyLive = dest.youtube === 'live' || dest.facebook === 'live';
  // Instant replay on: the camera records by itself while it is open.
  const recordOnly = !remote && pro.active && (plan?.record ?? true);
  const on = (d: Dest) => (remote ? !!(camOrder?.urls[d === 'youtube' ? 0 : 1]) : !!plan && plan[d] !== 'off');
  const panelSide = !upright;

  // ---- status of each platform: one clear chip each, tap for the reason or to set it up ----
  type ChipState = { text: string; colour: string };
  const chipState = (d: Dest): ChipState => {
    const s = dest[d];
    if (s === 'live') return { text: 'LIVE', colour: '#2EE07A' };
    if (s === 'connecting' || s === 'retrying') return { text: s === 'retrying' ? 'Reconnecting' : 'Connecting', colour: '#FFC93C' };
    if (s === 'failed') return { text: 'Problem', colour: '#FF5A5A' };
    return { text: 'Ready', colour: 'rgba(255,255,255,0.85)' };
  };
  const platforms = (['youtube', 'facebook'] as const).filter((d) => on(d));
  const elapsed = liveSince ? Math.max(0, Math.floor((now - liveSince) / 1000)) : 0;
  const clock = `${String(Math.floor(elapsed / 60))}:${String(elapsed % 60).padStart(2, '0')}`;

  const renderStatusBar = () => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
      {streaming && anyLive ? (
        <View style={[pill, { backgroundColor: RED }]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFF' }} />
          <Text style={pillText}>LIVE {clock}</Text>
        </View>
      ) : null}
      {recording ? (
        <View style={pill}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5A5A' }} />
          <Text style={pillText}>REC</Text>
        </View>
      ) : null}
      {platforms.map((d) => {
        const st = chipState(d);
        return (
          <Pressable
            key={d}
            accessibilityLabel={`${d === 'youtube' ? 'YouTube' : 'Facebook'}: ${st.text}`}
            onPress={() => {
              if (dest[d] === 'failed') setMessage(`${d === 'youtube' ? 'YouTube' : 'Facebook'}: the live stopped or could not start. Check the internet, then tap LIVE again.`);
              else if (!streaming && !remote) setWhereOpen(true);
            }}
            style={({ pressed }) => [pill, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Ionicons name={d === 'youtube' ? 'logo-youtube' : 'logo-facebook'} size={15} color="#FFF" />
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: st.colour }} />
            <Text style={pillText}>{st.text}</Text>
          </Pressable>
        );
      })}
      {!platforms.length && !remote ? (
        <Pressable onPress={() => setWhereOpen(true)} style={({ pressed }) => [pill, { opacity: pressed ? 0.7 : 1 }]}>
          <Ionicons name="add-circle-outline" size={15} color="#FFF" />
          <Text style={pillText}>Choose YouTube / Facebook</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const renderLiveButton = () =>
    finished ? (
      <View style={{ alignItems: 'center', gap: 4 }}>
        <View style={{ width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}>
          <Ionicons name="flag" size={24} color="rgba(255,255,255,0.75)" />
        </View>
        <Text style={label}>Match over</Text>
      </View>
    ) : (
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Pressable
          accessibilityLabel={streaming ? 'Stop live' : 'Go live'}
          onPress={() => (streaming ? stop() : void goLive())}
          style={({ pressed }) => ({ width: 62, height: 62, borderRadius: 31, borderWidth: 4, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
        >
          <View style={{ width: streaming ? 24 : 48, height: streaming ? 24 : 48, borderRadius: streaming ? 6 : 24, backgroundColor: streaming ? RED : preparing ? '#FFC93C' : RED, alignItems: 'center', justifyContent: 'center' }}>
            {streaming ? null : <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 12 }}>{preparing ? '…' : 'LIVE'}</Text>}
          </View>
        </Pressable>
        <Text style={label}>{streaming ? 'Stop' : preparing ? 'Starting' : 'Go live'}</Text>
      </View>
    );

  const renderZoomChip = () =>
    zoom.max > 1.05 ? (
      <Tool
        text={`${Math.max(1, zoom.zoom).toFixed(1)}x`}
        label="Zoom"
        active={zoom.zoom > 1.05}
        onPress={() => {
          const steps = [1, 2, 3, 5].filter((z) => z <= zoom.max + 0.01);
          const next = steps.find((z) => z > zoom.zoom + 0.05) ?? 1;
          setZoomTo(`${String(next)}|${String(Date.now())}`);
        }}
      />
    ) : null;

  const renderReplayTool = () => (recording ? <Tool icon="play-back" label="Replay" active={!!replayState} onPress={askReplay} /> : null);
  const renderBrightnessTool = () => (
    <Tool
      icon={exposureLock ? 'lock-closed' : 'sunny'}
      label={exposureLock ? 'Locked' : brightness === 1.0 ? 'Bright' : `${String(Math.round(brightness * 100))}%`}
      active={brightBar || exposureLock || brightness !== 1.0}
      onPress={() => setBrightBar((b) => !b)}
    />
  );
  const renderMicTool = () => <Tool icon={mic ? 'mic' : 'mic-off'} label={mic ? 'Mic on' : 'Mic off'} tone={mic ? undefined : RED} onPress={() => changePlan({ mic: !mic })} />;
  const renderFlipTool = () => <Tool icon="camera-reverse" label="Flip" onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} />;
  const renderBackTool = () => <Tool icon="chevron-back" label="Back" onPress={() => router.back()} />;
  const renderSettingsTool = () => <Tool icon="settings-sharp" label="Settings" onPress={() => setSettings(true)} />;
  const renderGraphicsTool = () => <Tool icon="easel" label="Graphics" tone={graphic ? RED : undefined} onPress={() => setGraphicsOpen(true)} />;
  const renderScoreTool = () => <Tool icon="create" label="Score" onPress={() => setScoring(true)} />;
  /** Chat with the scorer: a dot (and count) when unread lines are waiting. */
  const renderChatTool = () => (
    <View style={{ alignItems: 'center' }}>
      <Tool icon="chatbubbles" label="Chat" active={chatOpen} onPress={() => setChatOpen((v) => !v)} />
      {chat.unread > 0 && !chatOpen ? (
        <View style={{ position: 'absolute', top: -2, right: 2, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: RED, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 10 }}>{chat.unread > 9 ? '9+' : String(chat.unread)}</Text>
        </View>
      ) : null}
    </View>
  );
  const teamCode = match.team ? joinCode(match.liveCode, match.team.secret) : '';
  const activeAd = adsState.breakSlate ? null : adsState.ads.find((ad) => ad.id === adsState.activeAdId);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {settled ? (
      <LiveStudioView
        key={camKey}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        urls={liveUrls}
        resumeBreak={resumeBreak}
        streaming={streaming}
        facing={facing}
        overlay={overlayImage || fallbackBar ? JSON.stringify(model) : ''}
        overlayImage={overlayImage ?? ''}
        brightness={brightness}
        exposureCompensation={exposure}
        exposureLock={exposureLock}
        onExposure={({ nativeEvent }) => {
          setExposureRange({ min: nativeEvent.min, max: nativeEvent.max });
          setExposure((value) => Math.min(nativeEvent.max, Math.max(nativeEvent.min, value)));
          if (exposureLock && !nativeEvent.locked) {
            setExposureLock(false);
            setMessage('Exposure lock is unavailable on this camera.');
          }
        }}
        focusAt={focusAt}
        adVideo={activeAd?.kind === 'video' ? JSON.stringify({ id: activeAd.id, uri: activeAd.uri }) : ''}
        onAdVideo={(e) => {
          const st = e.nativeEvent.state;
          if (st === 'ended' || st === 'failed') {
            setActiveBroadcastAd(null);
            if (st === 'failed' && e.nativeEvent.message) setMessage(e.nativeEvent.message);
          }
        }}
        quality={quality}
        orientation={upright ? 'portrait' : 'landscape'}
        mic={mic}
        celebration={celebration}
        zoomTo={zoomTo}
        record={remote ? true : plan?.record ?? true}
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
          if (s.state === 'preview') {
            setPreviewOk(true);
            tries.current = 0;
          } else {
            if (streaming && s.state === 'live') connectedOnce.current = true;
            const next = { ...streamStates.current, [s.destination]: s.state };
            updateDestinations(next);
            const active = (['youtube', 'facebook'] as const).filter((_, i) => liveUrls[i]);
            if (streaming && active.length && active.every((platform) => next[platform] === 'failed' || next[platform] === 'stopped')) {
              if (connectedOnce.current) setResumeBreak(true);
              setStreaming(false);
            }
          }
          if (s.state === 'failed' && s.message) {
            noteProblem(`${s.destination} stream: ${s.message}`);
            setMessage(`${s.destination === 'youtube' ? 'YouTube' : 'Facebook'}: ${failureText(s.message)}`);
          }
          if (s.state === 'live') setMessage(null);
        }}
      />
      ) : null}

      <OverlayCapture
        state={state}
        designId={match.designId}
        teamColours={match.teamColours}
        upright={upright}
        onImage={onImage}
        quality={quality}
        size={plan?.barSize ?? 'small'}
        graphic={adsState.breakSlate || activeAd ? null : graphic}
        hideBar={hideBar || replayState === 'playing' || activeAd?.kind === 'video'}
        ticker={adsState.tickerOn && adsState.tickerText.trim() ? { text: adsState.tickerText.trim(), pos: adsState.tickerPos } : null}
        adImageUri={activeAd?.kind === 'image' ? activeAd.uri : null}
        onAdImageError={onAdImageError}
        breakSlate={
          adsState.breakSlate
            ? {
                title: match.setup.title,
                score: `${state.setup.teams[state.current.batting].short} ${state.current.runs}/${state.current.wickets}`,
              }
            : null
        }
        {...(replayState === 'playing' ? { badge: 'REPLAY' } : {})}
      />

      {/* The picture's own area (the stream keeps its shape); controls live in the bands around it. */}
      <View {...pinchResponder.panHandlers} style={{ position: 'absolute', left: video.x, top: video.y, width: video.w, height: video.h }} />

      {focusRing ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: focusRing.x - 26,
            top: focusRing.y - 26,
            width: 52,
            height: 52,
            borderRadius: 26,
            borderWidth: 2,
            borderColor: '#FFC93C',
          }}
        />
      ) : null}

      {brightBar ? (
        <View
          style={{
            position: 'absolute',
            bottom: upright ? insets.bottom + 94 : insets.bottom + 14,
            alignSelf: 'center',
            maxWidth: W - insets.left - insets.right - 12,
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 8,
            backgroundColor: 'rgba(11,18,38,0.88)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.2)',
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 999,
          }}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Switch between brightness and exposure" onPress={() => setAdjustExposure((value) => !value)} hitSlop={6}>
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
              {adjustExposure ? 'Exposure ▾' : 'Brightness ▾'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel={adjustExposure ? 'Decrease exposure' : 'Decrease brightness'}
            disabled={adjustExposure ? exposureLock || exposure <= exposureRange.min : brightness <= 0.5}
            onPress={() => adjustExposure
              ? setExposure((value) => Math.max(exposureRange.min, value - 1))
              : setBrightness((value) => Math.max(0.5, Number((value - 0.05).toFixed(2))))}
            style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="remove" size={18} color="#FFF" />
          </Pressable>
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13, minWidth: 44, textAlign: 'center' }}>
            {adjustExposure ? (exposure > 0 ? `+${String(exposure)}` : exposure) : `${String(Math.round(brightness * 100))}%`}
          </Text>
          <Pressable
            accessibilityLabel={adjustExposure ? 'Increase exposure' : 'Increase brightness'}
            disabled={adjustExposure ? exposureLock || exposure >= exposureRange.max : brightness >= 1.5}
            onPress={() => adjustExposure
              ? setExposure((value) => Math.min(exposureRange.max, value + 1))
              : setBrightness((value) => Math.min(1.5, Number((value + 0.05).toFixed(2))))}
            style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="add" size={18} color="#FFF" />
          </Pressable>
          <Pressable
            accessibilityLabel={exposureLock ? 'Unlock automatic exposure' : 'Lock automatic exposure'}
            onPress={() => setExposureLock((l) => !l)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: exposureLock ? '#FFC93C' : 'rgba(255,255,255,0.16)' }}
          >
            <Ionicons name={exposureLock ? 'lock-closed' : 'lock-open'} size={14} color={exposureLock ? '#111' : '#FFF'} />
            <Text style={{ color: exposureLock ? '#111' : '#FFF', fontWeight: '800', fontSize: 12 }}>
              {exposureLock ? 'Locked' : 'Lock'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setExposureLock(false);
              setBrightness(1.0);
              setExposure(0);
            }}
            style={{ paddingHorizontal: 8, paddingVertical: 6 }}
          >
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontWeight: '700', fontSize: 12 }}>Reset</Text>
          </Pressable>
        </View>
      ) : null}

      {upright ? (
        <>
          {/* Top: back, what is live or ready, settings — one tidy row. */}
          <View style={{ position: 'absolute', top: insets.top + 6, left: insets.left + 10, right: insets.right + 10, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            {renderBackTool()}
            <View pointerEvents="box-none" style={{ flex: 1, alignItems: 'center', paddingTop: 6 }}>
              {renderStatusBar()}
            </View>
            {renderSettingsTool()}
          </View>
          {/* Right edge: the camera itself. */}
          <View style={{ position: 'absolute', right: insets.right + 10, top: insets.top + 110, gap: 14, alignItems: 'center' }}>
            {renderFlipTool()}
            {renderMicTool()}
            {renderBrightnessTool()}
            {renderZoomChip()}
          </View>
          {!scoring ? (
            <View style={{ position: 'absolute', bottom: insets.bottom + 12, left: insets.left + 12, right: insets.right + 12, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' }}>
              {renderGraphicsTool()}
              {renderReplayTool()}
              {renderLiveButton()}
              {renderScoreTool()}
              {renderChatTool()}
            </View>
          ) : null}
        </>
      ) : (
        <>
          {/* Status over the top of the picture. */}
          <View pointerEvents="box-none" style={{ position: 'absolute', top: video.y + 10, left: video.x + 10, width: video.w - 20, alignItems: 'center' }}>
            {renderStatusBar()}
          </View>
          {/* Left: leaving, the camera and the graphics. */}
          <ScrollView style={{ position: 'absolute', left: insets.left + 6, top: insets.top + 6, bottom: insets.bottom + 6, width: Math.max(64, video.x - insets.left - 10) }} contentContainerStyle={{ flexGrow: 1, gap: 6, alignItems: 'center', justifyContent: 'space-between' }} showsVerticalScrollIndicator={false}>
            {renderBackTool()}
            {renderMicTool()}
            {renderFlipTool()}
            {renderBrightnessTool()}
            {renderZoomChip()}
            {renderGraphicsTool()}
          </ScrollView>
          {/* Right: settings, the live, replay and scoring. */}
          {!scoring ? (
            <ScrollView style={{ position: 'absolute', right: insets.right + 6, top: insets.top + 6, bottom: insets.bottom + 6, width: Math.max(72, W - video.x - video.w - insets.right - 10) }} contentContainerStyle={{ flexGrow: 1, gap: 6, alignItems: 'center', justifyContent: 'space-between' }} showsVerticalScrollIndicator={false}>
              {renderSettingsTool()}
              {renderLiveButton()}
              {renderReplayTool()}
              {renderScoreTool()}
              {renderChatTool()}
            </ScrollView>
          ) : null}
        </>
      )}

      {replayState === 'playing' ? (
        <Pressable onPress={stopReplay} style={({ pressed }) => ({ position: 'absolute', ...(upright ? { bottom: insets.bottom + 120 } : { top: video.y + 54 }), alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(11,18,38,0.85)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, opacity: pressed ? 0.8 : 1 })}>
          <Ionicons name="play-skip-forward" size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Skip replay</Text>
        </Pressable>
      ) : null}

      {/* The replay carries its own scoreboard and the REPLAY tag (on the video); here only while it is being made. */}
      {replayState === 'preparing' ? (
        <View style={{ position: 'absolute', top: (upright ? insets.top + 100 : video.y + 50), left: video.x + video.w / 2 - 90, width: 180, alignItems: 'center', backgroundColor: RED, paddingVertical: 8, borderRadius: 999 }}>
          <Text style={{ color: '#FFF', fontWeight: '900', letterSpacing: 2 }}>Preparing replay…</Text>
        </View>
      ) : suggest && recording && pro.active ? (
        <Pressable onPress={askReplay} style={({ pressed }) => ({ position: 'absolute', top: (upright ? insets.top + 100 : video.y + 50), left: video.x + video.w / 2 - 110, width: 220, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.75)', borderWidth: 1.5, borderColor: '#FFC93C', paddingVertical: 10, borderRadius: 999, opacity: pressed ? 0.8 : 1 })}>
          <Ionicons name="play-circle" size={20} color="#FFC93C" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Show replay?</Text>
          <Pressable hitSlop={10} onPress={() => setSuggest(false)}>
            <Ionicons name="close" size={18} color="rgba(255,255,255,0.7)" />
          </Pressable>
        </Pressable>
      ) : null}

      {message ? (
        <Pressable onPress={() => setMessage(null)} style={{ position: 'absolute', top: (upright ? insets.top + 150 : video.y + 100), left: video.x + video.w / 2 - Math.min(video.w - 20, 460) / 2, width: Math.min(video.w - 20, 460), flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#FFF', padding: 14, borderRadius: 16, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 }}>
          <Ionicons name="alert-circle" size={22} color={RED} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#1B1B1F', fontWeight: '700' }}>{message}</Text>
            <Text style={{ color: '#6B6B73', fontSize: 12, marginTop: 4 }}>Tap to close</Text>
          </View>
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
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
            <ScoringPanel match={match} state={state} compact {...(remote ? { actions: remote.actions } : {})} />
          </ScrollView>
        </View>
      ) : null}

      {graphic ? (
        <Pressable onPress={() => showGraphic(null)} style={{ position: 'absolute', top: insets.top + 58, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: RED, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
          <Ionicons name="easel" size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>On the live: {graphicsFor(state).find((g) => g.id === graphic)?.label ?? 'Graphic'}  ✕</Text>
        </Pressable>
      ) : null}

      {adsState.breakSlate || adsState.activeAdId ? (
        <Pressable
          onPress={() => {
            toggleLiveBreak(false);
            setActiveBroadcastAd(null);
          }}
          style={{ position: 'absolute', top: insets.top + (graphic ? 102 : 58), alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#101B3A', borderWidth: 1.5, borderColor: '#FFC93C', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}
        >
          <Ionicons name={adsState.breakSlate ? 'pause-circle' : 'megaphone'} size={16} color="#FFC93C" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>
            {adsState.breakSlate ? 'Break slate ON' : 'Sponsor ad ON'} · Tap to return ✕
          </Text>
        </Pressable>
      ) : null}

      <Sheet visible={graphicsOpen} title="Graphics, Ads & Ticker" onClose={() => setGraphicsOpen(false)}>
        <Group title="Show on the live" footer="Takes the place of the score bar on the video.">
          {graphicsFor(state).map((g, i) => (
            <Row
              key={g.id}
              first={i === 0}
              icon={g.icon}
              colour={graphic === g.id ? RED : '#6C4BD8'}
              title={g.label}
              {...(graphic === g.id ? { sub: 'On the live now' } : {})}
              right={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <RowButton tone="plain" label="10 s" onPress={() => { showGraphic(g.id, 10); setGraphicsOpen(false); }} />
                  <RowButton label="Show" onPress={() => { showGraphic(g.id); setGraphicsOpen(false); }} />
                </View>
              }
            />
          ))}
          {graphic ? <Row icon="close-circle" colour="#8A8A93" title="Hide graphic" onPress={() => { showGraphic(null); setGraphicsOpen(false); }} /> : null}
        </Group>
        <Group title="Score bar">
          <Row first icon="eye-outline" colour="#2F6FE4" title="Show score bar" right={<Toggle value={!hideBar} onChange={(v) => setHideBar(!v)} />} />
          <Row icon="albums-outline" colour="#E08A1E" title="Size" right={<Choices compact value={plan?.barSize ?? 'small'} options={[['small', 'Small'], ['medium', 'Medium']]} onChange={(v) => changePlan({ barSize: v })} />} />
          <Row icon="pause-circle-outline" colour="#101B3A" title="Match will be continued slate" sub="Show break screen on stream" right={<Toggle value={adsState.breakSlate} onChange={(v) => setBreakSlate(v)} />} />
        </Group>

        <Group title="Ticker patti (Contact / Promo)" footer="Shows at top or bottom of the live stream.">
          <Row first icon="newspaper-outline" colour="#D10F25" title="Show ticker patti" right={<Toggle value={adsState.tickerOn} onChange={(v) => setTicker({ tickerOn: v })} />} />
          <Row icon="swap-vertical-outline" colour="#2F6FE4" title="Position" right={<Choices compact value={adsState.tickerPos} options={[['bottom', 'Bottom'], ['top', 'Top']]} onChange={(v) => setTicker({ tickerPos: v })} />} />
          <Row
            icon="create-outline"
            colour="#1E7A4C"
            title="Ticker text"
            below={
              <TextInput
                value={adsState.tickerText}
                onChangeText={(t) => setTicker({ tickerText: t })}
                placeholder="Live cricket match"
                placeholderTextColor="#8A8A93"
                style={{ borderWidth: 1, borderColor: '#D6D4CC', borderRadius: 10, padding: 10, fontSize: 13, color: '#111', backgroundColor: '#FAF9F5' }}
              />
            }
          />
        </Group>

        <Group title="Sponsor Ads (Image / Video)" footer="Pick an image or video ad from your phone and tap Show anytime during the match.">
          <Row
            first
            icon="add-circle-outline"
            colour="#6C4BD8"
            title="Add Image or Video Ad"
            onPress={() => {
              void DocumentPicker.getDocumentAsync({ type: ['image/*', 'video/*'], copyToCacheDirectory: true }).then((res) => {
                if (res.canceled || !res.assets?.[0]) return;
                const asset = res.assets[0];
                const isVideo = (asset.mimeType ?? '').startsWith('video/') || /\.(mp4|mov|mkv|webm)$/i.test(asset.name ?? asset.uri);
                return addBroadcastAd({
                  name: asset.name || (isVideo ? 'Video Ad' : 'Image Ad'),
                  kind: isVideo ? 'video' : 'image',
                  uri: asset.uri,
                });
              }).catch(() => setMessage('Could not save this sponsor ad. Check the available storage.'));
            }}
          />
          {adsState.ads.map((ad) => {
            const active = adsState.activeAdId === ad.id;
            return (
              <Row
                key={ad.id}
                icon={ad.kind === 'video' ? 'videocam' : 'image'}
                colour={active ? RED : '#E08A1E'}
                title={ad.name}
                sub={ad.kind === 'video' ? 'Video ad' : 'Image ad'}
                right={
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <RowButton
                      tone={active ? 'plain' : 'primary'}
                      label={active ? 'Hide' : 'Show'}
                      onPress={() => {
                        setActiveBroadcastAd(active ? null : ad.id);
                        if (!active) setGraphicsOpen(false);
                      }}
                    />
                    <Pressable hitSlop={8} onPress={() => removeBroadcastAd(ad.id)} style={{ padding: 6 }}>
                      <Ionicons name="trash-outline" size={18} color="#8A8A93" />
                    </Pressable>
                  </View>
                }
              />
            );
          })}
        </Group>
      </Sheet>

      {/* Private team chat with the scorer — app UI only, never on the stream. */}
      <Sheet visible={chatOpen} title="Team chat — scorer" onClose={() => setChatOpen(false)}>
        <TeamChatPanel chat={chat} active={chatOpen} />
      </Sheet>

      <Sheet visible={settings} title="Live settings" onClose={() => setSettings(false)}>
        {remote ? (
          <Group title="Live" footer="The owner's account. They can change it on their phone.">
            <Row first icon="radio-outline" colour={RED} title="Going live to" value="Owner's account" />
          </Group>
        ) : (
          <Group title="Live" footer={streaming ? 'Some choices cannot change while live.' : undefined}>
            <Row first icon="options-outline" colour="#6C4BD8" title="Go live to" sub={plan ? `YouTube: ${routeText(plan.youtube)} · Facebook: ${routeText(plan.facebook)}` : undefined} {...(streaming ? {} : { onPress: () => setWhereOpen(true) })} />
            {plan?.facebook === 'account' ? <Row icon="logo-facebook" colour="#1877F2" title="Facebook audience" below={<Choices<FbPrivacy> value={plan.fbPrivacy ?? 'EVERYONE'} disabled={streaming} options={[['EVERYONE', 'Public'], ['ALL_FRIENDS', 'Friends'], ['SELF', 'Only me']]} onChange={(v) => changePlan({ fbPrivacy: v })} />} /> : null}
            <Row icon="phone-landscape-outline" colour="#2F6FE4" title="Orientation" below={<Choices value={way} disabled={streaming} options={[['landscape', 'Landscape'], ['portrait', 'Portrait']]} onChange={(v) => changePlan({ way: v })} />} />
            <Row icon="sparkles-outline" colour="#6C4BD8" title="Quality" right={<Choices compact value={String(quality)} disabled={streaming} options={[['1080', '1080p'], ['720', '720p']]} onChange={(v) => changePlan({ quality: v === '720' ? 720 : 1080 })} />} />
          </Group>
        )}

        {remote ? null : (
          <Group title="Recording" footer="Instant replay records while the camera is open. A full match video takes about 2 GB an hour at 1080p.">
            <Row first icon="play-back" colour={RED} title="Instant replay" sub="Records by itself" right={<Toggle value={plan?.record ?? true} onChange={(v) => changePlan({ record: v })} />} />
            <Row icon="download-outline" colour="#1E7A4C" title="Save full match video" sub="To the gallery when you leave" right={<Toggle value={!!plan?.saveFull} onChange={(v) => changePlan({ saveFull: v, ...(v ? { record: true } : {}) })} />} />
          </Group>
        )}

        <Group title="Fix">
          <Row first icon="refresh" colour="#2F6FE4" title="Restart camera" sub="If the picture is black or stuck" onPress={() => { setSettings(false); tries.current = 0; restartCamera(); }} />
        </Group>

        <Group title="Sound" footer="Commentary plays on the phone speaker; with the mic on, the live hears it too.">
          <Row first icon="mic-outline" colour="#1E7A4C" title="Microphone" right={<Toggle value={mic} onChange={(v) => changePlan({ mic: v })} />} />
          <Row icon="megaphone-outline" colour="#E08A1E" title="Commentary" right={<Toggle value={voice.on} onChange={(v) => setVoicePrefs({ on: v })} />} />
          {voice.on ? <Row icon="language-outline" colour="#2F6FE4" title="Language" right={<Choices compact value={voice.lang} options={[['ur', 'Urdu'], ['en', 'English']]} onChange={(v) => setVoicePrefs({ lang: v })} />} /> : null}
          {voice.on ? <Row icon="chatbubbles-outline" colour="#E08A1E" title="Style" right={<Choices compact value={voice.style === 'short' ? 'short' : 'full'} options={[['full', 'Full'], ['short', 'Short']]} onChange={(v) => setVoicePrefs({ style: v })} />} /> : null}
        </Group>

        <Group title="Share" footer="Only you see these, not the live video.">
          {watch[0] ? <Row first icon="logo-youtube" colour="#FF0000" title="YouTube live link" onPress={() => void Share.share({ message: watch[0] })} /> : null}
          {watch[1] ? <Row first={!watch[0]} icon="logo-facebook" colour="#1877F2" title="Facebook live link" onPress={() => void Share.share({ message: watch[1] })} /> : null}
          <Row first={!watch[0] && !watch[1]} icon="stats-chart" colour="#6C4BD8" title="Live score link" sub="Score only, no video" onPress={() => void Share.share({ message: `${match.setup.title}: live score ${liveUrl(match.liveCode)}` })} />
          {teamCode && !remote ? <Row icon="key-outline" colour="#B98A1E" title="Team code" sub={teamCode} onPress={() => void Share.share({ message: `${match.setup.title}: join with this code (your team only)\n${teamCode}` })} /> : null}
          {remote ? <Row icon="key-outline" colour="#B98A1E" title="Joined code" sub={remote.code} onPress={() => void Share.share({ message: remote.code })} /> : null}
        </Group>

        {remote ? null : (
          <Group title="Match">
            <Row first icon="create-outline" colour={RED} title="Edit match" sub="Overs, players, any ball" onPress={() => { setSettings(false); router.push(`/edit/${match.setup.id}` as never); }} />
            <Row icon="help-circle-outline" colour="#8A8A93" title="Facebook live is private?" sub="Set the app's visibility to Public" onPress={() => void Linking.openURL('https://www.facebook.com/settings/?tab=business_tools')} />
          </Group>
        )}
      </Sheet>

      <Modal visible={resumeAsk} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setResumeAsk(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 22, padding: 20, width: '100%', maxWidth: 380, gap: 12 }}>
            <Text style={{ fontWeight: '900', fontSize: 18, color: '#111' }}>Resume previous live?</Text>
            <Text style={{ color: '#555', fontSize: 13, lineHeight: 19 }}>
              {message ?? 'Reconnect to the existing YouTube or Facebook live link, or start a new broadcast.'}
            </Text>
            <Pressable
              onPress={() => {
                setResumeAsk(false);
                void startFreshOrResumed('resume');
              }}
              style={{ backgroundColor: GREEN, paddingVertical: 13, borderRadius: 999, alignItems: 'center' }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>Yes, resume same link</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setResumeAsk(false);
                void startFreshOrResumed('new');
              }}
              style={{ backgroundColor: '#F0EFEA', paddingVertical: 13, borderRadius: 999, alignItems: 'center' }}
            >
              <Text style={{ color: '#111', fontWeight: '800', fontSize: 15 }}>Start new live</Text>
            </Pressable>
            <Pressable onPress={() => setResumeAsk(false)} style={{ paddingVertical: 6, alignItems: 'center' }}>
              <Text style={{ color: '#777', fontWeight: '700' }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={stopAsk} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setStopAsk(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 22, padding: 20, width: '100%', maxWidth: 380, gap: 12 }}>
            <Text style={{ fontWeight: '900', fontSize: 18, color: '#111' }}>Pause or end live?</Text>
            <Text style={{ color: '#555', fontSize: 13, lineHeight: 19 }}>
              Keep streaming the break slate so viewers can stay on this link, or end the broadcast.
            </Text>
            <Pressable
              onPress={() => {
                setStopAsk(false);
                toggleLiveBreak(!adsState.breakSlate);
              }}
              style={{ backgroundColor: '#101B3A', paddingVertical: 13, borderRadius: 999, alignItems: 'center' }}
            >
              <Text style={{ color: '#FFC93C', fontWeight: '800', fontSize: 15 }}>{adsState.breakSlate ? 'Continue match' : 'Pause and show break slate'}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setStopAsk(false);
                finishLive();
              }}
              style={{ backgroundColor: RED, paddingVertical: 13, borderRadius: 999, alignItems: 'center' }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>End match live</Text>
            </Pressable>
            <Pressable onPress={() => setStopAsk(false)} style={{ paddingVertical: 6, alignItems: 'center' }}>
              <Text style={{ color: '#777', fontWeight: '700' }}>Keep streaming</Text>
            </Pressable>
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


const pill = { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, height: 30, borderRadius: 15 } as const;
const pillText = { color: '#FFF', fontWeight: '800', fontSize: 12 } as const;
const label = { color: '#FFF', fontWeight: '700', fontSize: 10, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 } as const;

/** A round control with its name under it. */
function Tool({ icon, text, label: name, onPress, tone, active }: { icon?: keyof typeof Ionicons.glyphMap; text?: string; label: string; onPress: () => void; tone?: string; active?: boolean }) {
  return (
    <Pressable accessibilityLabel={name} hitSlop={4} onPress={onPress} style={({ pressed }) => ({ alignItems: 'center', gap: 2, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tone ?? (active ? '#FFC93C' : 'rgba(0,0,0,0.45)'), borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
        {icon ? <Ionicons name={icon} size={21} color={active && !tone ? '#111' : '#FFF'} /> : <Text style={{ color: active ? '#111' : '#FFF', fontWeight: '800', fontSize: 13 }}>{text}</Text>}
      </View>
      <Text style={label}>{name}</Text>
    </Pressable>
  );
}

/** A bottom sheet in the app's settings style, for the camera screen (works turned sideways). */
function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%', width: '100%', maxWidth: 620, alignSelf: 'center', overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <Text style={{ flex: 1, fontWeight: '800', fontSize: 19, color: c.text }}>{title}</Text>
            <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
              <Ionicons name="close" size={20} color={c.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** After the camera closes: the whole match (every recorded piece) as one video in the gallery. */
async function saveFullVideo(matchId: string): Promise<void> {
  const m = getMatch(matchId);
  const pieces = (m?.recordings ?? []).filter((r) => r.end && r.end > r.start);
  if (!m || !pieces.length) return;
  const plan = pieces.map((r) => ({ path: r.path, segments: [[0, (r.end ?? r.start) - r.start]] as [number, number][] }));
  const first = pieces[0]?.path ?? '';
  const dir = first.slice(0, first.lastIndexOf('/'));
  const out = await makeHighlightsMany(plan, `${dir}/full-match-${String(Date.now())}.mp4`);
  const perm = await MediaLibrary.requestPermissionsAsync(true).catch(() => null);
  // saveToLibraryAsync was removed from the main entry in expo-media-library 58 (it throws);
  // Asset.create is the replacement.
  if (perm?.granted) await MediaLibrary.Asset.create(`file://${out}`);
}
