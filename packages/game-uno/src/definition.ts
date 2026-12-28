import {
  type CommandClassification,
  type GameDefinition,
  type GameOverResult,
  getCurrentTurnPlayer,
} from '@bil/game-core';
import { chooseUnoBotCommand, chooseUnoTimeoutCommand } from './bot';
import {
  applyUnoCommand,
  createInitialUnoState,
  getUnoLegalCommandTypes,
  projectUnoEventsForPlayer,
  projectUnoStateForPlayer,
} from './rules';
import {
  type UnoCommand,
  UnoCommandSchema,
  type UnoEvent,
  type UnoGameConfig,
  UnoGameConfigSchema,
  type UnoPlayerView,
  type UnoState,
} from './types';

function classifyUnoCommand(command: UnoCommand): CommandClassification {
  return command.type === 'CALL_UNO' || command.type === 'CATCH_UNO' ? 'interrupt' : 'turn-action';
}

function getUnoGameOver(state: UnoState): GameOverResult | null {
  if (state.winnerId === null) return null;
  return {
    winnerIds: [state.winnerId],
    reason: 'UNO_HAND_EMPTY',
    scores: state.scores,
  };
}

/** Platform GameDefinition plugin exposing UNO to generic room hosts, registries, and compliance checks. */
export const unoGameDefinition: GameDefinition<
  UnoState,
  UnoPlayerView,
  UnoCommand,
  UnoEvent,
  UnoGameConfig
> = {
  id: 'uno',
  version: 1,
  genre: 'card',
  capabilities: {
    minPlayers: 2,
    maxPlayers: 8,
    turnMode: 'sequential',
    hasHiddenInfo: true,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: UnoGameConfigSchema,
  commandSchema: UnoCommandSchema,
  defaultConfig: UnoGameConfigSchema.parse({}),
  createInitialState: createInitialUnoState,
  applyCommand(state, command) {
    return applyUnoCommand(state, command);
  },
  getActingPlayerIds(state) {
    if (state.winnerId !== null) return [];
    const active = getCurrentTurnPlayer(state.turnRing);
    return active ? [active] : [];
  },
  getLegalCommandTypes: getUnoLegalCommandTypes,
  isGameOver: getUnoGameOver,
  projectStateForPlayer: projectUnoStateForPlayer,
  projectEventsForPlayer: projectUnoEventsForPlayer,
  classifyCommand: classifyUnoCommand,
  chooseBotCommand: chooseUnoBotCommand,
  chooseTimeoutCommand: chooseUnoTimeoutCommand,
  getTimerPolicy(state) {
    return state.drawnPlayableCardId !== null ? { durationSeconds: 15, allowExtend: false } : null;
  },
};
