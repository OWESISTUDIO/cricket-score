/**
 * The YouTube video id inside a watch link (item 48). The live snapshot's
 * watch pair carries the broadcast's own URL — the one the app itself created
 * (youtu.be/<id> from the YouTube API) — so the id is read from that link,
 * never looked up. Anything else (a Facebook link, a channel page, junk)
 * yields null and the live page simply shows no embed.
 */
export function youTubeVideoId(watchUrl: string | null | undefined): string | null {
  if (!watchUrl) return null;
  let url: URL;
  try {
    url = new URL(watchUrl);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  const idOk = (s: string | null | undefined): string | null => (s && /^[A-Za-z0-9_-]{6,20}$/.test(s) ? s : null);
  if (host === 'youtu.be') return idOk(url.pathname.split('/').filter(Boolean)[0]);
  if (host === 'youtube.com') {
    if (url.pathname === '/watch') return idOk(url.searchParams.get('v'));
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts') && parts[1]) return idOk(parts[1]);
  }
  return null;
}

/**
 * The OFFICIAL YouTube embed URL for a video id. No autoplay parameter is
 * ever added: the player sits paused behind its own play button until the
 * viewer taps it, so views and watch time are genuine viewer plays that
 * count for the channel — exactly FAISAL's condition for this feature.
 * `startSeconds` (item 93) seeks the player to a highlight moment; it is
 * not autoplay — the viewer still presses play themselves.
 */
export function youTubeEmbedUrl(videoId: string, startSeconds?: number): string {
  const start = startSeconds && startSeconds > 0 ? `&start=${String(Math.floor(startSeconds))}` : '';
  return `https://www.youtube.com/embed/${videoId}?rel=0${start}`;
}

/**
 * The plain watch-page URL for a video, with a `t=` seek when a highlight's
 * second is known (item 93) — what the phone app opens (the YouTube app or
 * the browser) when a viewer taps a moment outside the web embed.
 */
export function youTubeWatchUrl(videoId: string, t?: number): string {
  const seek = t && t > 0 ? `&t=${String(Math.floor(t))}s` : '';
  return `https://www.youtube.com/watch?v=${videoId}${seek}`;
}
