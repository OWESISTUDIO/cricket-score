import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/ui/Text';
import type { MatchState } from '@/engine/types';
import { logoImageSource } from '@/team/defaultLogos';
import { readableOn } from './themes';
import { CONDENSED, TABULAR } from './type';
import { deliveries, momentFor, scoreModel, type Chip, type Moment, type RotFact, type ScoreModel, type StripItem } from './scoreModel';

/**
 * The broadcast scoreboard, in the match's design and team colours: a slanted team block, the
 * score, both batters, the bowler and this over, with a thin information strip underneath (rates,
 * target, partnership). Wide screens get one bar; phones get two rows so nothing is cut off.
 */
export function ScoreBar({
  state,
  designId,
  teamColours,
  still,
  venue,
}: {
  state: MatchState;
  designId: string;
  teamColours: [string, string];
  /** No big-moment sweep (the stream picture is still; the stream plays its own sweep). */
  still?: boolean;
  /** Where the match is played, for the designs that carry it (Grand Broadcast). */
  venue?: string | null;
}) {
  const m = scoreModel(state, designId, teamColours, venue);
  const [width, setWidth] = useState(0);
  const narrow = width > 0 && width < 620;

  const body =
    m.layout === 'pills' ? (
      <Pills m={m} narrow={narrow} />
    ) : m.layout === 'ticker' ? (
      <Ticker m={m} narrow={narrow} />
    ) : m.layout === 'corner' ? (
      <Corner m={m} />
    ) : m.layout === 'angled' ? (
      <Angled m={m} narrow={narrow} />
    ) : m.layout === 'glass' ? (
      <Glass m={m} narrow={narrow} />
    ) : m.layout === 'split' ? (
      <Split m={m} narrow={narrow} />
    ) : m.layout === 'stack' ? (
      <Stack m={m} />
    ) : m.layout === 'minimal' ? (
      <Minimal m={m} />
    ) : m.layout === 'tab' ? (
      <Tab m={m} narrow={narrow} />
    ) : m.layout === 'ribbon' ? (
      <Ribbon m={m} narrow={narrow} />
    ) : m.layout === 'neonline' ? (
      <NeonLine m={m} narrow={narrow} />
    ) : m.layout === 'blocks' ? (
      <Blocks m={m} />
    ) : m.layout === 'badge' ? (
      <Badge m={m} narrow={narrow} />
    ) : m.layout === 'bug' ? (
      <Bug m={m} />
    ) : m.layout === 'lowerthird' ? (
      <LowerThird m={m} narrow={narrow} />
    ) : m.layout === 'gradient' ? (
      <Gradient m={m} narrow={narrow} />
    ) : m.layout === 'tvbug' ? (
      // The bug is a wide TV bar; on a narrow phone it falls back to the two-row bar.
      narrow ? (
        <Narrow m={m} />
      ) : (
        <TvBug m={m} />
      )
    ) : m.layout === 'probug' ? (
      <ProBug m={m} narrow={narrow} />
    ) : m.layout === 'glassleague' ? (
      <GlassLeague m={m} narrow={narrow} />
    ) : m.layout === 'grand' ? (
      <Grand m={m} narrow={narrow} />
    ) : narrow ? (
      <Narrow m={m} />
    ) : (
      <Wide m={m} />
    );
  return (
    <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {still ? null : <Sweep state={state} model={m} width={width} />}
      <MotionCtx.Provider value={!still}>
        {body}
        {NO_STRIP.has(m.layout) ? null : <Strip m={m} />}
      </MotionCtx.Provider>
    </View>
  );
}

/** Whether the bar may move: the fact rotator and the bowler-change animation run on the
 * live bar, but a `still` bar (a captured overlay image, a design thumbnail) must sit
 * frozen, or a capture could catch a fact — or a bowler — mid-fade. */
const MotionCtx = createContext(true);

/** How long each window of facts stays up before the next slides in. */
const FACT_MS = 4000;

/**
 * The window of facts a design shows right now: `count` at a time, advancing every few
 * seconds and wrapping around the end of the list. When a fact turns urgent (a wicket
 * has just fallen, a free hit is live) the window jumps straight to it. With no more
 * facts than slots — or on a still bar — everything simply shows, unmoving.
 */
function useFactWindow(facts: RotFact[], count: number): { items: RotFact[]; cycle: string } {
  const motion = useContext(MotionCtx);
  const [start, setStart] = useState(0);
  const urgentIdx = facts.findIndex((f) => f.urgent);
  const wasUrgent = useRef(false);
  useEffect(() => {
    const nowUrgent = urgentIdx >= 0;
    if (nowUrgent && !wasUrgent.current) setStart(urgentIdx);
    wasUrgent.current = nowUrgent;
  }, [urgentIdx]);
  useEffect(() => {
    if (!motion || facts.length <= count) return;
    const t = setInterval(() => setStart((s) => (s + count) % facts.length), FACT_MS);
    return () => clearInterval(t);
  }, [motion, facts.length, count]);
  const n = facts.length;
  const s = n ? ((start % n) + n) % n : 0;
  const items = n <= count ? facts : Array.from({ length: count }, (_, i) => facts[(s + i) % n]!);
  // The cycle key carries the texts themselves, so a value that changes mid-window
  // (a partnership growing ball by ball) swaps with the same fade as a rotation.
  return { items, cycle: items.map((f) => f.text).join('') };
}

/**
 * A crossfade with a small rise, for a changing window of facts: the old window fades
 * out, the new one fades in a few pixels lower-to-home. On a still bar the content is
 * swapped plainly, with no animation at all.
 */
