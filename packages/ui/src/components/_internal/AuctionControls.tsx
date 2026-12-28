import type { AuctionState, GameCommand, Language, PlayerState } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useEffect, useState } from 'react';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, KeycapHint, PlayerMedallion } from '../../primitives';
import { useNonEditableKeyDown } from './useHudKeyboardShortcuts';

const CHIP_STYLES = {
  10: 'border-emerald-200/70 border-b-emerald-900 bg-gradient-to-b from-emerald-500 to-emerald-700 text-emerald-50',
  25: 'border-sky-200/70 border-b-sky-900 bg-gradient-to-b from-sky-500 to-sky-700 text-sky-50',
  50: 'border-amber-200/70 border-b-amber-900 bg-gradient-to-b from-amber-500 to-amber-700 text-[#211506]',
  100: 'border-rose-200/70 border-b-rose-900 bg-gradient-to-b from-rose-500 to-rose-700 text-rose-50',
} as const;

const BID_INCREMENTS = [10, 25, 50, 100] as const;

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

/** Interactive chip bid buttons, custom bid input, pass button, and keyboard shortcuts for active bidders. */
export function AuctionBidControls({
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
          <PlayerMedallion player={currentBidder} size="xs" className="border-amber-200/50" />
          <span>
            {t.bidderTurn}: <span className="text-amber-300">{currentBidder.name}</span>
          </span>
        </div>
        <span className="text-[11px] font-medium text-amber-200/70 tabular-nums">
          {t.minBidLabel}: {formatMoney(minBid, currencySymbol)} · {t.lastStepLabel}:{' '}
          {formatMoney(customIncrement, currencySymbol, { signed: true })}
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
            {t.auctionMinBid} ({formatMoney(minBid, currencySymbol)})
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
              <span>{formatMoney(inc, currencySymbol, { signed: true })}</span>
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
          {formatMoney(minBid, currencySymbol)} – {formatMoney(currentBidder.cash, currencySymbol)}
        </span>
      </div>
    </div>
  );
}

/** Proxy auto-bid cap configuration and active status bar for human bidders. */
export function ProxyAutoBidBar({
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
            {t.auctionAutoBidActive}: {formatMoney(autoBidMax, currencySymbol)}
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

/** Resolve which active human player can configure proxy auto-bid during an auction. */
export function resolveProxyOwner(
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

/** Automatically place the minimum bid or pass when proxy auto-bid is active on the player's turn. */
export function useProxyAutoBidEffect(opts: {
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

/** Waiting status bar shown while another bidder decides, with optional auto-bid and fast-resolve controls. */
export function AuctionWaitingBar({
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
