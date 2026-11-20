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
