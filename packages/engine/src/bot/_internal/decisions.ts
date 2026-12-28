import { clamp } from '@bil/shared';
import type { GameCommand } from '../../commands';
import { getBoardConfig } from '../../maps';
import {
  getBuildableTiles,
  getMortgageableTiles,
  getSellableTiles,
  getUnmortgageableTiles,
} from '../../reducer/applyCommand';
import {
  getGroupTiles,
  getOwnership,
  getPlayer,
  getTile,
  groupHasAnyHouses,
  isBuyableTile,
} from '../../rules/helpers';
import {
  type BoardConfig,
  type BotPersonality,
  COLOR_GROUPS,
  type ColorGroup,
  type GameState,
  type PlayerState,
  type StreetTileConfig,
} from '../../types';

export function getReserveCash(personality: BotPersonality = 'balanced'): number {
  switch (personality) {
    case 'conservative':
      return 320;
    case 'balanced':
      return 180;
    case 'aggressive':
      return 80;
  }
}

function getStreetStrategicMultiplier(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  group: ColorGroup,
): number {
  const groupTiles = getGroupTiles(board, group);
  const ownedBySelf = groupTiles.filter(
    (t) => getOwnership(state, t.index)?.ownerId === playerId,
  ).length;
  const ownedByOthers = groupTiles.filter((t) => {
    const o = getOwnership(state, t.index);
    return o && o.ownerId !== playerId;
  }).length;

  let mult = 1;
  if (ownedBySelf === groupTiles.length - 1) mult *= 1.6;
  else if (ownedBySelf > 0) mult *= 1.25;
  if (ownedByOthers === groupTiles.length - 1) mult *= 1.3;
  return mult;
}

export function getStrategicTileValue(
  state: GameState,
  playerId: string,
  tileIndex: number,
): number {
  const board = getBoardConfig(state.mapId);
  const tile = getTile(board, tileIndex);
  if (!isBuyableTile(tile)) return 0;

  let value = tile.price;
  if (tile.kind === 'street') {
    value *= getStreetStrategicMultiplier(state, board, playerId, tile.group);
  } else if (tile.kind === 'station') {
    const owned = board.tiles.filter(
      (t) => t.kind === 'station' && getOwnership(state, t.index)?.ownerId === playerId,
    ).length;
    value *= 1 + owned * 0.25;
  }
  if (getOwnership(state, tileIndex)?.mortgaged) {
    value *= 0.55;
  }
  return Math.floor(value);
}

export function chooseAuctionCommand(
  state: GameState,
  player: PlayerState,
  reserve: number,
): GameCommand {
  const auction = state.auction!;
  const board = getBoardConfig(state.mapId);
  const tile = getTile(board, auction.tileIndex);
  const tilePrice = isBuyableTile(tile) ? tile.price : 100;
  const minBid = auction.highestBidderId === null ? 10 : auction.highestBid + 1;
  const maxWilling = Math.min(
    player.cash - Math.floor(reserve * 0.5),
    getStrategicTileValue(state, player.id, auction.tileIndex),
  );
  if (minBid > maxWilling || player.cash < minBid) {
    return { type: 'PASS_AUCTION', playerId: player.id };
  }
  let step = 10;
  if (auction.highestBid < tilePrice * 0.35 && maxWilling >= auction.highestBid + 50) {
    step = 50;
  } else if (auction.highestBid < tilePrice * 0.6 && maxWilling >= auction.highestBid + 25) {
    step = 25;
  }
  const targetBid =
    auction.highestBidderId === null ? Math.max(10, step) : auction.highestBid + step;
  const clampedBid = clamp(targetBid, minBid, Math.min(maxWilling, player.cash));
  return { type: 'PLACE_BID', playerId: player.id, amount: clampedBid };
}

export function chooseDebtCommand(state: GameState, player: PlayerState): GameCommand {
  if (player.cash >= state.pendingDebt!.amount) {
    return { type: 'SETTLE_DEBT', playerId: player.id };
  }
  const sellable = getSellableTiles(state, player.id);
  if (sellable.length > 0) {
    return { type: 'SELL_HOUSE', playerId: player.id, tileIndex: sellable[0]! };
  }
  const mortgageable = getMortgageableTiles(state, player.id);
  if (mortgageable.length > 0) {
    return { type: 'MORTGAGE_PROPERTY', playerId: player.id, tileIndex: mortgageable[0]! };
  }
  return { type: 'DECLARE_BANKRUPTCY', playerId: player.id };
}

