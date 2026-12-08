import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { graphicsFor } from '@/camera/Graphics';
import { oversText } from '@/engine/replay';
import { feedQualityLabel, TWO_CAMERAS_SHORT, type CameraAngle } from '@/live/cameraAngles';
import { PollHostControls } from '@/live/PollControls';
import type { PollSnapshot } from '@/live/sync';
import { loadBroadcastAds, setGraphicSoundsOn, useBroadcastAds } from '@/store/broadcastAds';
import { stateOf, type StoredMatch } from '@/store/matches';
import { Toggle } from '@/ui/SettingsKit';
import { Text, TextInput } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';
import type { CameraAdCatalog, CameraControl } from './protocol';

/**
 * The broadcast panel a scorer (this phone, or a joined phone) works while a match is
 * live: grouped like the camera screen — a status header, then Broadcast / Graphics /
 * Stream settings / Sponsor Ads / Cameras / Poll sections of tidy rows, never a pile
 * of pills. Presentation only: every control sends exactly what it sent before.
 */

function Section({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  const c = useColors();
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.line, paddingTop: first ? 0 : space(4), gap: 8 }}>
      <Text style={{ fontWeight: '800', fontSize: 12, letterSpacing: 1.1, color: c.muted }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

/** One tidy list row: icon, label, optional line under it, and a right-hand state/action. */
function ListRow({ icon, label, sub, right, onPress, active }: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
  right?: ReactNode;
  onPress?: () => void;
  /** The on-air / selected look: pale red wash, red label. */
  active?: boolean;
}) {
  const c = useColors();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md, backgroundColor: active ? c.primarySoft : c.surface2 }}>
      {icon ? <Ionicons name={icon} size={18} color={active ? c.primary : c.muted} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: active ? c.primary : c.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
        {sub ? <Text style={{ color: c.muted, fontSize: 11, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      {body}
    </Pressable>
  ) : body;
}

function OnAirChip() {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 10, letterSpacing: 0.6 }}>ON AIR</Text>
    </View>
  );
}

