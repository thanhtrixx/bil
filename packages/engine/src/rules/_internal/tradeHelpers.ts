import type { DomainEvent } from '../../events';
import type {
  BoardConfig,
  ColorGroup,
  GameState,
  TradeOffer,
  TradeRejectionRecord,
  TradeRejectReason,
} from '../../types';
import {
  getNewlyCompletedMonopolies,
  getOwnership,
  getPlayer,
  getTile,
  groupHasAnyHouses,
  isBuyableTile,
} from '../helpers';

/** Result returned by trade validation helpers. */
export type TradeValidationResult = { ok: true } | { ok: false; error: string };

/** Result returned by trade state-transition rules. */
export type TradeActionResult =
  { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string };

/** Computes the trade fairness value of a single tile, discounting mortgaged properties. */
export function getFairnessTileValue(
  state: GameState,
  board: BoardConfig,
  tileIndex: number,
): number {
  const tile = getTile(board, tileIndex);
  if (!isBuyableTile(tile)) return 0;
  return getOwnership(state, tileIndex)?.mortgaged ? Math.floor(tile.price * 0.55) : tile.price;
}

/** Extracts color groups for monopolies newly completed between two game states. */
export function getCompletedGroups(
  prevState: GameState,
  nextState: GameState,
  board: BoardConfig,
  playerId: string,
  acquiredTileIndices: readonly number[],
): ColorGroup[] {
  return getNewlyCompletedMonopolies(prevState, nextState, board, playerId, acquiredTileIndices)
    .filter(
      (e): e is Extract<DomainEvent, { type: 'MONOPOLY_COMPLETED' }> =>
        e.type === 'MONOPOLY_COMPLETED',
    )
    .map((e) => e.group);
}

/** Validates ownership and house-free group constraints for one side's traded tiles. */
export function validateTradeTiles(
  state: GameState,
  board: BoardConfig,
  tileIndices: readonly number[],
  expectedOwnerId: string,
  roleLabel: 'Proposer' | 'Recipient',
): TradeValidationResult {
  for (const tileIdx of tileIndices) {
    const own = getOwnership(state, tileIdx);
    if (!own || own.ownerId !== expectedOwnerId) {
      return { ok: false, error: `${roleLabel} does not own tile ${tileIdx}` };
    }
    const tile = getTile(board, tileIdx);
    if (tile.kind === 'street' && groupHasAnyHouses(state, board, tile.group)) {
      return { ok: false, error: 'Cannot trade property in a group with houses' };
    }
  }
  return { ok: true };
}

/** Validates that both trade participants are active and hold the offered cash and jail cards. */
export function validateTradeParticipantsAndResources(
  state: GameState,
  offer: TradeOffer,
): TradeValidationResult {
  const from = getPlayer(state, offer.fromPlayerId);
  const to = getPlayer(state, offer.toPlayerId);
  if (!from || !to || from.bankrupt || to.bankrupt) {
    return { ok: false, error: 'Invalid trade participants' };
  }
  if (offer.offerCash > from.cash || offer.requestCash > to.cash) {
    return { ok: false, error: 'Insufficient cash for trade' };
  }
  if (offer.offerJailCards > from.jailFreeCards || offer.requestJailCards > to.jailFreeCards) {
    return { ok: false, error: 'Insufficient jail cards for trade' };
  }
  return { ok: true };
}

/** Returns true when a trade offer exchanges at least one cash, tile, or jail card asset. */
export function hasTradeValue(offer: TradeOffer): boolean {
  return (
    offer.offerCash > 0 ||
    offer.requestCash > 0 ||
    offer.offerTileIndices.length > 0 ||
    offer.requestTileIndices.length > 0 ||
    offer.offerJailCards > 0 ||
    offer.requestJailCards > 0
  );
}