function FactFade({ cycle, children, style }: { cycle: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const motion = useContext(MotionCtx);
  const [shown, setShown] = useState(children);
  // State, not refs, so the render may call .interpolate() on them (the Sweep pattern).
  const [op] = useState(() => new Animated.Value(1));
  const [ty] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!motion) return;
    const out = Animated.timing(op, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true });
    out.start(({ finished }) => {
      if (!finished) return;
      setShown(children);
      ty.setValue(7);
      Animated.parallel([
        Animated.timing(op, { toValue: 1, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(ty, { toValue: 0, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
    });
    return () => out.stop();
    // Only the cycle changing should swap the window; `children` is captured from the
    // render that brought the new cycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycle, motion]);
  if (!motion) return <View style={style}>{children}</View>;
  return <Animated.View style={[style, { opacity: op, transform: [{ translateY: ty }] }]}>{shown}</Animated.View>;
}

/**
 * The bowler's segment, animated on a change of bowler: the new name slides in from the
 * right over a pulse of the design's accent that fades as it settles. The first bowler
 * a bar ever shows just appears — there is nothing to change from.
 */
function BowlerAnim({ m, children, style }: { m: ScoreModel; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const motion = useContext(MotionCtx);
  const id = m.bowler?.id ?? null;
  const [anim] = useState(() => new Animated.Value(1));
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (prev.current === undefined) {
      prev.current = id;
      return;
    }
    if (prev.current === id) return;
    prev.current = id;
    if (!motion) return;
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [id, anim, motion]);
  if (!motion) return <View style={style}>{children}</View>;
  return (
    <Animated.View style={[style, { opacity: anim, transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -3,
          bottom: -3,
          left: -6,
          right: -6,
          borderRadius: 5,
          backgroundColor: m.palette.accent,
          opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.38, 0] }),
        }}
      />
      {children}
    </Animated.View>
  );
}

const upper = (s: string) => s.toUpperCase();

/** Layouts that carry the rates themselves, or keep to one line. The TV bug draws its own
 * orange line under the centre block, so the generic strip would repeat it. */
const NO_STRIP = new Set(['ticker', 'corner', 'stack', 'minimal', 'bug', 'badge', 'blocks', 'tvbug', 'probug', 'glassleague', 'grand']);

function Chips({ chips, size = 26 }: { chips: Chip[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'flex-end' }}>
      {chips.map((c, i) => {
        const latest = i === chips.length - 1;
        const s = latest ? size + 2 : size;
        return (
          <View
            key={i}
            style={{
              minWidth: s,
              height: s,
              paddingHorizontal: 4,
              borderRadius: s / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.bg,
              borderWidth: c.border ? 1.5 : 0,
              borderColor: c.border ?? 'transparent',
            }}
          >
            <Text style={{ color: c.fg, fontSize: s * 0.46, fontWeight: '900', fontFamily: CONDENSED }}>{c.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * A team's logo on the score bar: the gallery-picked local image in a white circle,
 * or — when there is no logo — the coloured circle with the team's short name that
 * was always there. The model only ever carries a local logo (see scoreModel), so
 * this never fetches a remote URL; a missing or bad logo just falls back silently.
 */
function TeamLogo({ logo, colour, short, size }: { logo: string | null; colour: string; short: string; size: number }) {
  // A stored logo file can be gone (a backup restored on another phone carries the
  // URI, not the file): a failed load falls back to the initials, never a blank disc.
  // A built-in logo marker resolves to the bundled asset instead of a URI.
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const source = logo ? logoImageSource(logo) : undefined;
  if (logo && source && failedFor !== logo) {
    return <Image source={source} onError={() => setFailedFor(logo)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#FFFFFF' }} contentFit="contain" />;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colour, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: readableOn(colour), fontWeight: '900', fontSize: size * 0.36, fontFamily: CONDENSED }}>{upper(short)}</Text>
    </View>
  );
}

/** Team colour block with a slanted right edge, like a TV score bug. */
function TeamBlock({ m, size }: { m: ScoreModel; size: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', paddingLeft: size * 0.6, paddingRight: size * 1.1 }}>
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: -40,
          right: 0,
          backgroundColor: m.team.colour,
          transform: [{ skewX: '-14deg' }],
          transformOrigin: 'bottom',
        }}
      />
      {m.team.logo ? <TeamLogo logo={m.team.logo} colour={m.team.colour} short={m.team.short} size={Math.round(size * 1.5)} /> : null}
      <Text style={{ color: m.team.text, fontWeight: '900', fontStyle: 'italic', fontSize: size, letterSpacing: 1, fontFamily: CONDENSED }}>
        {upper(m.team.short)}
      </Text>
    </View>
  );
}

function Score({ m, size }: { m: ScoreModel; size: number }) {
  const p = m.palette;
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 6, justifyContent: 'center' }}>
      <Text style={[{ color: p.text, fontWeight: '900', fontSize: size, lineHeight: size * 1.1, fontFamily: CONDENSED }, TABULAR]}>{m.score}</Text>
      <Text style={[{ color: p.muted, fontSize: size * 0.36, fontWeight: '700', letterSpacing: 0.8, fontFamily: CONDENSED }, TABULAR]}>
        {m.overs} OV · v {upper(m.opponent)}
      </Text>
    </View>
  );
}

function Batters({ m, size }: { m: ScoreModel; size: number }) {
  const p = m.palette;
  return (
    <>
      {m.batters.map((b) => (
        <View key={b.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 3, height: size * 1.1, backgroundColor: b.onStrike ? p.accent : 'transparent', borderRadius: 2 }} />
          <Text
            style={{ color: p.text, fontSize: size, fontWeight: b.onStrike ? '800' : '500', flex: 1, letterSpacing: 0.4, fontFamily: CONDENSED }}
            numberOfLines={1}
          >
            {upper(b.name)}
          </Text>
          <Text style={[{ color: p.text, fontSize: size + 1, fontWeight: '900', fontFamily: CONDENSED }, TABULAR]}>
            {b.runs}
            <Text style={{ color: p.muted, fontWeight: '600', fontSize: size - 2 }}> {b.balls}</Text>
          </Text>
        </View>
      ))}
    </>
  );
}

function Wide({ m }: { m: ScoreModel }) {
  const p = m.palette;
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: Math.min(m.corner, 10), overflow: 'hidden' }}>
      <View style={{ height: 3, backgroundColor: m.team.colour }} />
      <View style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 66 }}>
        <TeamBlock m={m} size={26} />
        <Score m={m} size={32} />
        <View style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: p.panel, justifyContent: 'center', gap: 4 }}>
          <Batters m={m} size={15} />
        </View>
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', alignItems: 'flex-end', gap: 6, minWidth: 200 }}>
          <BowlerAnim m={m}>
            <Text style={{ color: p.text, fontSize: 14, fontWeight: '700', letterSpacing: 0.4, fontFamily: CONDENSED }} numberOfLines={1}>
              {m.bowler ? (
                <>
                  {upper(m.bowler.name)} <Text style={{ color: p.accent, fontWeight: '900' }}>{m.bowler.figures}</Text>
                </>
              ) : (
                upper(m.opponent)
              )}
            </Text>
          </BowlerAnim>
          <Chips chips={m.chips} />
        </View>
      </View>
    </View>
  );
}

function Narrow({ m }: { m: ScoreModel }) {
  const p = m.palette;
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: Math.min(m.corner, 10), overflow: 'hidden' }}>
      <View style={{ height: 3, backgroundColor: m.team.colour }} />
      <View style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 58 }}>
        <TeamBlock m={m} size={20} />
        <Score m={m} size={28} />
        <View style={{ flex: 1, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 10 }}>
          <Chips chips={m.chips} size={22} />
        </View>
      </View>
      <View style={{ backgroundColor: p.panel, paddingHorizontal: 12, paddingVertical: 8, gap: 4 }}>
        <Batters m={m} size={14} />
        {m.bowler ? (
          <BowlerAnim m={m} style={{ marginTop: 2, alignSelf: 'flex-start' }}>
            <Text style={{ color: p.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.4, fontFamily: CONDENSED }} numberOfLines={1}>
              {upper(m.bowler.name)} <Text style={{ color: p.accent, fontWeight: '900' }}>{m.bowler.figures}</Text>
            </Text>
          </BowlerAnim>
        ) : null}
      </View>
    </View>
  );
}

/** Rates, target, partnership — one hot item in the accent colour, the rest quiet.
 * When the model carries rotating facts the strip cycles through them three at a time;
 * with none (a result, a match not yet started) the classic strip shows as before. */
function Strip({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const { items, cycle } = useFactWindow(m.facts, 3);
  if (!m.strip.length && !m.facts.length) return null;
  const segs: StripItem[] = m.facts.length ? items.map((f) => ({ text: f.text, hot: f.key === 'need' || !!f.urgent })) : m.strip;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', marginTop: 4, borderRadius: 4, overflow: 'hidden', backgroundColor: p.bg }}>
      <FactFade cycle={m.facts.length ? cycle : 'strip'} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {segs.map((s: StripItem, i) => (
          <View
            key={s.text}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              backgroundColor: s.hot ? p.accent : 'transparent',
              borderLeftWidth: i > 0 && !s.hot ? 1 : 0,
              borderLeftColor: p.panel,
            }}
          >
            <Text style={{ color: s.hot ? readableOn(p.accent) : p.text, fontSize: 12, fontWeight: '800', letterSpacing: 1, fontFamily: CONDENSED }}>{s.text}</Text>
          </View>
        ))}
      </FactFade>
    </View>
  );
}

/**
 * On a four, six, wicket, fifty or hundred a full-width band sweeps in from the left above the
 * bar — an accent stripe leading, the colour band with the word and who did it — holds, and
 * sweeps out to the right. Undo never celebrates.
 */
