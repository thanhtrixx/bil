/** Props for the clamped integer cash input and quick-increment chip group. */
export interface CashInputGroupProps {
  label: string;
  currencySymbol: string;
  value: number;
  max: number;
  testId: string;
  clearLabel: string;
  increments?: readonly number[];
  onChange: (nextValue: number) => void;
}

/** Reusable warm-tabletop cash input with clamped integer bounds and chip preset buttons. */
export function CashInputGroup({
  label,
  currencySymbol,
  value,
  max,
  testId,
  clearLabel,
  increments = [50, 100, 200],
  onChange,
}: CashInputGroupProps) {
  return (
    <>
      <label className="mt-2 block text-xs font-medium text-amber-200/80">
        <span>
          {label} (max{' '}
          <span className="tabular-nums">
            {currencySymbol}
            {max}
          </span>
          )
        </span>
        <input
          type="number"
          data-testid={testId}
          min={0}
          max={max}
          value={value}
          onChange={(e) => {
            const clamped = Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0)));
            onChange(clamped);
          }}
          className="game-panel-inset mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm font-semibold text-amber-50 tabular-nums transition-colors focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
        />
      </label>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {increments.map((inc) => (
          <button
            key={inc}
            type="button"
            onClick={() => onChange(Math.min(max, value + inc))}
            className="game-chip border-amber-300/60 border-b-amber-900 bg-gradient-to-b from-amber-600/90 to-amber-800/95 px-2.5 py-0.5 text-[11px] text-amber-50 tabular-nums"
          >
            +{currencySymbol}
            {inc}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange(0)}
          className="game-btn game-btn-ghost rounded-full px-2.5 py-0.5 text-[11px] text-amber-200/75"
        >
          {clearLabel}
        </button>
      </div>
    </>
  );
}
