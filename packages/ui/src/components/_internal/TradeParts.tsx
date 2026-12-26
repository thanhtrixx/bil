import {
  type BoardConfig,
  COLOR_GROUP_HEX,
  type ColorGroup,
  evaluateTradeFairness,
  type GameState,
  getGroupTiles,
  isBuyableTile,
  type Language,
  type PlayerState,
  type TileConfig,
  type TradeOffer,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type UI_COPY, useT } from '../../i18n/translations';
import {
  CashInputGroup,
  ColorGroupDot,
  GameButton,
  GameIcon,
  KeycapHint,
  TokenIcon,
} from '../../primitives';
import type { TradePrefill } from '../../types';
import type { CommandDispatch } from './propertyActions';
import { useNonEditableKeyDown } from './useHudKeyboardShortcuts';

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

function PlayerMedallion({ player }: { player: PlayerState | undefined }) {
  if (!player) return null;
  return (
    <span
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-200/55 text-white shadow-sm"
      style={{ backgroundColor: player.color }}
    >
      <TokenIcon token={player.token} className="h-3.5 w-3.5" />
    </span>
  );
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

function DeedChipBand({ tile }: { tile: TileConfig }) {
  const hex = tile.kind === 'street' ? COLOR_GROUP_HEX[tile.group] : '#64748b';
  return (
    <span
      aria-hidden="true"
      className="h-5 w-1.5 shrink-0 rounded-full"
      style={{ backgroundColor: hex }}
    />
  );
}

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
        {board.currencySymbol}
        {cash.toLocaleString()}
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
          {board.currencySymbol}
          {tile.price}
        </span>
      </span>
    );
  }
  return (
    <span className="ml-auto shrink-0 text-[10px] font-bold text-amber-100 tabular-nums">
      {board.currencySymbol}
      {tile.price}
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