function Sweep({ state, model, width }: { state: MatchState; model: ScoreModel; width: number }) {
  const count = deliveries(state);
  const seen = useRef(count);
  // Created once as state (not a ref) so the render can call .interpolate() on it without
  // reading a ref; the same instance is animated by the effect below.
  const [anim] = useState(() => new Animated.Value(0));
  const [show, setShow] = useState<Moment | null>(null);

  useEffect(() => {
    if (count === seen.current) return;
    const forward = count > seen.current;
    seen.current = count;
    const moment = forward ? momentFor(state, model.palette) : null;
    if (!moment) return;
    setShow(moment);
    anim.setValue(0);
    Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 460, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(1700),
      Animated.timing(anim, { toValue: 2, duration: 380, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => setShow(null));
  }, [count, state, anim, model.palette]);

  if (!show || width === 0) return null;
  const w = width;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, height: 96, marginBottom: 12, overflow: 'hidden', zIndex: 5 }}>
      <Animated.View
        style={{
          position: 'absolute',
          top: 8,
          bottom: 8,
          left: 0,
          width: w,
          backgroundColor: show.accent,
          transform: [{ translateX: anim.interpolate({ inputRange: [0, 1, 2], outputRange: [-w * 1.15, 18, w * 1.05] }) }, { skewX: '-14deg' }],
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: w,
          backgroundColor: show.colour,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ translateX: anim.interpolate({ inputRange: [0, 1, 2], outputRange: [-w, 0, w] }) }, { skewX: '-14deg' }],
        }}
      >
        <View style={{ transform: [{ skewX: '14deg' }], alignItems: 'center' }}>
          <Text style={{ color: readableOn(show.colour), fontWeight: '900', fontStyle: 'italic', fontSize: 50, lineHeight: 56, letterSpacing: 3, fontFamily: CONDENSED }}>
            {show.label}
          </Text>
          {show.sub ? (
            <Text style={{ color: readableOn(show.colour), fontWeight: '800', fontSize: 14, letterSpacing: 2, opacity: 0.9, fontFamily: CONDENSED }}>{show.sub}</Text>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Layout variants. Same facts, different construction — as broadcasters do.
 * ------------------------------------------------------------------------------------------- */

/** The model scores "148-4"; the three 2026-12-07 designs print the score the way the
 * demos do, with a slash. */
const slash = (s: string) => s.replace('-', '/');

/** This over as circles in the designs' own ball colours: a run is a deep blue disc, a
 * four the palette's blue, a six its purple, a wicket red, an extra gold; the latest
 * ball carries a pale ring. Shared by Pro Bug, Glass League and Grand Broadcast. */
function Balls({ m, size = 20, glass = false }: { m: ScoreModel; size?: number; glass?: boolean }) {
  const p = m.palette;
  const bgFor = (c: Chip) =>
    c.kind === 'four'
      ? p.four
      : c.kind === 'six'
        ? p.six
        : c.kind === 'wicket'
          ? p.wicket
          : c.kind === 'extra'
            ? p.accent
            : glass
              ? 'rgba(255,255,255,0.16)'
              : '#22335C';
  return (
    <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
      {m.chips.map((c, i) => {
        const bg = bgFor(c);
        return (
          <View
            key={i}
            style={{
              minWidth: size,
              height: size,
              borderRadius: size / 2,
              paddingHorizontal: 3,
              backgroundColor: bg,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: i === m.chips.length - 1 ? 2 : 0,
              borderColor: 'rgba(255,255,255,0.55)',
            }}
          >
            <Text style={{ color: c.kind === 'extra' ? readableOn(p.accent) : '#FFFFFF', fontSize: size * 0.48, fontWeight: '900', ...cond }}>{c.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** A team disc (logo, or the colour chip with the short name) with the pale ring the
 * Glass League and Grand Broadcast demos draw around it. */
function RingDisc({ logo, colour, short, size }: { logo: string | null; colour: string; short: string; size: number }) {
  return (
    <View style={{ borderRadius: size / 2, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', overflow: 'hidden' }}>
      <TeamLogo logo={logo} colour={colour} short={short} size={size} />
    </View>
  );
}

/** One strip fact as a chip: the label in pale text, the value in gold — the Pro Bug's
 * under-chips and the Glass League's pills share the shape. */
function FactText({ text, light }: { text: string; light?: string }) {
  const sp = text.indexOf(' ');
  const head = sp > 0 ? text.slice(0, sp) : text;
  const tail = sp > 0 ? text.slice(sp + 1) : '';
  return (
    <Text style={{ color: light ?? '#E8EEF8', fontSize: 10, fontWeight: '700', letterSpacing: 0.6, ...cond }}>
      {upper(head)}
      {tail ? <Text style={{ color: '#FFC93C', fontWeight: '900' }}> {tail}</Text> : null}
    </Text>
  );
}

/** Pro Bug: the compact bottom-left bug — the batting side's colour block (slanted
 * seam), a navy batters segment, the bowler and this over, a thin gold line on top and
 * the rates as chips underneath. Flat, like the demo. */
function ProBug({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const win = useFactWindow(m.facts, 3);
  const overs = m.overs.split(' / ')[0] ?? m.overs;
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
      {/* The row hugs its three painted sections and paints the bowler block's navy
          itself: the facts row underneath can measure wider than the bar (its chips
          sit on one line), and a stretched, unpainted row would leave a pale tail
          past the bowler block. Narrow keeps the stretch — its batters section
          flexes to fill the phone — with the painted row as the same guarantee. */}
      <View style={{ flexDirection: 'row', alignItems: 'stretch', alignSelf: narrow ? 'stretch' : 'flex-start', backgroundColor: '#0B142E', borderTopWidth: 3, borderTopColor: p.accent, ...shadow }}>
        <View style={{ justifyContent: 'center', paddingLeft: 12, paddingRight: narrow ? 18 : 26, paddingVertical: 7 }}>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: -30, right: 0, backgroundColor: m.team.colour, transform: [{ skewX: '-12deg' }], transformOrigin: 'bottom' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ color: m.team.text, fontWeight: '900', fontSize: narrow ? 19 : 23, letterSpacing: 1, ...cond }}>{upper(m.team.short)}</Text>
            <View>
              <Text style={{ color: m.team.text, fontWeight: '900', fontSize: narrow ? 24 : 29, lineHeight: narrow ? 26 : 31, ...cond, ...TABULAR }}>{slash(m.score)}</Text>
              <Text style={{ color: m.team.text, fontWeight: '700', fontSize: 10, letterSpacing: 0.6, opacity: 0.85, ...cond, ...TABULAR }} numberOfLines={1}>
                {overs} OV · v {upper(m.opponentName)}
              </Text>
            </View>
          </View>
        </View>
        <View style={{ backgroundColor: p.bg, justifyContent: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 7, minWidth: narrow ? undefined : 208, flex: narrow ? 1 : undefined }}>
          {m.batters.map((b) => (
            <View key={b.name} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ color: b.onStrike ? '#FFFFFF' : '#C7D2E4', fontSize: 13, fontWeight: b.onStrike ? '800' : '700', letterSpacing: 0.6, flexShrink: 1, ...cond }} numberOfLines={1}>
                {upper(b.name)}
                {b.onStrike ? <Text style={{ color: p.accent }}> *</Text> : null}
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900', marginLeft: 'auto', ...cond, ...TABULAR }}>{b.runs}</Text>
              <Text style={{ color: '#9FB0C9', fontSize: 11, fontWeight: '600', width: 20, textAlign: 'right', ...cond, ...TABULAR }}>{b.balls}</Text>
            </View>
          ))}
        </View>
        <View style={{ backgroundColor: '#0B142E', borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.14)', justifyContent: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 7 }}>
          <BowlerAnim m={m} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <Text style={{ color: '#E8EEF8', fontSize: 12, fontWeight: '800', letterSpacing: 0.6, ...cond }} numberOfLines={1}>
              {upper(m.bowler?.name ?? m.opponentName)}
            </Text>
            {m.bowler ? (
              <Text style={{ color: p.accent, fontSize: 13, fontWeight: '900', marginLeft: 'auto', ...cond, ...TABULAR }}>{m.bowler.figures}</Text>
            ) : null}
          </BowlerAnim>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#8FA3C4', fontSize: 8.5, fontWeight: '700', letterSpacing: 1.2, ...cond }}>THIS OVER</Text>
            <Balls m={m} size={19} />
          </View>
        </View>
      </View>
      {m.facts.length || m.strip.length ? (
        <FactFade cycle={m.facts.length ? win.cycle : 'strip'} style={{ flexDirection: 'row', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
          {(m.facts.length ? win.items.map((f) => f.text) : m.strip.slice(0, 3).map((s) => s.text)).map((t) => (
            <View key={t} style={{ backgroundColor: 'rgba(10,16,34,0.82)', borderRadius: 3, paddingHorizontal: 8, paddingVertical: 3 }}>
              <FactText text={t} />
            </View>
          ))}
        </FactFade>
      ) : null}
    </View>
  );
}

/** Glass League: one full-width dark-glass bar — ringed team discs at both ends, a huge
 * score, the batters in the middle, the fielding side and the bowler on the right, and
 * the rates and match title as pills along the bottom. FAISAL asked for it slimmer
 * than the first demo: the vertical padding is trimmed so the bar hugs its content. */
function GlassLeague({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const win = useFactWindow(m.facts, 2);
  const overs = m.overs.split(' / ')[0] ?? m.overs;
  const oppState = m.opponentScore ? `${m.opponentScore} (${m.opponentOvers ?? ''})` : 'YET TO BAT';
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: narrow ? 'wrap' : 'nowrap', rowGap: 8 }}>
        <RingDisc logo={m.team.logo} colour={m.team.colour} short={m.team.short} size={46} />
        <View style={{ marginLeft: 12 }}>
          <Text style={{ color: '#B9C7DE', fontSize: 10, fontWeight: '800', letterSpacing: 2, ...cond }} numberOfLines={1}>
            {upper(m.team.name)}
          </Text>
          <Text style={{ color: p.text, fontSize: 32, fontWeight: '900', lineHeight: 34, ...cond, ...TABULAR }}>
            {slash(m.score)}{' '}
            <Text style={{ color: '#9FB0C9', fontSize: 13, fontWeight: '700' }}>{overs} ov</Text>
          </Text>
        </View>
        <View style={{ marginLeft: narrow ? 12 : 34, gap: 3, flex: narrow ? 1 : undefined }}>
          {m.batters.map((b) => (
            <View key={b.name} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
              <Text style={{ color: b.onStrike ? '#FFFFFF' : '#C7D2E4', fontSize: 13, fontWeight: b.onStrike ? '800' : '700', letterSpacing: 0.5, flexShrink: 1, ...cond }} numberOfLines={1}>
                {upper(b.name)}
                {b.onStrike ? <Text style={{ color: p.accent }}> *</Text> : null}
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900', marginLeft: 'auto', ...cond, ...TABULAR }}>{b.runs}</Text>
              <Text style={{ color: '#93A6C4', fontSize: 10.5, fontWeight: '600', ...cond, ...TABULAR }}>({b.balls})</Text>
            </View>
          ))}
        </View>
        <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={{ color: '#B9C7DE', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2, ...cond }} numberOfLines={1}>
              {upper(m.opponentName)}
            </Text>
            <Text style={{ color: '#7E92B4', fontSize: 10, fontWeight: '700', letterSpacing: 0.8, ...cond, ...TABULAR }}>{oppState}</Text>
          </View>
          <RingDisc logo={m.opponentLogo} colour={m.opponentColour} short={m.opponent} size={34} />
        </View>
        <View style={{ marginLeft: narrow ? 0 : 30, gap: 1 }}>
          <Text style={{ color: '#7E92B4', fontSize: 8, fontWeight: '700', letterSpacing: 1.8, ...cond }}>BOWLING</Text>
          <BowlerAnim m={m}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 0.5, ...cond }} numberOfLines={1}>
              {upper(m.bowler?.name ?? m.opponentName)}
            </Text>
            {m.bowler ? (
              <Text style={{ color: p.accent, fontSize: 11.5, fontWeight: '900', ...cond, ...TABULAR }}>{m.bowler.figures.replace(')', ' ov)')}</Text>
            ) : null}
          </BowlerAnim>
          <View style={{ marginTop: 4 }}>
            <Balls m={m} size={19} glass />
          </View>
        </View>
      </View>
      {m.facts.length || m.strip.length || m.title ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, paddingTop: 7, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.10)', alignItems: 'center', flexWrap: 'wrap' }}>
          <FactFade cycle={m.facts.length ? win.cycle : 'strip'} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {(m.facts.length ? win.items.map((f) => f.text) : m.strip.slice(0, 2).map((s) => s.text)).map((t) => (
              <View key={t} style={{ backgroundColor: p.panel, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                <FactText text={t} light="#DCE6F5" />
              </View>
            ))}
          </FactFade>
          {m.title ? (
            <View style={{ marginLeft: 'auto', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Text style={{ color: '#9FB0C9', fontSize: 9.5, fontWeight: '700', letterSpacing: 1, ...cond }}>{upper(m.title)}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Grand Broadcast: the full TV strap in two tiers — the match strip (both teams, the
 * title and venue in the middle, a red rule under it) over the play tier (big score and
 * overs, batters, bowler, this over, the rates). Flat, like the demo. */
function Grand({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const win = useFactWindow(m.facts, 2);
  const overs = m.overs.split(' / ')[0] ?? m.overs;
  const oppState = m.opponentScore ? `${m.opponentScore} (${m.opponentOvers ?? ''})` : 'YET TO BAT';
  const divider = { borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.14)' } as const;
  return (
    <View style={{ borderRadius: Math.min(m.corner, 6), overflow: 'hidden', ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: p.bg, borderBottomWidth: 3, borderBottomColor: '#D10F25', paddingHorizontal: 14, paddingVertical: 6, gap: 10 }}>
        <RingDisc logo={m.team.logo} colour={m.team.colour} short={m.team.short} size={30} />
        <View>
          <Text style={{ color: p.text, fontSize: 13, fontWeight: '900', letterSpacing: 0.8, ...cond }} numberOfLines={1}>
            {upper(m.team.name)}
          </Text>
          <Text style={{ ...cond, ...TABULAR }}>
            <Text style={{ color: p.accent, fontSize: 12.5, fontWeight: '900' }}>{slash(m.score)}</Text>{' '}
            <Text style={{ color: '#9FB0C9', fontSize: 10, fontWeight: '700' }}>({overs} ov)</Text>
          </Text>
        </View>
        {!narrow && (m.title || m.venue) ? (
          <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
            {m.title ? (
              <Text style={{ color: p.text, fontSize: 11, fontWeight: '900', letterSpacing: 2.5, ...cond }} numberOfLines={1}>
                {upper(m.title)}
              </Text>
            ) : null}
            {m.venue ? (
              <Text style={{ color: '#8FA3C4', fontSize: 8.5, fontWeight: '700', letterSpacing: 1.4, ...cond }} numberOfLines={1}>
                {upper(m.venue)}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: p.text, fontSize: 13, fontWeight: '900', letterSpacing: 0.8, ...cond }} numberOfLines={1}>
            {upper(m.opponentName)}
          </Text>
          <Text style={{ color: m.opponentScore ? p.accent : '#8FA3C4', fontSize: 10, fontWeight: '700', letterSpacing: 0.6, ...cond, ...TABULAR }}>{oppState}</Text>
        </View>
        <RingDisc logo={m.opponentLogo} colour={m.opponentColour} short={m.opponent} size={30} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: p.panel, paddingHorizontal: 14, paddingVertical: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 14, ...divider }}>
          <Text style={{ color: p.text, fontSize: 30, fontWeight: '900', lineHeight: 32, ...cond, ...TABULAR }}>{slash(m.score)}</Text>
          <View>
            <Text style={{ color: '#B9C7DE', fontSize: 9, fontWeight: '700', letterSpacing: 1.2, ...cond }}>OVERS</Text>
            <Text style={{ color: p.accent, fontSize: 12, fontWeight: '900', ...cond, ...TABULAR }}>{m.overs}</Text>
          </View>
        </View>
        <View style={{ flex: 1, paddingHorizontal: 14, gap: 3, ...divider }}>
          {m.batters.map((b) => (
            <View key={b.name} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
              <Text style={{ color: b.onStrike ? '#FFFFFF' : '#C7D2E4', fontSize: 13, fontWeight: b.onStrike ? '800' : '700', letterSpacing: 0.5, flexShrink: 1, ...cond }} numberOfLines={1}>
                {upper(b.name)}
                {b.onStrike ? <Text style={{ color: p.accent }}> *</Text> : null}
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900', marginLeft: 'auto', ...cond, ...TABULAR }}>{b.runs}</Text>
              <Text style={{ color: '#93A6C4', fontSize: 10.5, fontWeight: '600', ...cond, ...TABULAR }}>({b.balls})</Text>
            </View>
          ))}
        </View>
        <BowlerAnim m={m} style={{ paddingHorizontal: 14, gap: 1, ...divider }}>
          <Text style={{ color: '#7E92B4', fontSize: 8, fontWeight: '700', letterSpacing: 1.8, ...cond }}>BOWLING</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800', letterSpacing: 0.5, ...cond }} numberOfLines={1}>
            {upper(m.bowler?.name ?? m.opponentName)}
          </Text>
          {m.bowler ? (
            <Text style={{ color: p.accent, fontSize: 11.5, fontWeight: '900', ...cond, ...TABULAR }}>{m.bowler.figures}</Text>
          ) : null}
        </BowlerAnim>
        <View style={{ paddingLeft: 14, alignItems: 'flex-end', gap: 3 }}>
          <Text style={{ color: '#7E92B4', fontSize: 8, fontWeight: '700', letterSpacing: 1.8, ...cond }}>THIS OVER</Text>
          <Balls m={m} size={19} />
          {m.facts.length ? (
            <FactFade cycle={win.cycle}>
              <Text style={{ color: '#B9C7DE', fontSize: 10, fontWeight: '700', ...cond, ...TABULAR }} numberOfLines={1}>
                {win.items.map((f, i) => (
                  <Text key={f.key}>
                    {i > 0 ? '  ·  ' : ''}
                    {f.label} <Text style={{ color: '#FFFFFF', fontWeight: '900' }}>{f.value}</Text>
                  </Text>
                ))}
              </Text>
            </FactFade>
          ) : m.crr || m.partnership ? (
            <Text style={{ color: '#B9C7DE', fontSize: 10, fontWeight: '700', ...cond, ...TABULAR }}>
              {m.crr ? (
                <>
                  CRR <Text style={{ color: '#FFFFFF', fontWeight: '900' }}>{m.crr}</Text>
                </>
              ) : null}
              {m.crr && m.partnership ? '  ·  ' : null}
              {m.partnership ? (
                <>
                  {"P'SHIP "}
                  <Text style={{ color: '#FFFFFF', fontWeight: '900' }}>{m.partnership}</Text>
                </>
              ) : null}
            </Text>
          ) : m.strip.length ? (
            <Text style={{ color: '#B9C7DE', fontSize: 10, fontWeight: '700', ...cond }}>{upper(m.strip[0]?.text ?? '')}</Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 } as const;

/** Floating capsules: team + score, batters, bowler + over — each its own pill with air between. */
function Pills({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const cap = { backgroundColor: p.bg, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: p.panel, ...shadow };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'stretch' }}>
      <View style={[cap, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 6 }]}>
        <TeamLogo logo={m.team.logo} colour={m.team.colour} short={m.team.short} size={42} />
        <Text style={[{ color: p.text, fontWeight: '900', fontSize: 28, fontFamily: CONDENSED }, TABULAR]}>{m.score}</Text>
        <Text style={[{ color: p.muted, fontWeight: '700', fontSize: 13, fontFamily: CONDENSED }, TABULAR]}>{m.overs}</Text>
      </View>
      <View style={[cap, { backgroundColor: p.panel, flex: narrow ? 1 : undefined, minWidth: 200, justifyContent: 'center', gap: 2 }]}>
        <Batters m={m} size={14} />
      </View>
      <View style={[cap, { flex: 1, minWidth: 200, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <BowlerAnim m={m} style={{ flex: 1 }}>
          <Text style={{ color: p.text, fontWeight: '700', fontSize: 13, fontFamily: CONDENSED }} numberOfLines={1}>
            {m.bowler ? upper(m.bowler.name) : upper(m.opponent)} {m.bowler ? <Text style={{ color: p.accent, fontWeight: '900' }}>{m.bowler.figures}</Text> : null}
          </Text>
        </BowlerAnim>
        <Chips chips={m.chips} size={22} />
      </View>
    </View>
  );
}

/** Classic two-row TV ticker across the full width: names and score on top, play below. */
function Ticker({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const win = useFactWindow(m.facts, 3);
  const striker = m.batters.find((b) => b.onStrike);
  const other = m.batters.find((b) => !b.onStrike);
  return (
    <View style={{ borderRadius: 4, overflow: 'hidden', ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: p.bg, minHeight: 46 }}>
        <View style={{ width: 8, alignSelf: 'stretch', backgroundColor: m.team.colour }} />
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', marginLeft: 10 }} contentFit="contain" /> : null}
        <Text style={{ color: p.text, fontWeight: '900', fontSize: 18, letterSpacing: 1, paddingHorizontal: 12, fontFamily: CONDENSED }}>
          {upper(m.team.short)} <Text style={{ color: p.muted, fontWeight: '600', fontSize: 14 }}>v {upper(m.opponent)}</Text>
        </Text>
        <View style={{ backgroundColor: p.accent, alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 16 }}>
          <Text style={[{ color: readableOn(p.accent), fontWeight: '900', fontSize: 26, fontFamily: CONDENSED }, TABULAR]}>{m.score}</Text>
        </View>
        <Text style={[{ color: p.text, fontWeight: '700', fontSize: 15, paddingHorizontal: 12, fontFamily: CONDENSED }, TABULAR]}>{m.overs} OV</Text>
        {!narrow ? (
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', paddingRight: 14 }}>
            <FactFade cycle={m.facts.length ? win.cycle : 'strip'} style={{ flexDirection: 'row', gap: 14 }}>
              {(m.facts.length ? win.items.map((f) => ({ text: f.text, hot: f.key === 'need' || !!f.urgent })) : m.strip).map((s) => (
                <Text key={s.text} style={{ color: s.hot ? p.accent : p.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1, fontFamily: CONDENSED }}>
                  {s.text}
                </Text>
              ))}
            </FactFade>
          </View>
        ) : null}
      </View>
      <View style={{ height: 2, backgroundColor: p.accent }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, backgroundColor: p.panel, paddingHorizontal: 12, paddingVertical: 7 }}>
        {striker ? (
          <Text style={{ color: p.text, fontWeight: '800', fontSize: 13, fontFamily: CONDENSED }}>
            ▸ {upper(striker.name)} {striker.runs}
            <Text style={{ color: p.muted, fontWeight: '500' }}> ({striker.balls})</Text>
          </Text>
        ) : null}
        {other ? (
          <Text style={{ color: p.text, fontWeight: '500', fontSize: 13, fontFamily: CONDENSED }}>
            {upper(other.name)} {other.runs}
            <Text style={{ color: p.muted }}> ({other.balls})</Text>
          </Text>
        ) : null}
        {m.bowler ? (
          <BowlerAnim m={m}>
            <Text style={{ color: p.muted, fontWeight: '700', fontSize: 13, fontFamily: CONDENSED }}>
              {upper(m.bowler.name)} <Text style={{ color: p.accent }}>{m.bowler.figures}</Text>
            </Text>
          </BowlerAnim>
        ) : null}
        <View style={{ flex: 1, alignItems: 'flex-end', minWidth: 120 }}>
          <Chips chips={m.chips} size={20} />
        </View>
        {narrow ? (
          <FactFade cycle={m.facts.length ? win.cycle : 'strip'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {(m.facts.length ? win.items.map((f) => ({ text: f.text, hot: f.key === 'need' || !!f.urgent })) : m.strip).map((s) => (
              <Text key={s.text} style={{ color: s.hot ? p.accent : p.muted, fontWeight: '800', fontSize: 11, letterSpacing: 1, fontFamily: CONDENSED }}>
                {s.text}
              </Text>
            ))}
          </FactFade>
        ) : null}
      </View>
    </View>
  );
}

/** Compact corner box: everything in a small card that leaves the picture clear. */
function Corner({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const win = useFactWindow(m.facts, 2);
  return (
    <View style={{ width: 300, maxWidth: '100%', borderRadius: 14, overflow: 'hidden', backgroundColor: p.bg, ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: m.team.colour, paddingHorizontal: 12, paddingVertical: 6 }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', marginRight: 8 }} contentFit="contain" /> : null}
        <Text style={{ color: m.team.text, fontWeight: '900', fontSize: 14, letterSpacing: 1, flex: 1, fontFamily: CONDENSED }}>
          {upper(m.team.short)} v {upper(m.opponent)}
        </Text>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: m.team.text, opacity: 0.85 }} />
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[{ color: p.text, fontWeight: '900', fontSize: 30, fontFamily: CONDENSED }, TABULAR]}>{m.score}</Text>
          <Text style={[{ color: p.muted, fontWeight: '700', fontSize: 13, fontFamily: CONDENSED }, TABULAR]}>{m.overs} OV</Text>
        </View>
        <Batters m={m} size={13} />
        {m.bowler ? (
          <BowlerAnim m={m}>
            <Text style={{ color: p.muted, fontWeight: '700', fontSize: 12, fontFamily: CONDENSED }} numberOfLines={1}>
              {upper(m.bowler.name)} <Text style={{ color: p.accent }}>{m.bowler.figures}</Text>
            </Text>
          </BowlerAnim>
        ) : null}
        <View style={{ alignItems: 'flex-start', marginTop: 2 }}>
          <Chips chips={m.chips} size={20} />
        </View>
      </View>
      {m.facts.length || m.strip.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, backgroundColor: p.panel, paddingHorizontal: 12, paddingVertical: 5 }}>
          <FactFade cycle={m.facts.length ? win.cycle : 'strip'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {(m.facts.length ? win.items.map((f) => ({ text: f.text, hot: f.key === 'need' || !!f.urgent })) : m.strip).map((s) => (
              <Text key={s.text} style={{ color: s.hot ? p.accent : p.text, fontWeight: '800', fontSize: 11, letterSpacing: 0.8, fontFamily: CONDENSED }}>
                {s.text}
              </Text>
            ))}
          </FactFade>
        </View>
      ) : null}
    </View>
  );
}

/** Sport: slanted segments with gaps, a team-colour stripe and heavy italic figures. */
function Angled({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const seg = (bg: string, children: React.ReactNode, grow?: boolean, minW?: number) => (
    <View style={{ flexGrow: grow ? 1 : 0, minWidth: minW, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 8 }}>
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: bg, transform: [{ skewX: '-16deg' }] }} />
      {children}
    </View>
  );
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', flexWrap: narrow ? 'wrap' : 'nowrap', gap: 6, alignItems: 'stretch', paddingHorizontal: 8 }}>
        {seg(
          m.team.colour,
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
            <Text style={{ color: m.team.text, fontWeight: '900', fontStyle: 'italic', fontSize: 24, letterSpacing: 1, fontFamily: CONDENSED }}>{upper(m.team.short)}</Text>
          </View>,
        )}
        {seg(
          p.bg,
          <View>
            <Text style={[{ color: p.text, fontWeight: '900', fontStyle: 'italic', fontSize: 32, lineHeight: 34, fontFamily: CONDENSED }, TABULAR]}>{m.score}</Text>
            <Text style={[{ color: p.accent, fontWeight: '800', fontSize: 12, fontFamily: CONDENSED }, TABULAR]}>{m.overs} OV</Text>
          </View>,
        )}
        {seg(p.panel, <Batters m={m} size={14} />, true, 200)}
        {seg(
          p.bg,
          <View style={{ gap: 6, alignItems: 'flex-end' }}>
            <BowlerAnim m={m}>
              <Text style={{ color: p.text, fontWeight: '800', fontStyle: 'italic', fontSize: 13, fontFamily: CONDENSED }} numberOfLines={1}>
                {m.bowler ? upper(m.bowler.name) : upper(m.opponent)} {m.bowler ? <Text style={{ color: p.accent }}>{m.bowler.figures}</Text> : null}
              </Text>
            </BowlerAnim>
            <Chips chips={m.chips} size={20} />
          </View>,
          narrow,
          narrow ? 200 : undefined,
        )}
      </View>
      <View style={{ height: 4, marginHorizontal: 14, backgroundColor: m.team.colour, transform: [{ skewX: '-16deg' }] }} />
    </View>
  );
}

/* ---------------------------------------------------------------------------------------------
 * More constructions: each a different build, not a recolour.
 * ------------------------------------------------------------------------------------------- */

const cond = { fontFamily: CONDENSED } as const;

function BowlerLine({ m, size = 13 }: { m: ScoreModel; size?: number }) {
  const p = m.palette;
  return (
    <BowlerAnim m={m}>
      <Text style={{ ...cond, color: p.text, fontWeight: '700', fontSize: size }} numberOfLines={1}>
        {m.bowler ? upper(m.bowler.name) : upper(m.opponent)} {m.bowler ? <Text style={{ color: p.accent, fontWeight: '900' }}>{m.bowler.figures}</Text> : null}
      </Text>
    </BowlerAnim>
  );
}

/** Frosted glass: one soft translucent bar with a thin light edge. */
function Glass({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const div = <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: p.panel, marginVertical: 8 }} />;
  return (
    <View style={{ flexDirection: 'row', flexWrap: narrow ? 'wrap' : 'nowrap', alignItems: 'center', backgroundColor: p.bg, borderRadius: Math.min(m.corner, 22), borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', paddingHorizontal: 8, paddingVertical: 6, gap: 10, ...shadow }}>
      <TeamLogo logo={m.team.logo} colour={m.team.colour} short={m.team.short} size={40} />
      <View>
        <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 28, lineHeight: 30 }, TABULAR]}>{m.score}</Text>
        <Text style={[{ ...cond, color: p.muted, fontWeight: '700', fontSize: 11 }, TABULAR]}>{m.overs} OV</Text>
      </View>
      {div}
      <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
        <Batters m={m} size={14} />
      </View>
      {div}
      <View style={{ minWidth: 170, gap: 5, alignItems: 'flex-end' }}>
        <BowlerLine m={m} />
        <Chips chips={m.chips} size={20} />
      </View>
    </View>
  );
}

/** Split: the batting side's colour holds team and score; the dark half holds the play. */
function Split({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const striker = m.batters.find((b) => b.onStrike);
  const other = m.batters.find((b) => !b.onStrike);
  return (
    <View style={{ flexDirection: 'row', borderRadius: Math.min(m.corner, 6), overflow: 'hidden', ...shadow }}>
      <View style={{ backgroundColor: m.team.colour, paddingLeft: 16, paddingRight: 34, justifyContent: 'center' }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', marginBottom: 6 }} contentFit="contain" /> : null}
        <Text style={{ ...cond, color: m.team.text, fontWeight: '800', fontSize: 13, letterSpacing: 2, opacity: 0.9 }}>{upper(m.team.short)}</Text>
        <Text style={[{ ...cond, color: m.team.text, fontWeight: '900', fontSize: 34, lineHeight: 36 }, TABULAR]}>{m.score}</Text>
        <View style={{ position: 'absolute', right: -22, top: -10, bottom: -10, width: 40, backgroundColor: p.bg, transform: [{ rotate: '14deg' }] }} />
      </View>
      <View style={{ flex: 1, backgroundColor: p.bg, paddingHorizontal: 14, paddingVertical: 8, gap: 6, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {striker ? (
            <Text style={{ ...cond, color: p.text, fontWeight: '800', fontSize: 15 }}>
              ▸ {upper(striker.name)} <Text style={{ color: p.accent }}>{striker.runs}</Text>
              <Text style={{ color: p.muted, fontSize: 12 }}> ({striker.balls})</Text>
            </Text>
          ) : null}
          {other ? (
            <Text style={{ ...cond, color: p.text, fontWeight: '500', fontSize: 15 }}>
              {upper(other.name)} {other.runs}
              <Text style={{ color: p.muted, fontSize: 12 }}> ({other.balls})</Text>
            </Text>
          ) : null}
          <Text style={[{ ...cond, color: p.muted, fontWeight: '700', fontSize: 13 }, TABULAR]}>{m.overs} OV</Text>
        </View>
        <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'flex-start' : 'center', gap: 8 }}>
          <View style={{ flex: narrow ? undefined : 1 }}>
            <BowlerLine m={m} />
          </View>
          <Chips chips={m.chips} size={20} />
        </View>
      </View>
    </View>
  );
}

/** Stack: an upright card in the corner, one fact per line, the picture left clear. */
function Stack({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const win = useFactWindow(m.facts, 1);
  return (
    <View style={{ width: 320, maxWidth: '100%', backgroundColor: p.bg, borderRadius: 16, overflow: 'hidden', borderLeftWidth: 6, borderLeftColor: m.team.colour, ...shadow }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
        <Text style={{ ...cond, color: p.muted, fontWeight: '800', fontSize: 13, letterSpacing: 2 }}>{upper(m.team.short)}</Text>
        <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 38, lineHeight: 40 }, TABULAR]}>{m.score}</Text>
        <Text style={[{ ...cond, color: p.accent, fontWeight: '800', fontSize: 14 }, TABULAR]}>{m.overs}</Text>
      </View>
      <View style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 3, backgroundColor: p.panel, marginTop: 6 }}>
        <Batters m={m} size={14} />
      </View>
      <View style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 6 }}>
        <BowlerLine m={m} />
        <View style={{ alignItems: 'flex-start' }}>
          <Chips chips={m.chips} size={20} />
        </View>
        {m.facts.length ? (
          <FactFade cycle={win.cycle}>
            <Text style={{ ...cond, color: win.items[0]?.urgent || win.items[0]?.key === 'need' ? p.accent : p.muted, fontWeight: '700', fontSize: 11, letterSpacing: 1 }} numberOfLines={1}>
              {win.items[0]?.text}
            </Text>
          </FactFade>
        ) : m.strip.length ? (
          <Text style={{ ...cond, color: p.muted, fontWeight: '700', fontSize: 11, letterSpacing: 1 }} numberOfLines={1}>
            {m.strip.map((s) => s.text).join('  ·  ')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Minimal: one quiet line on a soft shade; the video stays the hero. */
function Minimal({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const striker = m.batters.find((b) => b.onStrike);
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.bg, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}>
      {m.team.logo ? <TeamLogo logo={m.team.logo} colour={m.team.colour} short={m.team.short} size={26} /> : <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.team.colour }} />}
      <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 22 }, TABULAR]}>
        {upper(m.team.short)} {m.score} <Text style={{ color: p.muted, fontWeight: '700', fontSize: 14 }}>({m.overs.split(' ')[0]})</Text>
      </Text>
      {striker ? (
        <Text style={{ ...cond, color: p.text, fontWeight: '700', fontSize: 15 }}>
          {upper(striker.name)} {striker.runs}*
        </Text>
      ) : null}
      <Chips chips={m.chips.slice(-3)} size={18} />
    </View>
  );
}

/** Tab: a slim full-width strip with the score standing up from it like a folder tab. */
function Tab({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  return (
    <View>
      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: p.bg, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderTopWidth: 4, borderTopColor: m.team.colour, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 2 }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
        <Text style={{ ...cond, color: p.text, fontWeight: '900', fontSize: 16, letterSpacing: 1 }}>{upper(m.team.short)}</Text>
        <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 30 }, TABULAR]}>{m.score}</Text>
        <Text style={[{ ...cond, color: p.accent, fontWeight: '800', fontSize: 13 }, TABULAR]}>{m.overs} OV</Text>
      </View>
      <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'center', gap: narrow ? 6 : 16, backgroundColor: p.bg, borderTopRightRadius: 12, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, paddingHorizontal: 16, paddingVertical: 8, ...shadow }}>
        <View style={{ flex: narrow ? undefined : 1, gap: 2 }}>
          <Batters m={m} size={14} />
        </View>
        <View style={{ gap: 5, alignItems: narrow ? 'flex-start' : 'flex-end' }}>
          <BowlerLine m={m} />
          <Chips chips={m.chips} size={20} />
        </View>
      </View>
    </View>
  );
}

/** Gold ribbon: a notched gold banner with team and score over a dark plate. */
function Ribbon({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  const notch = (side: 'left' | 'right') => (
    <View style={{ width: 0, height: 0, borderTopWidth: 22, borderBottomWidth: 22, [side === 'left' ? 'borderRightWidth' : 'borderLeftWidth']: 14, borderTopColor: 'transparent', borderBottomColor: 'transparent', [side === 'left' ? 'borderRightColor' : 'borderLeftColor']: p.accent }} />
  );
  return (
    <View style={{ gap: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: 10, zIndex: 2 }}>
        {notch('left')}
        <LinearGradient colors={[p.accent, '#B8860B']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18 }}>
          {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: m.team.colour, borderWidth: 2, borderColor: '#FFF' }} />}
          <Text style={{ ...cond, color: '#1A1205', fontWeight: '900', fontSize: 18, letterSpacing: 1 }}>{upper(m.team.short)}</Text>
          <Text style={[{ ...cond, color: '#1A1205', fontWeight: '900', fontSize: 28 }, TABULAR]}>{m.score}</Text>
          <Text style={[{ ...cond, color: '#3A2A00', fontWeight: '800', fontSize: 13 }, TABULAR]}>{m.overs}</Text>
        </LinearGradient>
        {notch('right')}
      </View>
      <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'center', gap: narrow ? 6 : 16, marginTop: -6, paddingTop: 12, backgroundColor: p.bg, borderRadius: 6, paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: 3, borderBottomColor: p.accent, ...shadow }}>
        <View style={{ flex: narrow ? undefined : 1, gap: 2 }}>
          <Batters m={m} size={14} />
        </View>
        <View style={{ gap: 5, alignItems: narrow ? 'flex-start' : 'flex-end' }}>
          <BowlerLine m={m} />
          <Chips chips={m.chips} size={20} />
        </View>
      </View>
    </View>
  );
}

