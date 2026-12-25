import { getBoardConfig } from './maps';
import { getLegalCommandTypes } from './reducer/applyCommand';
import { getGroupTiles, getOwnership } from './rules/helpers';
import { type BoardConfig, COLOR_GROUPS, type GameState, type PropertyOwnership } from './types';

function assertPlayerInvariants(state: GameState): void {
  for (const p of state.players) {
    if (!Number.isFinite(p.cash) || p.cash < 0) {
      throw new Error(`Invalid cash for ${p.id}: ${p.cash}`);
    }
    if (p.position < 0 || p.position > 39) {
      throw new Error(`Invalid position for ${p.id}: ${p.position}`);
    }
  }
}

function assertSinglePropertyInvariant(
  state: GameState,
  playerIds: ReadonlySet<string>,
  key: string,
  own: PropertyOwnership,
): void {
  const idx = Number(key);
  if (idx < 0 || idx > 39) {
    throw new Error(`Invalid property tile index: ${key}`);
  }
  if (!playerIds.has(own.ownerId)) {
    throw new Error(`Property ${key} owned by unknown player ${own.ownerId}`);
  }
  const owner = state.players.find((p) => p.id === own.ownerId)!;
  if (owner.bankrupt) {
    throw new Error(`Property ${key} owned by bankrupt player ${own.ownerId}`);
  }
}

function assertPropertyAndSupplyInvariants(state: GameState, board: BoardConfig): void {
  const playerIds = new Set(state.players.map((p) => p.id));
  let housesOnBoard = 0;
  let hotelsOnBoard = 0;

  for (const [key, own] of Object.entries(state.properties)) {
    assertSinglePropertyInvariant(state, playerIds, key, own);
    if (own.houses === 5) {
      hotelsOnBoard += 1;
    } else {
      housesOnBoard += own.houses;
    }
  }

  if (state.bankHouses < 0 || state.bankHotels < 0) {
    throw new Error(`Negative bank supply: houses=${state.bankHouses}, hotels=${state.bankHotels}`);
  }
  if (state.bankHouses + housesOnBoard !== board.bankHouses) {
    throw new Error(
      `House conservation violated: bank=${state.bankHouses}, board=${housesOnBoard}, total=${board.bankHouses}`,
    );
  }
  if (state.bankHotels + hotelsOnBoard !== board.bankHotels) {
    throw new Error(
      `Hotel conservation violated: bank=${state.bankHotels}, board=${hotelsOnBoard}, total=${board.bankHotels}`,
    );
  }
}

function assertColorGroupInvariants(state: GameState, board: BoardConfig): void {
  for (const group of COLOR_GROUPS) {
    const tiles = getGroupTiles(board, group);
    const counts = tiles.map((t) => getOwnership(state, t.index)?.houses ?? 0);
    const anyMortgaged = tiles.some((t) => getOwnership(state, t.index)?.mortgaged === true);
    const maxH = Math.max(...counts);
    const minH = Math.min(...counts);
    if (anyMortgaged && maxH > 0) {
      throw new Error(`Mortgaged group ${group} has houses`);
    }
    if (maxH - minH > 1) {
      throw new Error(`Even building violated in ${group}: [${counts.join(',')}]`);
    }
  }
}

function getResponsiblePlayerId(state: GameState, activeId: string): string {
  if (state.pendingTrade) return state.pendingTrade.toPlayerId;
  if (state.phase === 'AUCTION' && state.auction) return state.auction.currentTurnBidderId;
  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt) return state.pendingDebt.debtorId;
  return activeId;
}

function assertActiveTurnNotSoftLocked(state: GameState): void {
  if (state.phase === 'GAME_OVER') return;

  const active = state.players[state.activePlayerIndex];
  if (!active || active.bankrupt) {
    throw new Error(`Active player is invalid or bankrupt during ${state.phase}`);
  }

  const responsibleId = getResponsiblePlayerId(state, active.id);
  const legal = getLegalCommandTypes(state, responsibleId);
  if (legal.length === 0) {
    throw new Error(`Soft-lock detected: no legal commands for ${responsibleId} in ${state.phase}`);
  }
}

/** Throw if GameState violates cash, board conservation, even-building, or no-soft-lock invariants. */
export function assertGameInvariants(state: GameState): void {
  const board = getBoardConfig(state.mapId);
  if (board.tiles.length !== 40) {
    throw new Error(`Expected 40 tiles, got ${board.tiles.length}`);
  }

  assertPlayerInvariants(state);
  assertPropertyAndSupplyInvariants(state, board);
  assertColorGroupInvariants(state, board);
  assertActiveTurnNotSoftLocked(state);
}