export function chooseBuyCommand(
  board: BoardConfig,
  player: PlayerState,
  reserve: number,
): GameCommand {
  const tile = getTile(board, player.position);
  if (isBuyableTile(tile)) {
    const minKeep = player.personality === 'aggressive' ? 20 : Math.floor(reserve * 0.4);
    if (player.cash - tile.price >= minKeep) {
      return { type: 'BUY_PROPERTY', playerId: player.id };
    }
  }
  return { type: 'DECLINE_PROPERTY', playerId: player.id };
}

export function choosePreRollCommand(
  board: BoardConfig,
  player: PlayerState,
  reserve: number,
): GameCommand {
  if (player.inJail) {
    if (player.jailFreeCards > 0) {
      return { type: 'USE_JAIL_CARD', playerId: player.id };
    }
    if (player.cash >= board.jailFine + reserve && player.jailTurns >= 1) {
      return { type: 'PAY_JAIL_FINE', playerId: player.id };
    }
  }
  return { type: 'ROLL_DICE', playerId: player.id };
}

function findBuildCommand(
  state: GameState,
  board: BoardConfig,
  player: PlayerState,
  reserve: number,
): GameCommand | null {
  for (const idx of getBuildableTiles(state, player.id)) {
    const tile = getTile(board, idx);
    if (tile.kind === 'street' && player.cash - tile.houseCost >= reserve) {
      return { type: 'BUILD_HOUSE', playerId: player.id, tileIndex: idx };
    }
  }
  return null;
}

function findUnmortgageCommand(
  state: GameState,
  board: BoardConfig,
  player: PlayerState,
  reserve: number,
): GameCommand | null {
  for (const idx of getUnmortgageableTiles(state, player.id)) {
    const tile = getTile(board, idx);
    if (isBuyableTile(tile) && player.cash - Math.ceil(tile.price * 0.55) >= reserve) {
      return { type: 'UNMORTGAGE_PROPERTY', playerId: player.id, tileIndex: idx };
    }
  }
  return null;
}

function isTargetTradeBlocked(
  state: GameState,
  botId: string,
  targetPlayer: PlayerState,
  tileIndex: number,
): boolean {
  if (state.autoDeclineBotTrades?.[targetPlayer.id] === true) return true;
  if ((state.mutedTradeProposers?.[targetPlayer.id]?.[botId] ?? 0) > state.turnNumber) return true;
  if (state.tradeBlockedTiles?.[targetPlayer.id]?.includes(tileIndex)) return true;

  if (!targetPlayer.isBot) {
    const activeBots = state.players.filter((p) => !p.bankrupt && p.isBot).length;
    const minGap = Math.max(2, activeBots);
    const lastTurn = state.lastBotTradeOfferTurn?.[targetPlayer.id];
    if (lastTurn !== undefined && state.turnNumber - lastTurn < minGap) {
      return true;
    }
  }
  return false;
}

function findSwapTileForTarget(
  state: GameState,
  board: BoardConfig,
  botId: string,
  targetPlayerId: string,
  excludeGroup: ColorGroup,
): StreetTileConfig | null {
  for (const group of COLOR_GROUPS) {
    if (group === excludeGroup || groupHasAnyHouses(state, board, group)) continue;
    const groupTiles = getGroupTiles(board, group);
    const botOwned = groupTiles.filter((t) => getOwnership(state, t.index)?.ownerId === botId);
    const targetOwnedCount = groupTiles.filter(
      (t) => getOwnership(state, t.index)?.ownerId === targetPlayerId,
    ).length;
    if (botOwned.length > 0 && botOwned.length < groupTiles.length && targetOwnedCount > 0) {
      return botOwned[0]!;
    }
  }
  return null;
}

function isRejectionOnCooldown(
  state: GameState,
  targetPlayer: PlayerState,
  record: NonNullable<GameState['tradeRejectionHistory']>[string] | undefined,
): boolean {
  if (!record) return false;
  if (record.rejections >= 3 && targetPlayer.cash >= 150 && state.phase !== 'DEBT_RESOLUTION') {
    return true;
  }
  return state.turnNumber < record.cooldownUntilTurn;
}

interface CashOrSwapOfferInput {
  state: GameState;
  board: BoardConfig;
  bot: PlayerState;
  targetPlayer: PlayerState;
  missingTile: StreetTileConfig;
  targetValue: number;
  rejections: number;
  reserve: number;
}

