import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { loadPlan, savePlan, type LivePlan } from '@/accounts/plan';
import { LiveSetup } from '@/camera/LiveSetup';
import { graphicsFor } from '@/camera/Graphics';
import { usePro } from '@/pro/license';
import { loadBroadcastAds, useBroadcastAds } from '@/store/broadcastAds';
import { getMatch, stateOf } from '@/store/matches';
import { loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { sendCameraControl, startCameraLive, stopCameraLive, useCamState } from './host';

/**
 * "Sirf scoring" on the owner's phone: where the camera phone's live goes (this phone's YouTube /
 * Facebook or stream keys), and start / stop. The camera phone can also ask; this phone answers.
 */
export function OwnerLivePanel({ matchId }: { matchId: string }) {
  const pro = usePro();
  const c = useColors();
  const cam = useCamState(matchId);
  const [keys, setKeys] = useState<StreamKeys | null>(null);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [edit, setEdit] = useState(false);
  const [graphic, setGraphic] = useState<string | null>(null);
  const [breakSlate, setBreakSlate] = useState(false);
  const [tickerOn, setTickerOn] = useState(false);
  const ads = useBroadcastAds();
  const [tickerDraft, setTickerDraft] = useState<string | null>(null);
  const [tickerPosition, setTickerPosition] = useState<'top' | 'bottom' | null>(null);
  const tickerText = tickerDraft ?? ads.tickerText;
  const tickerPos = tickerPosition ?? ads.tickerPos;
  const m = getMatch(matchId);
  const graphics = m ? graphicsFor(stateOf(m)) : [];
  const remoteGraphics = [
    { id: 'card', label: 'Scorecard' },
    ...graphics.filter(({ id }) => id !== 'card'),
  ];

  useEffect(() => {
    void loadBroadcastAds();
    void loadStreamKeys().then(async (k) => {
      setKeys(k);
      setPlan(await loadPlan({ youtube: !!k.youtube.trim(), facebook: !!k.facebook.trim() }));
    });
  }, []);

  const where = plan ? [plan.youtube !== 'off' ? 'YouTube' : '', plan.facebook !== 'off' ? 'Facebook' : ''].filter(Boolean).join(' + ') || 'nowhere yet' : '…';

  return (
    <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, padding: space(4), gap: space(3) }}>
      <Text style={{ fontWeight: '800', fontSize: 16 }}>Camera phone live</Text>
      <Text style={{ color: c.muted, fontSize: 13 }}>Live aap ke account par jayega: {where}</Text>
      {cam.asked === 'request' && !cam.live ? <Text style={{ color: c.primary, fontWeight: '700' }}>The camera phone wants to go live…</Text> : null}
      {cam.problems?.length ? <Text style={{ color: c.danger }}>{cam.problems.join('\n')}</Text> : null}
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

      <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3), gap: 8 }}>
        <Text style={{ fontWeight: '800', fontSize: 13, color: c.muted }}>Remote camera controls (Stream overlays)</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Pressable
            onPress={() => sendCameraControl(matchId, { replayAt: Date.now() })}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: '#6A1FB0' }}
          >
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>▶ Replay</Text>
          </Pressable>
          <Pressable
            onPress={() => sendCameraControl(matchId, { replayStopAt: Date.now() })}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface2 }}
          >
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 12 }}>Hide replay</Text>
          </Pressable>
          {remoteGraphics.map(({ id, label }) => {
            const on = graphic === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  const next = on ? null : id;
                  setGraphic(next);
                  sendCameraControl(matchId, { graphic: next });
                }}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.surface2 }}
              >
                <Text style={{ color: on ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>{on ? `${label} ✕` : label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => {
              const next = !breakSlate;
              setBreakSlate(next);
              sendCameraControl(matchId, { breakSlate: next });
            }}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: breakSlate ? '#101B3A' : c.surface2 }}
          >
            <Text style={{ color: breakSlate ? '#FFC93C' : c.text, fontWeight: '700', fontSize: 12 }}>
              {breakSlate ? 'Break slate ON ✕' : 'Break slate'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const next = !tickerOn;
              setTickerOn(next);
              sendCameraControl(matchId, { ticker: { on: next, text: tickerText, pos: tickerPos } });
            }}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: tickerOn ? c.good : c.surface2 }}
          >
            <Text style={{ color: tickerOn ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>
              {tickerOn ? 'Ticker ON' : 'Ticker OFF'}
            </Text>
          </Pressable>
        </View>
        {tickerOn ? (
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <TextInput
              value={tickerText}
              onChangeText={setTickerDraft}
              placeholder="Ticker text..."
              placeholderTextColor={c.muted}
              style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12, color: c.text, backgroundColor: c.surface2 }}
            />
            <Pressable
              onPress={() => sendCameraControl(matchId, { ticker: { on: true, text: tickerText, pos: tickerPos } })}
              style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.primary }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>Update</Text>
            </Pressable>
          </View>
        ) : null}
        {tickerOn ? (
          <Pressable onPress={() => {
            const pos = tickerPos === 'top' ? 'bottom' : 'top';
            setTickerPosition(pos);
            sendCameraControl(matchId, { ticker: { on: true, text: tickerText, pos } });
          }}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Ticker position · {tickerPos === 'top' ? 'Top' : 'Bottom'}</Text>
          </Pressable>
        ) : null}
        <Text style={{ fontWeight: '800' }}>Sponsor Ads</Text>
        {cam.ads?.ads.length ? (
          cam.ads.ads.map((ad) => {
            const active = cam.ads?.active === ad.id;
            return (
              <Pressable
                key={ad.id}
                accessibilityRole="button"
                accessibilityLabel={`${active ? 'Hide' : 'Show'} ${ad.name}`}
                onPress={() => {
                  if (!active) setBreakSlate(false);
                  sendCameraControl(matchId, { adPick: { id: active ? null : ad.id, at: Date.now() } });
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.surface2 }}
              >
                <Text numberOfLines={1} style={{ color: c.text, flex: 1 }}>{ad.name}</Text>
                <Text style={{ color: c.primary, fontWeight: '800' }}>{active ? 'Hide' : 'Show'}</Text>
              </Pressable>
            );
          })
        ) : (
          <Text style={{ color: c.muted, fontSize: 12 }}>Add an image or video under Graphics on the camera phone. It will appear here.</Text>
        )}
      </View>

      <Modal visible={edit} transparent animationType="fade" onRequestClose={() => setEdit(false)}>
        {keys && plan ? (
          <LiveSetup
            keys={keys}
            plan={plan}
            title={m ? `${m.setup.teams[0].name} vs ${m.setup.teams[1].name}` : ''}
            onClose={() => setEdit(false)}
            onSave={async (k, pl) => {
              await saveStreamKeys(k);
              await savePlan(pl);
              setKeys(k);
              setPlan(pl);
              setEdit(false);
            }}
          />
        ) : null}
      </Modal>
    </View>
  );
}
