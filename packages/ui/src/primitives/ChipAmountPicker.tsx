/** Props for the compact tactile wagering chip amount selector. */
export interface ChipAmountPickerProps {
  amounts: readonly number[];
  selectedAmount: number;
  maxAmount?: number;
  disabled?: boolean;
  ariaLabel?: string;
  onSelect: (amount: number) => void;
}

const SELECTED_CHIP_CLASS =
  'border-amber-200 border-b-amber-700 bg-gradient-to-b from-amber-300 to-amber-500 text-stone-950 ring-2 ring-amber-300 ring-offset-1 ring-offset-stone-950';

const DEFAULT_CHIP_CLASS =
  'border-amber-300/60 border-b-amber-900 bg-gradient-to-b from-amber-600/90 to-amber-800/95 text-amber-50 hover:from-amber-500/95 hover:to-amber-700/95';

/** Render a row of tactile chip buttons for selecting wager denominations within an optional cap. */
export function ChipAmountPicker({
  amounts,
  selectedAmount,
  maxAmount,
  disabled = false,
  ariaLabel,
  onSelect,
}: ChipAmountPickerProps) {
  return (
    <fieldset
      aria-label={ariaLabel}
      className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0"
    >
      {amounts.map((amount) => {
        const isSelected = amount === selectedAmount;
        const exceedsMax = maxAmount !== undefined && amount > maxAmount;
        const isChipDisabled = disabled || exceedsMax;
        const stateClass = isSelected ? SELECTED_CHIP_CLASS : DEFAULT_CHIP_CLASS;
        const disabledClass = isChipDisabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer';

        return (
          <button
            key={amount}
            type="button"
            data-testid={`chip-amount-${amount}`}
            aria-pressed={isSelected}
            disabled={isChipDisabled}
            onClick={() => onSelect(amount)}
            className={`game-chip min-w-12 px-3 py-1.5 text-xs font-bold tabular-nums transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${stateClass} ${disabledClass}`}
          >
            {amount}
          </button>
        );
      })}
    </fieldset>
  );
}
