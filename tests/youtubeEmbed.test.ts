import { describe, expect, it } from 'vitest';
import {
  YOUTUBE_EMBED_ORIGIN,
  YOUTUBE_PLAYER_ERROR_MESSAGE,
  isYouTubeEmbedFatalError,
  isYouTubeEmbedNavigation,
  youTubeArea,
  youTubeEmbedUrl,
  youTubePlayerErrorCode,
  youTubePlayerHtml,
} from '../src/live/youtubeEmbed';

/**
 * The live page's YouTube area (item 48 + the native player): the in-app
 * player is the default everywhere now; the external Watch button is only
 * the fallback — no embeddable video, or a player that failed to load.
 */
describe('youTubeArea — what the live page shows for the YouTube stream', () => {
  it('plays in the app when a video id exists and the player is healthy', () => {
    expect(youTubeArea('dQw4w9WgXcQ', true, false)).toBe('player');
  });

  it('falls back to the Watch button when the player failed', () => {
    expect(youTubeArea('dQw4w9WgXcQ', true, true)).toBe('button');
  });

  it('shows the Watch button when the link carries no embeddable video id', () => {
    expect(youTubeArea(null, true, false)).toBe('button');
  });

  it('shows nothing when there is no YouTube link at all (e.g. Facebook-only)', () => {
    expect(youTubeArea(null, false, false)).toBe('none');
    expect(youTubeArea(null, false, true)).toBe('none');
  });

  it('a failed player with no link to fall back on still shows nothing', () => {
    expect(youTubeArea('dQw4w9WgXcQ', false, true)).toBe('none');
  });
});

/**
 * Error 153 (FAISAL's 1.0.29 device test): YouTube refuses an embed it
 * cannot identify — the player request must carry a Referer naming the
 * embedding site. The native player therefore loads a local page whose
 * base URL is the app's own public origin, with the matching `origin`
 * player parameter; the web iframe's URL stays exactly as it was.
 */
describe('youTubeEmbedUrl — origin identity', () => {
  it('the embed origin is the app own public origin, never youtube.com itself', () => {
    expect(YOUTUBE_EMBED_ORIGIN).toBe('https://owesistudio.github.io');
  });

  it('without an origin the URL is byte-for-byte the old one (web unchanged)', () => {
    expect(youTubeEmbedUrl('abcDEF123_-')).toBe('https://www.youtube.com/embed/abcDEF123_-?rel=0');
    expect(youTubeEmbedUrl('abcDEF123_-', 65)).toBe('https://www.youtube.com/embed/abcDEF123_-?rel=0&start=65');
  });

  it('with an origin it is appended, encoded, after rel and start', () => {
    expect(youTubeEmbedUrl('abcDEF123_-', undefined, YOUTUBE_EMBED_ORIGIN)).toBe(
      'https://www.youtube.com/embed/abcDEF123_-?rel=0&origin=https%3A%2F%2Fowesistudio.github.io',
    );
    expect(youTubeEmbedUrl('abcDEF123_-', 65, YOUTUBE_EMBED_ORIGIN)).toBe(
      'https://www.youtube.com/embed/abcDEF123_-?rel=0&start=65&origin=https%3A%2F%2Fowesistudio.github.io',
    );
  });

  it('never carries autoplay, with or without an origin', () => {
    expect(youTubeEmbedUrl('abcDEF123_-', 0, YOUTUBE_EMBED_ORIGIN)).not.toContain('autoplay');
  });
});

describe('youTubePlayerHtml — the native WebView player page', () => {
  const html = youTubePlayerHtml('abcDEF123_-', 83);

  it('builds the player through the IFrame API', () => {
    expect(html).toContain('https://www.youtube.com/iframe_api');
    expect(html).toContain('YT.Player');
    expect(html).toContain('"videoId":"abcDEF123_-"');
  });

  it('identifies itself with the app origin, matching the WebView base URL', () => {
    expect(html).toContain('"origin":"https://owesistudio.github.io"');
    expect(html).toContain('origin: CWM.origin');
  });

  it('pins the referrer policy YouTube recommends', () => {
    expect(html).toContain('<meta name="referrer" content="strict-origin-when-cross-origin" />');
  });

  it('carries the highlight seek as the start player var, and no autoplay', () => {
    expect(html).toContain('"start":83');
    expect(html).toContain('start: CWM.start');
    expect(html).not.toContain('autoplay');
  });

  it('posts player errors back to the app under the shared message type', () => {
    expect(html).toContain('ReactNativeWebView.postMessage');
    expect(html).toContain(`"errorType":"${YOUTUBE_PLAYER_ERROR_MESSAGE}"`);
    expect(html).toContain('onError');
  });

  it('a page without a seek starts at zero', () => {
    expect(youTubePlayerHtml('abcDEF123_-')).toContain('"start":0');
  });
});

