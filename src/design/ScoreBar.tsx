import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Text } from '@/ui/Text';
import type { MatchState } from '@/engine/types';
import { readableOn } from './themes';
import { CONDENSED, TABULAR } from './type';
import { deliveries, momentFor, scoreModel, type Chip, type Moment, type ScoreModel, type StripItem } from './scoreModel';

/**
 * The broadcast scoreboard, in the match's design and team colours: a slanted team block, the
 * score, both batters, the bowler and this over, with a thin information strip underneath (rates,
 * target, partnership). Wide screens get one bar; phones get two rows so nothing is cut off.
 */
export function ScoreBar({
  state,
  designId,
  teamColours,
}: {
  state: MatchState;
  designId: string;
  teamColours: [string, string];
}) {
  const m = scoreModel(state, designId, teamColours);
  const [width, setWidth] = useState(0);
  const narrow = width > 0 && width < 620;

  return (
    <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Sweep state={state} model={m} width={width} />
      {narrow ? <Narrow m={m} /> : <Wide m={m} />}
      <Strip m={m} />
    </View>
  );
}

const upper = (s: string) => s.toUpperCase();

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

/** Team colour block with a slanted right edge, like a TV score bug. */
function TeamBlock({ m, size }: { m: ScoreModel; size: number }) {
  return (
    <View style={{ justifyContent: 'center', paddingLeft: size * 0.6, paddingRight: size * 1.1 }}>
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
          <Text style={{ color: p.text, fontSize: 14, fontWeight: '700', letterSpacing: 0.4, fontFamily: CONDENSED }} numberOfLines={1}>
            {m.bowler ? (
              <>
                {upper(m.bowler.name)} <Text style={{ color: p.accent, fontWeight: '900' }}>{m.bowler.figures}</Text>
              </>
            ) : (
              upper(m.opponent)
            )}
          </Text>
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
          <Text style={{ color: p.muted, fontSize: 13, marginTop: 2, fontWeight: '700', letterSpacing: 0.4, fontFamily: CONDENSED }} numberOfLines={1}>
            {upper(m.bowler.name)} <Text style={{ color: p.accent, fontWeight: '900' }}>{m.bowler.figures}</Text>
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Rates, target, partnership — one hot item in the accent colour, the rest quiet. */
function Strip({ m }: { m: ScoreModel }) {
  const p = m.palette;
  if (!m.strip.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', marginTop: 4, borderRadius: 4, overflow: 'hidden', backgroundColor: p.bg }}>
      {m.strip.map((s: StripItem, i) => (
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
  const anim = useRef(new Animated.Value(0)).current;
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
