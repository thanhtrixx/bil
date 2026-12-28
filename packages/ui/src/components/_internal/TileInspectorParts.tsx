import {
  type BoardConfig,
  COLOR_GROUP_HEX,
  type GameState,
  groupHasAnyHouses,
  isBuyableTile,
  type Language,
  type PlayerState,
  type PropertyOwnership,
  type TileConfig,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, PlayerMedallion } from '../../primitives';
import { PropertyActionButtons } from './PropertyActionButtons';
import type { CommandDispatch, PropertyActionChecks } from './propertyActions';

const HOUSE_TIERS = [1, 2, 3, 4] as const;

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
