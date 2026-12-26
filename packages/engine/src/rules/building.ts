import type { DomainEvent } from '../events';
import type {
  BoardConfig,
  GameState,
  PropertyOwnership,
  StreetTileConfig,
  TurnPhase,
} from '../types';
import {
  getGroupTiles,
  getOwnership,
  getPlayer,
  getTile,
  groupHasAnyHouses,
  groupHasAnyMortgaged,
  hasMonopoly,
  isBuyableTile,
  setOwnership,
  updatePlayer,
} from './helpers';

/** Result of checking whether a property action (build, sell, mortgage, unmortgage) is legal. */
export interface ValidationResult {
  ok: boolean;
  reason?: string;
}

const STANDARD_PHASES: readonly TurnPhase[] = ['PRE_ROLL', 'POST_ROLL'];
const LIQUIDATION_PHASES: readonly TurnPhase[] = [
  'PRE_ROLL',
  'AWAITING_BUY_DECISION',
  'POST_ROLL',
  'DEBT_RESOLUTION',
];

function validatePropertyPhase(
  state: GameState,
  allowedPhases: readonly TurnPhase[],
): ValidationResult {
  if (state.pendingTrade !== null) {
    return { ok: false, reason: 'Resolve pending trade first' };
  }
  if (!allowedPhases.includes(state.phase)) {
    return { ok: false, reason: 'Wrong phase' };
  }
  return { ok: true };
}

