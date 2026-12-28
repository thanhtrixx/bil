import { formatMoney } from '@bil/shared';
import type { ReactNode } from 'react';
import { BuildingBadge } from './BuildingBadge';

/** Props for a reusable portfolio/property management list row. */
export interface PropertyRowItemProps {
  name: string;
  houses?: number;
  mortgaged: boolean;
  mortgagedLabel: string;
  rentEarnedLabel: string;
  currencySymbol: string;
  rentEarned: number;
  onSelect?: () => void;
  action?: ReactNode;
}

/** Reusable warm-leather property list row showing name, buildings, mortgage state, rent earned, and action. */
export function PropertyRowItem({
  name,
  houses = 0,
  mortgaged,
  mortgagedLabel,
  rentEarnedLabel,
  currencySymbol,
  rentEarned,
  onSelect,
  action,
}: PropertyRowItemProps) {
  return (
    <div className="game-panel-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors hover:border-amber-400/40">
      <div className="flex items-center gap-2">
        {onSelect ? (
          <button
            type="button"
            onClick={onSelect}
            className="font-semibold text-amber-50 transition-colors hover:text-amber-300"
          >
            {name}
          </button>
        ) : (
          <span className="font-semibold text-amber-50">{name}</span>
        )}
        <BuildingBadge houses={houses} />
        {mortgaged && (
          <span className="rounded border border-rose-400/50 bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-rose-200 uppercase">
            {mortgagedLabel}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <span className="text-[11px] text-amber-200/70 tabular-nums">
          {rentEarnedLabel}: {formatMoney(rentEarned, currencySymbol)}
        </span>
        {action}
      </div>
    </div>
  );
}
