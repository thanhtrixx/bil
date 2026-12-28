import { COLOR_GROUP_HEX, type ColorGroup, type Language, type TileConfig } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type UI_COPY, useT } from '../../i18n/translations';
import { GameButton, GameIcon } from '../../primitives';

function getFairnessStyle(
  deltaForViewer: number,
  t: (typeof UI_COPY)[Language],
): { label: string; badgeTone: string } {
  if (Math.abs(deltaForViewer) <= 50) {
    return {
      label: t.tradeBalanced,
      badgeTone: 'border border-amber-400/35 bg-amber-500/15 text-amber-100',
    };
  }
  if (deltaForViewer < -50) {
    return {
      label: t.tradeFavorsYou,
      badgeTone: 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-200',
    };
  }
  return {
    label: t.tradeFavorsThem,
    badgeTone: 'border border-amber-400/55 bg-amber-500/25 text-amber-200',
  };
}

/** Brass balance-scale readout comparing estimated value and monopoly impact of both trade sides. */
export function TradeFairnessBar({
  leftLabel,
  leftValue,
  rightLabel,
  rightValue,
  deltaForViewer,
  viewerMonopolies,
  otherMonopolies,
  currencySymbol = '$',
  language,
  onAutoBalance,
}: {
  leftLabel: string;
  leftValue: number;
  rightLabel: string;
  rightValue: number;
  deltaForViewer: number;
  viewerMonopolies: ColorGroup[];
  otherMonopolies: ColorGroup[];
  currencySymbol?: string;
  language: Language;
  onAutoBalance?: () => void;
}) {
  const t = useT(language);
  const total = leftValue + rightValue;
  const leftPct = total > 0 ? Math.round((leftValue / total) * 100) : 50;
  const { label, badgeTone } = getFairnessStyle(deltaForViewer, t);
  const formatGroups = (groups: ColorGroup[]) => groups.map((g) => t.colorGroupNames[g]).join(', ');
  const hasMonopolies = viewerMonopolies.length > 0 || otherMonopolies.length > 0;

  return (
    <div
      data-testid="trade-fairness-bar"
      className="game-panel-inset rounded-xl border border-amber-400/30 p-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-emerald-300 tabular-nums">
          {leftLabel}: {formatMoney(leftValue, currencySymbol)}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeTone}`}>
            {label}
          </span>
          {onAutoBalance && Math.abs(deltaForViewer) > 0 && (
            <GameButton
              variant="sky"
              size="sm"
              data-testid="trade-auto-balance-btn"
              onClick={onAutoBalance}
              className="px-2 py-0.5 text-[11px]"
            >
              {t.tradeAutoBalance}
            </GameButton>
          )}
        </div>
        <span className="font-bold text-amber-300 tabular-nums">
          {rightLabel}: {formatMoney(rightValue, currencySymbol)}
        </span>
      </div>

      <div className="relative mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full border border-amber-400/35 bg-[#120d0a]">
        <div
          className="bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all"
          style={{ width: `${leftPct}%` }}
        />
        <div
          className="bg-gradient-to-r from-amber-500 to-amber-300 transition-all"
          style={{ width: `${100 - leftPct}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-[#fef3c7]/80"
        />
      </div>

      {hasMonopolies && (
        <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
          {viewerMonopolies.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-200">
              <GameIcon name="crown" className="h-3 w-3" />
              {leftLabel}: {t.tradeCompletesMonopoly} ({formatGroups(viewerMonopolies)})
            </span>
          )}
          {otherMonopolies.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-200">
              <GameIcon name="crown" className="h-3 w-3" />
              {rightLabel}: {t.tradeCompletesMonopoly} ({formatGroups(otherMonopolies)})
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Vertical color-group accent bar rendered on trade deed chips. */
export function DeedChipBand({ tile }: { tile: TileConfig }) {
  const hex = tile.kind === 'street' ? COLOR_GROUP_HEX[tile.group] : '#64748b';
  return (
    <span
      aria-hidden="true"
      className="h-5 w-1.5 shrink-0 rounded-full"
      style={{ backgroundColor: hex }}
    />
  );
}
