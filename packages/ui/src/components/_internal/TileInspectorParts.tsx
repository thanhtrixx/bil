import {
  type BoardConfig,
  COLOR_GROUP_HEX,
  type GameState,
  groupHasAnyHouses,
  isBuyableTile,
  type Language,
  type PlayerState,
  type PropertyOwnership,
  type StreetTileConfig,
  type TileConfig,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, PlayerMedallion } from '../../primitives';
import { PropertyActionButtons } from './PropertyActionButtons';
import type { CommandDispatch, PropertyActionChecks } from './propertyActions';

const HOUSE_TIERS = [1, 2, 3, 4] as const;

function StreetRentRows({
  tile,
  currencySymbol,
  language,
}: {
  tile: StreetTileConfig;
  currencySymbol: string;
  language: Language;
}) {
  const t = useT(language);
  return (
    <div className="space-y-1 text-xs text-[#231b15]">
      <div className="flex items-center justify-between rounded-md bg-amber-900/10 px-2 py-0.5 font-bold">
        <span>{t.rentBase}</span>
        <span className="tabular-nums">{formatMoney(tile.rents[0], currencySymbol)}</span>
      </div>
      <div className="flex items-center justify-between px-2 py-0.5 font-semibold text-[#5c3d1e]">
        <span>{t.rentMonopoly}</span>
        <span className="tabular-nums">{formatMoney(tile.rents[0] * 2, currencySymbol)}</span>
      </div>
      {HOUSE_TIERS.map((count) => (
        <div key={count} className="flex items-center justify-between px-2 py-0.5">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="inline-flex items-center gap-0.5 text-emerald-700">
              {HOUSE_TIERS.slice(0, count).map((pip) => (
                <GameIcon key={pip} name="house" className="h-3 w-3" />
              ))}
            </span>
            <span className="text-[11px] text-[#4b3828]">
              {count} {t.housesLeft}
            </span>
          </span>
          <span className="font-bold tabular-nums">
            {formatMoney(tile.rents[count], currencySymbol)}
          </span>
        </div>
      ))}
      <div className="flex items-center justify-between rounded-md border border-rose-800/20 bg-rose-900/10 px-2 py-0.5 font-bold text-rose-900">
        <span className="flex items-center gap-1.5">
          <GameIcon name="hotel" className="h-3.5 w-3.5 text-rose-700" />
          <span>{t.hotel}</span>
        </span>
        <span className="tabular-nums">{formatMoney(tile.rents[5], currencySymbol)}</span>
      </div>
      <div className="mt-1 flex items-center justify-between border-t border-[#231b15]/20 px-2 pt-1.5 text-[11px] font-semibold text-[#4b3828]">
        <span className="flex items-center gap-1">
          <GameIcon name="house" className="h-3 w-3 text-emerald-800" />
          {t.houseCost}
        </span>
        <span className="font-extrabold text-[#231b15] tabular-nums">
          {formatMoney(tile.houseCost, currencySymbol)}
        </span>
      </div>
    </div>
  );
}

