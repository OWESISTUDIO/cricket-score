import { createElement } from 'react';
import { View } from 'react-native';
import { youTubeEmbedUrl } from './youtubeEmbed';

/**
 * YouTube's official iframe player for the broadcast this app created
 * (item 48), web variant. The iframe is a plain DOM element (this screen
 * already runs on the web build); it is created with NO autoplay, so
 * nothing plays — and no view counts — until the viewer taps play
 * themselves. The native variant (YouTubePlayer.tsx) shows the same
 * embed inside a WebView, so `onError` is accepted here for a shared
 * signature and simply never fires.
 */
export function YouTubePlayer({ videoId, startSeconds }: { videoId: string; startSeconds?: number; onError?: () => void }) {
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
