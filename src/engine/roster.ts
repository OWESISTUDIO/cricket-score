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