/** Neon line: black glass edged with a glowing line and the team colour under the score. */
function NeonLine({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  return (
    <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'center', gap: 14, backgroundColor: p.bg, borderRadius: Math.min(m.corner, 16), borderWidth: 2, borderColor: p.accent, paddingHorizontal: 14, paddingVertical: 8, shadowColor: p.accent, shadowOpacity: 0.7, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
        <Text style={{ ...cond, color: p.accent, fontWeight: '900', fontSize: 18, letterSpacing: 2 }}>{upper(m.team.short)}</Text>
        <View>
          <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 30, lineHeight: 32 }, TABULAR]}>{m.score}</Text>
          <View style={{ height: 3, borderRadius: 2, backgroundColor: m.team.colour }} />
        </View>
        <Text style={[{ ...cond, color: p.muted, fontWeight: '700', fontSize: 13 }, TABULAR]}>{m.overs}</Text>
      </View>
      <View style={{ flex: narrow ? undefined : 1, gap: 2 }}>
        <Batters m={m} size={14} />
      </View>
      <View style={{ gap: 5, alignItems: narrow ? 'flex-start' : 'flex-end' }}>
        <BowlerLine m={m} />
        <Chips chips={m.chips} size={20} />
      </View>
    </View>
  );
}

/** Blocks: square tiles side by side, each with a small label over its figure. */
function Blocks({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const tile = (label: string, value: React.ReactNode, bg: string, fg: string, wide?: boolean) => (
    <View style={{ minWidth: wide ? 150 : 86, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: bg, justifyContent: 'center', ...shadow }}>
      <Text style={{ ...cond, color: fg, opacity: 0.7, fontWeight: '800', fontSize: 10, letterSpacing: 1.5 }}>{label}</Text>
      {value}
    </View>
  );
  const striker = m.batters.find((b) => b.onStrike);
  const other = m.batters.find((b) => !b.onStrike);
  const big = (s: string, col: string) => <Text style={[{ ...cond, color: col, fontWeight: '900', fontSize: 22 }, TABULAR]}>{s}</Text>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {tile(
        'TEAM',
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
          {big(upper(m.team.short), m.team.text)}
        </View>,
        m.team.colour,
        m.team.text,
      )}
      {tile('SCORE', big(m.score, p.text), p.bg, p.text)}
      {tile('OVERS', big(m.overs.split(' ')[0] ?? '', p.accent), p.bg, p.text)}
      {striker ? tile('ON STRIKE', <Text style={{ ...cond, color: p.text, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{upper(striker.name)} {striker.runs} ({striker.balls})</Text>, p.panel, p.text, true) : null}
      {other ? tile('BATTER', <Text style={{ ...cond, color: p.text, fontWeight: '600', fontSize: 16 }} numberOfLines={1}>{upper(other.name)} {other.runs} ({other.balls})</Text>, p.panel, p.text, true) : null}
      {tile('THIS OVER', <Chips chips={m.chips} size={18} />, p.bg, p.text, true)}
    </View>
  );
}

/** Badge: a big round team badge with the score, overlapping a rounded info bar. */
function Badge({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: m.team.colour, borderWidth: 4, borderColor: p.accent, alignItems: 'center', justifyContent: 'center', zIndex: 2, ...shadow }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : <Text style={{ ...cond, color: m.team.text, fontWeight: '800', fontSize: 13, letterSpacing: 1 }}>{upper(m.team.short)}</Text>}
        <Text style={[{ ...cond, color: m.team.text, fontWeight: '900', fontSize: 26, lineHeight: 28 }, TABULAR]}>{m.score}</Text>
        <Text style={[{ ...cond, color: m.team.text, fontWeight: '700', fontSize: 11, opacity: 0.85 }, TABULAR]}>{m.overs.split(' ')[0]}</Text>
      </View>
      <View style={{ flex: 1, flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'center', gap: narrow ? 4 : 14, marginLeft: -30, paddingLeft: 42, paddingRight: 16, paddingVertical: 8, backgroundColor: p.bg, borderRadius: 999, ...shadow }}>
        <View style={{ flex: narrow ? undefined : 1, gap: 2 }}>
          <Batters m={m} size={14} />
        </View>
        <View style={{ gap: 4, alignItems: narrow ? 'flex-start' : 'flex-end' }}>
          <BowlerLine m={m} />
          <Chips chips={m.chips} size={18} />
        </View>
      </View>
    </View>
  );
}

