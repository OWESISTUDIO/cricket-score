import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { loadPlan, type LivePlan } from '@/accounts/plan';
import { saveLiveSetup } from '@/accounts/saveSetup';
import { LiveSetup } from '@/camera/LiveSetup';
import { endPoll, startPoll, usePoll } from '@/live/poll';
import { usePro } from '@/pro/license';
import { getMatch } from '@/store/matches';
import { loadStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { BroadcastControls } from './BroadcastControls';
import { sendCameraControl, startCameraLive, stopCameraLive, useCamState } from './host';

/**
 * "Sirf scoring" on the owner's phone: where the camera phone's live goes (this phone's YouTube /
 * Facebook or stream keys), and start / stop. The camera phone can also ask; this phone answers.
 */
export function OwnerLivePanel({ matchId }: { matchId: string }) {
  const pro = usePro();
  const c = useColors();
  const cam = useCamState(matchId);
  const poll = usePoll(matchId);
  const [keys, setKeys] = useState<StreamKeys | null>(null);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [edit, setEdit] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const m = getMatch(matchId);

  useEffect(() => {
    void loadStreamKeys().then(async (k) => {
      setKeys(k);
      setPlan(await loadPlan({ youtube: !!k.youtube.trim(), facebook: !!k.facebook.trim() }));
    });
  }, []);

  const where = plan ? [plan.youtube !== 'off' ? 'YouTube' : '', plan.facebook !== 'off' ? 'Facebook' : ''].filter(Boolean).join(' + ') || 'nowhere yet' : '…';

  // Whether the camera phone was heard from in the last 2 minutes. Re-evaluated whenever the
  // panel re-renders on store updates; exact render purity is not needed for a freshness flag.
  // eslint-disable-next-line react-hooks/purity -- Date.now() here is a wall-clock freshness check, not render output that must be deterministic.
  const connected = cam.seenAt !== undefined && Date.now() - cam.seenAt < 120_000;

  return (
    <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, padding: space(4), gap: space(3) }}>
      <Text style={{ fontWeight: '800', fontSize: 16 }}>Camera phone live</Text>
      <Text style={{ color: c.muted, fontSize: 13 }}>Live aap ke account par jayega: {where}</Text>
      {cam.asked === 'request' && !cam.live ? <Text style={{ color: c.primary, fontWeight: '700' }}>The camera phone wants to go live…</Text> : null}
      {cam.problems?.length ? <Text style={{ color: c.danger }}>{cam.problems.join('\n')}</Text> : null}
      {note ? <Text style={{ color: c.danger }}>{note}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pressable onPress={() => setEdit(true)} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.surface2 }}>
          <Text style={{ fontWeight: '700' }}>Go live to</Text>
        </Pressable>
        {cam.live ? (
          <Pressable onPress={() => void stopCameraLive(matchId)} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.danger }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>■ End live</Text>
          </Pressable>
        ) : (
          <Pressable disabled={cam.preparing} onPress={() => (pro.active ? void startCameraLive(matchId) : router.push('/pro' as never))} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.good, opacity: cam.preparing ? 0.7 : 1 }}>
            {cam.preparing ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
            <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{cam.preparing ? 'Getting ready…' : m?.liveSession ? 'Resume camera phone live' : '● Start camera phone live'}</Text>
          </Pressable>
        )}
        {cam.live ? (
          <Pressable disabled={cam.preparing} onPress={() => (pro.active ? void startCameraLive(matchId) : router.push('/pro' as never))} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.surface2 }}>
            <Text style={{ fontWeight: '700' }}>{cam.preparing ? 'Checking live…' : 'Reconnect same live'}</Text>
          </Pressable>
        ) : null}
        {!cam.live && !cam.preparing && m?.liveSession && cam.problems?.length ? (
          <Pressable onPress={() => (pro.active ? void startCameraLive(matchId, true) : router.push('/pro' as never))} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.surface2 }}>
            <Text style={{ fontWeight: '700' }}>Start a new broadcast</Text>
          </Pressable>
        ) : null}
      </View>
      {cam.live ? <Text style={{ color: c.good, fontWeight: '700' }}>The camera phone has been told to go live.</Text> : null}

      <BroadcastControls
        match={m ?? null}
        catalog={cam.ads}
        send={(patch) => sendCameraControl(matchId, patch)}
        connected={connected}
        status={cam.seenAt ? 'Camera phone se live controls connect ho jayenge.' : 'Camera phone par Live camera kholen, phir controls connect honge.'}
        pollUi={{
          poll,
          onStart: (question, options) => startPoll(matchId, question, options),
          onEnd: () => endPoll(matchId),
        }}
        cameras={cam.cameras}
        angle={cam.angle}
        feed={cam.feed}
        feedFps={cam.feedFps}
        feedKbps={cam.feedKbps}
        onAngle={(angle) => sendCameraControl(matchId, { angle })}
      />

      <Modal visible={edit} transparent animationType="fade" onRequestClose={() => setEdit(false)}>
        {keys && plan ? (
          <LiveSetup
            keys={keys}
            plan={plan}
            title={m ? `${m.setup.teams[0].name} vs ${m.setup.teams[1].name}` : ''}
            onClose={() => setEdit(false)}
            onSave={async (k, pl) => {
              const { keysWarning } = await saveLiveSetup(k, pl);
              setKeys(k);
              setPlan(pl);
              setEdit(false);
              if (keysWarning) setNote(keysWarning);
            }}
          />
        ) : null}
      </Modal>
    </View>
  );
}
