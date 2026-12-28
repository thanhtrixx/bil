import { type GameDefinition, type GameOverResult, getCurrentTurnPlayer } from '@bil/game-core';
import { chooseTienLenBotCommand, chooseTienLenTimeoutCommand } from './bot';
import {
  applyTienLenCommand,
  createInitialTienLenState,
  getTienLenLegalCommandTypes,
  projectTienLenEventsForPlayer,
  projectTienLenStateForPlayer,
} from './rules';
import {
  type TienLenCommand,
  TienLenCommandSchema,
  type TienLenEvent,
  type TienLenGameConfig,
  TienLenGameConfigSchema,
  type TienLenPlayerView,
  type TienLenState,
} from './types';

function getTienLenGameOver(state: TienLenState): GameOverResult | null {
  if (state.winnerId === null) return null;
  return {
    winnerIds: [state.winnerId],
    reason: 'TIEN_LEN_HAND_EMPTY',
    scores: state.scores,
  };
}

/** Platform GameDefinition plugin exposing Tiến Lên Miền Nam to generic room hosts and registries. */
export const tienLenGameDefinition: GameDefinition<
  TienLenState,
  TienLenPlayerView,
  TienLenCommand,
  TienLenEvent,
  TienLenGameConfig
> = {
  id: 'tien-len',
  version: 1,
  genre: 'card',
  capabilities: {
    minPlayers: 2,
    maxPlayers: 4,
    turnMode: 'sequential',
    hasHiddenInfo: true,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: TienLenGameConfigSchema,
  commandSchema: TienLenCommandSchema,
  defaultConfig: TienLenGameConfigSchema.parse({}),
  createInitialState: createInitialTienLenState,
  applyCommand(state, command) {
    return applyTienLenCommand(state, command);
  },
  getActingPlayerIds(state) {
    if (state.winnerId !== null) return [];
    const active = getCurrentTurnPlayer(state.turnRing);
    return active ? [active] : [];
  },
  getLegalCommandTypes: getTienLenLegalCommandTypes,
  isGameOver: getTienLenGameOver,
  projectStateForPlayer: projectTienLenStateForPlayer,
  projectEventsForPlayer: projectTienLenEventsForPlayer,
  classifyCommand: () => 'turn-action',
  chooseBotCommand: chooseTienLenBotCommand,
  chooseTimeoutCommand: chooseTienLenTimeoutCommand,
};