function buildCashOrSwapOffer(
  input: CashOrSwapOfferInput,
): { offerCash: number; offerTileIndices: number[] } | null {
  const { state, board, bot, targetPlayer, missingTile, targetValue, rejections, reserve } = input;
  const swapTile =
    rejections >= 1
      ? findSwapTileForTarget(state, board, bot.id, targetPlayer.id, missingTile.group)
      : null;
  if (swapTile) {
    const swapVal = getOwnership(state, swapTile.index)?.mortgaged
      ? Math.floor(swapTile.price * 0.55)
      : swapTile.price;
    const offerCash = Math.max(0, targetValue - swapVal);
    return bot.cash >= offerCash + reserve
      ? { offerCash, offerTileIndices: [swapTile.index] }
      : null;
  }
  return bot.cash >= targetValue + reserve
    ? { offerCash: targetValue, offerTileIndices: [] }
    : null;
}

function getEscalatedBotOffer(
  state: GameState,
  board: BoardConfig,
  bot: PlayerState,
  targetPlayer: PlayerState,
  missingTile: StreetTileConfig,
  reserve: number,
): { offerCash: number; offerTileIndices: number[] } | null {
  const record =
    state.tradeRejectionHistory?.[`${bot.id}->${targetPlayer.id}:${missingTile.index}`];
  if (isRejectionOnCooldown(state, targetPlayer, record)) return null;

  const rejections = record?.rejections ?? 0;
  const mult = rejections === 0 ? 1.4 : rejections === 1 ? 1.65 : 1.9;
  const minEscalated = record
    ? Math.max(Math.ceil(record.lastOfferValue * 1.15), record.lastOfferValue + 20)
    : 0;
  const targetValue = Math.max(Math.ceil(missingTile.price * mult), minEscalated);

  return buildCashOrSwapOffer({
    state,
    board,
    bot,
    targetPlayer,
    missingTile,
    targetValue,
    rejections,
    reserve,
  });
}

function findGroupMonopolyTrade(
  state: GameState,
  board: BoardConfig,
  player: PlayerState,
  group: ColorGroup,
  reserve: number,
): GameCommand | null {
  const groupTiles = getGroupTiles(board, group);
  const ownedBySelf = groupTiles.filter((t) => getOwnership(state, t.index)?.ownerId === player.id);
  if (ownedBySelf.length !== groupTiles.length - 1) return null;

  const missingTile = groupTiles.find((t) => getOwnership(state, t.index)?.ownerId !== player.id);
  const missingOwn = missingTile ? getOwnership(state, missingTile.index) : undefined;
  if (!missingTile || !missingOwn || missingOwn.ownerId === player.id) return null;

  const targetPlayer = getPlayer(state, missingOwn.ownerId);
  if (!targetPlayer || targetPlayer.bankrupt || groupHasAnyHouses(state, board, group)) {
    return null;
  }
  if (isTargetTradeBlocked(state, player.id, targetPlayer, missingTile.index)) {
    return null;
  }

  const offer = getEscalatedBotOffer(state, board, player, targetPlayer, missingTile, reserve);
  if (!offer) return null;

  return {
    type: 'PROPOSE_TRADE',
    playerId: player.id,
    offer: {
      id: `trade_${state.turnNumber}_${player.id}_${missingTile.index}`,
      fromPlayerId: player.id,
      toPlayerId: targetPlayer.id,
      offerCash: offer.offerCash,
      requestCash: 0,
      offerTileIndices: offer.offerTileIndices,
      requestTileIndices: [missingTile.index],
      offerJailCards: 0,
      requestJailCards: 0,
    },
  };
}

function findMonopolyTradeCommand(
  state: GameState,
  board: BoardConfig,
  player: PlayerState,
  reserve: number,
): GameCommand | null {
  if (state.tradeProposedThisTurn || state.pendingTrade !== null) return null;
  for (const group of COLOR_GROUPS) {
    const trade = findGroupMonopolyTrade(state, board, player, group, reserve);
    if (trade) return trade;
  }
  return null;
}

export function choosePostRollCommand(
  state: GameState,
  board: BoardConfig,
  player: PlayerState,
  reserve: number,
): GameCommand {
  return (
    findBuildCommand(state, board, player, reserve) ??
    findUnmortgageCommand(state, board, player, reserve) ??
    findMonopolyTradeCommand(state, board, player, reserve) ?? {
      type: 'END_TURN',
      playerId: player.id,
    }
  );
}
