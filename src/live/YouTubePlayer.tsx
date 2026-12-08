import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  YOUTUBE_EMBED_ORIGIN,
  isYouTubeEmbedFatalError,
  isYouTubeEmbedNavigation,
  youTubePlayerErrorCode,
  youTubePlayerHtml,
} from './youtubeEmbed';

/**
 * YouTube's official player for the broadcast this app created (item 48),
 * native variant: the video plays right here on the live page instead of
 * throwing the viewer out to the YouTube app. The player is cued behind
 * its own play button — NO autoplay — so views and watch time stay
 * genuine for the channel.
 *
 * The WebView loads a small local page (youTubePlayerHtml) with the
 * app's own public origin as its base URL — NOT the embed URL directly.
 * YouTube refuses an embed it cannot identify (error 153, "video player
 * configuration error"): the player request must carry a Referer naming
 * the embedding site, and a bare navigation to the embed URL has no
 * embedding page to name. The base URL gives the page the app's origin
 * as its identity, the same one the working web build presents.
 *
 * Two guards ride along:
 * - Navigation is locked to the player (isYouTubeEmbedNavigation): a
 *   tap inside can never walk the box off to a watch page or the Shorts
 *   feed and lose the match. Going big happens only through the
 *   player's own fullscreen control (allowsFullscreenVideo).
 * - A genuine player error (embedding refused / error 153) is posted
 *   back by the player page and reported via `onError`, so the page
 *   falls back to its external Watch button instead of leaving
 *   YouTube's error card on screen.
 * (Web resolves YouTubePlayer.web.tsx instead.)
 */
export function YouTubePlayer({ videoId, startSeconds, onError }: { videoId: string; startSeconds?: number; onError?: () => void }) {
  if (Platform.OS === 'web') return null;
  return (
    <View style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
      <WebView
        source={{ html: youTubePlayerHtml(videoId, startSeconds), baseUrl: YOUTUBE_EMBED_ORIGIN }}
        style={{ flex: 1, backgroundColor: '#000' }}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(request) => isYouTubeEmbedNavigation(request.url)}
        onMessage={(event) => {
          const code = youTubePlayerErrorCode(event.nativeEvent.data);
          if (code !== null && isYouTubeEmbedFatalError(code)) onError?.();
        }}
        onError={() => onError?.()}
        onHttpError={() => onError?.()}
      />
    </View>
  );
}
