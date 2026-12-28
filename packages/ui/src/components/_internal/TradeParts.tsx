import {
  type BoardConfig,
  type GameState,
  getGroupTiles,
  isBuyableTile,
  type Language,
  type PlayerState,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useT } from '../../i18n/translations';
import {
  CashInputGroup,
  ColorGroupDot,
  GameButton,
  GameIcon,
  PlayerMedallion,
} from '../../primitives';
import { DeedChipBand } from './TradeSharedParts';

export {
  handleIncomingTradeRejectKey,
  IncomingTradeView,
  RejectNotForSaleButton,
  resolveTradeParticipants,
} from './TradeIncomingParts';
export { TradeFairnessBar } from './TradeSharedParts';

function TilePriceMeta({
  idx,
  ownerId,
  board,
  gameState,
}: {
  idx: number;
  ownerId: string;
  board: BoardConfig;
  gameState: GameState;
}) {
  const tile = board.tiles[idx];
  if (!tile || !isBuyableTile(tile)) return null;
  if (tile.kind === 'street') {
    const groupTiles = getGroupTiles(board, tile.group);
    const ownedCount = groupTiles.filter(
      (gt) => gameState.properties[String(gt.index)]?.ownerId === ownerId,
    ).length;
    return (
      <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[10px] text-amber-200/70 tabular-nums">
        <span>
          {ownedCount}/{groupTiles.length}
        </span>
        <span className="font-bold text-amber-100">
          {formatMoney(tile.price, board.currencySymbol)}
        </span>
      </span>
    );
  }
  return (
    <span className="ml-auto shrink-0 text-[10px] font-bold text-amber-100 tabular-nums">
      {formatMoney(tile.price, board.currencySymbol)}
    </span>
  );
}

function LockedTilesNotice({
  lockedIndices,
  board,
  language,
}: {
  lockedIndices: number[];
  board: BoardConfig;
  language: Language;
}) {
  const t = useT(language);
  if (lockedIndices.length === 0) return null;

  return (
    <div className="mt-2.5 rounded-lg border border-amber-900/40 bg-[#120d0a]/75 p-2">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-200/65">
        <GameIcon name="house" className="h-3 w-3 text-amber-300/75" />
        <span>{t.tradeLockedHint}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {lockedIndices.map((idx) => {
          const tile = board.tiles[idx];
          if (!tile) return null;
          return (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded border border-amber-400/15 bg-[#201712] px-1.5 py-0.5 text-[10px] text-amber-200/65"
            >
              <ColorGroupDot tile={tile} sizeClass="h-2 w-2" />
              <span>{tile.name[language]}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Configuration descriptor for one tray (offer or request) in the Trade Deal Desk. */
export interface TradeSideConfig {
  key: 'offer' | 'request';
  title: string;
  titleClass: string;
  trayClass: string;
  activeClass: string;
  ownerId: string;
  owner?: PlayerState;
  maxCash: number;
  cashValue: number;
  onChangeCash: (val: number) => void;
  cashTestId: string;
  tileTestIdPrefix: string;
  maxJailCards: number;
  jailCardsValue: number;
  onChangeJailCards: (val: number) => void;
  tiles: number[];
  selectedTiles: number[];
  onToggleTile: (idx: number) => void;
  lockedTiles: number[];
}

/** Warm felt/mahogany tray for selecting cash, jail cards, and color-banded deed chips on one side of a trade. */
export function TradeSideCard({
  side,
  board,
  gameState,
  language,
}: {
  side: TradeSideConfig;
  board: BoardConfig;
  gameState: GameState;
  language: Language;
}) {
  const t = useT(language);

  return (
    <div
      className={`rounded-2xl border p-3.5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.42)] ${side.trayClass}`}
    >
      <div className="flex items-center gap-2">
        <PlayerMedallion player={side.owner} />
        <div className={`game-font-display text-sm font-bold ${side.titleClass}`}>{side.title}</div>
      </div>

      <CashInputGroup
        label={t.cash}
        currencySymbol={board.currencySymbol}
        value={side.cashValue}
        max={side.maxCash}
        testId={side.cashTestId}
        clearLabel={t.tradeClear}
        onChange={side.onChangeCash}
      />

      {side.maxJailCards > 0 && (
        <div className="game-panel-inset mt-2.5 flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-amber-100">
          <span className="flex items-center gap-1.5 font-medium">
            <GameIcon name="ticket" className="h-3.5 w-3.5 text-sky-300" />
            {t.jailCards}
          </span>
          <div className="flex items-center gap-1.5">
            <GameButton
              variant="wood"
              size="sm"
              onClick={() => side.onChangeJailCards(Math.max(0, side.jailCardsValue - 1))}
              className="px-2 py-0.5"
            >
              −
            </GameButton>
            <span className="w-5 text-center font-bold tabular-nums">{side.jailCardsValue}</span>
            <GameButton
              variant="wood"
              size="sm"
              onClick={() =>
                side.onChangeJailCards(Math.min(side.maxJailCards, side.jailCardsValue + 1))
              }
              className="px-2 py-0.5"
            >
              +
            </GameButton>
          </div>
        </div>
      )}

      <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
        {side.tiles.map((idx) => {
          const tile = board.tiles[idx]!;
          const own = gameState.properties[String(idx)];
          const checked = side.selectedTiles.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              data-testid={`${side.tileTestIdPrefix}-${idx}`}
              onClick={() => side.onToggleTile(idx)}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition-all ${
                checked
                  ? side.activeClass
                  : 'border-amber-400/15 bg-[#120d0a]/75 text-amber-100/85 hover:border-amber-400/40'
              }`}
            >
              <DeedChipBand tile={tile} />
              <span className="truncate font-semibold">{tile.name[language]}</span>
              <TilePriceMeta idx={idx} ownerId={side.ownerId} board={board} gameState={gameState} />
              {own?.mortgaged && (
                <span className="rounded border border-rose-400/45 bg-rose-950/70 px-1 text-[10px] font-bold text-rose-200">
                  {t.mortgaged}
                </span>
              )}
              {checked && <GameIcon name="check" className="h-3.5 w-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
      <LockedTilesNotice lockedIndices={side.lockedTiles} board={board} language={language} />
    </div>
  );
}