/** Score bug: a small centred bug, team v team with the score between, rates underneath. */
function Bug({ m }: { m: ScoreModel }) {
  const p = m.palette;
  return (
    <View style={{ alignSelf: 'center', alignItems: 'center', ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'stretch', borderRadius: 10, overflow: 'hidden' }}>
        <View style={{ backgroundColor: m.team.colour, paddingHorizontal: 14, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
          <Text style={{ ...cond, color: m.team.text, fontWeight: '900', fontSize: 18, letterSpacing: 1 }}>{upper(m.team.short)}</Text>
        </View>
        <View style={{ backgroundColor: p.bg, paddingHorizontal: 16, paddingVertical: 4, alignItems: 'center' }}>
          <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 30, lineHeight: 32 }, TABULAR]}>{m.score}</Text>
          <Text style={[{ ...cond, color: p.accent, fontWeight: '800', fontSize: 11 }, TABULAR]}>{m.overs} OV</Text>
        </View>
        <View style={{ backgroundColor: p.panel, paddingHorizontal: 14, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {m.opponentLogo ? <Image source={{ uri: m.opponentLogo }} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : null}
          <Text style={{ ...cond, color: p.muted, fontWeight: '800', fontSize: 16, letterSpacing: 1 }}>v {upper(m.opponent)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: p.bg, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, paddingHorizontal: 12, paddingVertical: 4, opacity: 0.95 }}>
        {m.batters.map((b) => (
          <Text key={b.name} style={{ ...cond, color: p.text, fontWeight: b.onStrike ? '800' : '500', fontSize: 12 }}>
            {upper(b.name)} {b.runs}
            {b.onStrike ? '*' : ''}
          </Text>
        ))}
        <Chips chips={m.chips.slice(-4)} size={16} />
      </View>
    </View>
  );
}