/** Returns true when a debtor offers properties strictly for cash during DEBT_RESOLUTION. */
export function isValidDebtRescueSale(state: GameState, offer: TradeOffer): boolean {
  if (state.phase !== 'DEBT_RESOLUTION' || !state.pendingDebt) return false;
  return (
    state.pendingDebt.debtorId === offer.fromPlayerId &&
    offer.offerCash === 0 &&
    offer.requestCash > 0 &&
    offer.offerTileIndices.length > 0 &&
    offer.requestTileIndices.length === 0
  );
}

/** Guards that a pending trade exists and matches the expected recipient or proposer player ID. */
export function requirePendingTradeFor(
  state: GameState,
  playerId: string,
  role: 'recipient' | 'proposer',
): { ok: true; trade: TradeOffer } | { ok: false; error: string } {
  const trade = state.pendingTrade;
  if (!trade) return { ok: false, error: 'No pending trade' };
  const expectedId = role === 'recipient' ? trade.toPlayerId : trade.fromPlayerId;
  if (expectedId !== playerId) {
    return {
      ok: false,
      error: role === 'recipient' ? 'Not trade recipient' : 'Not trade proposer',
    };
  }
  return { ok: true, trade };
}

function getCooldownTurns(rejections: number): number {
  if (rejections <= 1) return 4;
  if (rejections === 2) return 8;
  return 999999;
}

/** Records rejection counts and cooldown turn backoffs for each requested tile in a rejected trade. */
export function recordTileRejections(
  history: Record<string, TradeRejectionRecord> | undefined,
  trade: TradeOffer,
  turnNumber: number,
  offerValue: number,
): Record<string, TradeRejectionRecord> | undefined {
  if (trade.requestTileIndices.length === 0) return history;
  const next: Record<string, TradeRejectionRecord> = { ...history };
  for (const tileIdx of trade.requestTileIndices) {
    const key = `${trade.fromPlayerId}->${trade.toPlayerId}:${tileIdx}`;
    const prev = next[key];
    const rejections = (prev?.rejections ?? 0) + 1;
    next[key] = {
      rejections,
      lastTurn: turnNumber,
      lastOfferValue: Math.max(prev?.lastOfferValue ?? 0, offerValue),
      cooldownUntilTurn: turnNumber + getCooldownTurns(rejections),
    };
  }
  return next;
}

/** Adds tile indices to a player's not-for-sale blocked list without duplicates. */
export function appendBlockedTiles(
  blocked: Record<string, number[]> | undefined,
  playerId: string,
  tileIndices: readonly number[],
): Record<string, number[]> | undefined {
  if (tileIndices.length === 0) return blocked;
  const existing = blocked?.[playerId] ?? [];
  const merged = Array.from(new Set([...existing, ...tileIndices]));
  return { ...blocked, [playerId]: merged };
}

/** Sets or clears a proposer's mute expiry turn for the given recipient player. */
export function applyMuteProposer(
  muted: Record<string, Record<string, number>> | undefined,
  playerId: string,
  proposerId: string,
  untilTurn: number | null,
): Record<string, Record<string, number>> | undefined {
  const playerMap = { ...muted?.[playerId] };
  if (untilTurn === null) {
    delete playerMap[proposerId];
  } else {
    playerMap[proposerId] = untilTurn;
  }
  return { ...muted, [playerId]: playerMap };
}

/** Resolves the effective rejection reason from optional lock/mute flags and explicit reason. */
export function resolveRejectReason(
  reason?: TradeRejectReason,
  lockRequestedTiles?: boolean,
  muteProposerTurns?: number | 'match',
): TradeRejectReason {
  if (lockRequestedTiles) return 'not_for_sale';
  if (muteProposerTurns) return 'muted_proposer';
  return reason ?? 'manual';
}

/** Toggles whether a single tile index is listed in a player's not-for-sale blocked tiles. */
export function toggleTileBlocked(
  blocked: Record<string, number[]> | undefined,
  playerId: string,
  tileIndex: number,
): Record<string, number[]> | undefined {
  const current = blocked?.[playerId] ?? [];
  const nextList = current.includes(tileIndex)
    ? current.filter((x) => x !== tileIndex)
    : [...current, tileIndex];
  return { ...blocked, [playerId]: nextList };
}
