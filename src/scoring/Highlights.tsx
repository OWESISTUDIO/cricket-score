import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { highlights, type Moment, type MomentKind } from '@/engine/highlights';
import type { MatchEvent, MatchSetup } from '@/engine/types';
import { Segmented } from '@/ui/kit';
import { radius, space, useColors, type Colors } from '@/ui/tokens';

type Filter = 'all' | 'four' | 'six' | 'wicket';
const ICON: Record<MomentKind, string> = {
  four: '4',
  six: '6',
  wicket: 'W',
  fifty: '50',
  hundred: '100',
  'five-for': '5W',
  innings: 'INN',
  result: 'WIN',
};

function tone(c: Colors, kind: MomentKind): { fg: string; bg: string } {
  if (kind === 'six') return { fg: c.onPrimary, bg: c.six };
  if (kind === 'four') return { fg: c.onPrimary, bg: c.four };
  if (kind === 'wicket' || kind === 'five-for') return { fg: c.onPrimary, bg: c.danger };
  if (kind === 'fifty' || kind === 'hundred' || kind === 'result') return { fg: c.text, bg: c.accentSoft };
  return { fg: c.text, bg: c.surface2 };
}

/** Timeline of a match's best moments, newest first, with quick filters. */
export function HighlightsList({ setup, events, limit, filters = true }: { setup: MatchSetup; events: readonly MatchEvent[]; limit?: number; filters?: boolean }) {
  const c = useColors();
  const [filter, setFilter] = useState<Filter>('all');
  const all = useMemo(() => highlights(setup, events), [setup, events]);
  const shown = all.filter((m) => filter === 'all' || m.kind === filter).reverse().slice(0, limit ?? Infinity);
  const inningsName = (m: Moment) => setup.teams[m.innings === 0 ? setup.battingFirst : 1 - setup.battingFirst]?.short ?? '';

  return (
    <View style={{ gap: space(3) }}>
      {filters && (
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `Sab ${String(all.length)}` },
            { value: 'four', label: 'Chauke' },
            { value: 'six', label: 'Chhakke' },
            { value: 'wicket', label: 'Wickets' },
          ]}
        />
      )}
      {shown.length === 0 && <Text style={{ color: c.muted }}>Abhi koi khaas lamha nahi — pehla chauka, chhakka ya wicket hote hi yahan aa jayega.</Text>}
      {shown.map((m, i) => {
        const t = tone(c, m.kind);
        return (
          <View
            key={`${String(m.innings)}-${m.over}-${m.kind}-${String(i)}`}
            style={{ flexDirection: 'row', gap: space(3), alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.lg, padding: space(4), shadowColor: c.shadow, shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }}
          >
            <View style={{ minWidth: 46, height: 46, borderRadius: 23, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ color: t.fg, fontWeight: '800', fontSize: 15 }}>{ICON[m.kind]}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: c.text, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {m.title}
                </Text>
                <View style={{ backgroundColor: c.surface2, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={{ color: c.muted, fontSize: 11, fontWeight: '600' }}>
                    {inningsName(m)} · {m.over}
                  </Text>
                </View>
              </View>
              <Text style={{ color: c.muted, fontSize: 13 }}>{m.text}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
