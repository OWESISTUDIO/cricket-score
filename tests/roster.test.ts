import { describe, expect, it } from 'vitest';

import { backfillPlan, inheritedPlayers, isPlaceholderRoster, placeholderName, rosterNames } from '../src/engine/roster';

const named = (names: readonly string[]) => names.map((name) => ({ name }));
const withIds = (names: readonly string[]) => names.map((name, i) => ({ id: `p${String(i)}`, name }));
const filler = (n: number) => Array.from({ length: n }, (_, i) => ({ name: placeholderName(i) }));

describe('placeholder rosters', () => {
  it('placeholderName is the filler rosterNames generates', () => {
    expect(rosterNames([], 3)).toEqual([placeholderName(0), placeholderName(1), placeholderName(2)]);
    expect(rosterNames(['Ahmed'], 3)).toEqual(['Ahmed', placeholderName(1), placeholderName(2)]);
  });

  it('an exact generated sequence is a placeholder roster', () => {
    expect(isPlaceholderRoster(filler(11))).toBe(true);
    expect(isPlaceholderRoster(filler(1))).toBe(true);
  });

  it('an empty list counts as a placeholder roster (nothing authored)', () => {
    expect(isPlaceholderRoster([])).toBe(true);
  });

  it('one renamed row means the list was touched — not a placeholder roster', () => {
    const rows = filler(11);
    rows[4] = { name: 'Ahmed Raza' };
    expect(isPlaceholderRoster(rows)).toBe(false);
  });

  it('a shifted or reordered sequence is not the generated one', () => {
    expect(isPlaceholderRoster(named(['Player 2', 'Player 1']))).toBe(false);
    expect(isPlaceholderRoster(named(['Player 1', 'Player 3']))).toBe(false);
  });

  it('real names are not placeholders', () => {
    expect(isPlaceholderRoster(named(['Ahmed', 'Bilal']))).toBe(false);
  });
});

describe('inheritedPlayers', () => {
  const saved = { name: 'Royal Stars', players: ['Ahmed Raza', 'Bilal Khan', 'Chen Wei', 'Danish Ali'] };

  it('an all-placeholder side inherits the saved list exactly', () => {
    expect(inheritedPlayers(filler(11), saved)).toEqual(saved.players);
  });

  it('an empty side inherits', () => {
    expect(inheritedPlayers([], saved)).toEqual(saved.players);
  });

  it('a picked side with generated padding inherits the exact saved list — padding dropped', () => {
    const picked = named([...saved.players, placeholderName(4), placeholderName(5)]);
    expect(inheritedPlayers(picked, saved)).toEqual(saved.players);
  });

  it('a side already carrying exactly the saved list inherits it (no change in names)', () => {
    expect(inheritedPlayers(named(saved.players), saved)).toEqual(saved.players);
  });

  it('saved names in a different case still count as the team’s own', () => {
    expect(inheritedPlayers(named(['ahmed raza', 'BILAL KHAN']), saved)).toEqual(saved.players);
  });

  it('one real name that is not the saved team’s blocks inheritance', () => {
    const own = named(['Ahmed Raza', 'Guest Player']);
    expect(inheritedPlayers(own, saved)).toBeNull();
  });

  it('a fully authored list of other names is left alone', () => {
    expect(inheritedPlayers(named(['X', 'Y', 'Z']), saved)).toBeNull();
  });

  it('no saved team — nothing to inherit', () => {
    expect(inheritedPlayers(filler(11), undefined)).toBeNull();
  });

  it('a saved team with no players inherits nothing', () => {
    expect(inheritedPlayers(filler(11), { name: 'Royal Stars', players: [] })).toBeNull();
    expect(inheritedPlayers(filler(11), { name: 'Royal Stars', players: ['  '] })).toBeNull();
  });
});

describe('backfillPlan', () => {
  const saved = { name: 'Royal Stars', players: ['Ahmed Raza', 'Bilal Khan', 'Chen Wei'] };

  it('no balls recorded: replace the whole list with the saved players', () => {
    expect(backfillPlan(withIds(Array.from({ length: 11 }, (_, i) => placeholderName(i))), false, saved)).toEqual({
      kind: 'replace',
      players: saved.players,
    });
  });

  it('an empty side with no balls is replaced too', () => {
    expect(backfillPlan([], false, saved)).toEqual({ kind: 'replace', players: saved.players });
  });

  it('balls recorded: rename — ids stay in order, names become the saved players', () => {
    const current = withIds(Array.from({ length: 3 }, (_, i) => placeholderName(i)));
    expect(backfillPlan(current, true, saved)).toEqual({
      kind: 'rename',
      players: [
        { id: 'p0', name: 'Ahmed Raza' },
        { id: 'p1', name: 'Bilal Khan' },
        { id: 'p2', name: 'Chen Wei' },
      ],
    });
  });

  it('balls recorded and the saved team is longer: extra players are appended as new', () => {
    const current = withIds([placeholderName(0), placeholderName(1)]);
    const plan = backfillPlan(current, true, saved);
    expect(plan).toEqual({
      kind: 'rename',
      players: [
        { id: 'p0', name: 'Ahmed Raza' },
        { id: 'p1', name: 'Bilal Khan' },
        { id: null, name: 'Chen Wei' },
      ],
    });
  });

  it('balls recorded and the saved team is shorter: leftover rows keep their ids and filler names', () => {
    const current = withIds(Array.from({ length: 5 }, (_, i) => placeholderName(i)));
    const plan = backfillPlan(current, true, { name: 'Royal Stars', players: ['Ahmed Raza'] });
    expect(plan).toEqual({
      kind: 'rename',
      players: [
        { id: 'p0', name: 'Ahmed Raza' },
        { id: 'p1', name: 'Player 2' },
        { id: 'p2', name: 'Player 3' },
        { id: 'p3', name: 'Player 4' },
        { id: 'p4', name: 'Player 5' },
      ],
    });
  });

  it('a side with a name the user typed is never backfilled', () => {
    const current = withIds([placeholderName(0), 'Ahmed Raza', placeholderName(2)]);
    expect(backfillPlan(current, false, saved)).toBeNull();
    expect(backfillPlan(current, true, saved)).toBeNull();
  });

  it('no saved team, or one without players: no plan', () => {
    const current = withIds([placeholderName(0)]);
    expect(backfillPlan(current, false, undefined)).toBeNull();
    expect(backfillPlan(current, false, { name: 'Royal Stars', players: [] })).toBeNull();
  });
});
