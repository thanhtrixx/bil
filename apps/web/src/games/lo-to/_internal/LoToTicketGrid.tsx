import type { LoToTicket } from '@bil/game-lo-to';
import { computeRowComplete, LO_TO_COLUMN_LABELS, type LoToRowStatus } from './loToView';

/** Props for rendering an authentic 3x9 Vietnamese Lô Tô ticket grid. */
export interface LoToTicketGridProps {
  ticket: LoToTicket;
  calledSet: ReadonlySet<number>;
  markedSet: ReadonlySet<number>;
  winningRowSet: ReadonlySet<number>;
  hasWinner: boolean;
  manualMode: boolean;
  disabled: boolean;
  onMarkNumber: (value: number) => void;
}

function getCellToneClass(options: {
  isMarked: boolean;
  isCalled: boolean;
  isWinningCell: boolean;
  manualMode: boolean;
}): string {
  if (options.isWinningCell) {
    return 'border-yellow-200 bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-500 text-red-950 shadow-[0_0_16px_rgba(253,224,71,0.75)]';
  }
  if (options.isMarked) {
    return 'border-amber-200 bg-gradient-to-br from-red-600 via-rose-600 to-red-800 text-yellow-100 shadow-inner';
  }
  if (options.isCalled && options.manualMode) {
    return 'border-emerald-300 bg-emerald-100 text-emerald-950 ring-2 ring-emerald-400/80 hover:scale-105';
  }
  if (options.isCalled) {
    return 'border-amber-400/70 bg-amber-100 text-red-900';
  }
  return 'border-amber-900/20 bg-amber-50 text-red-950 hover:bg-amber-100/90';
}

function getRowFrameClass(options: {
  isWinningRow: boolean;
  hasWinner: boolean;
  status: LoToRowStatus;
}): string {
  if (options.isWinningRow) {
    return 'border-yellow-300 bg-gradient-to-r from-amber-300/50 via-yellow-200/70 to-amber-300/50 shadow-[0_0_24px_rgba(250,204,21,0.75)]';
  }
  if (options.hasWinner) return 'border-amber-900/15 bg-white/55';
  if (options.status.isComplete) {
    return 'border-emerald-500 bg-emerald-100/70 shadow-[0_0_18px_rgba(16,185,129,0.45)]';
  }
  if (options.status.isHot) {
    return 'border-amber-500 bg-amber-100/80 shadow-[0_0_14px_rgba(245,158,11,0.4)]';
  }
  return 'border-amber-900/15 bg-white/55';
}

function LoToTicketCell({
  value,
  rowIndex,
  colIndex,
  isMarked,
  isCalled,
  isWinningCell,
  manualMode,
  disabled,
  onMark,
}: {
  value: number | null;
  rowIndex: number;
  colIndex: number;
  isMarked: boolean;
  isCalled: boolean;
  isWinningCell: boolean;
  manualMode: boolean;
  disabled: boolean;
  onMark: (value: number) => void;
}) {
  if (value === null) {
    const tintClass =
      (rowIndex + colIndex) % 2 === 0
        ? 'bg-gradient-to-br from-amber-200/55 to-rose-200/45'
        : 'bg-gradient-to-br from-emerald-200/45 to-amber-100/50';
    return (
      <div
        aria-hidden="true"
        className={`flex aspect-[4/3] items-center justify-center rounded-md border border-amber-900/10 sm:aspect-[1.6/1] ${tintClass}`}
      >
        <span className="h-1 w-1 rounded-full bg-amber-900/20" />
      </div>
    );
  }

  const toneClass = getCellToneClass({ isMarked, isCalled, isWinningCell, manualMode });
  const canTap = manualMode && !isMarked && !disabled;

  return (
    <button
      type="button"
      disabled={!canTap}
      onClick={() => onMark(value)}
      aria-label={isMarked ? `${value} marked` : `${value}`}
      data-marked={isMarked ? 'true' : 'false'}
      data-called={isCalled ? 'true' : 'false'}
      className={`relative flex aspect-[4/3] items-center justify-center rounded-md border-2 text-xs font-black tabular-nums transition sm:aspect-[1.6/1] sm:text-base ${
        canTap ? 'cursor-pointer' : 'cursor-default'
      } ${toneClass}`}
    >
      <span>{value}</span>
      {isMarked && !isWinningCell && (
        <span
          aria-hidden="true"
          className="absolute right-1 bottom-1 h-2 w-2 rounded-full bg-yellow-300 shadow"
        />
      )}
    </button>
  );
}

