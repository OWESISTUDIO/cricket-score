import type { StoredMatch } from '@/store/matches';
import { Card } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

/** Videos are cut on the phone that recorded the match. */
export function VideoHighlights(_props: { match: StoredMatch }) {
  const c = useColors();
  return (
    <Card style={{ gap: 6, marginBottom: space(4) }}>
      <Text style={{ fontWeight: '800', fontSize: 16 }}>Highlights video</Text>
      <Text style={{ color: c.muted, fontSize: 13 }}>Highlights video aur reel us phone ki app mein banti hai jis se live aur recording hui.</Text>
    </Card>
  );
}
