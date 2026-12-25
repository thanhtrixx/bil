import { type GameCommand, GameCommandSchema } from '../commands';
import type { DomainEvent } from '../events';
import { getBoardConfig } from '../maps';
import { normalizeSeed, shuffleArray } from '../rng';
import { getActivePlayer } from '../rules/helpers';
import { DEFAULT_HOUSE_RULES, type GameSetupConfig, type GameState } from '../types';
import {
  type ApplyCommandResult,
  assignFastModeStreets,
  handleActivePlayerCommand,
  handleNonActiveCommand,
  handlePendingTradeCommand,
} from './_internal/handlers';

export type { ApplyCommandResult } from './_internal/handlers';
export {
  getBuildableTiles,
  getLegalCommandTypes,
  getMortgageableTiles,
  getSellableTiles,
  getUnmortgageableTiles,
} from './_internal/legalCommands';

/** Create a deterministic initial GameState and GAME_STARTED event from setup config and seed. */
export function createInitialState(config: GameSetupConfig): {
  state: GameState;
  events: DomainEvent[];
} {
  const board = getBoardConfig(config.mapId);
  const seed = normalizeSeed(config.seed);

  const chanceShuffled = shuffleArray(
    board.chanceCards.map((c) => c.id),
    seed,
  );
  const chestShuffled = shuffleArray(
    board.chestCards.map((c) => c.id),
    chanceShuffled.nextState,
  );

  const houseRules = { ...DEFAULT_HOUSE_RULES, ...config.houseRules };

  const baseState: GameState = {
    version: 1,
    seed,
    rngState: chestShuffled.nextState,
    mapId: config.mapId,
    turnNumber: 1,
    activePlayerIndex: 0,
    phase: 'PRE_ROLL',
    doublesCount: 0,
    lastDice: null,
    players: config.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      personality: p.personality,
      token: p.token,
      color: p.color,
      position: 0,
      cash: board.startingCash,
      inJail: false,
      jailTurns: 0,
      jailFreeCards: 0,
      bankrupt: false,
      turnsTaken: 0,
    })),
    properties: {},
    bankHouses: board.bankHouses,
    bankHotels: board.bankHotels,
    chanceDeck: chanceShuffled.items,
    chestDeck: chestShuffled.items,
    auction: null,
    pendingDebt: null,
    pendingTrade: null,
    winnerId: null,
    rentOverride: null,
    houseRules,
    freeParkingPool: 0,
    tradeProposedThisTurn: false,
    stats: {
      rentCollectedByPlayer: {},
      rentPaidByPlayer: {},
      rentEarnedByTile: {},
      propertiesBoughtByPlayer: {},
    },
  };

  const state = houseRules.fastMode ? assignFastModeStreets(baseState, board) : baseState;

  return {
    state,
    events: [{ type: 'GAME_STARTED', mapId: config.mapId, seed }],
  };
}

/** Pure reducer: validate and apply a GameCommand, returning immutable next state and DomainEvents. */
export function applyCommand(state: GameState, rawCommand: GameCommand): ApplyCommandResult {
  const parsed = GameCommandSchema.safeParse(rawCommand);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.message };
  }
  const cmd = parsed.data;

  if (state.phase === 'GAME_OVER') {
    return { ok: false, error: 'Game is already over' };
  }

  const board = getBoardConfig(state.mapId);
  const active = getActivePlayer(state);

  if (state.pendingTrade !== null) {
    return handlePendingTradeCommand(state, board, cmd);
  }

  const nonActiveResult = handleNonActiveCommand(state, board, active, cmd);
  if (nonActiveResult !== null) {
    return nonActiveResult;
  }

  if (cmd.playerId !== active.id) {
    return { ok: false, error: 'Not active player' };
  }

  return handleActivePlayerCommand(
    state,
    board,
    active,
    cmd as Parameters<typeof handleActivePlayerCommand>[3],
  );
}
