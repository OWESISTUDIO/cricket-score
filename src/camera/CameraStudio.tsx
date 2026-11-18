import { Text, View } from 'react-native';
import type { StoredMatch } from '@/store/matches';

/**
 * On a phone app build the camera studio needs a native video module (coming later). Until
 * then live + scoring runs in the phone's browser through the laptop link.
 */
export function CameraStudio(_: { match: StoredMatch }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ fontSize: 40 }}>📹</Text>
      <Text style={{ fontSize: 18, fontWeight: '800', textAlign: 'center', marginTop: 10 }}>
        Live camera abhi browser mein chalta hai
      </Text>
      <Text style={{ textAlign: 'center', marginTop: 8, opacity: 0.7 }}>
        Laptop par Start-Live chalayein aur jo link mile, phone ke Chrome mein kholein.
      </Text>
    </View>
  );
}
