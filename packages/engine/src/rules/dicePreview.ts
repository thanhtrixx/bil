import type { BoardConfig, GameState } from '../types';
import { getOwnership, getPlayer, getTile, isBuyableTile } from './helpers';
import { calculateRent } from './rent';

/** Strategic hint for a tile within 2-12 dice steps ahead of a player. */
export interface DiceRangeTileHint {
  tileIndex: number;
  steps: number;
  kind: 'danger' | 'opportunity';
  expectedRent: number;
  probabilityWeight: number;
}

/** Highest upcoming rent exposure within 2-12 steps of a player's current position. */
export interface UpcomingRentRisk {
  maxRent: number;
  worstTileIndex: number | null;
  worstSteps: number;
}

const DICE_SUM_WEIGHTS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  7: 6,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

function classifyForwardTile(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
  steps: number,
): DiceRangeTileHint | null {
  const tile = getTile(board, tileIndex);
  const weight = DICE_SUM_WEIGHTS[steps] ?? 1;

  if (tile.kind === 'goToJail') {
    return { tileIndex, steps, kind: 'danger', expectedRent: 0, probabilityWeight: weight };
  }
  if (tile.kind === 'tax') {
    return {
      tileIndex,
      steps,
      kind: 'danger',
      expectedRent: tile.amount,
      probabilityWeight: weight,
    };
  }
  if (!isBuyableTile(tile)) return null;

  const own = getOwnership(state, tileIndex);
  if (!own) {
    return { tileIndex, steps, kind: 'opportunity', expectedRent: 0, probabilityWeight: weight };
  }
  if (own.ownerId !== playerId && !own.mortgaged) {
    const rent = calculateRent(state, board, tileIndex, steps);
    if (rent > 0) {
      return { tileIndex, steps, kind: 'danger', expectedRent: rent, probabilityWeight: weight };
    }
  }
  return null;
}

/** Return danger and opportunity tiles within 2-12 steps ahead of playerId. */
export function getDiceRangePreview(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): DiceRangeTileHint[] {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt || player.inJail) return [];

  const hints: DiceRangeTileHint[] = [];
  for (let steps = 2; steps <= 12; steps++) {
    const tileIndex = (player.position + steps) % 40;
    const hint = classifyForwardTile(state, board, playerId, tileIndex, steps);
    if (hint) hints.push(hint);
  }
  return hints;
}

/** Compute the highest upcoming rent/tax exposure within 2-12 steps ahead of playerId. */
export function getUpcomingRentRisk(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): UpcomingRentRisk {
  const hints = getDiceRangePreview(state, board, playerId);
  let maxRent = 0;
  let worstTileIndex: number | null = null;
  let worstSteps = 0;

  for (const hint of hints) {
    if (hint.kind === 'danger' && hint.expectedRent > maxRent) {
      maxRent = hint.expectedRent;
      worstTileIndex = hint.tileIndex;
      worstSteps = hint.steps;
    }
  }

  return { maxRent, worstTileIndex, worstSteps };
}
