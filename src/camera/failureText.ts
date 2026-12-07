/**
 * What the scorer reads when going live fails. The native side hands back the streaming
 * library's own reason (often technical); this turns it into a plain line with something to do,
 * and never shows the raw text.
 */
export function failureText(raw: string): string {
  const r = raw.toLowerCase();
  // Lines the app itself wrote: keep the first part, drop any raw tail.
  if (/^(add a stream key|camera did not open|this phone)/.test(r)) {
    const head = raw.split(':')[0]?.trim() ?? raw;
    return r.startsWith('camera did not open') ? `${head}. Close the app and open it again.` : head;
  }
  if (/auth|403|401|forbidden|unauthori[sz]ed|key/.test(r)) return 'The stream key is wrong or old. Add a new key and try again.';
  if (/timeout|timed out|refused|unreachable|network|host|dns|socket|broken pipe|reset|eof/.test(r)) {
    return 'Could not reach the server. Check your internet, then go live again.';
  }
  if (/endpoint|url|malformed|invalid/.test(r)) return 'The live address is not right. Check the stream key in settings.';
  return 'The live stopped. Check your internet and stream key, then try again.';
}

/**
 * What the scorer reads when a highlights video fails to build. The cutter's own errors name
 * the cause when they can ("recording not found", "no video in recording"); anything else is a
 * plain retry line. It never blames recording: whether the recorder is still running is checked
 * before the cutter is even called (see inOpenPiece in engine/clips), not guessed from a failure.
 */
export function highlightsFailureText(raw: string): string {
  const r = raw.toLowerCase();
  if (/recording not found|no such file|not found/.test(r)) return 'The recording file is missing from this phone.';
  if (/no video in recording/.test(r)) return 'The recording has no video in it.';
  return 'Could not make the video. Please try again.';
}

/**
 * What the scorer reads about moments that cannot be cut because they sit only in a recording
 * still being written (no `end`). Which line depends on the match: while it is still going the
 * recorder may genuinely be running, so closing the camera screen finishes the piece; once it
 * is over, a piece with no end never finished — the camera was closed hours ago and closing it
 * again will not bring those moments back, so the video is made from the finished pieces only.
 * `made` is whether a video was built from the finished pieces anyway.
 */
export function openPieceNote(matchEnded: boolean, made: boolean): string {
  if (matchEnded) return made ? 'Some moments could not be included — their recording never finished.' : 'These moments are in a recording that never finished, so the video cannot be made.';
  return made ? 'Some moments are still recording — close the camera screen, then try again for those.' : 'Recording is still on — close the camera screen first, then try again.';
}
