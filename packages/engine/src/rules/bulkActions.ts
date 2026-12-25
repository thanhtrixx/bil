import type { GameCommand } from '../commands';
import type { BoardConfig, ColorGroup, GameState } from '../types';
import {
  applyBuildHouse,
  applySellHouse,
  applyUnmortgage,
  canBuildHouse,
  canSellHouse,
  canUnmortgage,
  getUnmortgageCost,
} from './building';
import { getGroupTiles, getOwnership, getTile, hasMonopoly } from './helpers';

/** Atomic batch of legal property commands and total cash impact. */
export interface BulkActionPlan {
  commands: GameCommand[];
  totalAmount: number;
  count: number;
}

function tryStepGroupTile(
  sim: GameState,
  board: BoardConfig,
  playerId: string,
  tile: ReturnType<typeof getGroupTiles>[number],
  targetLevel: number,
  mode: 'build' | 'sell',
): { nextSim: GameState; command: GameCommand; amount: number } | null {
  const own = getOwnership(sim, tile.index);
  if (!own || own.houses !== targetLevel) return null;
  const check =
    mode === 'build'
      ? canBuildHouse(sim, board, playerId, tile.index)
      : canSellHouse(sim, board, playerId, tile.index);
  if (!check.ok) return null;

  const applied =
    mode === 'build'
      ? applyBuildHouse(sim, board, playerId, tile.index)
      : applySellHouse(sim, board, playerId, tile.index);
  return {
    nextSim: applied.state,
    command: {
      type: mode === 'build' ? 'BUILD_HOUSE' : 'SELL_HOUSE',
      playerId,
      tileIndex: tile.index,
    },
    amount: mode === 'build' ? tile.houseCost : Math.floor(tile.houseCost / 2),
  };
}

function planGroupLevelStep(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  group: ColorGroup,
  mode: 'build' | 'sell',
): BulkActionPlan {
  const tiles = getGroupTiles(board, group);
  const levels = tiles.map((t) => getOwnership(state, t.index)?.houses ?? 0);
  const targetLevel = mode === 'build' ? Math.min(...levels) : Math.max(...levels);
  if ((mode === 'build' && targetLevel >= 5) || (mode === 'sell' && targetLevel <= 0)) {
    return { commands: [], totalAmount: 0, count: 0 };
  }

  let sim = state;
  const commands: GameCommand[] = [];
  let totalAmount = 0;

  for (const tile of tiles) {
    const stepped = tryStepGroupTile(sim, board, playerId, tile, targetLevel, mode);
    if (!stepped) continue;
    sim = stepped.nextSim;
    commands.push(stepped.command);
    totalAmount += stepped.amount;
  }

  return { commands, totalAmount, count: commands.length };
}

/** Plan adding one building level evenly across all eligible tiles in a monopoly color group. */
export function planBuildGroupRound(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  group: ColorGroup,
): BulkActionPlan {
  if (!hasMonopoly(state, board, playerId, group)) {
    return { commands: [], totalAmount: 0, count: 0 };
  }
  return planGroupLevelStep(state, board, playerId, group, 'build');
}

/** Plan selling one building level evenly across the highest-developed tiles in a color group. */
export function planSellGroupRound(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  group: ColorGroup,
): BulkActionPlan {
  return planGroupLevelStep(state, board, playerId, group, 'sell');
}

/** Plan unmortgaging as many mortgaged properties as cash allows (monopoly streets prioritized). */
export function planUnmortgageAll(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): BulkActionPlan {
  const eligible = board.tiles
    .filter((t) => canUnmortgage(state, board, playerId, t.index).ok)
    .map((t) => t.index);
  if (eligible.length === 0) {
    return { commands: [], totalAmount: 0, count: 0 };
  }

  const sorted = [...eligible].sort((a, b) => {
    const ta = getTile(board, a);
    const tb = getTile(board, b);
    const ma = ta.kind === 'street' && hasMonopoly(state, board, playerId, ta.group) ? 0 : 1;
    const mb = tb.kind === 'street' && hasMonopoly(state, board, playerId, tb.group) ? 0 : 1;
    if (ma !== mb) return ma - mb;
    return getUnmortgageCost(board, a) - getUnmortgageCost(board, b);
  });

  let sim = state;
  const commands: GameCommand[] = [];
  let totalAmount = 0;

  for (const tileIndex of sorted) {
    if (!canUnmortgage(sim, board, playerId, tileIndex).ok) continue;
    const cost = getUnmortgageCost(board, tileIndex);
    sim = applyUnmortgage(sim, board, playerId, tileIndex).state;
    commands.push({ type: 'UNMORTGAGE_PROPERTY', playerId, tileIndex });
    totalAmount += cost;
  }

  return { commands, totalAmount, count: commands.length };
}
