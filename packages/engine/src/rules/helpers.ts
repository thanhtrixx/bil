import type { DomainEvent } from '../events';
import { getBoardConfig } from '../maps';
import type {
  BoardConfig,
  BuyableTileConfig,
  ColorGroup,
  GameState,
  MatchStats,
  PlayerState,
  PropertyOwnership,
  StreetTileConfig,
  TileConfig,
} from '../types';

/** Return the TileConfig at tileIndex (0-39), throwing if out of bounds. */
export function getTile(board: BoardConfig, tileIndex: number): TileConfig {
  const tile = board.tiles[tileIndex];
  if (!tile) {
    throw new Error(`Invalid tile index: ${tileIndex}`);
  }
  return tile;
}

/** Type guard checking if a tile is purchasable (street, station, or utility). */
export function isBuyableTile(tile: TileConfig): tile is BuyableTileConfig {
  return tile.kind === 'street' || tile.kind === 'station' || tile.kind === 'utility';
}

/** Return ownership record for tileIndex, or undefined if bank-owned. */
export function getOwnership(state: GameState, tileIndex: number): PropertyOwnership | undefined {
  return state.properties[String(tileIndex)];
}

/** Remove specified tile indices from all players' tradeBlockedTiles lists when ownership changes. */
export function clearBlockedTilesForIndices(
  tradeBlockedTiles: Record<string, number[]> | undefined,
  tileIndices: readonly number[],
): Record<string, number[]> | undefined {
  if (!tradeBlockedTiles || tileIndices.length === 0) return tradeBlockedTiles;
  const removeSet = new Set(tileIndices);
  let changed = false;
  const next: Record<string, number[]> = {};
  for (const [playerId, list] of Object.entries(tradeBlockedTiles)) {
    const filtered = list.filter((idx) => !removeSet.has(idx));
    if (filtered.length !== list.length) changed = true;
    if (filtered.length > 0) next[playerId] = filtered;
  }
  return changed ? next : tradeBlockedTiles;
}

/** Immutably set or delete (when null) the PropertyOwnership record for tileIndex. */
export function setOwnership(
  properties: Record<string, PropertyOwnership>,
  tileIndex: number,
  ownership: PropertyOwnership | null,
): Record<string, PropertyOwnership> {
  const next = { ...properties };
  if (ownership === null) {
    delete next[String(tileIndex)];
  } else {
    next[String(tileIndex)] = ownership;
  }
  return next;
}

/** Return all StreetTileConfig entries belonging to a ColorGroup. */
export function getGroupTiles(board: BoardConfig, group: ColorGroup): StreetTileConfig[] {
  return board.tiles.filter((t): t is StreetTileConfig => t.kind === 'street' && t.group === group);
}

/** Check whether playerId owns every street tile in the specified ColorGroup. */
export function hasMonopoly(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  group: ColorGroup,
): boolean {
  const groupTiles = getGroupTiles(board, group);
  return groupTiles.every((t) => getOwnership(state, t.index)?.ownerId === playerId);
}

/** Check whether any street tile in the specified ColorGroup is currently mortgaged. */
export function groupHasAnyMortgaged(
  state: GameState,
  board: BoardConfig,
  group: ColorGroup,
): boolean {
  return getGroupTiles(board, group).some((t) => getOwnership(state, t.index)?.mortgaged === true);
}

/** Check whether any street tile in group currently has 1+ houses or a hotel. */
export function groupHasAnyHouses(
  state: GameState,
  board: BoardConfig,
  group: ColorGroup,
): boolean {
  return getGroupTiles(board, group).some((t) => (getOwnership(state, t.index)?.houses ?? 0) > 0);
}

/** Look up a PlayerState by playerId, or undefined if not found. */
export function getPlayer(state: GameState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

/** Return a new players array with playerId transformed by updater. */
export function updatePlayer(
  players: readonly PlayerState[],
  playerId: string,
  updater: (p: PlayerState) => PlayerState,
): PlayerState[] {
  return players.map((p) => (p.id === playerId ? updater(p) : p));
}

/** Return next phase after a movement, auction, or debt resolution (PRE_ROLL if doubles remain, else POST_ROLL). */
export function getPostActionPhase(state: GameState): 'PRE_ROLL' | 'POST_ROLL' {
  const active = getActivePlayer(state);
  const isDoubles = state.lastDice !== null && state.lastDice[0] === state.lastDice[1];
  if (isDoubles && !active.inJail && state.doublesCount > 0 && state.doublesCount < 3) {
    return 'PRE_ROLL';
  }
  return 'POST_ROLL';
}

/** Return the current active PlayerState at activePlayerIndex, throwing if out of bounds. */
export function getActivePlayer(state: GameState): PlayerState {
  const player = state.players[state.activePlayerIndex];
  if (!player) {
    throw new Error(`Invalid activePlayerIndex: ${state.activePlayerIndex}`);
  }
  return player;
}

/** Return the playerId currently expected to act (trade target, auction bidder, debtor, or active player). */
export function getActingPlayerId(state: GameState): string | undefined {
  if (state.pendingTrade) return state.pendingTrade.toPlayerId;
  if (state.phase === 'AUCTION' && state.auction) return state.auction.currentTurnBidderId;
  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt) return state.pendingDebt.debtorId;
  return state.players[state.activePlayerIndex]?.id;
}

