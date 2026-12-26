import type { GameCommand } from '../commands';
import type { DomainEvent } from '../events';
import { getBoardConfig } from '../maps';
import { applyCommand } from '../reducer/applyCommand';
import { getGroupTiles, getOwnership, getPlayer, getTile } from '../rules/helpers';
import { evaluateTradeFairness } from '../rules/trade';
import type { GameState, TradeOffer, TradeRejectReason } from '../types';
import {
  chooseAuctionCommand,
  chooseBuyCommand,
  chooseDebtCommand,
  choosePostRollCommand,
  choosePreRollCommand,
  getReserveCash,
  getStrategicTileValue,
} from './_internal/decisions';

/**
 * Evaluates whether a bot should accept or reject an incoming trade offer, and why.
 */
export function evaluateBotTradeDecision(
  state: GameState,
  botPlayerId: string,
  trade: TradeOffer,
): { accept: boolean; reason?: TradeRejectReason } {
  const player = getPlayer(state, botPlayerId);
  if (!player) throw new Error(`Bot ${botPlayerId} not found`);

  const board = getBoardConfig(state.mapId);
  let offerVal = trade.offerCash + trade.offerJailCards * 40;
  for (const idx of trade.offerTileIndices) {
    offerVal += getStrategicTileValue(state, botPlayerId, idx);
  }
  let reqVal = trade.requestCash + trade.requestJailCards * 50;
  for (const idx of trade.requestTileIndices) {
    reqVal += getStrategicTileValue(state, botPlayerId, idx);
  }
  const threshold =
    player.personality === 'conservative' ? 1.05 : player.personality === 'aggressive' ? 0.95 : 1.0;

  if (offerVal >= reqVal * threshold) {
    return { accept: true };
  }

  const fairness = evaluateTradeFairness(state, board, trade);
  const protectsBotMonopoly = trade.requestTileIndices.some((idx) => {
    const tile = getTile(board, idx);
    if (tile.kind !== 'street') return false;
    const groupTiles = getGroupTiles(board, tile.group);
    const botOwned = groupTiles.filter(
      (t) => getOwnership(state, t.index)?.ownerId === botPlayerId,
    ).length;
    return botOwned >= groupTiles.length - 1;
  });

  const reason: TradeRejectReason =
    fairness.proposerCompletesMonopolies.length > 0 || protectsBotMonopoly
      ? 'protects_monopoly'
      : 'low_value';

  return { accept: false, reason };
}

/**
 * Pure deterministic bot decision maker. Never uses Math.random().
 */
/** Choose the next deterministic legal GameCommand for botPlayerId based on personality and board state. */
export function chooseBotCommand(state: GameState, botPlayerId: string): GameCommand {
  const player = getPlayer(state, botPlayerId);
  if (!player) throw new Error(`Bot ${botPlayerId} not found`);

  const board = getBoardConfig(state.mapId);
  const reserve = getReserveCash(player.personality);

  if (state.pendingTrade?.toPlayerId === botPlayerId) {
    const decision = evaluateBotTradeDecision(state, botPlayerId, state.pendingTrade);
    return decision.accept
      ? { type: 'ACCEPT_TRADE', playerId: botPlayerId }
      : { type: 'REJECT_TRADE', playerId: botPlayerId, reason: decision.reason };
  }

  switch (state.phase) {
    case 'AUCTION':
      return state.auction
        ? chooseAuctionCommand(state, player, reserve)
        : { type: 'END_TURN', playerId: botPlayerId };
    case 'DEBT_RESOLUTION':
      return state.pendingDebt
        ? chooseDebtCommand(state, player)
        : { type: 'END_TURN', playerId: botPlayerId };
    case 'AWAITING_BUY_DECISION':
      return chooseBuyCommand(board, player, reserve);
    case 'PRE_ROLL':
      return choosePreRollCommand(board, player, reserve);
    case 'POST_ROLL':
      return choosePostRollCommand(state, board, player, reserve);
    default:
      return { type: 'END_TURN', playerId: botPlayerId };
  }
}

/** Return true when an active auction has only bot bidders remaining (safe to fast-resolve). */
export function isBotOnlyAuction(state: GameState): boolean {
  if (state.phase !== 'AUCTION' || !state.auction) return false;
  const passed = new Set(state.auction.passedIds);
  const remainingIds = state.auction.activeBidderIds.filter((id) => !passed.has(id));
  if (remainingIds.length === 0) return false;
  return remainingIds.every((id) => Boolean(getPlayer(state, id)?.isBot));
}

/** Deterministically resolve an active bot-only auction to completion and return commands, state, and events. */
export function resolveBotOnlyAuction(state: GameState): {
  commands: GameCommand[];
  state: GameState;
  events: DomainEvent[];
} {
  let cur = state;
  const commands: GameCommand[] = [];
  const events: DomainEvent[] = [];
  for (let step = 0; step < 150 && isBotOnlyAuction(cur) && cur.auction; step++) {
    const cmd = chooseBotCommand(cur, cur.auction.currentTurnBidderId);
    const res = applyCommand(cur, cmd);
    if (!res.ok) break;
    commands.push(cmd);
    events.push(...res.events);
    cur = res.state;
  }
  return { commands, state: cur, events };
}
