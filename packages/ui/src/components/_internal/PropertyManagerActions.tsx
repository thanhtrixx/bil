import {
  type BoardConfig,
  COLOR_GROUP_HEX,
  type ColorGroup,
  type GameState,
  type Language,
  type PropertyOwnership,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type UI_COPY, useT } from '../../i18n/translations';
import { BuildingBadge, GameButton, GameIcon } from '../../primitives';
import { PropertyActionButtons } from './PropertyActionButtons';
import {
  type CommandDispatch,
  evaluatePropertyActions,
  getOwnerActionHint,
} from './propertyActions';

function PropertyStatusLabel({
  own,
  t,
}: {
  own: PropertyOwnership;
  t: (typeof UI_COPY)[Language];
}) {
  if (own.mortgaged) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-rose-400/50 bg-rose-950/70 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 uppercase">
        {t.mortgaged}
      </span>
    );
  }
  if (own.houses === 5) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-200">
        <BuildingBadge houses={5} />
        <span>{t.maxedHotel}</span>
      </span>
    );
  }
  if (own.houses > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-200 tabular-nums">
        <BuildingBadge houses={own.houses} />
        <span>×{own.houses}</span>
      </span>
    );
  }
  return <span className="text-xs text-amber-200/45">—</span>;
}

/** Single deed row inside PropertyManagerModal showing building badges and tactile action buttons. */
export function PropertyManagerRow({
  tileIndex,
  own,
  gameState,
  board,
  playerId,
  language,
  isNotForSale,
  onFocusTile,
  onDispatch,
}: {
  tileIndex: number;
  own: PropertyOwnership;
  gameState: GameState;
  board: BoardConfig;
  playerId: string;
  language: Language;
  isNotForSale?: boolean;
  onFocusTile?: (tileIndex: number) => void;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const tile = board.tiles[tileIndex]!;
  const checks = evaluatePropertyActions(gameState, board, playerId, tileIndex);
  const hintReason = getOwnerActionHint(own, tile, checks, language, true);
  const ribbonColor = tile.kind === 'street' ? COLOR_GROUP_HEX[tile.group] : '#64748b';

  return (
    <div className="game-panel-inset rounded-xl border border-amber-400/15 px-3.5 py-2.5 transition-colors hover:border-amber-400/35">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-8 w-2 shrink-0 rounded-full shadow-sm"
            style={{ backgroundColor: ribbonColor }}
          />
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onFocusTile ? (
                <button
                  type="button"
                  title={t.propLocateTile}
                  onClick={() => onFocusTile(tileIndex)}
                  className="inline-flex cursor-pointer items-center gap-1 text-left text-sm font-bold text-amber-50 hover:text-amber-300"
                >
                  <span>{tile.name[language]}</span>
                  <GameIcon name="map" className="h-3 w-3 text-amber-300/75" />
                </button>
              ) : (
                <span className="text-sm font-bold text-amber-50">{tile.name[language]}</span>
              )}
              {isNotForSale && (
                <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-px text-[10px] font-bold text-amber-200">
                  {t.tradeLockedNotForSaleBadge}
                </span>
              )}
            </div>
            <div className="mt-0.5">
              <PropertyStatusLabel own={own} t={t} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <PropertyActionButtons
            tile={tile}
            tileIndex={tileIndex}
            own={own}
            playerId={playerId}
            checks={checks}
            currencySymbol={board.currencySymbol}
            language={language}
            onDispatch={onDispatch}
            withTestIds
            prefixBuildPlus
          />
          <GameButton
            variant={isNotForSale ? 'gold' : 'ghost'}
            size="sm"
            data-testid={`lock-tile-${tileIndex}`}
            title={isNotForSale ? t.tradeUnlockNotForSale : t.tradeToggleNotForSale}
            onClick={() =>
              onDispatch({
                type: 'UPDATE_TRADE_PREFERENCES',
                playerId,
                toggleNotForSaleTile: tileIndex,
              })
            }
          >
            <span>{isNotForSale ? t.tradeUnlockNotForSale : t.tradeToggleNotForSale}</span>
          </GameButton>
        </div>
      </div>

      {hintReason && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-300/90">
          <GameIcon name="help" className="h-3 w-3 text-amber-300" />
          <span>{hintReason}</span>
        </div>
      )}
    </div>
  );
}

/** Group-level bulk build/sell buttons rendered on Monopoly color-group headers. */
export function GroupBulkButtons({
  buildCount,
  buildCost,
  sellCount,
  sellRefund,
  group,
  currencySymbol,
  language,
  onBuildRound,
  onSellRound,
}: {
  buildCount: number;
  buildCost: number;
  sellCount: number;
  sellRefund: number;
  group: ColorGroup;
  currencySymbol: string;
  language: Language;
  onBuildRound: () => void;
  onSellRound: () => void;
}) {
  const t = useT(language);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {buildCount > 0 && (
        <GameButton
          variant="emerald"
          size="sm"
          data-testid={`build-group-${group}`}
          onClick={onBuildRound}
          className="px-2 py-0.5 text-[11px] tabular-nums"
        >
          {t.propBuildGroupRound} (−{formatMoney(buildCost, currencySymbol)})
        </GameButton>
      )}
      {sellCount > 0 && (
        <GameButton
          variant="gold"
          size="sm"
          data-testid={`sell-group-${group}`}
          onClick={onSellRound}
          className="px-2 py-0.5 text-[11px] tabular-nums"
        >
          {t.propSellGroupRound} (+{formatMoney(sellRefund, currencySymbol)})
        </GameButton>
      )}
    </div>
  );
}
