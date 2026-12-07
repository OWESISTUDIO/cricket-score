import { Ionicons } from '@expo/vector-icons';
import { View, type ViewStyle } from 'react-native';
import { Text } from '@/ui/Text';

/**
 * In a browser the code is typed; the phone app can scan. In `fill` mode the design's
 * scanner face is drawn over a dark stand-in, so the layout still reads on web.
 */
export function QrScanner({ fill }: { onCode: (text: string) => void; onClose: () => void; fill?: boolean }) {
  if (!fill) {
    return (
      <View style={{ padding: 16 }}>
        <Text style={{ textAlign: 'center' }}>A browser cannot scan. Type the code, or scan the QR with a phone camera.</Text>
      </View>
    );
  }
  const S = 250;
  const corner = (at: ViewStyle, edges: ViewStyle) => <View style={[{ position: 'absolute', width: 36, height: 36, borderColor: '#FFFFFF' }, at, edges]} />;
  return (
    <View style={{ flex: 1, backgroundColor: '#101623' }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <View style={{ width: S, height: S }}>
          {corner({ top: 0, left: 0 }, { borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 16 })}
          {corner({ top: 0, right: 0 }, { borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 16 })}
          {corner({ bottom: 0, left: 0 }, { borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 16 })}
          {corner({ bottom: 0, right: 0 }, { borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 16 })}
          <View style={{ position: 'absolute', left: -6, right: -6, top: S / 2 - 1, height: 2.5, borderRadius: 2, backgroundColor: '#FF2038' }} />
        </View>
        <Text style={{ color: '#C9D2E8', textAlign: 'center', paddingHorizontal: 32 }}>A browser cannot scan. Scan the QR with the phone app, or go back and type the code.</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 18, backgroundColor: 'rgba(3,6,14,0.55)' }}>
        <Ionicons name="scan-outline" size={26} color="#FFF" />
        <Text style={{ color: '#FFF', fontWeight: '600', fontSize: 15, lineHeight: 20 }}>
          Align the QR code{'\n'}within the frame
        </Text>
      </View>
    </View>
  );
}
