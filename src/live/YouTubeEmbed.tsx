import { createElement } from 'react';
import { Platform, View } from 'react-native';
import { youTubeEmbedUrl } from './youtubeEmbed';

/**
 * YouTube's official iframe player for the broadcast this app created
 * (item 48), web only — on the phone the live page keeps its Watch buttons.
 * The iframe is a plain DOM element (this screen already runs on the web
 * build); it is created with NO autoplay, so nothing plays — and no view
 * counts — until the viewer taps play themselves.
 */
export function YouTubeEmbed({ videoId, startSeconds }: { videoId: string; startSeconds?: number }) {
  if (Platform.OS !== 'web') return null;
  return (
    <View style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      {createElement('iframe', {
        src: youTubeEmbedUrl(videoId, startSeconds),
        title: 'Live stream',
        style: { width: '100%', height: '100%', border: 0, display: 'block' },
        allow: 'accelerometer; encrypted-media; picture-in-picture',
        allowFullScreen: true,
      })}
    </View>
  );
}