/** Render the dark-espresso rent schedule table inside a TitleDeedCard. */
export function TileRentSchedule({
  tile,
  currencySymbol,
  language,
}: {
  tile: TileConfig;
  currencySymbol: string;
  language: Language;
}) {
  const t = useT(language);

  if (tile.kind === 'street') {
    return <StreetRentRows tile={tile} currencySymbol={currencySymbol} language={language} />;
  }

  if (tile.kind === 'station') {
    return (
      <div className="space-y-1 text-xs text-[#231b15]">
        <div className="mb-1 flex items-center gap-1.5 border-b border-[#231b15]/15 pb-1 text-[11px] font-bold tracking-wide text-[#4b3828] uppercase">
          <GameIcon name="map" className="h-3.5 w-3.5" />
          <span>{t.stationRentLabel}</span>
        </div>
        {HOUSE_TIERS.map((cnt) => (
          <div key={cnt} className="flex items-center justify-between px-1.5 py-0.5 font-medium">
            <span className="tabular-nums">{cnt}×</span>
            <span className="font-bold tabular-nums">
              {formatMoney(tile.rents[cnt - 1] ?? 0, currencySymbol)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (tile.kind === 'utility') {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-teal-800/20 bg-teal-900/10 p-2 text-xs font-semibold text-[#1e3a38]">
        <GameIcon name="bolt" className="mt-0.5 h-4 w-4 text-teal-700" />
        <p className="leading-snug">{t.utilityRentRule}</p>
      </div>
    );
  }

  return null;
}

function MonopolyProgressPips({
  groupHex,
  ownedInGroup,
  groupTotal,
}: {
  groupHex: string;
  ownedInGroup: number;
  groupTotal: number;
}) {
  const complete = ownedInGroup === groupTotal && groupTotal > 0;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex items-center gap-1">
        {HOUSE_TIERS.slice(0, groupTotal).map((pip) => {
          const filled = pip <= ownedInGroup;
          return (
            <span
              key={pip}
              className="h-2.5 w-2.5 rounded-sm border border-amber-200/40"
              style={filled ? { backgroundColor: groupHex } : { backgroundColor: '#2a1f19' }}
            />
          );
        })}
      </span>
      <span
        className={`font-bold tabular-nums ${complete ? 'text-emerald-300' : 'text-amber-100'}`}
      >
        {ownedInGroup}/{groupTotal}
      </span>
      {complete && <GameIcon name="crown" className="h-3.5 w-3.5 text-amber-300" />}
    </span>
  );
}

/** Render owner medallion, monopoly progress pips, and cumulative rent earned. */
export function TileOwnershipStats({
  tile,
  owner,
  ownedInGroup,
  groupTotal,
  rentEarned,
  currencySymbol,
  language,
}: {
  tile: TileConfig;
  owner: PlayerState | null;
  ownedInGroup: number;
  groupTotal: number;
  rentEarned: number;
  currencySymbol: string;
  language: Language;
}) {
  const t = useT(language);

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-amber-200/70">{t.owner}</span>
        {owner ? (
          <span className="flex items-center gap-1.5 font-bold text-amber-50">
            <PlayerMedallion player={owner} size="xs" className="border-amber-200/50" />
            <span className="truncate">{owner.name}</span>
          </span>
        ) : (
          <span className="font-medium text-amber-200/55 italic">{t.unowned}</span>
        )}
      </div>

      {tile.kind === 'street' && owner && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-amber-200/70">{t.monopolyProgress}</span>
          <MonopolyProgressPips
            groupHex={COLOR_GROUP_HEX[tile.group]}
            ownedInGroup={ownedInGroup}
            groupTotal={groupTotal}
          />
        </div>
      )}

      {isBuyableTile(tile) && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-amber-200/70">{t.rentEarned}</span>
          <span className="font-extrabold text-amber-300 tabular-nums">
            {formatMoney(rentEarned, currencySymbol)}
          </span>
        </div>
      )}
    </div>
  );
}

/** Tactile mahogany footer action buttons for building, selling, mortgaging, and unmortgaging. */
export function TileDeedActions({
  tile,
  tileIndex,
  own,
  actingPlayerId,
  checks,
  currencySymbol,
  language,
  onDispatch,
}: {
  tile: TileConfig;
  tileIndex: number;
  own: PropertyOwnership | undefined;
  actingPlayerId: string;
  checks: PropertyActionChecks;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
}) {
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-amber-400/15 pt-2.5">
      <PropertyActionButtons
        tile={tile}
        tileIndex={tileIndex}
        own={own}
        playerId={actingPlayerId}
        checks={checks}
        currencySymbol={currencySymbol}
        language={language}
        onDispatch={onDispatch}
        buttonClassName="col-span-2 tabular-nums"
        showMortgageIcons
      />
    </div>
  );
}

/** Quick-trade trigger button rendered when viewing an opponent's eligible property. */
export function TileQuickTradeButton({
  gameState,
  board,
  tile,
  tileIndex,
  owner,
  actingPlayerId,
  canProposeTrade,
  language,
  onQuickTradeTile,
}: {
  gameState: GameState;
  board: BoardConfig;
  tile: TileConfig;
  tileIndex: number;
  owner: PlayerState | null;
  actingPlayerId: string;
  canProposeTrade?: boolean;
  language: Language;
  onQuickTradeTile?: (ownerId: string, tileIndex: number) => void;
}) {
  const t = useT(language);
  const eligible =
    Boolean(owner) &&
    owner?.id !== actingPlayerId &&
    !owner?.bankrupt &&
    Boolean(canProposeTrade) &&
    Boolean(onQuickTradeTile) &&
    isBuyableTile(tile);

  if (!eligible || !owner || !onQuickTradeTile) return null;

  const lockedByHouses = tile.kind === 'street' && groupHasAnyHouses(gameState, board, tile.group);

  return (
    <div className="mt-2.5 border-t border-amber-400/15 pt-2.5">
      <GameButton
        variant="gold"
        size="sm"
        data-testid="inspector-quick-trade-btn"
        disabled={lockedByHouses}
        title={lockedByHouses ? t.tradeLockedHint : undefined}
        onClick={() => onQuickTradeTile(owner.id, tileIndex)}
        className="w-full"
      >
        <GameIcon name="trade" className="h-3.5 w-3.5" />
        <span>{t.tradeQuickOffer}</span>
      </GameButton>
    </div>
  );
}
