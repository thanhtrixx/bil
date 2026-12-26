import type { DomainEvent } from '../events';
import { getBoardConfig } from '../maps';
import type { AuctionState, GameState } from '../types';
import {
  clearBlockedTilesForIndices,
  getActivePlayer,
  getNewlyCompletedMonopolies,
  getPlayer,
  getPostActionPhase,
  recordPropertyBought,
  setOwnership,
  updatePlayer,
} from './helpers';

function requireActiveAuctionTurn(
  state: GameState,
  playerId: string,
  notYourTurnError: string,
): { ok: true; auction: AuctionState } | { ok: false; error: string } {
  if (state.phase !== 'AUCTION' || !state.auction) {
    return { ok: false, error: 'No active auction' };
  }
  if (state.auction.currentTurnBidderId !== playerId) {
    return { ok: false, error: notYourTurnError };
  }
  return { ok: true, auction: state.auction };
}

/** Enter AUCTION phase for tileIndex with non-bankrupt players ordered from the active player. */
export function startAuction(
  state: GameState,
  tileIndex: number,
): { state: GameState; events: DomainEvent[] } {
  const activePlayer = getActivePlayer(state);
  const eligible = state.players.filter((p) => !p.bankrupt);
  const startIdx = eligible.findIndex((p) => p.id === activePlayer.id);
  const ordered: string[] = [];
  for (let i = 0; i < eligible.length; i++) {
    ordered.push(eligible[(startIdx + i) % eligible.length]!.id);
  }

  const auction: AuctionState = {
    tileIndex,
    highestBid: 0,
    highestBidderId: null,
    activeBidderIds: ordered,
    currentTurnBidderId: ordered[0]!,
    passedIds: [],
  };

  return {
    state: {
      ...state,
      phase: 'AUCTION',
      auction,
    },
    events: [{ type: 'AUCTION_STARTED', tileIndex }],
  };
}

function nextActiveBidder(auction: AuctionState, afterId: string): string {
  const list = auction.activeBidderIds;
  const idx = list.indexOf(afterId);
  if (idx === -1 || list.length === 0) return '';
  return list[(idx + 1) % list.length]!;
}

/** Record a higher bid from the current turn bidder and advance turn or finalize win if only one bidder remains. */
export function applyPlaceBid(
  state: GameState,
  playerId: string,
  amount: number,
): { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string } {
  const check = requireActiveAuctionTurn(state, playerId, 'Not your turn to bid');
  if (!check.ok) return check;
  const { auction } = check;
  const minBid = auction.highestBidderId === null ? 10 : auction.highestBid + 1;
  if (amount < minBid) {
    return { ok: false, error: `Bid must be at least ${minBid}` };
  }
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt || player.cash < amount) {
    return { ok: false, error: 'Insufficient cash for bid' };
  }

  const events: DomainEvent[] = [
    { type: 'AUCTION_BID', playerId, tileIndex: auction.tileIndex, amount },
  ];

  // If only 1 bidder remains active, they win immediately!
  if (auction.activeBidderIds.length === 1) {
    return finalizeAuctionWin(state, auction.tileIndex, playerId, amount, events);
  }

  const nextBidder = nextActiveBidder(auction, playerId);
  return {
    ok: true,
    state: {
      ...state,
      auction: {
        ...auction,
        highestBid: amount,
        highestBidderId: playerId,
        currentTurnBidderId: nextBidder,
      },
    },
    events,
  };
}

/** Withdraw the current turn bidder from the auction, ending in no-sale or awarding the property to the sole remaining high bidder. */
export function applyPassAuction(
  state: GameState,
  playerId: string,
): { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string } {
  const check = requireActiveAuctionTurn(state, playerId, 'Not your turn in auction');
  if (!check.ok) return check;
  const { auction } = check;

  const nextTurn = nextActiveBidder(auction, playerId);
  const remaining = auction.activeBidderIds.filter((id) => id !== playerId);
  const passedIds = [...auction.passedIds, playerId];
  const events: DomainEvent[] = [
    { type: 'AUCTION_PASSED', playerId, tileIndex: auction.tileIndex },
  ];

  if (remaining.length === 0) {
    events.push({ type: 'AUCTION_NO_SALE', tileIndex: auction.tileIndex });
    return {
      ok: true,
      state: {
        ...state,
        auction: null,
        phase: getPostActionPhase(state),
      },
      events,
    };
  }

  if (remaining.length === 1 && auction.highestBidderId === remaining[0]) {
    return finalizeAuctionWin(
      state,
      auction.tileIndex,
      auction.highestBidderId,
      auction.highestBid,
      events,
    );
  }

  return {
    ok: true,
    state: {
      ...state,
      auction: {
        ...auction,
        activeBidderIds: remaining,
        passedIds,
        currentTurnBidderId: remaining.includes(nextTurn) ? nextTurn : remaining[0]!,
      },
    },
    events,
  };
}

function finalizeAuctionWin(
  state: GameState,
  tileIndex: number,
  winnerId: string,
  amount: number,
  events: DomainEvent[],
): { ok: true; state: GameState; events: DomainEvent[] } {
  events.push({ type: 'AUCTION_WON', playerId: winnerId, tileIndex, amount });
  const nextState: GameState = {
    ...state,
    players: updatePlayer(state.players, winnerId, (p) => ({ ...p, cash: p.cash - amount })),
    properties: setOwnership(state.properties, tileIndex, {
      ownerId: winnerId,
      houses: 0,
      mortgaged: false,
    }),
    tradeBlockedTiles: clearBlockedTilesForIndices(state.tradeBlockedTiles, [tileIndex]),
    auction: null,
    phase: getPostActionPhase(state),
    stats: recordPropertyBought(state.stats, winnerId),
  };
  const board = getBoardConfig(state.mapId);
  events.push(...getNewlyCompletedMonopolies(state, nextState, board, winnerId, [tileIndex]));
  return {
    ok: true,
    state: nextState,
    events,
  };
}
