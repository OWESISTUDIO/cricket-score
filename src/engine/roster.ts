import { replay } from './replay';
import type { MatchEvent, MatchSetup } from './types';

/**
 * The player names for one side. Typed names come first; if fewer were typed than players
 * per side, the rest are filled as "Player 6", "Player 7", … — otherwise a side with five names
 * typed for an eleven-a-side match would be all out after four wickets.
 */
export function rosterNames(typed: readonly string[], perSide: number): string[] {
  const names = typed.map((n) => n.trim()).filter(Boolean);
  for (let i = names.length; i < perSide; i++) names.push(`Player ${String(i + 1)}`);
  return names;
}


/** What the scoreboard depends on: which innings are over, their totals, the result. */
const shape = (setup: MatchSetup, events: readonly MatchEvent[]) => {
  const s = replay(setup, events);
  return JSON.stringify({
    innings: s.innings.map((i) => [i.batting, i.closed, i.runs, i.wickets, i.legalBalls]),
    result: s.result,
  });
};

/**
 * Why changing a side's players now would change the match itself — or null if it is safe.
 * Renaming is always safe. Adding a player grows the side, and a side that was all out would
 * suddenly not be, reopening a finished innings under the balls of the next one.
 */
export function rosterChangeProblem(
  setup: MatchSetup,
  events: readonly MatchEvent[],
  team: 0 | 1,
  players: MatchSetup['teams'][0]['players'],
): string | null {
  const teams = [...setup.teams] as MatchSetup['teams'];
  teams[team] = { ...teams[team], players };
  if (shape(setup, events) !== shape({ ...setup, teams }, events)) {
    return 'Is waqt naya player nahi jor sakte — is se khatam hui innings ka hisaab badal jayega. Naam badalna theek hai.';
  }
  return null;
}