/** Return all players in state who are not bankrupt. */
export function getNonBankruptPlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

/** Find the next player index after fromIndex whose player is not bankrupt. */
export function findNextNonBankruptPlayerIndex(state: GameState, fromIndex: number): number {
  const count = state.players.length;
  for (let offset = 1; offset <= count; offset++) {
    const idx = (fromIndex + offset) % count;
    if (!state.players[idx]!.bankrupt) {
      return idx;
    }
  }
  return fromIndex;
}

function getPropertyAssetValue(
  board: BoardConfig,
  tileIndex: number,
  own: PropertyOwnership,
): number {
  const tile = getTile(board, tileIndex);
  if (!isBuyableTile(tile)) return 0;
  const baseValue = own.mortgaged ? Math.floor(tile.price / 2) : tile.price;
  const housesValue = tile.kind === 'street' ? own.houses * tile.houseCost : 0;
  return baseValue + housesValue;
}

/** Compute a player's total net worth (cash + property/mortgage values + building investments). */
export function calculateNetWorth(state: GameState, playerId: string): number {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return 0;
  const board = getBoardConfig(state.mapId);
  let total = player.cash;

  for (const [key, own] of Object.entries(state.properties)) {
    if (own.ownerId !== playerId) continue;
    total += getPropertyAssetValue(board, Number(key), own);
  }

  return total;
}

/** Pick the non-bankrupt player with highest net worth (tie-breaking by cash, then turn order), or null if none. */
export function determineNetWorthWinner(state: GameState): string | null {
  const candidates = state.players
    .map((p, index) => ({ player: p, index }))
    .filter(({ player }) => !player.bankrupt);

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const nwDiff = calculateNetWorth(state, b.player.id) - calculateNetWorth(state, a.player.id);
    if (nwDiff !== 0) return nwDiff;
    const cashDiff = b.player.cash - a.player.cash;
    if (cashDiff !== 0) return cashDiff;
    return a.index - b.index;
  });

  return candidates[0]!.player.id;
}

/** Emit MONOPOLY_COMPLETED events for any street groups in acquiredTileIndices newly completed by playerId. */
export function getNewlyCompletedMonopolies(
  prevState: GameState,
  nextState: GameState,
  board: BoardConfig,
  playerId: string,
  acquiredTileIndices: readonly number[],
): DomainEvent[] {
  const checkedGroups = new Set<ColorGroup>();
  const events: DomainEvent[] = [];

  for (const tileIdx of acquiredTileIndices) {
    const tile = getTile(board, tileIdx);
    if (tile.kind !== 'street' || checkedGroups.has(tile.group)) continue;
    checkedGroups.add(tile.group);

    if (
      !hasMonopoly(prevState, board, playerId, tile.group) &&
      hasMonopoly(nextState, board, playerId, tile.group)
    ) {
      events.push({
        type: 'MONOPOLY_COMPLETED',
        playerId,
        group: tile.group,
        tileIndices: getGroupTiles(board, tile.group).map((t) => t.index),
      });
    }
  }

  return events;
}

function incrementRecord(
  record: Record<string, number>,
  key: string,
  delta: number,
): Record<string, number> {
  return {
    ...record,
    [key]: (record[key] ?? 0) + delta,
  };
}

/** Increment propertiesBoughtByPlayer counter in MatchStats for playerId. */
export function recordPropertyBought(stats: MatchStats, playerId: string): MatchStats {
  return {
    ...stats,
    propertiesBoughtByPlayer: incrementRecord(stats.propertiesBoughtByPlayer, playerId, 1),
  };
}

/** Record rent collected, rent paid, and tile earnings in MatchStats. */
export function recordRentPaid(
  stats: MatchStats,
  fromPlayerId: string,
  toPlayerId: string,
  tileIndex: number,
  amount: number,
): MatchStats {
  return {
    ...stats,
    rentCollectedByPlayer: incrementRecord(stats.rentCollectedByPlayer, toPlayerId, amount),
    rentPaidByPlayer: incrementRecord(stats.rentPaidByPlayer, fromPlayerId, amount),
    rentEarnedByTile: incrementRecord(stats.rentEarnedByTile, String(tileIndex), amount),
  };
}
