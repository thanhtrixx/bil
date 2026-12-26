import {
  type AuctionState,
  type BoardConfig,
  type ColorGroup,
  type GameCommand,
  type GameState,
  getGroupTiles,
  type Language,
  type PlayerState,
  type TileConfig,
} from '@bil/engine';
import { useEffect, useState } from 'react';
import { type UI_COPY, useT } from '../../i18n/translations';
import { GameButton, GameIcon, KeycapHint, TitleDeedCard, TokenIcon } from '../../primitives';
import { useNonEditableKeyDown } from './useHudKeyboardShortcuts';

interface AuctionGroupContext {
  group: ColorGroup;
  total: number;
  ownerCounts: Array<{ player: PlayerState; owned: number }>;
}

const CHIP_STYLES = {
  10: 'border-emerald-200/70 border-b-emerald-900 bg-gradient-to-b from-emerald-500 to-emerald-700 text-emerald-50',
  25: 'border-sky-200/70 border-b-sky-900 bg-gradient-to-b from-sky-500 to-sky-700 text-sky-50',
  50: 'border-amber-200/70 border-b-amber-900 bg-gradient-to-b from-amber-500 to-amber-700 text-[#211506]',
  100: 'border-rose-200/70 border-b-rose-900 bg-gradient-to-b from-rose-500 to-rose-700 text-rose-50',
} as const;

const BID_INCREMENTS = [10, 25, 50, 100] as const;

function getAuctionGroupContext(
  tile: TileConfig,
  board: BoardConfig,
  gameState: GameState,
  activePlayers: PlayerState[],
): AuctionGroupContext | null {
  if (tile.kind !== 'street') return null;
  const groupTiles = getGroupTiles(board, tile.group);
  const ownerCounts = activePlayers
    .map((p) => ({
      player: p,
      owned: groupTiles.filter((gt) => gameState.properties[String(gt.index)]?.ownerId === p.id)
        .length,
    }))
    .filter((entry) => entry.owned > 0);
  return {
    group: tile.group,
    total: groupTiles.length,
    ownerCounts,
  };
}

function getBidPctBadge(
  highestBid: number,
  tilePrice: number | undefined,
  t: (typeof UI_COPY)[Language],
): { text: string; tone: string } | null {
  if (!tilePrice || tilePrice <= 0) return null;
  const pct = Math.round((highestBid / tilePrice) * 100);
  const tone =
    pct <= 80
      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
      : pct <= 110
        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
        : 'border-rose-400/50 bg-rose-500/20 text-rose-200';
  const suffix =
    pct <= 80 ? ` · ${t.auctionDealBadge}` : pct > 110 ? ` · ${t.auctionHighBadge}` : '';
  return { text: `${pct}% ${t.auctionPctOfPrice}${suffix}`, tone };
}

