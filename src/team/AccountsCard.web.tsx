import { Card } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/tokens';

/** In a browser, accounts are connected in the phone app. */
export function AccountsCard() {
  const c = useColors();
  return (
    <Card style={{ gap: 6 }}>
      <Text style={{ fontWeight: '800', fontSize: 17 }}>YouTube aur Facebook</Text>
      <Text style={{ color: c.muted }}>YouTube/Facebook account sirf phone ki app mein judte hain. Browser se scoring, live score link aur OBS overlay chalte hain.</Text>
    </Card>
  );
}
