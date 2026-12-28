import type { GameDefinition, GameOverResult } from '@bil/game-core';
import { chooseBauCuaBotCommand, chooseBauCuaTimeoutCommand } from './bot';
import {
  applyBauCuaCommand,
  createInitialBauCuaState,
  getBauCuaActingPlayerIds,
  getBauCuaLegalCommandTypes,
  projectBauCuaStateForPlayer,
} from './rules';
import {
  type BauCuaCommand,
  BauCuaCommandSchema,
  type BauCuaEvent,
  type BauCuaGameConfig,
  BauCuaGameConfigSchema,
  type BauCuaPlayerView,
  type BauCuaState,
} from './types';

function getBauCuaGameOver(state: BauCuaState): GameOverResult | null {
  if (state.phase !== 'GAME_OVER') return null;
  return {
    winnerIds: state.winnerIds,
    reason: state.round >= state.config.maxRounds ? 'MAX_ROUNDS_REACHED' : 'ALL_PLAYERS_BROKE',
    scores: state.ledger.balances,
  };
}

/** Platform GameDefinition plugin exposing Bầu Cua Tôm Cá to generic room hosts and registries. */
export const bauCuaGameDefinition: GameDefinition<
  BauCuaState,
  BauCuaPlayerView,
  BauCuaCommand,
  BauCuaEvent,
  BauCuaGameConfig
> = {
  id: 'bau-cua',
  version: 1,
  genre: 'party',
  capabilities: {
    minPlayers: 2,
    maxPlayers: 12,
    turnMode: 'simultaneous',
    hasHiddenInfo: false,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: BauCuaGameConfigSchema,
  commandSchema: BauCuaCommandSchema,
  defaultConfig: BauCuaGameConfigSchema.parse({}),
  createInitialState: createInitialBauCuaState,
  applyCommand(state, command) {
    return applyBauCuaCommand(state, command);
  },
  getActingPlayerIds: getBauCuaActingPlayerIds,
  getLegalCommandTypes: getBauCuaLegalCommandTypes,
  isGameOver: getBauCuaGameOver,
  projectStateForPlayer: projectBauCuaStateForPlayer,
  chooseBotCommand: chooseBauCuaBotCommand,
  chooseTimeoutCommand: chooseBauCuaTimeoutCommand,
  getTimerPolicy(state) {
    if (state.phase === 'BETTING') return { durationSeconds: 25, allowExtend: false };
    if (state.phase === 'REVEALED') {
      return { durationSeconds: 10, allowExtend: false, autoAdvance: true };
    }
    return null;
  },
};
