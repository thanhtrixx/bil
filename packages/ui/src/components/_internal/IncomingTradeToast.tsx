import type { BoardConfig, GameState, Language, TradeOffer } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, KeycapHint, TokenIcon } from '../../primitives';
import type { CommandDispatch } from './propertyActions';
import { handleIncomingTradeRejectKey, resolveTradeParticipants } from './TradeParts';
import { useNonEditableKeyDown } from './useHudKeyboardShortcuts';

/** Non-blocking floating banner for incoming Bot trade proposals. */
export function IncomingTradeToast({
  pending,
  gameState,
  board,
  language,
  onInspect,
  onDispatch,
}: {
  pending: TradeOffer;
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  onInspect: () => void;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const { from, to, hasRequestedTiles } = resolveTradeParticipants(gameState, pending);
  const canRespond = Boolean(from && to && !to.isBot);

  useNonEditableKeyDown(canRespond, (e) => {
    if (!to) return;
    handleIncomingTradeRejectKey(e.key.toLowerCase(), to.id, hasRequestedTiles, onDispatch);
  });

  if (!canRespond || !from || !to) return null;

  const firstReqTile = pending.requestTileIndices[0];
  const reqTileName =
    firstReqTile !== undefined ? board.tiles[firstReqTile]?.name[language] : undefined;

  return (
    <div
      data-testid="incoming-trade-toast"
      className="game-panel pointer-events-auto animate-fade-slide-down flex w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl border-amber-400/65 px-3.5 py-2.5 text-xs text-amber-50"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-200/60 text-white"
          style={{ backgroundColor: from.color }}
        >
          <TokenIcon token={from.token} className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0">
          <div className="font-bold text-amber-200">
            {from.name} · {t.tradeToastTitle}
          </div>
          <div className="truncate text-[11px] text-amber-100/85">
            {pending.offerCash > 0 ? formatMoney(pending.offerCash, board.currencySymbol) : ''}
            {reqTileName ? ` → ${reqTileName}` : ''}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <GameButton variant="gold" size="sm" onClick={onInspect}>
          <GameIcon name="trade" className="h-3.5 w-3.5" />
          <span>{t.tradeToastInspect}</span>
        </GameButton>
        <GameButton
          variant="rose"
          size="sm"
          onClick={() => onDispatch({ type: 'REJECT_TRADE', playerId: to.id })}
        >
          <span>{t.tradeToastQuickReject}</span>
          <KeycapHint label="N" />
        </GameButton>
        {hasRequestedTiles && (
          <GameButton
            variant="wood"
            size="sm"
            onClick={() =>
              onDispatch({ type: 'REJECT_TRADE', playerId: to.id, lockRequestedTiles: true })
            }
          >
            <span>{t.tradeRejectNotForSale}</span>
            <KeycapHint label="D" />
          </GameButton>
        )}
      </div>
    </div>
  );
}
