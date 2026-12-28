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
import { formatMoney } from '@bil/shared';
import { useEffect, useState } from 'react';
import { type UI_COPY, useT } from '../../i18n/translations';
import { GameIcon, PlayerMedallion, TitleDeedCard, TokenIcon } from '../../primitives';
import {
  AuctionBidControls,
  AuctionWaitingBar,
  ProxyAutoBidBar,
  resolveProxyOwner,
  useProxyAutoBidEffect,
} from './AuctionControls';
import { DeedRentPreview } from './DeedRentPreview';

interface AuctionGroupContext {
  group: ColorGroup;
  total: number;
  ownerCounts: Array<{ player: PlayerState; owned: number }>;
}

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
        {highestBidder ? formatMoney(auction.highestBid, currencySymbol) : t.noBidsYet}
      </div>

      {highestBidder ? (
        <div className="game-panel-inset inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-bold text-amber-50">
          <PlayerMedallion player={highestBidder} size="xs" className="border-amber-200/60" />
          <span>{highestBidder.name}</span>
        </div>
      ) : (
        <div className="text-xs font-medium text-amber-200/60">
          {t.auctionMinBid}: {formatMoney(10, currencySymbol)}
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
            <PlayerMedallion player={p} size="md" className="border-amber-200/50" />
            <div className="min-w-0 flex-1">
              <div
                className={`flex items-center gap-1 truncate font-bold ${passed ? 'text-amber-200/50 line-through' : 'text-amber-50'}`}
              >
                <span className="truncate">{p.name}</span>
                {isLeading && <GameIcon name="crown" className="h-3 w-3 text-amber-300" />}
              </div>
              <div className="text-[11px] font-semibold text-amber-200/75 tabular-nums">
                {formatMoney(p.cash, currencySymbol)}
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
      {formatMoney(tile.price, currencySymbol)}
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
          <DeedRentPreview
            tile={tile}
            currencySymbol={board.currencySymbol}
            language={language}
            variant="auction"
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