/** The picked option in a radio-style list (sponsor logo), where "on air" would be the wrong word. */
function SelectedChip() {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.text, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 10, letterSpacing: 0.6 }}>SELECTED</Text>
    </View>
  );
}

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
  // setting is the truth; this row is this phone's last ask, like breakSlate).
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
  const state = m ? stateOf(m) : null;
  const graphics = state ? graphicsFor(state) : [];
  const remoteGraphics = [
    { id: 'card', label: 'Scorecard', icon: 'list-outline' as const },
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

  // Header facts: the score as it stands, whether the match is live, and how the
  // camera-phone link looks — the three things a scorer checks before touching a control.
  const inn = state?.current;
  const scoreLine = m && state && inn
    ? `${m.setup.teams[inn.batting].name} ${inn.runs}/${inn.wickets} (${oversText(inn.legalBalls, m.setup.rules.ballsPerOver)} ov)`
    : null;
  const liveState = state?.result ? 'Finished' : m?.startedAt ? 'LIVE' : 'Not started';
  const connectionLine = status ?? (connected ? 'Camera phone connected' : 'Camera phone se connect ho raha hai…');

  return (
  <View style={{ gap: space(4) }}>
    {/* Header: score + live state + camera-phone connection. */}
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontWeight: '800', fontSize: 15, color: c.text, flex: 1, minWidth: 0 }} numberOfLines={1}>
          {scoreLine ?? m?.setup.title ?? 'Broadcast controls'}
        </Text>
        {liveState === 'LIVE' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.dangerSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.danger }} />
            <Text style={{ color: c.danger, fontWeight: '800', fontSize: 10, letterSpacing: 0.6 }}>LIVE</Text>
          </View>
        ) : (
          <Text style={{ color: c.muted, fontWeight: '700', fontSize: 11 }}>{liveState}</Text>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: connected ? c.good : c.danger }} />
        <Text style={{ color: c.muted, fontSize: 12, flex: 1 }}>{connectionLine}</Text>
      </View>
    </View>

    <Section title="Broadcast" first>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Replay"
          onPress={() => send({ replayAt: Date.now() })}
          style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: radius.md, backgroundColor: '#6A1FB0', opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>▶ Replay</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide replay"
          onPress={() => send({ replayStopAt: Date.now() })}
          style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: radius.md, backgroundColor: c.surface2, opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>Hide replay</Text>
        </Pressable>
      </View>
    </Section>

    <Section title="Graphics">
      {remoteGraphics.map(({ id, label, icon }) => {
        const on = graphic === id;
        return (
          <ListRow
            key={id}
            icon={icon}
            label={label}
            active={on}
            onPress={() => {
              const next = on ? null : id;
              setGraphic(next);
              send({ graphic: next });
            }}
            right={on ? <OnAirChip /> : <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>Show</Text>}
          />
        );
      })}
      <ListRow
        icon="pause-circle-outline"
        label="Break slate"
        active={breakSlate}
        onPress={() => {
          const next = !breakSlate;
          setBreakSlate(next);
          send({ breakSlate: next });
        }}
        right={breakSlate ? <OnAirChip /> : <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>Show</Text>}
      />
    </Section>

    <Section title="Stream settings">
      <ListRow
        icon="text-outline"
        label="Ticker"
        right={<Toggle value={tickerOn} onChange={(next) => {
          setTickerOn(next);
          send({ ticker: { on: next, text: tickerText, pos: tickerPos } });
        }} />}
      />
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
            accessibilityRole="button"
            accessibilityLabel="Update ticker"
            onPress={() => send({ ticker: { on: true, text: tickerText, pos: tickerPos } })}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.primary }}
          >
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>Update</Text>
          </Pressable>
        </View>
      ) : null}
      {tickerOn ? (
        <ListRow
          icon="swap-vertical-outline"
          label="Ticker position"
          right={<Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>{tickerPos === 'top' ? 'Top' : 'Bottom'}</Text>}
          onPress={() => {
            const pos = tickerPos === 'top' ? 'bottom' : 'top';
            setTickerPosition(pos);
            send({ ticker: { on: true, text: tickerText, pos } });
          }}
        />
      ) : null}
      {/* Graphic whooshes are a setting of this phone's broadcast store: the
          camera phone reads it and its native side plays (or skips) the sounds
          in the stream. The phone's own speaker never makes them. */}
      <ListRow
        icon="volume-high-outline"
        label="Graphic sounds"
        right={<Toggle value={ads.graphicSoundsOn} onChange={(next) => setGraphicSoundsOn(next)} />}
      />
      <ListRow
        icon="flag-outline"
        label="End-of-over graphic"
        right={<Toggle value={overGraphic} onChange={(next) => {
          setOverGraphic(next);
          send({ endOfOver: next });
        }} />}
      />
      <ListRow
        icon="sparkles-outline"
        label="Break highlights"
        sub="Plays on the break slate"
        right={<Toggle value={breakHl} onChange={(next) => {
          setBreakHl(next);
          send({ breakHighlights: next });
        }} />}
      />
      <ListRow
        icon="trophy-outline"
        label="Tournament scores in ticker"
        right={<Toggle value={tickerScoresOn} onChange={(next) => {
          setTickerScoresOn(next);
          send({ tickerScores: next });
        }} />}
      />
    </Section>

    <Section title="Sponsor Ads">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: c.muted, fontSize: 12, flex: 1 }}>Ads from the camera phone, shown on the stream from here.</Text>
        {loadingAds ? <ActivityIndicator size="small" color={c.primary} /> : null}
        {refreshCatalog ? <Pressable accessibilityRole="button" accessibilityLabel="Refresh ads" onPress={() => void refreshCatalog()}><Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>Refresh</Text></Pressable> : null}
      </View>
      {error ? <Text style={{ color: c.danger, fontSize: 12 }}>{error}</Text> : null}
      {catalog?.ads.length ? (
        catalog.ads.map((ad) => {
          const active = catalog?.active === ad.id;
          return (
            <ListRow
              key={ad.id}
              icon={ad.kind === 'image' ? 'image-outline' : 'videocam-outline'}
              label={ad.name}
              active={active}
              onPress={() => {
                if (!active) setBreakSlate(false);
                send({ adPick: { id: active ? null : ad.id, at: Date.now() } });
              }}
              right={active ? <OnAirChip /> : <Text style={{ color: c.primary, fontWeight: '800', fontSize: 12 }}>Show</Text>}
            />
          );
        })
      ) : (
        <Text style={{ color: c.muted, fontSize: 12 }}>Add an image or video under Graphics on the camera phone. It will appear here.</Text>
      )}
      {catalog?.ads.some((ad) => ad.kind === 'image') ? (
        <>
          <Text style={{ fontWeight: '800', fontSize: 13, color: c.text, marginTop: 4 }}>Sponsor logo (corner)</Text>
          <ListRow
            icon="eye-off-outline"
            label="Off"
            active={bugId === null}
            onPress={() => {
              setBugId(null);
              send({ sponsorBug: { id: null, corner: bugCorner } });
            }}
            right={bugId === null ? <SelectedChip /> : undefined}
          />
          {catalog.ads
            .filter((ad) => ad.kind === 'image')
            .map((ad) => {
              const on = bugId === ad.id;
              return (
                <ListRow
                  key={ad.id}
                  icon="image-outline"
                  label={ad.name}
                  active={on}
                  onPress={() => {
                    setBugId(ad.id);
                    send({ sponsorBug: { id: ad.id, corner: bugCorner } });
                  }}
                  right={on ? <SelectedChip /> : undefined}
                />
              );
            })}
          <ListRow
            icon="locate-outline"
            label="Logo corner"
            right={<Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>{bugCorner === 'tl' ? 'Top left' : 'Top right'}</Text>}
            onPress={() => {
              const corner = bugCorner === 'tl' ? 'tr' : 'tl';
              setBugCorner(corner);
              send({ sponsorBug: { id: bugId, corner } });
            }}
          />
        </>
      ) : null}
    </Section>

    {cameras?.length ? (
      <Section title="Cameras">
        {([1, 2] as const).map((n) => {
          const cam = cameras.find((p) => p.role === (n === 1 ? 'main' : 'second'));
          if (!cam) return null;
          const live = angle === n;
          return (
            <ListRow
              key={n}
              icon="videocam-outline"
              label={`Camera ${n}`}
              sub={n === 2 ? (feed === 'connected' ? 'Second angle — linked' : feed === 'lost' ? 'Second angle — link lost' : 'Second angle') : 'Main camera'}
              active={live}
              onPress={() => onAngle?.(n)}
              right={live ? <OnAirChip /> : <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>Use</Text>}
            />
          );
        })}
        {feed === 'connected' ? (
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {`Camera 2 link: ${feedQualityLabel[(feedFps ?? 0) >= 20 ? 'good' : (feedFps ?? 0) >= 8 ? 'weak' : 'lost']}${feedFps ? ` · ${String(feedFps)} fps` : ''}${feedKbps ? ` · ${String(feedKbps)} kbps` : ''}`}
          </Text>
        ) : feed === 'lost' ? (
          <Text style={{ color: c.danger, fontSize: 12 }}>Camera 2 link lost — the stream is on Camera 1. Move Camera 2 closer, or keep it in sight of Camera 1.</Text>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 12 }}>{TWO_CAMERAS_SHORT}</Text>
      </Section>
    ) : null}

    {/* Viewer poll: the host starts/ends it here; votes are tallied on the owner's
        phone and ride the public snapshot back to every viewer. */}
    {m && pollUi ? (
      <Section title="Viewer poll">
        <PollHostControls
          poll={pollUi.poll}
          teams={[m.setup.teams[0].name, m.setup.teams[1].name]}
          onStart={pollUi.onStart}
          onEnd={pollUi.onEnd}
        />
      </Section>
    ) : null}
  </View>
  );
}