function LoToTicketRow({
  row,
  rowIndex,
  calledSet,
  markedSet,
  winningRowSet,
  hasWinner,
  manualMode,
  disabled,
  onMarkNumber,
}: {
  row: readonly (number | null)[];
  rowIndex: number;
  calledSet: ReadonlySet<number>;
  markedSet: ReadonlySet<number>;
  winningRowSet: ReadonlySet<number>;
  hasWinner: boolean;
  manualMode: boolean;
  disabled: boolean;
  onMarkNumber: (value: number) => void;
}) {
  const status = computeRowComplete(row, calledSet);
  const isWinningRow = hasWinner && row.every((cell) => cell === null || winningRowSet.has(cell));
  const rowFrame = getRowFrameClass({ isWinningRow, hasWinner, status });

  return (
    <div
      data-row-winning={isWinningRow ? 'true' : 'false'}
      className={`rounded-lg border-2 p-0.5 transition sm:p-1 ${rowFrame}`}
    >
      <div className="grid grid-cols-9 gap-1 sm:gap-1.5">
        {row.map((cell, colIndex) => {
          const colLabel = LO_TO_COLUMN_LABELS[colIndex] ?? 'x';
          const cellKey = cell !== null ? `num-${cell}` : `blank-${rowIndex}-${colLabel}`;
          return (
            <LoToTicketCell
              key={cellKey}
              value={cell}
              rowIndex={rowIndex}
              colIndex={colIndex}
              isMarked={cell !== null && markedSet.has(cell)}
              isCalled={cell !== null && calledSet.has(cell)}
              isWinningCell={isWinningRow && cell !== null}
              manualMode={manualMode}
              disabled={disabled}
              onMark={onMarkNumber}
            />
          );
        })}
      </div>
      {(isWinningRow || (!hasWinner && status.isHot)) && (
        <div className="mt-0.5 flex items-center justify-end gap-1.5 px-1 text-[9px] font-black text-red-950/75">
          {isWinningRow && <span className="text-amber-800">KINH!</span>}
          {!hasWinner && status.isHot && (
            <span className="rounded bg-amber-500/25 px-1 py-0.5 text-amber-900">
              {status.matched}/{status.total}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Render an authentic 3x9 Lô Tô ticket with spring blank cells, dab highlights, and winning glow. */
export function LoToTicketGrid(props: LoToTicketGridProps) {
  return (
    <div
      data-testid="lo-to-ticket"
      className="rounded-2xl border-2 border-amber-300/70 bg-gradient-to-b from-amber-100 via-orange-50 to-amber-100 p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.45)] sm:p-2.5"
    >
      <div className="mb-1 grid grid-cols-9 gap-1 text-center">
        {LO_TO_COLUMN_LABELS.map((label) => (
          <div
            key={label}
            className="rounded bg-red-900/90 py-0.5 text-[8px] font-black tracking-tight text-amber-200 sm:text-[10px]"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="space-y-1">
        {props.ticket.map((row, rowIndex) => {
          const rowKey = row.map((cell) => (cell === null ? 'x' : String(cell))).join('-');
          return (
            <LoToTicketRow
              key={rowKey}
              row={row}
              rowIndex={rowIndex}
              calledSet={props.calledSet}
              markedSet={props.markedSet}
              winningRowSet={props.winningRowSet}
              hasWinner={props.hasWinner}
              manualMode={props.manualMode}
              disabled={props.disabled}
              onMarkNumber={props.onMarkNumber}
            />
          );
        })}
      </div>
    </div>
  );
}
