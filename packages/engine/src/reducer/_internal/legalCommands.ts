import type { GameCommandType } from '../../commands';
import { getBoardConfig } from '../../maps';
import { canBuildHouse, canMortgage, canSellHouse, canUnmortgage } from '../../rules/building';
import {
  getActivePlayer,
  getPlayer,
  getTile,
  groupHasAnyHouses,
  isBuyableTile,
} from '../../rules/helpers';
import type { BoardConfig, GameState, PlayerState } from '../../types';

/** Return indices of street tiles where playerId can currently build a house or hotel. */
export function getBuildableTiles(state: GameState, playerId: string): number[] {
  const board = getBoardConfig(state.mapId);
  return board.tiles
    .filter((t) => t.kind === 'street' && canBuildHouse(state, board, playerId, t.index).ok)
    .map((t) => t.index);
}

/** Return indices of street tiles where playerId can currently sell a house or downgrade a hotel. */
export function getSellableTiles(state: GameState, playerId: string): number[] {
  const board = getBoardConfig(state.mapId);
  return board.tiles
    .filter((t) => t.kind === 'street' && canSellHouse(state, board, playerId, t.index).ok)
    .map((t) => t.index);
}

/** Return indices of owned tiles that playerId can currently mortgage. */
export function getMortgageableTiles(state: GameState, playerId: string): number[] {
  const board = getBoardConfig(state.mapId);
  return board.tiles
    .filter((t) => canMortgage(state, board, playerId, t.index).ok)
    .map((t) => t.index);
}

/** Return indices of mortgaged tiles that playerId can currently unmortgage. */
export function getUnmortgageableTiles(state: GameState, playerId: string): number[] {
  const board = getBoardConfig(state.mapId);
  return board.tiles
    .filter((t) => canUnmortgage(state, board, playerId, t.index).ok)
    .map((t) => t.index);
}

function getPendingTradeCommands(state: GameState, playerId: string): GameCommandType[] {
  if (state.pendingTrade!.toPlayerId === playerId) return ['ACCEPT_TRADE', 'REJECT_TRADE'];
  if (state.pendingTrade!.fromPlayerId === playerId) return ['CANCEL_TRADE'];
  return [];
}

function getAuctionCommands(state: GameState, player: PlayerState): GameCommandType[] {
  const auction = state.auction!;
  if (auction.currentTurnBidderId !== player.id) return [];
  const minBid = auction.highestBidderId === null ? 10 : auction.highestBid + 1;
  return player.cash >= minBid ? ['PLACE_BID', 'PASS_AUCTION'] : ['PASS_AUCTION'];
}

function hasTradableTileForDebt(state: GameState, board: BoardConfig, playerId: string): boolean {
  const anyBuyerHasCash = state.players.some((p) => !p.bankrupt && p.id !== playerId && p.cash > 0);
  if (!anyBuyerHasCash) return false;
  return Object.entries(state.properties).some(([idxStr, own]) => {
    if (own.ownerId !== playerId) return false;
    const tile = board.tiles[Number(idxStr)];
    return tile?.kind !== 'street' || !groupHasAnyHouses(state, board, tile.group);
  });
}

function getDebtCommands(state: GameState, player: PlayerState): GameCommandType[] {
  const debt = state.pendingDebt!;
  if (debt.debtorId !== player.id) return [];
  const legal: GameCommandType[] = ['DECLARE_BANKRUPTCY'];
  if (player.cash >= debt.amount) legal.push('SETTLE_DEBT');
  if (getSellableTiles(state, player.id).length > 0) legal.push('SELL_HOUSE');
  if (getMortgageableTiles(state, player.id).length > 0) legal.push('MORTGAGE_PROPERTY');
  if (hasTradableTileForDebt(state, getBoardConfig(state.mapId), player.id)) {
    legal.push('PROPOSE_TRADE');
  }
  return legal;
}

function getPreRollCommands(board: BoardConfig, active: PlayerState): GameCommandType[] {
  const legal: GameCommandType[] = ['ROLL_DICE'];
  if (active.inJail && active.cash >= board.jailFine) legal.push('PAY_JAIL_FINE');
  if (active.inJail && active.jailFreeCards > 0) legal.push('USE_JAIL_CARD');
  legal.push('PROPOSE_TRADE');
  return legal;
}

function getBuyDecisionCommands(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): GameCommandType[] {
  const legal: GameCommandType[] = [];
  const tile = getTile(board, active.position);
  if (isBuyableTile(tile) && active.cash >= tile.price) {
    legal.push('BUY_PROPERTY');
  }
  legal.push('DECLINE_PROPERTY');
  if (getSellableTiles(state, active.id).length > 0) legal.push('SELL_HOUSE');
  if (getMortgageableTiles(state, active.id).length > 0) legal.push('MORTGAGE_PROPERTY');
  return legal;
}

function appendManagementCommands(
  state: GameState,
  playerId: string,
  legal: GameCommandType[],
): void {
  if (getBuildableTiles(state, playerId).length > 0) legal.push('BUILD_HOUSE');
  if (getSellableTiles(state, playerId).length > 0) legal.push('SELL_HOUSE');
  if (getMortgageableTiles(state, playerId).length > 0) legal.push('MORTGAGE_PROPERTY');
  if (getUnmortgageableTiles(state, playerId).length > 0) legal.push('UNMORTGAGE_PROPERTY');
}

function getActivePhaseCommands(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): GameCommandType[] {
  if (state.phase === 'AWAITING_BUY_DECISION') {
    return getBuyDecisionCommands(state, board, active);
  }
  const legal =
    state.phase === 'PRE_ROLL'
      ? getPreRollCommands(board, active)
      : state.phase === 'POST_ROLL'
        ? (['END_TURN', 'PROPOSE_TRADE'] as GameCommandType[])
        : [];

  if (state.phase === 'PRE_ROLL' || state.phase === 'POST_ROLL') {
    appendManagementCommands(state, active.id, legal);
  }
  return legal;
}

function appendConcedeIfAllowed(
  phase: GameState['phase'],
  legal: GameCommandType[],
): GameCommandType[] {
  if (phase !== 'AUCTION') legal.push('CONCEDE');
  return legal;
}

/** Return the list of GameCommandType values currently legal for playerId in state. */
export function getLegalCommandTypes(state: GameState, playerId: string): GameCommandType[] {
  if (state.phase === 'GAME_OVER') return [];
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return [];

  if (state.pendingTrade) return getPendingTradeCommands(state, playerId);
  if (state.phase === 'AUCTION' && state.auction) return getAuctionCommands(state, player);
  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt) return getDebtCommands(state, player);

  const active = getActivePlayer(state);
  if (active.id !== playerId) return appendConcedeIfAllowed(state.phase, []);

  return appendConcedeIfAllowed(
    state.phase,
    getActivePhaseCommands(state, getBoardConfig(state.mapId), active),
  );
}
