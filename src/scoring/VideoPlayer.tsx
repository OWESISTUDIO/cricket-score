import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Modal, Pressable, View } from 'react-native';
import { fileUri } from '@/store/videoFiles';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

/**
 * The app's video player: a full-screen modal with the system's own controls
 * (expo-video). Until the Videos screen, recorded videos were only ever cut,
 * saved to the gallery and shared — nothing played inside the app. The player
 * is made only while a video is open, so the hook always has a real source.
 */
export function VideoPlayerModal({ path, title, onClose }: { path: string | null; title: string; onClose: () => void }) {
  return (
    <Modal visible={!!path} animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space(4), paddingVertical: 12, backgroundColor: '#101B3A' }}>
          <Text style={{ flex: 1, color: '#FFF', fontWeight: '800', fontSize: 16 }} numberOfLines={1}>
            {title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}>
            <Ionicons name="close" size={20} color="#FFF" />
          </Pressable>
        </View>
        {path ? <Player path={path} /> : null}
      </View>
    </Modal>
  );
}

function Player({ path }: { path: string }) {
  const player = useVideoPlayer(fileUri(path), (p) => {
    p.play();
  });
  return <VideoView player={player} nativeControls contentFit="contain" fullscreenOptions={{ enable: true }} style={{ flex: 1 }} />;
}