/** Lower third: a light plate with a dark tag on top and a red edge, like a news strap. */
function LowerThird({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  return (
    <View>
      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#101B3A', paddingHorizontal: 12, paddingVertical: 4 }}>
        {m.team.logo ? <Image source={{ uri: m.team.logo }} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' }} contentFit="contain" /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.accent }} />}
        <Text style={{ ...cond, color: '#FFFFFF', fontWeight: '800', fontSize: 12, letterSpacing: 2 }}>
          LIVE · {upper(m.team.short)} v {upper(m.opponent)}
        </Text>
      </View>
      <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'center', gap: narrow ? 6 : 16, backgroundColor: p.bg, borderLeftWidth: 8, borderLeftColor: p.accent, paddingHorizontal: 14, paddingVertical: 8, ...shadow }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[{ ...cond, color: p.text, fontWeight: '900', fontSize: 32 }, TABULAR]}>{m.score}</Text>
          <Text style={[{ ...cond, color: p.muted, fontWeight: '700', fontSize: 14 }, TABULAR]}>{m.overs} OV</Text>
        </View>
        <View style={{ flex: narrow ? undefined : 1, gap: 2 }}>
          <Batters m={m} size={14} />
        </View>
        <View style={{ gap: 5, alignItems: narrow ? 'flex-start' : 'flex-end' }}>
          <BowlerLine m={m} />
          <Chips chips={m.chips} size={20} />
        </View>
      </View>
    </View>
  );
}

