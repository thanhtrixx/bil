const LINE_DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
] as const;

function isCellInBounds<T>(grid: readonly (readonly T[])[], row: number, col: number): boolean {
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) return false;
  const targetRow = grid[row];
  return targetRow !== undefined && col < targetRow.length;
}

/** Create a rows x cols 2D matrix initialized with fill(row, col). */
export function createGrid<T>(
  rows: number,
  cols: number,
  fill: (row: number, col: number) => T,
): T[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => fill(row, col)),
  );
}

/** Return the cell at (row, col), or undefined when out of bounds. */
export function getGridCell<T>(
  grid: readonly (readonly T[])[],
  row: number,
  col: number,
): T | undefined {
  if (!isCellInBounds(grid, row, col)) return undefined;
  return grid[row]?.[col];
}

/** Return a copy of grid with (row, col) set to value, or the original reference if out of bounds. */
export function setGridCell<T>(
  grid: readonly (readonly T[])[],
  row: number,
  col: number,
  value: T,
): T[][] {
  if (!isCellInBounds(grid, row, col)) return grid as T[][];
  return grid.map((currentRow, r) =>
    r === row ? currentRow.map((cell, c) => (c === col ? value : cell)) : [...currentRow],
  );
}

/** Return true if any non-empty row has every cell satisfying predicate. */
export function hasCompletedRow<T>(
  grid: readonly (readonly T[])[],
  predicate: (cell: T) => boolean,
): boolean {
  return grid.some((row) => row.length > 0 && row.every(predicate));
}

function matchesLineDirection<T>(
  grid: readonly (readonly T[])[],
  startRow: number,
  startCol: number,
  dRow: number,
  dCol: number,
  targetLength: number,
  predicate: (cell: T) => boolean,
): boolean {
  for (let step = 0; step < targetLength; step += 1) {
    const row = startRow + dRow * step;
    const col = startCol + dCol * step;
    if (!isCellInBounds(grid, row, col)) return false;
    const rowData = grid[row];
    if (!rowData || !predicate(rowData[col] as T)) return false;
  }
  return true;
}

function hasLineFromCell<T>(
  grid: readonly (readonly T[])[],
  row: number,
  col: number,
  targetLength: number,
  predicate: (cell: T) => boolean,
): boolean {
  return LINE_DIRECTIONS.some(([dRow, dCol]) =>
    matchesLineDirection(grid, row, col, dRow, dCol, targetLength, predicate),
  );
}

/** Return true if any horizontal, vertical, or diagonal run of targetLength satisfies predicate. */
export function hasLineOfLength<T>(
  grid: readonly (readonly T[])[],
  targetLength: number,
  predicate: (cell: T) => boolean,
): boolean {
  if (!Number.isInteger(targetLength) || targetLength <= 0) return false;
  for (let row = 0; row < grid.length; row += 1) {
    const rowLength = grid[row]?.length ?? 0;
    for (let col = 0; col < rowLength; col += 1) {
      if (hasLineFromCell(grid, row, col, targetLength, predicate)) return true;
    }
  }
  return false;
}
