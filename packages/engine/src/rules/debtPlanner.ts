import type { GameCommand } from '../commands';
import type { BoardConfig, GameState } from '../types';
import {
  applyMortgage,
  applySellHouse,
  canMortgage,
  canSellHouse,
  getMortgageValue,
} from './building';
import { getGroupTiles, getOwnership, getPlayer, getTile, hasMonopoly } from './helpers';

/** Single recommended liquidation step in a debt-settlement plan. */
export interface LiquidationStep {
  command: GameCommand;
  tileIndex: number;
  kind: 'sell_house' | 'mortgage';
  proceeds: number;
  tier: 1 | 2 | 3 | 4;
}

/** Quantitative debt survival analysis and minimal-loss liquidation plan. */
export interface DebtLiquidationAnalysis {
  debtAmount: number;
  currentCash: number;
  shortfall: number;
  maxLiquidationProceeds: number;
  canSurvive: boolean;
  recommendedSteps: LiquidationStep[];
  recommendedTotalProceeds: number;
  cashAfterPlan: number;
}

interface MortgageCandidate {
  tileIndex: number;
  proceeds: number;
  tier: 1 | 2 | 4;
}

function listSellableTileIndices(state: GameState, board: BoardConfig, playerId: string): number[] {
  return board.tiles
    .filter((t) => t.kind === 'street' && canSellHouse(state, board, playerId, t.index).ok)
    .map((t) => t.index);
}

function listMortgageableTileIndices(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): number[] {
  return board.tiles
    .filter((t) => canMortgage(state, board, playerId, t.index).ok)
    .map((t) => t.index);
}

function isBlockingOpponentMonopoly(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): boolean {
  const tile = getTile(board, tileIndex);
  if (tile.kind !== 'street') return false;
  const groupTiles = getGroupTiles(board, tile.group);
  const opponentCounts = new Map<string, number>();
  for (const gt of groupTiles) {
    const owner = getOwnership(state, gt.index)?.ownerId;
    if (owner && owner !== playerId) {
      opponentCounts.set(owner, (opponentCounts.get(owner) ?? 0) + 1);
    }
  }
  for (const count of opponentCounts.values()) {
    if (count >= groupTiles.length - 1) return true;
  }
  return false;
}

function classifyMortgageTier(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): 1 | 2 | 4 {
  const tile = getTile(board, tileIndex);
  if (tile.kind === 'street' && hasMonopoly(state, board, playerId, tile.group)) {
    return 4;
  }
  if (isBlockingOpponentMonopoly(state, board, playerId, tileIndex)) {
    return 2;
  }
  return 1;
}

function simulateMaxLiquidation(state: GameState, board: BoardConfig, playerId: string): number {
  let sim = state;
  let proceeds = 0;

  let sellable = listSellableTileIndices(sim, board, playerId);
  while (sellable.length > 0) {
    const idx = sellable[0]!;
    const tile = getTile(board, idx);
    if (tile.kind !== 'street') break;
    proceeds += Math.floor(tile.houseCost / 2);
    sim = applySellHouse(sim, board, playerId, idx).state;
    sellable = listSellableTileIndices(sim, board, playerId);
  }

  for (const idx of listMortgageableTileIndices(sim, board, playerId)) {
    proceeds += getMortgageValue(board, idx);
    sim = applyMortgage(sim, board, playerId, idx).state;
  }

  return proceeds;
}

function expandReachableSums(
  reachable: Map<number, number[]>,
  itemProceeds: number,
  itemIndex: number,
): void {
  for (const [sum, indices] of Array.from(reachable.entries())) {
    const nextSum = sum + itemProceeds;
    if (!reachable.has(nextSum)) {
      reachable.set(nextSum, [...indices, itemIndex]);
    }
  }
}

function selectBestFitSubset(
  candidates: readonly MortgageCandidate[],
  target: number,
): MortgageCandidate[] {
  const total = candidates.reduce((sum, c) => sum + c.proceeds, 0);
  if (total < target || target <= 0) return [...candidates];

  const reachable = new Map<number, number[]>([[0, []]]);
  for (let i = 0; i < candidates.length; i++) {
    expandReachableSums(reachable, candidates[i]!.proceeds, i);
  }

  let bestSum = total;
  for (const sum of reachable.keys()) {
    if (sum >= target && sum < bestSum) bestSum = sum;
  }

  return (reachable.get(bestSum) ?? []).map((idx) => candidates[idx]!);
}

function collectMortgageSteps(
  candidates: readonly MortgageCandidate[],
  playerId: string,
  remainingShortfall: number,
): { steps: LiquidationStep[]; raised: number } {
  const picked = selectBestFitSubset(candidates, remainingShortfall);
  let raised = 0;
  const steps: LiquidationStep[] = picked.map((c) => {
    raised += c.proceeds;
    return {
      command: { type: 'MORTGAGE_PROPERTY', playerId, tileIndex: c.tileIndex },
      tileIndex: c.tileIndex,
      kind: 'mortgage',
      proceeds: c.proceeds,
      tier: c.tier,
    };
  });
  return { steps, raised };
}