/** Pro gradient: a rich gradient bar with a gold edge and a slanted team block. */
function Gradient({ m, narrow }: { m: ScoreModel; narrow: boolean }) {
  const p = m.palette;
  return (
    <LinearGradient colors={[p.bg, p.panel]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: Math.min(m.corner, 12), overflow: 'hidden', borderBottomWidth: 3, borderBottomColor: p.accent, ...shadow }}>
      <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'stretch', minHeight: 62 }}>
        <View style={{ flexDirection: 'row' }}>
          <TeamBlock m={m} size={22} />
          <Score m={m} size={30} />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', gap: 3 }}>
          <Batters m={m} size={14} />
        </View>
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', alignItems: narrow ? 'flex-start' : 'flex-end', gap: 5 }}>
          <BowlerLine m={m} />
          <Chips chips={m.chips} size={20} />
        </View>
      </View>
    </LinearGradient>
  );
}

/** Round team badge at the end of the TV bug: short code over BATTING / BOWLING. */
function BugBadge({ colour, short, label }: { colour: string; short: string; label: string }) {
  return (
    <View style={{ width: 92, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colour, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: readableOn(colour), fontWeight: '900', fontSize: 22, fontFamily: CONDENSED }}>{upper(short)}</Text>
        <Text style={{ color: readableOn(colour), fontWeight: '800', fontSize: 8, letterSpacing: 1, fontFamily: CONDENSED }}>{label}</Text>
      </View>
    </View>
  );
}

