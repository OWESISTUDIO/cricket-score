/**
 * What the scorer reads when going live fails. The native side hands back the streaming
 * library's own reason (often English and technical); this turns it into a plain line with
 * something to do, and never shows the raw text.
 */
export function failureText(raw: string): string {
  const r = raw.toLowerCase();
  // Lines the app itself wrote in Roman Urdu: keep the first part, drop any raw tail.
  if (/^(stream key|camera nahi|is phone)/.test(r)) {
    const head = raw.split(':')[0]?.trim() ?? raw;
    return r.startsWith('camera nahi') ? `${head}. App band karke dobara kholein.` : head;
  }
  if (/auth|403|401|forbidden|unauthori[sz]ed|key/.test(r)) return 'Stream key ghalat ya purani hai. Nayi key daal kar dobara shuru karein.';
  if (/timeout|timed out|refused|unreachable|network|host|dns|socket|broken pipe|reset|eof/.test(r)) {
    return 'Server tak pohanch nahi hui. Internet check karein (WiFi/data), phir dobara Live karein.';
  }
  if (/endpoint|url|malformed|invalid/.test(r)) return 'Live ka pata (URL) theek nahi. Settings mein stream key / URL dobara dekhein.';
  return 'Live ruk gaya. Internet aur stream key check karke dobara koshish karein.';
}
