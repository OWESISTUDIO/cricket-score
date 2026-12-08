import { parseJoinCode } from './protocol';

/**
 * "…/remote/K7M3PX-ABCDEFGHJK" or a bare full code → the scoring join, nothing else.
 *
 * The join code is ONLY for scoring (FAISAL's ruling): watching a match needs no
 * code at all — every live match is in the public Live list. A 6-letter watch code
 * or a /live/ link is therefore not a join code and resolves to null here. The live
 * page and its route are untouched plumbing; only this user-facing code step went.
 */
export function joinTarget(text: string): string | null {
  const fromLink = /\/remote\/([A-Za-z0-9-]+)/.exec(text)?.[1];
  const join = parseJoinCode(fromLink ?? text);
  return join ? `/remote/${join.liveCode}-${join.secret}` : null;
}