function AuctionHighestBidPlaque({
  auction,
  highestBidder,
  tilePrice,
  currencySymbol,
  language,
}: {
  auction: AuctionState;
  highestBidder: PlayerState | null;
  tilePrice?: number;
  currencySymbol: string;
  language: Language;
}) {
  const t = useT(language);
  const pctBadge = highestBidder ? getBidPctBadge(auction.highestBid, tilePrice, t) : null;

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-amber-400/50 bg-gradient-to-b from-amber-500/20 via-[#2a1d14] to-[#17100c] p-4 shadow-[inset_0_1px_0_rgba(254,243,199,0.28),0_12px_28px_rgba(0,0,0,0.45)]">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-[0.14em] text-amber-200/80 uppercase">
        <span className="flex items-center gap-1.5">
          <GameIcon name="gavel" className="h-4 w-4 text-amber-300" />
          <span>{t.currentBid}</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {pctBadge && (
            <span
              data-testid="auction-value-pct"
              className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${pctBadge.tone}`}
            >
              {pctBadge.text}
            </span>
          )}
          {highestBidder && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/45 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
              <GameIcon name="crown" className="h-3 w-3" />
              {t.leadingBidBadge}
            </span>
          )}
        </div>
      </div>

      <div className="game-font-display my-2 text-3xl font-extrabold text-amber-300 tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:text-4xl">
        {highestBidder ? `${currencySymbol}${auction.highestBid.toLocaleString()}` : t.noBidsYet}
      </div>

      {highestBidder ? (
        <div className="game-panel-inset inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-bold text-amber-50">
          <span
            className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-200/60 text-white"
            style={{ backgroundColor: highestBidder.color }}
          >
            <TokenIcon token={highestBidder.token} className="h-3 w-3" />
          </span>
          <span>{highestBidder.name}</span>
        </div>
      ) : (
        <div className="text-xs font-medium text-amber-200/60">
          {t.auctionMinBid}: {currencySymbol}10
        </div>
      )}
    </div>
  );
}

function BidderPaddlesRow({
  activePlayers,
  auction,
  currencySymbol,
  language,
}: {
  activePlayers: PlayerState[];
  auction: AuctionState;
  currencySymbol: string;
  language: Language;
}) {
  const t = useT(language);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {activePlayers.map((p) => {
        const passed = auction.passedIds.includes(p.id);
        const isTurn = p.id === auction.currentTurnBidderId;
        const isLeading = p.id === auction.highestBidderId;
        const paddleTone = isTurn
          ? 'border-amber-400 bg-gradient-to-b from-amber-500/20 to-[#241912] shadow-[0_0_16px_rgba(251,191,36,0.28)]'
          : passed
            ? 'border-amber-900/30 bg-[#140f0c]/75 opacity-60'
            : 'border-amber-400/20 bg-[#211813]/90';

        return (
          <div
            key={p.id}
            className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition-all ${paddleTone}`}
          >
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-200/50 text-white shadow-sm"
              style={{ backgroundColor: p.color }}
            >
              <TokenIcon token={p.token} className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div
                className={`flex items-center gap-1 truncate font-bold ${passed ? 'text-amber-200/50 line-through' : 'text-amber-50'}`}
              >
                <span className="truncate">{p.name}</span>
                {isLeading && <GameIcon name="crown" className="h-3 w-3 text-amber-300" />}
              </div>
              <div className="text-[11px] font-semibold text-amber-200/75 tabular-nums">
                {currencySymbol}
                {p.cash.toLocaleString()}
              </div>
            </div>
            {passed && (
              <span className="game-stamp pointer-events-none absolute right-1 top-1 px-1 py-0 text-[8px] tracking-wider">
                {t.passedBadge}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function AuctionGroupBanner({
  groupContext,
  language,
}: {
  groupContext: AuctionGroupContext;
  language: Language;
}) {
  const t = useT(language);
  const hasOneAway = groupContext.ownerCounts.some(({ owned }) => groupContext.total - owned === 1);

  return (
    <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-amber-200/80">
          <GameIcon name="crown" className="h-3.5 w-3.5 text-amber-300" />
          {t.auctionGroupContext}:{' '}
          <span className="text-amber-50">{t.colorGroupNames[groupContext.group]}</span> (
          {groupContext.total})
        </span>
        {groupContext.ownerCounts.map(({ player, owned }) => {
          const oneAway = groupContext.total - owned === 1;
          return (
            <span
              key={player.id}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                oneAway
                  ? 'border border-amber-400/55 bg-amber-400/20 text-amber-200'
                  : 'bg-[#1a130e] text-amber-100/80'
              }`}
            >
              <TokenIcon token={player.token} className="h-3 w-3" />
              {player.name}: {owned}/{groupContext.total}
              {oneAway && <GameIcon name="crown" className="h-3 w-3 text-amber-300" />}
            </span>
          );
        })}
      </div>
      {hasOneAway && (
        <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
          <GameIcon name="crown" className="h-3.5 w-3.5" />
          <span>{t.auctionCompletesMonopoly}</span>
        </div>
      )}
    </div>
  );
}

function handleAuctionKey(
  e: KeyboardEvent,
  opts: {
    auction: AuctionState;
    currentBidder: PlayerState;
    minBid: number;
    setCustomIncrement: (inc: number) => void;
    onDispatch: (cmd: GameCommand) => void;
  },
): void {
  const lower = e.key.toLowerCase();
  if (lower === 'm' && opts.currentBidder.cash >= opts.minBid) {
    opts.onDispatch({ type: 'PLACE_BID', playerId: opts.currentBidder.id, amount: opts.minBid });
    return;
  }
  if (lower === 'x') {
    opts.onDispatch({ type: 'PASS_AUCTION', playerId: opts.currentBidder.id });
    return;
  }
  const incIdx = ['1', '2', '3', '4'].indexOf(e.key);
  if (incIdx === -1) return;
  const inc = BID_INCREMENTS[incIdx]!;
  const bidVal =
    opts.auction.highestBidderId === null ? Math.max(10, inc) : opts.auction.highestBid + inc;
  if (opts.currentBidder.cash >= bidVal) {
    opts.setCustomIncrement(inc);
    opts.onDispatch({ type: 'PLACE_BID', playerId: opts.currentBidder.id, amount: bidVal });
  }
}

function AuctionBidControls({
  auction,
  currentBidder,
  minBid,
  currencySymbol,
  language,
  showAutoBidToggle,
  onToggleAutoBid,
  onDispatch,
}: {
  auction: AuctionState;
  currentBidder: PlayerState;
  minBid: number;
  currencySymbol: string;
  language: Language;
  showAutoBidToggle?: boolean;
  onToggleAutoBid?: () => void;
  onDispatch: (cmd: GameCommand) => void;
}) {
  const t = useT(language);
  const [customIncrement, setCustomIncrement] = useState(10);
  const [customBidInput, setCustomBidInput] = useState(String(minBid));

  useEffect(() => {
    setCustomBidInput(String(minBid));
  }, [minBid]);

  useNonEditableKeyDown(true, (e) =>
    handleAuctionKey(e, { auction, currentBidder, minBid, setCustomIncrement, onDispatch }),
  );

  const parsedCustomBid = Math.floor(Number(customBidInput));
  const isCustomBidValid =
    Number.isFinite(parsedCustomBid) &&
    parsedCustomBid >= minBid &&
    parsedCustomBid <= currentBidder.cash;

  return (
    <div className="game-panel-inset space-y-3 rounded-2xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
          <span
            className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-200/50 text-white"
            style={{ backgroundColor: currentBidder.color }}
          >
            <TokenIcon token={currentBidder.token} className="h-3 w-3" />
          </span>
          <span>
            {t.bidderTurn}: <span className="text-amber-300">{currentBidder.name}</span>
          </span>
        </div>
        <span className="text-[11px] font-medium text-amber-200/70 tabular-nums">
          {t.minBidLabel}: {currencySymbol}
          {minBid} · {t.lastStepLabel}: +{currencySymbol}
          {customIncrement}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <GameButton
          variant="emerald"
          size="sm"
          data-testid="auction-min-bid-btn"
          disabled={currentBidder.cash < minBid}
          onClick={() =>
            onDispatch({ type: 'PLACE_BID', playerId: currentBidder.id, amount: minBid })
          }
          className="tabular-nums"
        >
          <span>
            {t.auctionMinBid} ({currencySymbol}
            {minBid})
          </span>
          <KeycapHint label="M" />
        </GameButton>

        {BID_INCREMENTS.map((inc, idx) => {
          const bidVal =
            auction.highestBidderId === null ? Math.max(10, inc) : auction.highestBid + inc;
          return (
            <button
              key={inc}
              type="button"
              disabled={currentBidder.cash < bidVal}
              onClick={() => {
                setCustomIncrement(inc);
                onDispatch({ type: 'PLACE_BID', playerId: currentBidder.id, amount: bidVal });
              }}
              className={`game-chip inline-flex items-center gap-1 px-3 py-1.5 text-xs ${CHIP_STYLES[inc]}`}
            >
              <span>
                +{currencySymbol}
                {inc}
              </span>
              <KeycapHint label={String(idx + 1)} />
            </button>
          );
        })}

        <GameButton
          variant="rose"
          size="sm"
          data-testid="auction-pass-btn"
          onClick={() => onDispatch({ type: 'PASS_AUCTION', playerId: currentBidder.id })}
          className="ml-auto"
        >
          <span>{t.pass}</span>
          <KeycapHint label="X" />
        </GameButton>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-amber-400/15 pt-2.5">
        <label className="text-xs font-medium text-amber-200/80">{t.auctionCustomBid}:</label>
        <input
          type="number"
          data-testid="auction-custom-bid-input"
          min={minBid}
          max={currentBidder.cash}
          value={customBidInput}
          onChange={(e) => setCustomBidInput(e.target.value)}
          className="game-panel-inset w-28 rounded-lg px-2.5 py-1.5 text-xs font-bold text-amber-50 tabular-nums focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
        />
        <GameButton
          variant="gold"
          size="sm"
          data-testid="auction-custom-bid-btn"
          disabled={!isCustomBidValid}
          onClick={() => {
            if (!isCustomBidValid) return;
            onDispatch({
              type: 'PLACE_BID',
              playerId: currentBidder.id,
              amount: parsedCustomBid,
            });
          }}
        >
          <GameIcon name="gavel" className="h-3.5 w-3.5" />
          <span>{t.auctionPlaceCustomBid}</span>
        </GameButton>
        {showAutoBidToggle && onToggleAutoBid && (
          <GameButton
            variant="sky"
            size="sm"
            data-testid="auction-autobid-toggle-btn"
            onClick={onToggleAutoBid}
            title={t.auctionAutoBidLabel}
          >
            <GameIcon name="bolt" className="h-3.5 w-3.5" />
            <span>{t.auctionAutoBidActive}</span>
          </GameButton>
        )}
        <span className="ml-auto text-[11px] font-medium text-amber-200/65 tabular-nums">
          {currencySymbol}
          {minBid} – {currencySymbol}
          {currentBidder.cash}
        </span>
      </div>
    </div>
  );
}

function AuctionDeedPreviewBody({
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
    return (
      <div className="space-y-0.5 text-[11px] text-[#3a2c22] tabular-nums">
        <div className="flex justify-between font-semibold">
          <span>{t.rentBase}</span>
          <span>
            {currencySymbol}
            {tile.rents[0]}
          </span>
        </div>
        <div className="flex justify-between text-[#5c4838]">
          <span>{t.rentMonopoly}</span>
          <span>
            {currencySymbol}
            {tile.rents[0] * 2}
          </span>
        </div>
        <div className="flex justify-between font-bold text-rose-800">
          <span>{t.hotel}</span>
          <span>
            {currencySymbol}
            {tile.rents[5]}
          </span>
        </div>
      </div>
    );
  }
  if (tile.kind === 'station') {
    return (
      <div className="text-center text-[11px] font-semibold text-[#3a2c22] tabular-nums">
        {t.stationRentLabel}: {tile.rents.map((r) => `${currencySymbol}${r}`).join(' / ')}
      </div>
    );
  }
  if (tile.kind === 'utility') {
    return <div className="text-center text-[11px] text-[#3a2c22]">{t.utilityRentRule}</div>;
  }
  return null;
}

function ProxyAutoBidBar({
  minBid,
  maxCash,
  currencySymbol,
  autoBidMax,
  language,
  onSetAutoBid,
  onClearAutoBid,
}: {
  minBid: number;
  maxCash: number;
  currencySymbol: string;
  autoBidMax: number | null;
  language: Language;
  onSetAutoBid: (maxVal: number) => void;
  onClearAutoBid: () => void;
}) {
  const t = useT(language);
  const [draftMax, setDraftMax] = useState(String(Math.min(maxCash, minBid + 50)));
  const parsed = Math.floor(Number(draftMax));
  const valid = Number.isFinite(parsed) && parsed >= minBid && parsed <= maxCash;

  if (autoBidMax !== null) {
    return (
      <div className="game-panel-inset flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/45 bg-amber-500/12 px-3 py-2 text-xs">
        <span className="flex items-center gap-1.5 font-bold text-amber-200 tabular-nums">
          <GameIcon name="bolt" className="h-3.5 w-3.5 text-amber-300" />
          <span>
            {t.auctionAutoBidActive}: {currencySymbol}
            {autoBidMax.toLocaleString()}
          </span>
        </span>
        <GameButton
          variant="rose"
          size="sm"
          data-testid="auction-autobid-clear-btn"
          onClick={onClearAutoBid}
        >
          {t.auctionAutoBidClear}
        </GameButton>
      </div>
    );
  }

  return (
    <div className="game-panel-inset flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-xs">
      <span className="font-semibold text-amber-200/80">{t.auctionAutoBidLabel}:</span>
      <input
        type="number"
        data-testid="auction-autobid-input"
        min={minBid}
        max={maxCash}
        value={draftMax}
        onChange={(e) => setDraftMax(e.target.value)}
        className="game-panel-inset w-24 rounded-lg px-2 py-1 text-xs font-bold text-amber-50 tabular-nums focus:border-amber-400/70 focus:outline-none"
      />
      <GameButton
        variant="sky"
        size="sm"
        data-testid="auction-autobid-set-btn"
        disabled={!valid}
        onClick={() => {
          if (valid) onSetAutoBid(parsed);
        }}
      >
        <GameIcon name="bolt" className="h-3.5 w-3.5" />
        <span>{t.auctionAutoBidActive}</span>
      </GameButton>
    </div>
  );
}

function resolveProxyOwner(
  activePlayers: PlayerState[],
  currentBidder: PlayerState | undefined,
  localPlayerId: string | null | undefined,
  isMyTurn: boolean,
): PlayerState | undefined {
  if (localPlayerId) {
    return activePlayers.find((p) => p.id === localPlayerId && !p.isBot);
  }
  const humans = activePlayers.filter((p) => !p.isBot);
  if (humans.length === 1) return humans[0];
  return isMyTurn ? currentBidder : undefined;
}

function useProxyAutoBidEffect(opts: {
  isMyTurn: boolean;
  currentBidder: PlayerState | undefined;
  autoBidMax: number | null;
  minBid: number;
  onClear: () => void;
  onDispatch: (cmd: GameCommand) => void;
}): void {
  const { isMyTurn, currentBidder, autoBidMax, minBid, onClear, onDispatch } = opts;
  useEffect(() => {
    if (!isMyTurn || !currentBidder || autoBidMax === null) return;
    const timer = window.setTimeout(() => {
      if (minBid <= autoBidMax && currentBidder.cash >= minBid) {
        onDispatch({ type: 'PLACE_BID', playerId: currentBidder.id, amount: minBid });
      } else {
        onClear();
        onDispatch({ type: 'PASS_AUCTION', playerId: currentBidder.id });
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isMyTurn, currentBidder, autoBidMax, minBid, onClear, onDispatch]);
}

function AuctionWaitingBar({
  bidderName,
  canFastResolveBots,
  showAutoBidToggle,
  language,
  onFastResolveBots,
  onToggleAutoBid,
}: {
  bidderName: string | undefined;
  canFastResolveBots?: boolean;
  showAutoBidToggle?: boolean;
  language: Language;
  onFastResolveBots?: () => void;
  onToggleAutoBid?: () => void;
}) {
  const t = useT(language);
  return (
    <div className="game-panel-inset flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-xs font-semibold text-amber-200/90">
      <span className="flex items-center gap-2">
        <GameIcon name="sparkle" className="h-4 w-4 text-amber-300" />
        <span>
          {t.botThinking} ({bidderName})
        </span>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {showAutoBidToggle && onToggleAutoBid && (
          <GameButton
            variant="sky"
            size="sm"
            data-testid="auction-autobid-toggle-btn"
            onClick={onToggleAutoBid}
          >
            <GameIcon name="bolt" className="h-3.5 w-3.5" />
            <span>{t.auctionAutoBidActive}</span>
          </GameButton>
        )}
        {canFastResolveBots && onFastResolveBots && (
          <GameButton
            variant="gold"
            size="sm"
            data-testid="auction-fast-resolve-btn"
            onClick={onFastResolveBots}
          >
            <GameIcon name="speed" className="h-3.5 w-3.5" />
            <span>{t.auctionFastResolveBots}</span>
          </GameButton>
        )}
      </div>
    </div>
  );
}

function resolveIsMyTurn(
  currentBidder: PlayerState | undefined,
  localPlayerId: string | null | undefined,
): boolean {
  if (!currentBidder || currentBidder.isBot) return false;
  return localPlayerId ? currentBidder.id === localPlayerId : true;
}

function getAuctionPriceBadge(tile: TileConfig, currencySymbol: string) {
  if (!('price' in tile)) return undefined;
  return (
    <span className="inline-flex rounded-full border border-amber-200/50 bg-[#231b15]/80 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 tabular-nums">
      {currencySymbol}
      {tile.price}
    </span>
  );
}

/** Interactive gavel-podium auction body with TitleDeed preview, bidder paddles, and chip controls. */
export function AuctionContent({
  gameState,
  auction,
  board,
  language,
  localPlayerId,
  canFastResolveBots,
  onFastResolveBots,
  onDispatch,
}: {
  gameState: GameState;
  auction: AuctionState;
  board: BoardConfig;
  language: Language;
  localPlayerId?: string | null;
  canFastResolveBots?: boolean;
  onFastResolveBots?: () => void;
  onDispatch: (cmd: GameCommand) => void;
}) {
  const t = useT(language);
  const [autoBidMax, setAutoBidMax] = useState<number | null>(null);
  const [showAutoBid, setShowAutoBid] = useState(false);
  const tile = board.tiles[auction.tileIndex]!;
  const currentBidder = gameState.players.find((p) => p.id === auction.currentTurnBidderId);
  const highestBidder = gameState.players.find((p) => p.id === auction.highestBidderId) ?? null;
  const activePlayers = gameState.players.filter((p) => !p.bankrupt);
  const minBid = auction.highestBidderId === null ? 10 : auction.highestBid + 1;
  const groupContext = getAuctionGroupContext(tile, board, gameState, activePlayers);
  const isMyTurn = resolveIsMyTurn(currentBidder, localPlayerId);

  const proxyOwner = resolveProxyOwner(activePlayers, currentBidder, localPlayerId, isMyTurn);
  const canProxyAutoBid = Boolean(proxyOwner && !auction.passedIds.includes(proxyOwner.id));
  const showAutoBidToggle = canProxyAutoBid && !showAutoBid && autoBidMax === null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset proxy auto-bid on new auction tile
  useEffect(() => {
    setAutoBidMax(null);
    setShowAutoBid(false);
  }, [auction.tileIndex]);

  useProxyAutoBidEffect({
    isMyTurn,
    currentBidder,
    autoBidMax,
    minBid,
    onClear: () => setAutoBidMax(null),
    onDispatch,
  });

  const priceBadge = getAuctionPriceBadge(tile, board.currencySymbol);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[210px_1fr]">
        <TitleDeedCard
          tile={tile}
          eyebrow={t.deedBannerTitle}
          title={tile.name[language]}
          priceBadge={priceBadge}
          compact
        >
          <AuctionDeedPreviewBody
            tile={tile}
            currencySymbol={board.currencySymbol}
            language={language}
          />
        </TitleDeedCard>
        <AuctionHighestBidPlaque
          auction={auction}
          highestBidder={highestBidder}
          tilePrice={'price' in tile ? tile.price : undefined}
          currencySymbol={board.currencySymbol}
          language={language}
        />
      </div>

      <BidderPaddlesRow
        activePlayers={activePlayers}
        auction={auction}
        currencySymbol={board.currencySymbol}
        language={language}
      />

      {groupContext && <AuctionGroupBanner groupContext={groupContext} language={language} />}

      {isMyTurn && currentBidder ? (
        <AuctionBidControls
          auction={auction}
          currentBidder={currentBidder}
          minBid={minBid}
          currencySymbol={board.currencySymbol}
          language={language}
          showAutoBidToggle={showAutoBidToggle}
          onToggleAutoBid={() => setShowAutoBid(true)}
          onDispatch={onDispatch}
        />
      ) : (
        <AuctionWaitingBar
          bidderName={currentBidder?.name}
          canFastResolveBots={canFastResolveBots}
          showAutoBidToggle={showAutoBidToggle}
          language={language}
          onFastResolveBots={onFastResolveBots}
          onToggleAutoBid={() => setShowAutoBid(true)}
        />
      )}

      {canProxyAutoBid && proxyOwner && (showAutoBid || autoBidMax !== null) && (
        <ProxyAutoBidBar
          minBid={minBid}
          maxCash={proxyOwner.cash}
          currencySymbol={board.currencySymbol}
          autoBidMax={autoBidMax}
          language={language}
          onSetAutoBid={setAutoBidMax}
          onClearAutoBid={() => {
            setAutoBidMax(null);
            setShowAutoBid(false);
          }}
        />
      )}
    </div>
  );
}
