import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { chipFor } from '@/design/scoreModel';
import { readableOn } from '@/design/themes';
import { CONDENSED, TABULAR } from '@/design/type';
import { feed, type FeedItem, type Lang } from '@/engine/feed';
import type { MatchEvent, MatchSetup } from '@/engine/types';
import { radius, space, useColors, type Colors } from '@/ui/tokens';

const PAGE = 30;

/**
 * Ball-by-ball commentary laid out like an international match centre: over number and a
 * coloured ball chip on the left, the line and the score on the right; an end-of-over summary
 * band after every over; gold cards for fifties, partnerships, the innings break and the result.
 * Roman Urdu or English, newest first, thirty at a time.
 */
export function CommentaryFeed({ setup, events }: { setup: MatchSetup; events: readonly MatchEvent[] }) {
  const c = useColors();
  const [lang, setLang] = useState<Lang>('ur');
  const [shown, setShown] = useState(PAGE);
  const items = useMemo(() => feed(setup, events, lang), [setup, events, lang]);
  if (!items.length) return null;

  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden', marginBottom: space(4) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3), gap: 8 }}>
        <Text style={{ fontFamily: CONDENSED, color: c.text, fontWeight: '900', fontSize: 16, letterSpacing: 1, flex: 1 }}>COMMENTARY</Text>
        {(['ur', 'en'] as const).map((l) => {
          const on = lang === l;
          return (
            <Pressable
              key={l}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setLang(l)}
              style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.surface2 }}
            >
              <Text style={{ color: on ? c.onPrimary : c.muted, fontWeight: '800', fontSize: 12 }}>{l === 'ur' ? 'Urdu' : 'English'}</Text>
            </Pressable>
          );
        })}
      </View>
      {items.slice(0, shown).map((it) => (
        <Row key={it.id} it={it} c={c} />
      ))}
      {items.length > shown ? (
        <Pressable onPress={() => setShown((n) => n + PAGE)} style={{ padding: space(4), alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line }}>
          <Text style={{ color: c.primary, fontWeight: '800' }}>Aur dekhein ({items.length - shown})</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Row({ it, c }: { it: FeedItem; c: Colors }) {
  if (it.kind === 'over') {
    return (
      <View style={{ backgroundColor: c.surface2, paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: c.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ fontFamily: CONDENSED, color: c.muted, fontWeight: '900', fontSize: 12, letterSpacing: 1, flex: 1 }}>
            END OF OVER {it.over} · {it.runs} RUN{it.runs === 1 ? '' : 'S'}
            {it.wickets ? ` · ${String(it.wickets)} WKT` : ''}
          </Text>
          <Text style={[{ fontFamily: CONDENSED, color: c.text, fontWeight: '900', fontSize: 18 }, TABULAR]}>
            {it.team.toUpperCase()} {it.score}
          </Text>
        </View>
        <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>
          CRR {it.crr}
          {it.batters ? `  ·  ${it.batters}` : ''}
        </Text>
        {it.bowler ? <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>Bowler: {it.bowler}</Text> : null}
      </View>
    );
  }
  if (it.kind === 'moment') {
    const bg = it.tone === 'gold' ? c.accent : it.tone === 'wicket' ? c.danger : c.info;
    return (
      <View style={{ marginHorizontal: space(3), marginVertical: space(2), backgroundColor: bg, borderRadius: radius.md, paddingHorizontal: space(4), paddingVertical: space(3) }}>
        <Text style={{ fontFamily: CONDENSED, color: readableOn(bg), fontWeight: '900', fontStyle: 'italic', fontSize: 20, letterSpacing: 1.5 }}>{it.title}</Text>
        <Text style={{ color: readableOn(bg), fontSize: 14, marginTop: 2, fontWeight: '600' }}>{it.text}</Text>
      </View>
    );
  }
  const chip = chipFor(it.mark, { bg: c.surface, panel: c.surface2, text: c.text, muted: c.muted, accent: c.accent, four: c.four, six: c.six, wicket: c.danger });
  const big = it.mark.kind === 'six' || it.mark.kind === 'four' || it.mark.kind === 'wicket';
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: c.line }}>
      <View style={{ alignItems: 'center', width: 38, gap: 6 }}>
        <Text style={[{ fontFamily: CONDENSED, color: c.muted, fontWeight: '800', fontSize: 13 }, TABULAR]}>{it.over}</Text>
        <View
          style={{
            minWidth: 30,
            height: 30,
            paddingHorizontal: 5,
            borderRadius: 15,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: chip.bg,
            borderWidth: chip.border ? 1.5 : 0,
            borderColor: chip.border ?? 'transparent',
          }}
        >
          <Text style={{ fontFamily: CONDENSED, color: chip.fg, fontWeight: '900', fontSize: 12 }}>{chip.label}</Text>
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 15, lineHeight: 21, fontWeight: big ? '800' : '400' }}>{it.text}</Text>
        {it.note ? <Text style={{ color: c.accent, fontSize: 13, fontWeight: '800', marginTop: 3 }}>{it.note}</Text> : null}
      </View>
      <Text style={[{ fontFamily: CONDENSED, color: c.muted, fontSize: 13, fontWeight: '700' }, TABULAR]}>{it.score}</Text>
    </View>
  );
}
