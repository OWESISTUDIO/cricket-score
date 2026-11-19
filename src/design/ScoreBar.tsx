import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import type { MatchState } from '@/engine/types';
import { readableOn } from './themes';
import { celebrationFor, deliveries, lastBall, scoreModel, type Chip, type ScoreModel } from './scoreModel';

/**
 * The broadcast scoreboard, in the match's design and team colours. Wide screens get one bar;
 * narrow ones (phones) get two rows, so nothing is ever cut off.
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
      <Flash state={state} model={m} />
      {narrow ? <Narrow m={m} /> : <Wide m={m} />}
      {m.banner ? (
        <View style={{ alignSelf: 'flex-start', marginTop: 6, backgroundColor: m.palette.accent, borderRadius: Math.min(m.corner, 12), paddingHorizontal: 12, paddingVertical: 5 }}>
          <Text style={{ color: readableOn(m.palette.accent), fontWeight: '800', fontSize: 14 }}>{m.banner}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Chips({ chips, size = 24 }: { chips: Chip[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {chips.map((c, i) => (
        <View
          key={i}
          style={{
            minWidth: size,
            height: size,
            paddingHorizontal: 5,
            borderRadius: size / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.bg,
            borderWidth: c.border ? 1.5 : 0,
            borderColor: c.border ?? 'transparent',
          }}
        >
          <Text style={{ color: c.fg, fontSize: size * 0.46, fontWeight: '800' }}>{c.label}</Text>
        </View>
      ))}
    </View>
  );
}

function Wide({ m }: { m: ScoreModel }) {
  const p = m.palette;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', backgroundColor: p.bg, borderRadius: m.corner, overflow: 'hidden', borderWidth: 1, borderColor: p.panel }}>
      <View style={{ backgroundColor: m.team.colour, paddingHorizontal: 20, justifyContent: 'center' }}>
        <Text style={{ color: m.team.text, fontWeight: '900', fontSize: 24, letterSpacing: 0.5 }}>{m.team.short}</Text>
      </View>
      <View style={{ paddingHorizontal: 18, paddingVertical: 8, justifyContent: 'center' }}>
        <Text style={{ color: p.text, fontWeight: '900', fontSize: 30, lineHeight: 34 }}>{m.score}</Text>
        <Text style={{ color: p.muted, fontSize: 13, fontWeight: '600' }}>{m.overs} ov</Text>
      </View>
      <View style={{ flex: 1, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: p.panel, justifyContent: 'center', gap: 3 }}>
        {m.batters.map((b) => (
          <View key={b.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: b.onStrike ? p.accent : 'transparent' }} />
            <Text style={{ color: p.text, fontSize: 15, fontWeight: b.onStrike ? '800' : '500', flex: 1 }} numberOfLines={1}>
              {b.name}
            </Text>
            <Text style={{ color: p.text, fontSize: 15, fontWeight: '800' }}>
              {b.runs} <Text style={{ color: p.muted, fontWeight: '500' }}>({b.balls})</Text>
            </Text>
          </View>
        ))}
      </View>
      <View style={{ paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center', alignItems: 'flex-end', gap: 5, minWidth: 180 }}>
        <Text style={{ color: p.text, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
          {m.bowler ? `${m.bowler.name}  ${m.bowler.figures}` : m.opponent}
        </Text>
        <Chips chips={m.chips} />
      </View>
    </View>
  );
}

function Narrow({ m }: { m: ScoreModel }) {
  const p = m.palette;
  const radius = Math.min(m.corner, 18);
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: radius, overflow: 'hidden', borderWidth: 1, borderColor: p.panel }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ backgroundColor: m.team.colour, alignSelf: 'stretch', paddingHorizontal: 14, justifyContent: 'center' }}>
          <Text style={{ color: m.team.text, fontWeight: '900', fontSize: 20 }}>{m.team.short}</Text>
        </View>
        <View style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text style={{ color: p.text, fontWeight: '900', fontSize: 26, lineHeight: 30 }}>{m.score}</Text>
          <Text style={{ color: p.muted, fontSize: 12, fontWeight: '600' }}>{m.overs} ov</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end', paddingRight: 12 }}>
          <Chips chips={m.chips} size={22} />
        </View>
      </View>
      <View style={{ backgroundColor: p.panel, paddingHorizontal: 14, paddingVertical: 8, gap: 3 }}>
        {m.batters.map((b) => (
          <View key={b.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: b.onStrike ? p.accent : 'transparent' }} />
            <Text style={{ color: p.text, fontSize: 14, fontWeight: b.onStrike ? '800' : '500', flex: 1 }} numberOfLines={1}>
              {b.name}
            </Text>
            <Text style={{ color: p.text, fontSize: 14, fontWeight: '800' }}>
              {b.runs} <Text style={{ color: p.muted, fontWeight: '500' }}>({b.balls})</Text>
            </Text>
          </View>
        ))}
        {m.bowler ? (
          <Text style={{ color: p.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
            ⚾ {m.bowler.name}  {m.bowler.figures}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** On a 4, 6 or wicket a big banner pops above the bar, then leaves. Undo never celebrates. */
function Flash({ state, model }: { state: MatchState; model: ScoreModel }) {
  const count = deliveries(state);
  const seen = useRef(count);
  const anim = useRef(new Animated.Value(0)).current;
  const [show, setShow] = useState<{ label: string; colour: string } | null>(null);
  const last = lastBall(state);

  useEffect(() => {
    if (count === seen.current) return;
    const forward = count > seen.current;
    seen.current = count;
    const c = forward ? celebrationFor(last, model.palette) : null;
    if (!c) return;
    setShow(c);
    anim.setValue(0);
    Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.delay(1600),
      Animated.timing(anim, { toValue: 2, duration: 360, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => setShow(null));
  }, [count, last, anim, model.palette]);

  if (!show) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        right: 0,
        marginBottom: 10,
        alignItems: 'center',
        zIndex: 5,
        opacity: anim.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
        transform: [
          { translateY: anim.interpolate({ inputRange: [0, 1, 2], outputRange: [30, 0, -10] }) },
          { scale: anim.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 1.05] }) },
        ],
      }}
    >
      <View style={{ backgroundColor: show.colour, paddingHorizontal: 34, paddingVertical: 10, borderRadius: 999 }}>
        <Text style={{ color: readableOn(show.colour), fontWeight: '900', fontSize: 38, letterSpacing: 2 }}>{show.label}</Text>
      </View>
    </Animated.View>
  );
}
