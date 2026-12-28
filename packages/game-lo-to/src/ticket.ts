import { createGrid, setGridCell, shuffleArray } from '@bil/game-core';
import {
  LO_TO_COLS,
  LO_TO_MAX_BALL,
  LO_TO_MIN_BALL,
  LO_TO_NUMBERS_PER_ROW,
  LO_TO_ROWS,
  type LoToTicket,
} from './types';

const LO_TO_COL_INDICES = Array.from({ length: LO_TO_COLS }, (_, col) => col);

function getLoToColumnBounds(col: number): { min: number; max: number } {
  const min = col === 0 ? LO_TO_MIN_BALL : col * 10;
  const max = col === LO_TO_COLS - 1 ? LO_TO_MAX_BALL : col * 10 + 9;
  return { min, max };
}

function buildLoToColumnPool(col: number): number[] {
  const { min, max } = getLoToColumnBounds(col);
  return Array.from({ length: max - min + 1 }, (_, offset) => min + offset);
}

function pickLoToRowColumns(rngState: number): { rows: number[][]; nextState: number } {
  const rows: number[][] = [];
  let state = rngState;
  for (let row = 0; row < LO_TO_ROWS; row += 1) {
    const shuffled = shuffleArray(LO_TO_COL_INDICES, state);
    state = shuffled.nextState;
    const chosen = shuffled.items.slice(0, LO_TO_NUMBERS_PER_ROW).sort((a, b) => a - b);
    rows.push(chosen);
  }
  return { rows, nextState: state };
}

function pickLoToColumnValues(
  rowColumns: readonly (readonly number[])[],
  rngState: number,
): { valuesByCol: Map<number, number[]>; nextState: number } {
  const counts = new Map<number, number>();
  for (const cols of rowColumns) {
    for (const col of cols) {
      counts.set(col, (counts.get(col) ?? 0) + 1);
    }
  }
  const valuesByCol = new Map<number, number[]>();
  let state = rngState;
  for (const [col, count] of counts.entries()) {
    const shuffled = shuffleArray(buildLoToColumnPool(col), state);
    state = shuffled.nextState;
    const values = shuffled.items.slice(0, count).sort((a, b) => a - b);
    valuesByCol.set(col, values);
  }
  return { valuesByCol, nextState: state };
}

/** Generate a deterministic 3x9 Vietnamese Lô Tô ticket with 5 sorted unique numbers per row. */
export function generateLoToTicket(rngState: number): { ticket: LoToTicket; nextState: number } {
  const rowPick = pickLoToRowColumns(rngState);
  const colPick = pickLoToColumnValues(rowPick.rows, rowPick.nextState);
  const colCursor = new Map<number, number>();

  let grid = createGrid<number | null>(LO_TO_ROWS, LO_TO_COLS, () => null);
  for (let row = 0; row < rowPick.rows.length; row += 1) {
    const cols = rowPick.rows[row]!;
    for (const col of cols) {
      const cursor = colCursor.get(col) ?? 0;
      const value = colPick.valuesByCol.get(col)![cursor]!;
      colCursor.set(col, cursor + 1);
      grid = setGridCell(grid, row, col, value);
    }
  }

  return { ticket: grid, nextState: colPick.nextState };
}

/** Return the 5 numbers of the first fully called row on a ticket, or null if none is complete. */
export function findWinningLoToRow(
  ticket: LoToTicket,
  calledSet: ReadonlySet<number>,
): number[] | null {
  const isCalledOrBlank = (cell: number | null): boolean => cell === null || calledSet.has(cell);
  for (const row of ticket) {
    if (row.length > 0 && row.every(isCalledOrBlank)) {
      return row.filter((cell): cell is number => cell !== null);
    }
  }
  return null;
}

/** Return true if value appears in any cell of the given Lô Tô ticket. */
export function loToTicketContains(ticket: LoToTicket, value: number): boolean {
  return ticket.some((row) => row.includes(value));
}
