import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { highlights, type Moment, type MomentKind } from '@/engine/highlights';
import type { MatchEvent, MatchSetup } from '@/engine/types';
import { Choice } from '@/ui/kit';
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
        <Choice<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `Sab (${String(all.length)})` },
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
          <View key={`${String(m.innings)}-${m.over}-${m.kind}-${String(i)}`} style={{ flexDirection: 'row', gap: space(3), alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.line, padding: space(3) }}>
            <View style={{ minWidth: 40, height: 40, borderRadius: radius.pill, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ color: t.fg, fontWeight: '800' }}>{ICON[m.kind]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: '700' }}>{m.title}</Text>
              <Text style={{ color: c.text }}>{m.text}</Text>
              <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>
                {inningsName(m)} · over {m.over}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