function validateOwnedStreet(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
):
  | { ok: true; tile: StreetTileConfig; ownership: PropertyOwnership }
  | { ok: false; reason: string } {
  const tile = getTile(board, tileIndex);
  if (tile.kind !== 'street') return { ok: false, reason: 'Not a street' };
  const ownership = getOwnership(state, tileIndex);
  if (!ownership || ownership.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
  return { ok: true, tile, ownership };
}

function applyStreetHouseUpdate(
  state: GameState,
  playerId: string,
  tileIndex: number,
  cashDelta: number,
  nextHouses: number,
  bankHousesDelta: number,
  bankHotelsDelta: number,
): GameState {
  const ownership = getOwnership(state, tileIndex)!;
  return {
    ...state,
    players: updatePlayer(state.players, playerId, (p) => ({ ...p, cash: p.cash + cashDelta })),
    properties: setOwnership(state.properties, tileIndex, { ...ownership, houses: nextHouses }),
    bankHouses: state.bankHouses + bankHousesDelta,
    bankHotels: state.bankHotels + bankHotelsDelta,
  };
}

function validateBuildConstraints(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tile: StreetTileConfig,
  ownership: PropertyOwnership,
): ValidationResult {
  if (ownership.houses >= 5) return { ok: false, reason: 'Already has hotel' };
  if (!hasMonopoly(state, board, playerId, tile.group)) {
    return { ok: false, reason: 'Requires full color monopoly' };
  }
  if (groupHasAnyMortgaged(state, board, tile.group)) {
    return { ok: false, reason: 'Color group has mortgaged property' };
  }
  const groupTiles = getGroupTiles(board, tile.group);
  const minHouses = Math.min(...groupTiles.map((t) => getOwnership(state, t.index)?.houses ?? 0));
  if (ownership.houses > minHouses) {
    return { ok: false, reason: 'Must build evenly across color group' };
  }
  if (ownership.houses === 4 && state.bankHotels <= 0) {
    return { ok: false, reason: 'No hotels left in bank' };
  }
  if (ownership.houses < 4 && state.bankHouses <= 0) {
    return { ok: false, reason: 'No houses left in bank' };
  }
  return { ok: true };
}

function validateStandardPlayer(
  state: GameState,
  playerId: string,
): { ok: true; player: NonNullable<ReturnType<typeof getPlayer>> } | { ok: false; reason: string } {
  const phaseCheck = validatePropertyPhase(state, STANDARD_PHASES);
  if (!phaseCheck.ok) return { ok: false, reason: phaseCheck.reason! };
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { ok: false, reason: 'Invalid player' };
  return { ok: true, player };
}

function requireStreetOwnership(
  state: GameState,
  board: BoardConfig,
  tileIndex: number,
): { tile: StreetTileConfig; ownership: PropertyOwnership } {
  const tile = getTile(board, tileIndex);
  if (tile.kind !== 'street') throw new Error('Expected street');
  return { tile, ownership: getOwnership(state, tileIndex)! };
}

/** Check whether playerId may legally build a house or hotel on tileIndex. */
export function canBuildHouse(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): ValidationResult {
  const actor = validateStandardPlayer(state, playerId);
  if (!actor.ok) return actor;

  const owned = validateOwnedStreet(state, board, playerId, tileIndex);
  if (!owned.ok) return owned;

  const rulesCheck = validateBuildConstraints(state, board, playerId, owned.tile, owned.ownership);
  if (!rulesCheck.ok) return rulesCheck;

  if (actor.player.cash < owned.tile.houseCost) {
    return { ok: false, reason: 'Insufficient cash' };
  }
  return { ok: true };
}

/** Deduct houseCost and add one house (or upgrade 4 houses to a hotel) on a street; caller must validate via canBuildHouse first. */
export function applyBuildHouse(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): { state: GameState; events: DomainEvent[] } {
  const { tile, ownership } = requireStreetOwnership(state, board, tileIndex);
  const nextHouses = ownership.houses + 1;
  const isHotel = nextHouses === 5;

  const nextState = applyStreetHouseUpdate(
    state,
    playerId,
    tileIndex,
    -tile.houseCost,
    nextHouses,
    isHotel ? 4 : -1,
    isHotel ? -1 : 0,
  );

  return {
    state: nextState,
    events: [
      { type: 'HOUSE_BUILT', playerId, tileIndex, houses: nextHouses, cost: tile.houseCost },
    ],
  };
}

/** Check whether playerId may legally sell a house or downgrade a hotel on tileIndex. */
export function canSellHouse(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): ValidationResult {
  const phaseCheck = validatePropertyPhase(state, LIQUIDATION_PHASES);
  if (!phaseCheck.ok) return phaseCheck;

  const owned = validateOwnedStreet(state, board, playerId, tileIndex);
  if (!owned.ok) return owned;
  if (owned.ownership.houses <= 0) return { ok: false, reason: 'No houses to sell' };

  const groupTiles = getGroupTiles(board, owned.tile.group);
  const maxHouses = Math.max(...groupTiles.map((t) => getOwnership(state, t.index)?.houses ?? 0));
  if (owned.ownership.houses < maxHouses) {
    return { ok: false, reason: 'Must sell evenly across color group' };
  }
  if (owned.ownership.houses === 5 && state.bankHouses < 4) {
    return { ok: false, reason: 'Bank lacks 4 houses to break hotel' };
  }
  return { ok: true };
}

/** Sell one house (or downgrade a hotel to 4 houses) for 50% of houseCost; caller must validate via canSellHouse first. */
export function applySellHouse(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): { state: GameState; events: DomainEvent[] } {
  const { tile, ownership } = requireStreetOwnership(state, board, tileIndex);
  const wasHotel = ownership.houses === 5;
  const nextHouses = ownership.houses - 1;
  const refund = Math.floor(tile.houseCost / 2);

  const nextState = applyStreetHouseUpdate(
    state,
    playerId,
    tileIndex,
    refund,
    nextHouses,
    wasHotel ? -4 : 1,
    wasHotel ? 1 : 0,
  );

  return {
    state: nextState,
    events: [{ type: 'HOUSE_SOLD', playerId, tileIndex, houses: nextHouses, refund }],
  };
}

/** Return the mortgage payout (50% of base tile price) for a buyable tile. */
export function getMortgageValue(board: BoardConfig, tileIndex: number): number {
  const tile = getTile(board, tileIndex);
  if (!isBuyableTile(tile)) return 0;
  return Math.floor(tile.price / 2);
}

/** Return the unmortgage cost (110% of mortgage value, rounded up) for a buyable tile. */
export function getUnmortgageCost(board: BoardConfig, tileIndex: number): number {
  const val = getMortgageValue(board, tileIndex);
  return Math.ceil(val * 1.1);
}

/** Check whether playerId may legally mortgage tileIndex. */
export function canMortgage(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): ValidationResult {
  const phaseCheck = validatePropertyPhase(state, LIQUIDATION_PHASES);
  if (!phaseCheck.ok) return phaseCheck;

  const tile = getTile(board, tileIndex);
  if (!isBuyableTile(tile)) return { ok: false, reason: 'Not buyable' };

  const ownership = getOwnership(state, tileIndex);
  if (!ownership || ownership.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
  if (ownership.mortgaged) return { ok: false, reason: 'Already mortgaged' };
  if (tile.kind === 'street' && groupHasAnyHouses(state, board, tile.group)) {
    return { ok: false, reason: 'Sell all houses in color group first' };
  }
  return { ok: true };
}

/** Mark an owned property as mortgaged and credit 50% of its base price; caller must validate via canMortgage first. */
export function applyMortgage(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): { state: GameState; events: DomainEvent[] } {
  const ownership = getOwnership(state, tileIndex)!;
  const amount = getMortgageValue(board, tileIndex);

  const nextState: GameState = {
    ...state,
    players: updatePlayer(state.players, playerId, (p) => ({ ...p, cash: p.cash + amount })),
    properties: setOwnership(state.properties, tileIndex, { ...ownership, mortgaged: true }),
  };

  return {
    state: nextState,
    events: [{ type: 'PROPERTY_MORTGAGED', playerId, tileIndex, amount }],
  };
}

/** Check whether playerId may legally unmortgage tileIndex. */
export function canUnmortgage(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): ValidationResult {
  const actor = validateStandardPlayer(state, playerId);
  if (!actor.ok) return actor;

  const ownership = getOwnership(state, tileIndex);
  if (!ownership || ownership.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
  if (!ownership.mortgaged) return { ok: false, reason: 'Not mortgaged' };

  const cost = getUnmortgageCost(board, tileIndex);
  if (actor.player.cash < cost) return { ok: false, reason: 'Insufficient cash' };

  return { ok: true };
}

/** Clear mortgage status on an owned property for 110% of its mortgage value; caller must validate via canUnmortgage first. */
export function applyUnmortgage(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): { state: GameState; events: DomainEvent[] } {
  const ownership = getOwnership(state, tileIndex)!;
  const cost = getUnmortgageCost(board, tileIndex);

  const nextState: GameState = {
    ...state,
    players: updatePlayer(state.players, playerId, (p) => ({ ...p, cash: p.cash - cost })),
    properties: setOwnership(state.properties, tileIndex, { ...ownership, mortgaged: false }),
  };

  return {
    state: nextState,
    events: [{ type: 'PROPERTY_UNMORTGAGED', playerId, tileIndex, cost }],
  };
}