describe('player error messages — the fallback trigger', () => {
  const msg = (code: unknown) => JSON.stringify({ type: YOUTUBE_PLAYER_ERROR_MESSAGE, code });

  it('reads the code out of a genuine player error message', () => {
    expect(youTubePlayerErrorCode(msg(153))).toBe(153);
    expect(youTubePlayerErrorCode(msg(150))).toBe(150);
  });

  it('ignores anything that is not a player error message', () => {
    expect(youTubePlayerErrorCode('{"type":"something-else","code":153}')).toBeNull();
    expect(youTubePlayerErrorCode('not json')).toBeNull();
    expect(youTubePlayerErrorCode(msg('153'))).toBeNull();
    expect(youTubePlayerErrorCode('')).toBeNull();
  });

  it('only the cannot-play-here errors are fatal: 101, 150, 153', () => {
    expect(isYouTubeEmbedFatalError(101)).toBe(true);
    expect(isYouTubeEmbedFatalError(150)).toBe(true);
    expect(isYouTubeEmbedFatalError(153)).toBe(true);
    expect(isYouTubeEmbedFatalError(2)).toBe(false);
    expect(isYouTubeEmbedFatalError(5)).toBe(false);
    expect(isYouTubeEmbedFatalError(100)).toBe(false);
  });
});

/**
 * The navigation lock (FAISAL's second 1.0.29 symptom): after the 153
 * card, taps inside the old bare-URL WebView walked it off to watch
 * pages and the Shorts feed — the whole of youtube.com inside the
 * little player box, the match lost. Only the player page itself and
 * the player loads inside it may navigate; everything else is refused.
 */
describe('isYouTubeEmbedNavigation — the WebView stays the player', () => {
  it('allows the player page itself (the base-URL document)', () => {
    expect(isYouTubeEmbedNavigation('https://owesistudio.github.io')).toBe(true);
    expect(isYouTubeEmbedNavigation('https://owesistudio.github.io/cricket-live/')).toBe(true);
    expect(isYouTubeEmbedNavigation('about:blank')).toBe(true);
  });

  it('allows the player loads inside the page', () => {
    expect(isYouTubeEmbedNavigation('https://www.youtube.com/embed/abcDEF123_-?rel=0')).toBe(true);
    expect(isYouTubeEmbedNavigation('https://www.youtube-nocookie.com/embed/abcDEF123_-')).toBe(true);
  });

  it('blocks walking off to watch pages, Shorts, channels and search', () => {
    expect(isYouTubeEmbedNavigation('https://www.youtube.com/watch?v=abcDEF123_-')).toBe(false);
    expect(isYouTubeEmbedNavigation('https://www.youtube.com/shorts/abcDEF123_-')).toBe(false);
    expect(isYouTubeEmbedNavigation('https://www.youtube.com/feed/subscriptions')).toBe(false);
    expect(isYouTubeEmbedNavigation('https://www.youtube.com/channel/UCxxxxxxxx')).toBe(false);
    expect(isYouTubeEmbedNavigation('https://www.youtube.com/results?search_query=cricket')).toBe(false);
    expect(isYouTubeEmbedNavigation('https://youtu.be/abcDEF123_-')).toBe(false);
  });

  it('blocks other sites and app schemes outright', () => {
    expect(isYouTubeEmbedNavigation('https://www.google.com/')).toBe(false);
    expect(isYouTubeEmbedNavigation('https://www.facebook.com/')).toBe(false);
    expect(isYouTubeEmbedNavigation('intent://www.youtube.com/watch?v=abcDEF123_-')).toBe(false);
    expect(isYouTubeEmbedNavigation('not a url')).toBe(false);
  });
});
