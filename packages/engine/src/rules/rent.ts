import { clamp } from '@bil/shared';
import type { BoardConfig, GameState, PropertyOwnership, StreetTileConfig } from '../types';
import { getOwnership, getTile, hasMonopoly } from './helpers';

type RentOverride = GameState['rentOverride'];

function countOwnedByKind(
  state: GameState,
  board: BoardConfig,
  ownerId: string,
  kind: 'station' | 'utility',
): number {
  return board.tiles.filter(
    (t) => t.kind === kind && getOwnership(state, t.index)?.ownerId === ownerId,
  ).length;
}

function calculateStreetRent(
  state: GameState,
  board: BoardConfig,
  tile: StreetTileConfig,
  ownership: PropertyOwnership,
): number {
  if (ownership.houses > 0) {
    return tile.rents[ownership.houses] ?? tile.rents[0];
  }
  const base = tile.rents[0];
  return hasMonopoly(state, board, ownership.ownerId, tile.group) ? base * 2 : base;
}

function calculateStationRent(
  state: GameState,
  board: BoardConfig,
  rents: readonly [number, number, number, number],
  ownerId: string,
  override: RentOverride,
): number {
  const ownedCount = countOwnedByKind(state, board, ownerId, 'station');
  const idx = clamp(ownedCount - 1, 0, 3);
  const baseRent = rents[idx] ?? 25;
  return override?.mode === 'station_double' ? baseRent * override.multiplier : baseRent;
}

function calculateUtilityRent(
  state: GameState,
  board: BoardConfig,
  ownerId: string,
  diceTotal: number,
  override: RentOverride,
): number {
  if (override?.mode === 'utility_10x') {
    return diceTotal * 10;
  }
  const ownedCount = countOwnedByKind(state, board, ownerId, 'utility');
  return diceTotal * (ownedCount >= 2 ? 10 : 4);
}

/** Calculate exact rent owed on tileIndex considering monopoly, houses, stations, utilities, and card overrides. */
export function calculateRent(
  state: GameState,
  board: BoardConfig,
  tileIndex: number,
  diceTotal: number,
): number {
  const ownership = getOwnership(state, tileIndex);
  if (!ownership || ownership.mortgaged) {
    return 0;
  }

  const tile = getTile(board, tileIndex);
  const override = state.rentOverride?.tileIndex === tileIndex ? state.rentOverride : null;

  if (tile.kind === 'street') {
    return calculateStreetRent(state, board, tile, ownership);
  }
  if (tile.kind === 'station') {
    return calculateStationRent(state, board, tile.rents, ownership.ownerId, override);
  }
  if (tile.kind === 'utility') {
    return calculateUtilityRent(state, board, ownership.ownerId, diceTotal, override);
  }

  return 0;
}
