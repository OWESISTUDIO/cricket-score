import { View } from 'react-native';
import { Text } from '@/ui/Text';

/** In a browser the code is typed; the phone app can scan. */
export function QrScanner(_props: { onCode: (text: string) => void; onClose: () => void }) {
  return (
    <View style={{ padding: 16 }}>
      <Text style={{ textAlign: 'center' }}>A browser cannot scan. Type the code, or scan the QR with a phone camera.</Text>
    </View>
  );
}