/**
 * TV score bug, as in the photo: a white bar with a round batting badge on the left and a
 * round bowling badge on the right, the two batters, a black centre block (team v team, the
 * big score, the overs), the bowler and this over — and the orange line under the centre
 * block for the chase, the rates, or the result. The bowler's figures drop their brackets
 * ("0-9 1.3"), and the batters show runs and balls with no brackets, as in the photo.
 */
function TvBug({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const overs = m.overs.split(' / ')[0] ?? m.overs;
  const figures = m.bowler ? m.bowler.figures.replace(/[()]/g, '') : '';
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: Math.min(m.corner, 8), overflow: 'hidden', ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 84 }}>
        <BugBadge colour={m.team.colour} short={m.team.short} label="BATTING" />
        <View style={{ flex: 1, justifyContent: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 8 }}>
          {m.batters.map((b) => (
            <View key={b.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: b.onStrike ? p.accent : 'transparent', fontSize: 18, fontWeight: '900', fontFamily: CONDENSED }}>›</Text>
              <Text style={{ color: p.text, fontSize: 15, fontWeight: b.onStrike ? '800' : '500', flex: 1, letterSpacing: 0.4, fontFamily: CONDENSED }} numberOfLines={1}>
                {upper(b.name)}
              </Text>
              <Text style={[{ color: p.text, fontSize: 18, fontWeight: '900', fontFamily: CONDENSED }, TABULAR]}>{b.runs}</Text>
              <Text style={[{ color: p.muted, fontSize: 14, fontWeight: '600', fontFamily: CONDENSED }, TABULAR]}>{b.balls}</Text>
            </View>
          ))}
        </View>
        <View style={{ width: 340, backgroundColor: '#111318', justifyContent: 'center' }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 2 }}>
            <Text style={{ color: '#B9BEC9', fontSize: 13, fontWeight: '800', letterSpacing: 1, fontFamily: CONDENSED }}>
              {upper(m.team.short)} v {upper(m.opponent)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
              <Text style={[{ color: '#FFFFFF', fontWeight: '900', fontSize: 40, lineHeight: 44, fontFamily: CONDENSED }, TABULAR]}>{m.score}</Text>
              <Text style={[{ color: '#FFFFFF', fontWeight: '800', fontSize: 20, fontFamily: CONDENSED }, TABULAR]}>{overs}</Text>
            </View>
          </View>
          {m.bugStrip ? (
            <View style={{ backgroundColor: p.accent, paddingHorizontal: 14, paddingVertical: 5, marginTop: 6 }}>
              <Text style={{ color: readableOn(p.accent), fontSize: 12, fontWeight: '800', letterSpacing: 0.5, fontFamily: CONDENSED }} numberOfLines={1}>
                {m.bugStrip}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', alignItems: 'flex-end', gap: 6, minWidth: 210 }}>
          <BowlerAnim m={m}>
            <Text style={{ color: p.text, fontSize: 14, fontWeight: '700', letterSpacing: 0.4, fontFamily: CONDENSED }} numberOfLines={1}>
              {m.bowler ? (
                <>
                  {upper(m.bowler.name)} <Text style={{ color: p.accent, fontWeight: '900' }}>{figures}</Text>
                </>
              ) : (
                upper(m.opponent)
              )}
            </Text>
          </BowlerAnim>
          <Chips chips={m.chips} />
        </View>
        <BugBadge colour={m.opponentColour} short={m.opponent} label="BOWLING" />
      </View>
    </View>
  );
}
