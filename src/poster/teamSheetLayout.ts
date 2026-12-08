import type { TeamSheetSide } from './posterData';

/**
 * The team-sheet poster's adaptive layout (item 15): however many players the
 * captains picked is how many the poster prints — there is no XI rule — so
 * the rows must fit the poster instead of the poster growing. The poster is a
 * fixed 360×640 canvas with `overflow: hidden`, and the old single-column
 * list ran one side's 11 rows to ~320pt, pushing the second side off the
 * bottom entirely (only 3 of its 11 players visible) and silently dropping
 * every player past 15.
 *
 * The layout is computed from the squads themselves, before anything is
 * drawn, so a sheet can never overflow: columns, font size and the number
 * column are picked from the squads, and the pick is the largest type that
 * fits both sides in the room the poster actually has.
 *
 * The room, in logical points, worst case (a two-line title):
 *   canvas 640 − paddingTop 18 − brand header 35 − title (margin 12 + 2×25)
 *   − format line (margin 4 + 16) − cards margin 12 − gap between cards 12
 *   − footer 53 = 428 for both cards, 208 each. A card's header (~38) and
 *   list padding (20) leave 150 for its player rows; the budget below keeps
 *   2pt of slack for font rendering differences. When the title is one line
 *   the cards grow and the rows simply spread — the budget is the worst case,
 *   never the typical one.
 */
export const TEAM_SHEET_ROWS_AREA = 148;

/** The poster's inner width (360 − 2×20 side padding), and a card's inner width after its own 16 padding. */
const CONTENT_WIDTH = 320;
const CARD_INNER_WIDTH = CONTENT_WIDTH - 32;

/** A Poppins line is budgeted at 1.3× its size, and a glyph at 0.56× its size — both deliberately pessimistic. */
const LINE_HEIGHT_FACTOR = 1.3;
const CHAR_WIDTH_FACTOR = 0.56;

/** Gap between the two/three columns, and between a row number and its name. */
const COLUMN_GAP = 10;
const NUMBER_GAP = 8;

/** Type never goes below this on a poster (readable at the 3× capture). */
const MIN_FONT = 9.5;
const FONT_STEPS = [13.5, 13, 12.5, 12, 11.5, 11, 10.5, 10, 9.5];

export interface TeamSheetLayout {
  /** 1 for a small squad (the old single-column look), 2 normally, 3 when only narrow columns fit. */
  columns: 1 | 2 | 3;
  fontSize: number;
  /** Row numbers are dropped in three columns — the width is needed for the names. */
  showNumbers: boolean;
  rowPaddingV: number;
  numberWidth: number;
  lineHeight: number;
}

export interface TeamSheetPlayerRow {
  name: string;
  /** The pick-order number (1-based), printed when the layout shows numbers. */
  number: number;
}

const rowPaddingV = (fontSize: number): number => (fontSize >= 12 ? 3 : 2);
const numberWidth = (fontSize: number): number => Math.ceil(fontSize * 1.7);

/** How many lines a name wraps to in a column of `nameWidth` at `fontSize`. */
function linesForName(name: string, fontSize: number, nameWidth: number): number {
  const charsPerLine = Math.max(1, Math.floor(nameWidth / (fontSize * CHAR_WIDTH_FACTOR)));
  return Math.max(1, Math.ceil(name.length / charsPerLine));
}

/** The names in pick order, split column-major: down the first column, then the next. */
export function splitTeamSheetColumns(players: readonly string[], columns: 1 | 2 | 3): TeamSheetPlayerRow[][] {
  const rowsPerColumn = Math.ceil(players.length / columns);
  return Array.from({ length: columns }, (_, c) =>
    players.slice(c * rowsPerColumn, (c + 1) * rowsPerColumn).map((name, i) => ({ name, number: c * rowsPerColumn + i + 1 })),
  );
}

/** The tallest column of one side, in points, at a candidate layout — the number the budget is checked against. */
function sideHeight(players: readonly string[], columns: 1 | 2 | 3, fontSize: number, showNumbers: boolean): number {
  const colWidth = (CARD_INNER_WIDTH - COLUMN_GAP * (columns - 1)) / columns;
  const nameWidth = colWidth - (showNumbers ? numberWidth(fontSize) + NUMBER_GAP : 0);
  const lineHeight = fontSize * LINE_HEIGHT_FACTOR;
  const pad = rowPaddingV(fontSize);
  let tallest = 0;
  for (const column of splitTeamSheetColumns(players, columns)) {
    let height = 0;
    for (const row of column) height += linesForName(row.name, fontSize, nameWidth) * lineHeight + 2 * pad;
    tallest = Math.max(tallest, height);
  }
  return tallest;
}

function fits(sides: readonly TeamSheetSide[], columns: 1 | 2 | 3, fontSize: number, showNumbers: boolean): boolean {
  return sides.every((s) => sideHeight(s.players, columns, fontSize, showNumbers) <= TEAM_SHEET_ROWS_AREA);
}

/**
 * The modelled height of one side's rows at a chosen layout — the number the
 * budget is checked against. Exported for the tests, so the fit guarantee is
 * asserted against the same model the component draws from.
 */
export function layoutSideHeight(players: readonly string[], layout: TeamSheetLayout): number {
  return sideHeight(players, layout.columns, layout.fontSize, layout.showNumbers);
}

/**
 * The layout for these two squads: the largest type that fits both sides,
 * preferring fewer columns at the same size. A tiny squad keeps the old
 * single column; a full XI goes two columns; only a long-named or oversized
 * squad narrows to three. The same layout serves both cards, so the two
 * sides always match.
 */
export function teamSheetLayout(sides: readonly TeamSheetSide[]): TeamSheetLayout {
  const maxPlayers = Math.max(0, ...sides.map((s) => s.players.length));
  const columnPrefs: (1 | 2 | 3)[] = maxPlayers <= 7 ? [1, 2, 3] : [2, 3];
  for (const fontSize of FONT_STEPS) {
    for (const columns of columnPrefs) {
      const showNumbers = columns < 3;
      if (fits(sides, columns, fontSize, showNumbers)) {
        return { columns, fontSize, showNumbers, rowPaddingV: rowPaddingV(fontSize), numberWidth: numberWidth(fontSize), lineHeight: fontSize * LINE_HEIGHT_FACTOR };
      }
    }
  }
  // Beyond the tested bound (a squad no poster can hold at readable type —
  // more than 15 a side with long names, more than 20 with short ones):
  // the smallest layout, rather than a crash — the card clips, as any fixed
  // poster would, but nothing in the search above ever reaches here for a
  // real squad (see the tests).
  const fontSize = MIN_FONT;
  return { columns: 3, fontSize, showNumbers: false, rowPaddingV: rowPaddingV(fontSize), numberWidth: numberWidth(fontSize), lineHeight: fontSize * LINE_HEIGHT_FACTOR };
}
