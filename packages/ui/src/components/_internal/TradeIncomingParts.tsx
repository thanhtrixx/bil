import {
  type BoardConfig,
  evaluateTradeFairness,
  type GameState,
  type Language,
  type PlayerState,
  type TradeOffer,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, KeycapHint, PlayerMedallion } from '../../primitives';
import type { TradePrefill } from '../../types';
import type { CommandDispatch } from './propertyActions';
import { DeedChipBand, TradeFairnessBar } from './TradeSharedParts';
import { useNonEditableKeyDown } from './useHudKeyboardShortcuts';

function IncomingTradeColumn({
  player,
  header,
  headerClass,
  trayClass,
  cash,
  cashClass,
  jailCards,
  tileIndices,
  board,
  gameState,
  language,
}: {
  player: PlayerState | undefined;
  header: string;
  headerClass: string;
  trayClass: string;
  cash: number;
  cashClass: string;
  jailCards: number;
  tileIndices: number[];
  board: BoardConfig;
  gameState: GameState;
  language: Language;
}) {
  const t = useT(language);
  return (
    <div className={`rounded-xl border p-3 ${trayClass}`}>
      <div className="flex items-center gap-2">
        <PlayerMedallion player={player} />
        <div className={`text-xs font-bold ${headerClass}`}>{header}</div>
      </div>
      <div className={`game-font-display mt-2 text-lg font-extrabold tabular-nums ${cashClass}`}>
        {formatMoney(cash, board.currencySymbol)}
      </div>
      {jailCards > 0 && (
        <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-300">
          <GameIcon name="ticket" className="h-3.5 w-3.5" />
          <span>
            {t.jailCards} ×{jailCards}
          </span>
        </div>
      )}
      <div className="mt-2 space-y-1">
        {tileIndices.map((idx) => {
          const tile = board.tiles[idx];
          if (!tile) return null;
          const own = gameState.properties[String(idx)];
          return (
            <div
              key={idx}
              className="game-panel-inset flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-amber-50"
            >
              <DeedChipBand tile={tile} />
              <span className="truncate font-medium">{tile.name[language]}</span>
              {own?.mortgaged && (
                <span className="ml-auto rounded border border-rose-400/50 bg-rose-950/70 px-1 text-[10px] font-bold text-rose-200">
                  {t.mortgaged}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildCounterOfferPrefill(pending: TradeOffer): TradePrefill {
  return {
    partnerId: pending.fromPlayerId,
    offerCash: pending.requestCash,
    requestCash: pending.offerCash,
    offerTileIndices: pending.requestTileIndices,
    requestTileIndices: pending.offerTileIndices,
    offerJailCards: pending.requestJailCards,
    requestJailCards: pending.offerJailCards,
  };
}

/** Shared N/D keyboard handler for rejecting or locking incoming trade offers. */
export function handleIncomingTradeRejectKey(
  lowerKey: string,
  recipientId: string,
  hasRequestedTiles: boolean,
  onDispatch: CommandDispatch,
): boolean {
  if (lowerKey === 'n') {
    onDispatch({ type: 'REJECT_TRADE', playerId: recipientId });
    return true;
  }
  if (lowerKey === 'd' && hasRequestedTiles) {
    onDispatch({ type: 'REJECT_TRADE', playerId: recipientId, lockRequestedTiles: true });
    return true;
  }
  return false;
}

function isLocalParticipant(
  player: PlayerState | undefined,
  localPlayerId: string | null | undefined,
): boolean {
  if (!player || player.isBot) return false;
  return !localPlayerId || localPlayerId === player.id;
}

function IncomingTradeWaitingBar({
  from,
  to,
  canCancel,
  language,
  onDispatch,
}: {
  from: PlayerState | undefined;
  to: PlayerState | undefined;
  canCancel: boolean;
  language: Language;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const waitingText = to?.isBot ? t.botThinking : `${t.onlineWaitingForPlayer} ${to?.name ?? ''}`;
  return (
    <div className="flex items-center justify-between text-xs text-amber-200/75">
      <span className="flex items-center gap-1.5">
        <GameIcon name="sparkle" className="h-3.5 w-3.5 text-amber-300" />
        {waitingText}
      </span>
      {canCancel && from && (
        <GameButton
          variant="wood"
          size="sm"
          onClick={() => onDispatch({ type: 'CANCEL_TRADE', playerId: from.id })}
        >
          {t.cancel}
        </GameButton>
      )}
    </div>
  );
}

/** Reusable "Not for sale" rejection button locking requested tiles for trade recipients. */
export function RejectNotForSaleButton({
  playerId,
  label,
  size = 'md',
  testId,
  onDispatch,
}: {
  playerId: string;
  label: string;
  size?: 'sm' | 'md';
  testId?: string;
  onDispatch: CommandDispatch;
}) {
  return (
    <GameButton
      variant="wood"
      size={size}
      data-testid={testId}
      onClick={() => onDispatch({ type: 'REJECT_TRADE', playerId, lockRequestedTiles: true })}
    >
      <span>{label}</span>
      <KeycapHint label="D" />
    </GameButton>
  );
}

function IncomingTradeActions({
  pending,
  from,
  to,
  localPlayerId,
  language,
  onCounterOffer,
  onDispatch,
}: {
  pending: TradeOffer;
  from: PlayerState | undefined;
  to: PlayerState | undefined;
  localPlayerId?: string | null;
  language: Language;
  onCounterOffer?: (prefill: TradePrefill) => void;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const hasRequestedTiles = pending.requestTileIndices.length > 0;
  const canRespond = isLocalParticipant(to, localPlayerId);
  const canCancel = isLocalParticipant(from, localPlayerId);

  useNonEditableKeyDown(canRespond, (e) => {
    if (!to) return;
    const lower = e.key.toLowerCase();
    if (handleIncomingTradeRejectKey(lower, to.id, hasRequestedTiles, onDispatch)) return;
    if (lower === 'y') {
      onDispatch({ type: 'ACCEPT_TRADE', playerId: to.id });
    } else if (lower === 'c') {
      onDispatch({ type: 'REJECT_TRADE', playerId: to.id, reason: 'manual' });
      onCounterOffer?.(buildCounterOfferPrefill(pending));
    }
  });

  if (!canRespond || !to) {
    return (
      <IncomingTradeWaitingBar
        from={from}
        to={to}
        canCancel={canCancel}
        language={language}
        onDispatch={onDispatch}
      />
    );
  }

  return (
    <div className="space-y-2 border-t border-amber-400/15 pt-3">
      <div className="flex flex-wrap justify-end gap-2">
        <GameButton
          variant="rose"
          size="md"
          data-testid="trade-reject-btn"
          onClick={() => onDispatch({ type: 'REJECT_TRADE', playerId: to.id })}
        >
          <span>{t.reject}</span>
          <KeycapHint label="N" />
        </GameButton>
        {hasRequestedTiles && (
          <RejectNotForSaleButton
            playerId={to.id}
            label={t.tradeRejectNotForSale}
            testId="trade-reject-lock-btn"
            onDispatch={onDispatch}
          />
        )}
        <GameButton
          variant="gold"
          size="md"
          data-testid="trade-counter-btn"
          onClick={() => {
            onDispatch({ type: 'REJECT_TRADE', playerId: to.id, reason: 'manual' });
            onCounterOffer?.(buildCounterOfferPrefill(pending));
          }}
        >
          <GameIcon name="trade" className="h-4 w-4" />
          <span>{t.tradeCounterOffer}</span>
          <KeycapHint label="C" />
        </GameButton>
        <GameButton
          variant="emerald"
          size="md"
          data-testid="trade-accept-btn"
          onClick={() => onDispatch({ type: 'ACCEPT_TRADE', playerId: to.id })}
        >
          <GameIcon name="check" className="h-4 w-4" />
          <span>{t.accept}</span>
          <KeycapHint label="Y" />
        </GameButton>
      </div>

      {from?.isBot && (
        <div className="flex flex-wrap justify-end gap-2 text-[11px]">
          <GameButton
            variant="ghost"
            size="sm"
            data-testid="trade-mute-5-btn"
            onClick={() =>
              onDispatch({ type: 'REJECT_TRADE', playerId: to.id, muteProposerTurns: 5 })
            }
          >
            {t.tradeMuteBot5}
          </GameButton>
          <GameButton
            variant="ghost"
            size="sm"
            data-testid="trade-mute-match-btn"
            onClick={() =>
              onDispatch({ type: 'REJECT_TRADE', playerId: to.id, muteProposerTurns: 'match' })
            }
          >
            {t.tradeMuteBotMatch}
          </GameButton>
        </div>
      )}
    </div>
  );
}

/** Resolve proposer, recipient, and requested-tile presence for a pending TradeOffer. */
export function resolveTradeParticipants(gameState: GameState, pending: TradeOffer) {
  return {
    from: gameState.players.find((p) => p.id === pending.fromPlayerId),
    to: gameState.players.find((p) => p.id === pending.toPlayerId),
    hasRequestedTiles: pending.requestTileIndices.length > 0,
  };
}

/** Incoming trade proposal view showing both player medallions, offered assets, and decision actions. */
export function IncomingTradeView({
  pending,
  gameState,
  board,
  language,
  localPlayerId,
  onCounterOffer,
  onDispatch,
}: {
  pending: TradeOffer;
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  localPlayerId?: string | null;
  onCounterOffer?: (prefill: TradePrefill) => void;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const { from, to } = resolveTradeParticipants(gameState, pending);
  const canRespond = Boolean(to && !to.isBot && (!localPlayerId || localPlayerId === to.id));
  const fairness = evaluateTradeFairness(gameState, board, pending);

  return (
    <div className="space-y-4 text-sm">
      <div className="game-panel-inset flex items-center justify-center gap-3 rounded-xl px-4 py-2.5">
        <span className="flex items-center gap-2 font-bold text-amber-50">
          <PlayerMedallion player={from} />
          <span>{from?.name}</span>
        </span>
        <GameIcon name="trade" className="h-4 w-4 text-amber-300" />
        <span className="flex items-center gap-2 font-bold text-amber-300">
          <PlayerMedallion player={to} />
          <span>{to?.name}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <IncomingTradeColumn
          player={from}
          header={`${from?.name} — ${t.tradeOffersLabel}`}
          headerClass="text-emerald-300"
          trayClass="border-emerald-400/25 bg-[#0e2019]/80"
          cash={pending.offerCash}
          cashClass="text-emerald-200"
          jailCards={pending.offerJailCards}
          tileIndices={pending.offerTileIndices}
          board={board}
          gameState={gameState}
          language={language}
        />
        <IncomingTradeColumn
          player={to}
          header={`${from?.name} — ${t.tradeWantsLabel}`}
          headerClass="text-amber-300"
          trayClass="border-amber-400/25 bg-[#241810]/80"
          cash={pending.requestCash}
          cashClass="text-amber-200"
          jailCards={pending.requestJailCards}
          tileIndices={pending.requestTileIndices}
          board={board}
          gameState={gameState}
          language={language}
        />
      </div>

      <TradeFairnessBar
        leftLabel={from?.name ?? t.theirOffer}
        leftValue={fairness.offerValue}
        rightLabel={to?.name ?? t.yourOffer}
        rightValue={fairness.requestValue}
        deltaForViewer={canRespond ? -fairness.delta : fairness.delta}
        viewerMonopolies={fairness.recipientCompletesMonopolies}
        otherMonopolies={fairness.proposerCompletesMonopolies}
        currencySymbol={board.currencySymbol}
        language={language}
      />

      <IncomingTradeActions
        pending={pending}
        from={from}
        to={to}
        localPlayerId={localPlayerId}
        language={language}
        onCounterOffer={onCounterOffer}
        onDispatch={onDispatch}
      />
    </div>
  );
}
