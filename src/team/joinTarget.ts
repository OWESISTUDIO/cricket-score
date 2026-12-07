import { parseJoinCode } from './protocol';

/**
 * "…/remote/K7M3PX-ABCDEFGHJK", a bare code, or a 6-letter watch code → where to go.
 * A long (16) code joins the team; a 6-letter code only watches.
 */
export function joinTarget(text: string): string | null {
  const fromLink = /\/remote\/([A-Za-z0-9-]+)/.exec(text)?.[1];
  const join = parseJoinCode(fromLink ?? text);
  if (join) return `/remote/${join.liveCode}-${join.secret}`;
  const watch = /\/live\/([A-Za-z0-9]{6})/.exec(text)?.[1] ?? text.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return watch.length === 6 ? `/live/${watch}` : null;
}
