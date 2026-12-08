import { describe, expect, it } from 'vitest';
import type { TeamSheetSide } from '../src/poster/posterData';
import { layoutSideHeight, splitTeamSheetColumns, TEAM_SHEET_ROWS_AREA, teamSheetLayout } from '../src/poster/teamSheetLayout';

/**
 * The team-sheet layout guarantee: whatever the captains picked, both full
 * squads fit the one 360×640 poster — no overflow, no silent cap, no type
 * below readability. The layout is computed from the squads, so the tests
 * assert the computed heights against the poster's real row budget.
 */
const side = (players: string[]): TeamSheetSide => ({ name: 'Test XI', short: 'TX', colour: '#D62828', players, picked: true });

const SHORT = ['Ali Khan', 'Bilal Ahmed', 'Usman Tariq', 'Hassan Nawaz', 'Fahad Iqbal', 'Imran Sheikh', 'Kashif Mehmood', 'Rizwan Shah', 'Shera Butt', 'Hamza Raza', 'Moosa Khan', 'Tariq Aziz', 'Farru Ahmed', 'Ahmed Raza', 'Waseem Akhtar', 'Sana Mir', 'Ayesha Khan', 'Zain Malik', 'Omar Farooq', 'Danish Ali'];
const LONG = [
  'Muhammad Kashif Mehmood',
  'Abdul Rehman Chaudhry',
  'Muhammad Waseem Akhtar',
  'Chaudhry Hamza Tariq',
  'Syed Hassan Nawaz Shah',
  'Muhammad Bilal Ahmed Khan',
  'Abdul Basit Chaudhry',
  'Muhammad Usman Tariq',
  'Rana Fahad Iqbal Ahmed',
  'Muhammad Imran Sheikh',
  'Malik Kashif Mehmood',
  'Muhammad Rizwan Shahid',
  'Shera Butt Chaudhry',
  'Hamza Tariq Mehmood',
  'Ahmed Raza Chaudhry',
  'Muhammad Moosa Khan',
  'Tariq Aziz Chaudhry',
  'Farru Ahmed Chaudhry',
  'Muhammad Ahmed Raza',
  'Waseem Akhtar Chaudhry',
];

describe('team sheet layout (item 15)', () => {
  it('a small squad keeps the old single column at full size', () => {
    const layout = teamSheetLayout([side(SHORT.slice(0, 5)), side(SHORT.slice(0, 5))]);
    expect(layout.columns).toBe(1);
    expect(layout.fontSize).toBe(13.5);
    expect(layout.showNumbers).toBe(true);
  });

  it('a full XI of short names goes two columns at full size', () => {
    const layout = teamSheetLayout([side(SHORT.slice(0, 11)), side(SHORT.slice(0, 11))]);
    expect(layout.columns).toBe(2);
    expect(layout.fontSize).toBe(13.5);
    expect(layout.showNumbers).toBe(true);
  });

  it('both full squads fit the poster budget: up to 15 a side with long names, up to 20 with short ones', () => {
    const cases: [number, string[]][] = [
      ...[1, 5, 7, 8, 11, 12, 14, 15].map((n) => [n, LONG] as [number, string[]]),
      ...[18, 20].map((n) => [n, SHORT] as [number, string[]]),
    ];
    for (const [n, names] of cases) {
      const sides = [side(names.slice(0, n)), side(names.slice(0, n))];
      const layout = teamSheetLayout(sides);
      expect(layout.fontSize).toBeGreaterThanOrEqual(9.5);
      for (const s of sides) {
        expect(layoutSideHeight(s.players, layout)).toBeLessThanOrEqual(TEAM_SHEET_ROWS_AREA);
      }
    }
  });

  it('uneven squads share one layout, and the bigger side still fits', () => {
    const sides = [side(LONG.slice(0, 14)), side(SHORT.slice(0, 6))];
    const layout = teamSheetLayout(sides);
    for (const s of sides) {
      expect(layoutSideHeight(s.players, layout)).toBeLessThanOrEqual(TEAM_SHEET_ROWS_AREA);
    }
  });

  it('a long-named XI narrows to three columns and drops the numbers, so the names get the width', () => {
    const layout = teamSheetLayout([side(LONG.slice(0, 11)), side(LONG.slice(0, 11))]);
    expect(layout.columns).toBe(3);
    expect(layout.showNumbers).toBe(false);
    expect(layout.fontSize).toBeGreaterThanOrEqual(11);
  });

  it('columns split pick order down the first column, then the next, covering every player once', () => {
    const players = SHORT.slice(0, 11);
    const columns = splitTeamSheetColumns(players, 2);
    expect(columns).toHaveLength(2);
    expect(columns[0]!.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(columns[1]!.map((r) => r.number)).toEqual([7, 8, 9, 10, 11]);
    expect(columns.flat().map((r) => r.name)).toEqual(players);
  });

  it('an empty side lays out without failing', () => {
    const layout = teamSheetLayout([side([]), side(SHORT.slice(0, 11))]);
    expect(layoutSideHeight([], layout)).toBe(0);
    expect(layoutSideHeight(SHORT.slice(0, 11), layout)).toBeLessThanOrEqual(TEAM_SHEET_ROWS_AREA);
  });
});
