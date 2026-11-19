import { useLocalSearchParams } from 'expo-router';
import { Platform, View } from 'react-native';
import { Text } from '@/ui/Text';
import { ScoreBar } from '@/design/ScoreBar';
import { useLive } from '@/live/useLive';

/**
 * For OBS / Streamlabs "browser source": a transparent page with only the scoreboard at the
 * bottom. `?design=<id>` overrides the match's design for this stream only.
 */
export default function Overlay() {
  const { code, design } = useLocalSearchParams<{ code: string; design?: string }>();
  const live = useLive(code);

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.body.style.background = 'transparent';
  }

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', padding: 24, backgroundColor: 'transparent' }}>
      {live.status === 'live' ? (
        <ScoreBar
          state={live.state}
          designId={design ?? live.snapshot.designId}
          teamColours={live.snapshot.teamColours}
        />
      ) : (
        <Text style={{ color: '#FFFFFF', opacity: 0.6, textAlign: 'center' }}>
          {live.status === 'waiting' ? `Match ${code ?? ''} ka intezar…` : 'Jor raha hai…'}
        </Text>
      )}
    </View>
  );
}
