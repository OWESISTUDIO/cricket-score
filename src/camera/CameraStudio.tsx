import { router } from 'expo-router';
import { failureText } from './failureText';
import { LiveSetup } from './LiveSetup';
import { OverlayCapture } from './OverlayCapture';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PermissionsAndroid, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '@/ui/Text';
import { LiveStudioView, type LiveStatusEvent } from '../../modules/live-studio';
import { deliveries, momentFor, scoreModel } from '@/design/scoreModel';
import { ScoringPanel } from '@/scoring/ScoringPanel';
import { useVoiceCommentary, useVoicePrefs, setVoicePrefs } from '@/scoring/Voice';
import { stateOf, type StoredMatch } from '@/store/matches';
import { ingestUrls, loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { facebookSaved, loadPlan, savePlan, youTubeToken, type LivePlan } from '@/accounts/auth';
import { AccountError, accountText } from '@/accounts/errors';
import { startFacebook } from '@/accounts/facebookApi';
import { startYouTube, type LiveSession } from '@/accounts/youtubeApi';

type Dest = 'youtube' | 'facebook';
type DestState = LiveStatusEvent['state'] | 'off';

/**
 * Live + scoring on one phone, no laptop: camera, burned-in scoreboard and two RTMP connections
 * (YouTube and Facebook) all run natively. The scoring drawer opens on top while the stream
 * keeps going underneath.
 */
export function CameraStudio({ match }: { match: StoredMatch }) {
  const state = useMemo(() => stateOf(match), [match]);
  const model = useMemo(() => scoreModel(state, match.designId, match.teamColours), [state, match.designId, match.teamColours]);
  const voice = useVoicePrefs();
  useVoiceCommentary(match.setup, match.events);
  const [granted, setGranted] = useState(Platform.OS !== 'android');
  const [keys, setKeys] = useState<StreamKeys | null>(null);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [title, setTitle] = useState(`${match.setup.teams[0].name} vs ${match.setup.teams[1].name}`);
  const [editKeys, setEditKeys] = useState(false);
  // The addresses the stream is sent to, fixed when "Live" is pressed (accounts make new ones).
  const [liveUrls, setLiveUrls] = useState<[string, string]>(['', '']);
  const [preparing, setPreparing] = useState(false);
  const sessions = useRef<LiveSession[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [scoring, setScoring] = useState(true);
  const [dest, setDest] = useState<Record<Dest, DestState>>({ youtube: 'off', facebook: 'off' });
  const [message, setMessage] = useState<string | null>(null);
  // The app-drawn scoreboard picture for the stream (null → native painter draws the bar).
  const [overlayImage, setOverlayImage] = useState<string | null>(null);
  const onImage = useCallback((uri: string | null) => setOverlayImage(uri), []);
  const { width: winW, height: winH } = useWindowDimensions();
  const upright = winH > winW;

  // A celebration id that changes only when a new 4 / 6 / wicket is added (never on undo).
  const count = deliveries(state);
  const seen = useRef(count);
  const [celebration, setCelebration] = useState('');
  useEffect(() => {
    const forward = count > seen.current;
    seen.current = count;
    const c = forward ? momentFor(state, model.palette) : null;
    if (c) setCelebration(JSON.stringify({ id: `${String(count)}-${String(Date.now())}`, ...c }));
  }, [count, state, model.palette]);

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

  /**
   * Works out where the video goes: a stream key is used as it is; a connected account first
   * creates the live on YouTube / Facebook. One platform failing never stops the other.
   */
  async function goLive() {
    if (preparing || !plan || !keys) return;
    if (plan.youtube === 'off' && plan.facebook === 'off') {
      setEditKeys(true);
      return;
    }
    setPreparing(true);
    setMessage(null);
    const u: [string, string] = ['', ''];
    const made: LiveSession[] = [];
    const problems: string[] = [];
    const keyed = ingestUrls(keys);
    if (plan.youtube === 'key') u[0] = keyed[0];
    if (plan.facebook === 'key') u[1] = keyed[1];
    if (plan.youtube === 'account') {
      try {
        const s = await startYouTube(await youTubeToken(), { title, privacy: plan.privacy });
        made.push(s);
        u[0] = s.url;
      } catch (e) {
        problems.push(accountText('YouTube', e));
      }
    }
    if (plan.facebook === 'account') {
      try {
        const target = (await facebookSaved()).find((t) => t.id === plan.fbTargetId);
        if (!target) throw new AccountError('no-target');
        const s = await startFacebook(target, title);
        made.push(s);
        u[1] = s.url;
      } catch (e) {
        problems.push(accountText('Facebook', e));
      }
    }
    sessions.current = made;
    setPreparing(false);
    if (problems.length) setMessage(problems.join('\n'));
    if (!u[0] && !u[1]) {
      if (!problems.length) setEditKeys(true);
      return;
    }
    setLiveUrls(u);
    setStreaming(true);
  }

  function stop() {
    setStreaming(false);
    const ending = sessions.current;
    sessions.current = [];
    for (const s of ending) void s.end();
  }

  if (!granted) {
    return (
      <Center>
        <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center' }}>Camera aur mic ki ijazat chahiye</Text>
        <Text style={{ color: '#AAA', textAlign: 'center', marginTop: 8 }}>Phone ki Settings → Apps → Cricket with Moosa → Permissions.</Text>
      </Center>
    );
  }

  const anyLive = dest.youtube === 'live' || dest.facebook === 'live';
  const badge = (d: Dest) => {
    if (!plan || plan[d] === 'off') return '—';
    const s = dest[d];
    return s === 'live' ? 'LIVE' : s === 'connecting' || s === 'retrying' ? '…' : s === 'failed' ? '!' : '○';
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <LiveStudioView
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        urls={liveUrls}
        streaming={streaming}
        facing={facing}
        overlay={JSON.stringify(model)}
        overlayImage={overlayImage ?? ''}
        celebration={celebration}
        onStatus={(e) => {
          const s = e.nativeEvent;
          if (s.state !== 'preview') setDest((d) => ({ ...d, [s.destination]: s.state }));
          if (s.state === 'failed' && s.message) setMessage(`${s.destination === 'youtube' ? 'YouTube' : 'Facebook'}: ${failureText(s.message)}`);
          if (s.state === 'live') setMessage(null);
        }}
      />

      <OverlayCapture state={state} designId={match.designId} teamColours={match.teamColours} upright={upright} onImage={onImage} />

      <View style={{ position: 'absolute', top: 12, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ctl label="←" onPress={() => router.back()} />
        <Badge text={`YT ${badge('youtube')}`} live={dest.youtube === 'live'} />
        <Badge text={`FB ${badge('facebook')}`} live={dest.facebook === 'live'} />
        <View style={{ flex: 1 }} />
        <Ctl label="⟲" onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} />
        <Ctl label="Jagah" onPress={() => setEditKeys(true)} />
        <Ctl label={voice.on ? "Aawaz on" : "Aawaz off"} tone={voice.on ? "#D10F25" : undefined} onPress={() => setVoicePrefs({ on: !voice.on })} />
        {streaming ? (
          <Ctl label="■ Band" tone="#E5383B" onPress={stop} />
        ) : (
          <Ctl label={preparing ? 'Tayyari…' : '● Live'} tone="#1E7A4C" onPress={() => void goLive()} />
        )}
      </View>
      {message ? (
        <View style={{ position: 'absolute', top: 62, left: 10, right: 10, backgroundColor: 'rgba(194,65,45,0.92)', padding: 10, borderRadius: 12 }}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{message}</Text>
        </View>
      ) : null}
      {streaming && !anyLive ? (
        <View style={{ position: 'absolute', top: 62, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 }}>
          <Text style={{ color: '#FFCC00', fontWeight: '800' }}>Jor raha hai…</Text>
        </View>
      ) : null}

      {scoring ? (
        <View style={{ position: 'absolute', right: 0, bottom: 0, top: 110, width: '46%', minWidth: 300, backgroundColor: 'rgba(12,20,17,0.93)', borderTopLeftRadius: 20 }}>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: '#ECF3EE', fontWeight: '900', fontSize: 17, flex: 1 }}>Scoring</Text>
              <Ctl label="Chhupayein ▸" onPress={() => setScoring(false)} />
            </View>
            <ScoringPanel match={match} state={state} compact />
          </ScrollView>
        </View>
      ) : (
        <View style={{ position: 'absolute', right: 14, bottom: 18 }}>
          <Ctl label="Scoring" tone="#D10F25" big onPress={() => setScoring(true)} />
        </View>
      )}

      {editKeys && keys && plan ? (
        <LiveSetup
          keys={keys}
          plan={plan}
          title={title}
          onClose={() => setEditKeys(false)}
          onSave={async (k, pl, name) => {
            await saveStreamKeys(k);
            await savePlan(pl);
            setKeys(k);
            setPlan(pl);
            setTitle(name);
            setEditKeys(false);
          }}
        />
      ) : null}
    </View>
  );
}


function Center({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 24 }}>{children}</View>;
}

function Badge({ text, live }: { text: string; live: boolean }) {
  return (
    <View style={{ backgroundColor: live ? '#E5383B' : 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }}>
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>{text}</Text>
    </View>
  );
}

function Ctl({ label, onPress, tone, big }: { label: string; onPress: () => void; tone?: string; big?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ backgroundColor: tone ?? 'rgba(0,0,0,0.55)', paddingHorizontal: big ? 20 : 12, paddingVertical: big ? 14 : 8, borderRadius: 999, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: big ? 17 : 14 }}>{label}</Text>
    </Pressable>
  );
}