function pickLowestCostSellableTile(
  sim: GameState,
  board: BoardConfig,
  playerId: string,
): number | null {
  const sellable = listSellableTileIndices(sim, board, playerId);
  if (sellable.length === 0) return null;
  sellable.sort((a, b) => {
    const ta = getTile(board, a);
    const tb = getTile(board, b);
    const ca = ta.kind === 'street' ? ta.houseCost : 0;
    const cb = tb.kind === 'street' ? tb.houseCost : 0;
    return ca - cb;
  });
  return sellable[0]!;
}

function stepSellHouses(
  initialState: GameState,
  board: BoardConfig,
  playerId: string,
  targetShortfall: number,
): { sim: GameState; steps: LiquidationStep[]; raised: number } {
  let sim = initialState;
  let raised = 0;
  const steps: LiquidationStep[] = [];

  while (raised < targetShortfall) {
    const idx = pickLowestCostSellableTile(sim, board, playerId);
    if (idx === null) break;
    const tile = getTile(board, idx);
    const proceeds = tile.kind === 'street' ? Math.floor(tile.houseCost / 2) : 0;
    sim = applySellHouse(sim, board, playerId, idx).state;
    raised += proceeds;
    steps.push({
      command: { type: 'SELL_HOUSE', playerId, tileIndex: idx },
      tileIndex: idx,
      kind: 'sell_house',
      proceeds,
      tier: 3,
    });
  }

  return { sim, steps, raised };
}

function collectMortgagesByTiers(
  initialState: GameState,
  board: BoardConfig,
  playerId: string,
  tiers: readonly (1 | 2 | 4)[],
  targetShortfall: number,
): { sim: GameState; steps: LiquidationStep[]; remaining: number } {
  let sim = initialState;
  let remaining = targetShortfall;
  const steps: LiquidationStep[] = [];

  const candidates: MortgageCandidate[] = listMortgageableTileIndices(sim, board, playerId).map(
    (idx) => ({
      tileIndex: idx,
      proceeds: getMortgageValue(board, idx),
      tier: classifyMortgageTier(sim, board, playerId, idx),
    }),
  );

  for (const tier of tiers) {
    if (remaining <= 0) break;
    const res = collectMortgageSteps(
      candidates.filter((c) => c.tier === tier),
      playerId,
      remaining,
    );
    for (const s of res.steps) {
      sim = applyMortgage(sim, board, playerId, s.tileIndex).state;
    }
    steps.push(...res.steps);
    remaining = Math.max(0, remaining - res.raised);
  }

  return { sim, steps, remaining };
}

/** Analyze a debtor's liquidation capacity and produce a minimal-loss step-by-step settlement plan. */
export function analyzeDebtLiquidation(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): DebtLiquidationAnalysis {
  const player = getPlayer(state, playerId);
  const debtAmount = state.pendingDebt?.debtorId === playerId ? state.pendingDebt.amount : 0;
  const currentCash = player?.cash ?? 0;
  const shortfall = Math.max(0, debtAmount - currentCash);
  const maxLiquidationProceeds = simulateMaxLiquidation(state, board, playerId);
  const canSurvive = currentCash + maxLiquidationProceeds >= debtAmount;

  if (shortfall === 0 || !canSurvive) {
    return {
      debtAmount,
      currentCash,
      shortfall,
      maxLiquidationProceeds,
      canSurvive,
      recommendedSteps: [],
      recommendedTotalProceeds: 0,
      cashAfterPlan: currentCash >= debtAmount ? currentCash - debtAmount : 0,
    };
  }

  const tier12 = collectMortgagesByTiers(state, board, playerId, [1, 2], shortfall);
  const houseRes =
    tier12.remaining > 0
      ? stepSellHouses(tier12.sim, board, playerId, tier12.remaining)
      : { sim: tier12.sim, steps: [], raised: 0 };
  const afterHouse = Math.max(0, tier12.remaining - houseRes.raised);
  const tier4 =
    afterHouse > 0
      ? collectMortgagesByTiers(houseRes.sim, board, playerId, [4], afterHouse)
      : { steps: [] };

  const steps = [...tier12.steps, ...houseRes.steps, ...tier4.steps];
  const recommendedTotalProceeds = steps.reduce((sum, s) => sum + s.proceeds, 0);
  return {
    debtAmount,
    currentCash,
    shortfall,
    maxLiquidationProceeds,
    canSurvive,
    recommendedSteps: steps,
    recommendedTotalProceeds,
    cashAfterPlan: currentCash + recommendedTotalProceeds - debtAmount,
  };
}
