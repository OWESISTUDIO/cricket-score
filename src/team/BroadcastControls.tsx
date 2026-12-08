import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { graphicsFor } from '@/camera/Graphics';
import { feedQualityLabel, TWO_CAMERAS_SHORT, type CameraAngle } from '@/live/cameraAngles';
import { PollHostControls } from '@/live/PollControls';
import type { PollSnapshot } from '@/live/sync';
import { loadBroadcastAds, setGraphicSoundsOn, useBroadcastAds } from '@/store/broadcastAds';
import { stateOf, type StoredMatch } from '@/store/matches';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import { TeamChat } from './TeamChatPanel';
import type { CameraAdCatalog, CameraControl } from './protocol';

export function BroadcastControls({ match: m, catalog, send, refreshCatalog, connected, status, cameras, angle, feed, feedFps, feedKbps, onAngle, pollUi }: {
  match: StoredMatch | null;
  catalog?: CameraAdCatalog | null;
  send: (control: CameraControl) => void;
  /**
   * Viewer poll controls, when the caller can run them: the owner's phone works
   * its own poll store, a remote scorer asks the owner's phone over the signed
   * command channel. Absent = no poll section (e.g. a camera-only surface).
   */
  pollUi?: {
    poll: PollSnapshot | null;
    onStart: (question: string, options: string[]) => Promise<string | null> | string | null;
    onEnd: () => void;
  };
  refreshCatalog?: () => Promise<CameraAdCatalog | null>;
  connected?: boolean;
  status?: string | null;
  /** The camera phones the owner has heard from (Camera 1 / Camera 2). */
  cameras?: { id: string; role: 'main' | 'second' }[];
  /** Which angle is live on the stream. */
  angle?: CameraAngle;
  /** How the second camera's link is doing (main camera's report). */
  feed?: 'connected' | 'connecting' | 'lost' | 'off';
  /** Measured second-feed frames/s and kilobits/s (main camera's report). */
  feedFps?: number;
  feedKbps?: number;
  /** Switch the live angle (scorer / owner tap). */
  onAngle?: (angle: CameraAngle) => void;
}) {
  const c = useColors();
  const [graphic, setGraphic] = useState<string | null>(null);
  const [bugId, setBugId] = useState<string | null>(null);
  const [bugCorner, setBugCorner] = useState<'tl' | 'tr'>('tr');
  const [breakSlate, setBreakSlate] = useState(false);
  // The end-of-over graphic's auto-show switch (the camera phone's persisted
  // setting is the truth; this chip is this phone's last ask, like breakSlate).
  const [overGraphic, setOverGraphic] = useState(true);
  // Break highlights (item 33): while the slate is up, the break cycles into
  // the finished innings' highlights reel. Default off, like the setting.
  const [breakHl, setBreakHl] = useState(false);
  // Tournament scores in the ticker (item 51). Default off, like the setting.
  const [tickerScoresOn, setTickerScoresOn] = useState(false);
  const [tickerOn, setTickerOn] = useState(false);
  const ads = useBroadcastAds();
  const [tickerDraft, setTickerDraft] = useState<string | null>(null);
  const [tickerPosition, setTickerPosition] = useState<'top' | 'bottom' | null>(null);
  const tickerText = tickerDraft ?? ads.tickerText;
  const tickerPos = tickerPosition ?? ads.tickerPos;
  const [loadingAds, setLoadingAds] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const graphics = m ? graphicsFor(stateOf(m)) : [];
  const remoteGraphics = [
    { id: 'card', label: 'Scorecard' },
    ...graphics.filter(({ id }) => id !== 'card'),
  ];

  useEffect(() => {
    void loadBroadcastAds();
  }, []);

  useEffect(() => {
    if (!refreshCatalog || !connected) return;
    let active = true;
    const refresh = () => {
      setLoadingAds(true);
      void refreshCatalog().then((result) => {
        if (active && !result) setError('Camera se ads list nahi mili. Camera screen khuli aur online rakhein.');
        else if (active) setError(null);
      }).finally(() => {
        if (active) setLoadingAds(false);
      });
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [connected, refreshCatalog]);

  return (
  <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3), gap: 8 }}>
    <Text style={{ fontWeight: '800', fontSize: 13, color: c.muted }}>Stream overlays</Text>
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      <Pressable
        onPress={() => send({ replayAt: Date.now() })}
        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: '#6A1FB0' }}
      >
        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>▶ Replay</Text>
      </Pressable>
      <Pressable
        onPress={() => send({ replayStopAt: Date.now() })}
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
              send({ graphic: next });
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
          send({ breakSlate: next });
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
          send({ ticker: { on: next, text: tickerText, pos: tickerPos } });
        }}
        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: tickerOn ? c.good : c.surface2 }}
      >
        <Text style={{ color: tickerOn ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>
          {tickerOn ? 'Ticker ON' : 'Ticker OFF'}
        </Text>
      </Pressable>
      {/* Graphic whooshes are a setting of this phone's broadcast store: the
          camera phone reads it and its native side plays (or skips) the sounds
          in the stream. The phone's own speaker never makes them. */}
      <Pressable
        onPress={() => setGraphicSoundsOn(!ads.graphicSoundsOn)}
        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: ads.graphicSoundsOn ? c.good : c.surface2 }}
      >
        <Text style={{ color: ads.graphicSoundsOn ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>
          {ads.graphicSoundsOn ? 'Graphic sounds ON' : 'Graphic sounds OFF'}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => {
          const next = !overGraphic;
          setOverGraphic(next);
          send({ endOfOver: next });
        }}
        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: overGraphic ? '#101B3A' : c.surface2 }}
      >
        <Text style={{ color: overGraphic ? '#FFC93C' : c.text, fontWeight: '700', fontSize: 12 }}>
          {overGraphic ? 'End-of-over graphic ON' : 'End-of-over graphic OFF'}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => {
          const next = !breakHl;
          setBreakHl(next);
          send({ breakHighlights: next });
        }}
        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: breakHl ? '#101B3A' : c.surface2 }}
      >
        <Text style={{ color: breakHl ? '#FFC93C' : c.text, fontWeight: '700', fontSize: 12 }}>
          {breakHl ? 'Break highlights ON' : 'Break highlights OFF'}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => {
          const next = !tickerScoresOn;
          setTickerScoresOn(next);
          send({ tickerScores: next });
        }}
        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: tickerScoresOn ? '#101B3A' : c.surface2 }}
      >
        <Text style={{ color: tickerScoresOn ? '#FFC93C' : c.text, fontWeight: '700', fontSize: 12 }}>
          {tickerScoresOn ? 'Tournament scores in ticker ON' : 'Tournament scores in ticker OFF'}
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
          onPress={() => send({ ticker: { on: true, text: tickerText, pos: tickerPos } })}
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
        send({ ticker: { on: true, text: tickerText, pos } });
      }}>
        <Text style={{ color: c.primary, fontWeight: '700' }}>Ticker position · {tickerPos === 'top' ? 'Top' : 'Bottom'}</Text>
      </Pressable>
    ) : null}
    {status ? <Text style={{ color: c.muted, fontSize: 12 }}>{status}</Text> : null}
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ fontWeight: '800', flex: 1 }}>Sponsor Ads</Text>
      {loadingAds ? <ActivityIndicator size="small" color={c.primary} /> : null}
      {refreshCatalog ? <Pressable onPress={() => void refreshCatalog()}><Text style={{ color: c.primary }}>Refresh</Text></Pressable> : null}
    </View>
    {error ? <Text style={{ color: c.danger, fontSize: 12 }}>{error}</Text> : null}
    {catalog?.ads.length ? (
      catalog.ads.map((ad) => {
        const active = catalog?.active === ad.id;
        return (
          <Pressable
            key={ad.id}
            accessibilityRole="button"
            accessibilityLabel={`${active ? 'Hide' : 'Show'} ${ad.name}`}
            onPress={() => {
              if (!active) setBreakSlate(false);
              send({ adPick: { id: active ? null : ad.id, at: Date.now() } });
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
    {catalog?.ads.some((ad) => ad.kind === 'image') ? (
      <View style={{ gap: 6 }}>
        <Text style={{ fontWeight: '800' }}>Sponsor logo (corner)</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Pressable
            onPress={() => {
              setBugId(null);
              send({ sponsorBug: { id: null, corner: bugCorner } });
            }}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: bugId === null ? c.primary : c.surface2 }}
          >
            <Text style={{ color: bugId === null ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>Off</Text>
          </Pressable>
          {catalog.ads
            .filter((ad) => ad.kind === 'image')
            .map((ad) => {
              const on = bugId === ad.id;
              return (
                <Pressable
                  key={ad.id}
                  onPress={() => {
                    setBugId(ad.id);
                    send({ sponsorBug: { id: ad.id, corner: bugCorner } });
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.surface2 }}
                >
                  <Text style={{ color: on ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>{ad.name}</Text>
                </Pressable>
              );
            })}
          <Pressable
            onPress={() => {
              const corner = bugCorner === 'tl' ? 'tr' : 'tl';
              setBugCorner(corner);
              send({ sponsorBug: { id: bugId, corner } });
            }}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface2 }}
          >
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 12 }}>{bugCorner === 'tl' ? 'Top left' : 'Top right'}</Text>
          </Pressable>
        </View>
      </View>
    ) : null}
    {cameras?.length ? (
      <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3), gap: 8 }}>
        <Text style={{ fontWeight: '800' }}>Cameras</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {([1, 2] as const).map((n) => {
            const cam = cameras.find((p) => p.role === (n === 1 ? 'main' : 'second'));
            if (!cam) return null;
            const live = angle === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`Camera ${n}${live ? ' (live)' : ''}`}
                onPress={() => onAngle?.(n)}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: live ? c.primary : c.surface2 }}
              >
                <Text style={{ color: live ? '#FFF' : c.text, fontWeight: '700', fontSize: 12 }}>
                  {`Cam ${n}${live ? ' · LIVE' : ''}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {feed === 'connected' ? (
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {`Camera 2 link: ${feedQualityLabel[(feedFps ?? 0) >= 20 ? 'good' : (feedFps ?? 0) >= 8 ? 'weak' : 'lost']}${feedFps ? ` · ${String(feedFps)} fps` : ''}${feedKbps ? ` · ${String(feedKbps)} kbps` : ''}`}
          </Text>
        ) : feed === 'lost' ? (
          <Text style={{ color: c.danger, fontSize: 12 }}>Camera 2 link lost — the stream is on Camera 1. Move Camera 2 closer, or keep it in sight of Camera 1.</Text>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 12 }}>{TWO_CAMERAS_SHORT}</Text>
      </View>
    ) : null}
    {/* Viewer poll: the host starts/ends it here; votes are tallied on the owner's
        phone and ride the public snapshot back to every viewer. */}
    {m && pollUi ? (
      <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3) }}>
        <PollHostControls
          poll={pollUi.poll}
          teams={[m.setup.teams[0].name, m.setup.teams[1].name]}
          onStart={pollUi.onStart}
          onEnd={pollUi.onEnd}
        />
      </View>
    ) : null}
    {/* Private team chat with the camera phone — its own MQTT topic, never shown to viewers or on the stream. */}
    {m ? (
      <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: space(3) }}>
        <TeamChat code={m.liveCode} role="scorer" />
      </View>
    ) : null}
  </View>
  );
}
