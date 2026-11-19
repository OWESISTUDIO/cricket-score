import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { playerOfTheMatch } from '@/engine/potm';
import type { MatchState } from '@/engine/types';
import { Card } from '@/ui/kit';
import { space, useColors } from '@/ui/tokens';

/** Shown once the match has a result: the pick, why, and the two runners-up. */
export function PotmCard({ state }: { state: MatchState }) {
  const c = useColors();
  const [best, ...rest] = playerOfTheMatch(state);
  if (!best) return null;
  return (
    <Card style={{ marginBottom: space(4), borderColor: c.accent, backgroundColor: c.accentSoft }}>
      <Text style={{ color: c.accent, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>🏅 PLAYER OF THE MATCH</Text>
      <Text style={{ color: c.text, fontWeight: '800', fontSize: 20, marginTop: space(1) }}>{best.name}</Text>
      <Text style={{ color: c.text }}>
        {best.reason} · {state.setup.teams[best.team].name}
      </Text>
      {rest.length > 0 && (
        <View style={{ marginTop: space(2) }}>
          {rest.map((p) => (
            <Text key={p.player} style={{ color: c.muted, fontSize: 13 }}>
              {p.name} — {p.reason}
            </Text>
          ))}
        </View>
      )}
    </Card>
  );
}
