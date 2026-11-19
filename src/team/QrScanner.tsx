import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';

/** The phone camera reading a QR code; calls back once with what it read. */
export function QrScanner({ onCode, onClose }: { onCode: (text: string) => void; onClose: () => void }) {
  const [permission, ask] = useCameraPermissions();
  const done = useRef(false);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <View style={{ padding: 20, gap: 12, alignItems: 'center' }}>
        <Text style={{ textAlign: 'center' }}>QR scan ke liye camera ki ijazat chahiye.</Text>
        <Pressable onPress={() => void ask()} style={{ backgroundColor: '#D10F25', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 }}>
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Ijazat dein</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ height: 320, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={(r) => {
          if (done.current) return;
          done.current = true;
          onCode(r.data);
        }}
      />
      <Pressable onPress={onClose} style={{ position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
        <Text style={{ color: '#FFF', fontWeight: '700' }}>Band karein</Text>
      </Pressable>
    </View>
  );
}
