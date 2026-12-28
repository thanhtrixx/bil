import type { CommandClassification, GameDefinition, GameOverResult } from '@bil/game-core';
import { chooseLoToBotCommand, chooseLoToTimeoutCommand } from './bot';
import {
  applyLoToCommand,
  createInitialLoToState,
  getLoToCallerId,
  getLoToLegalCommandTypes,
  projectLoToStateForPlayer,
} from './rules';
import {
  type LoToCommand,
  LoToCommandSchema,
  type LoToEvent,
  type LoToGameConfig,
  LoToGameConfigSchema,
  type LoToPlayerView,
  type LoToState,
} from './types';

function classifyLoToCommand(command: LoToCommand): CommandClassification {
  return command.type === 'DRAW_NUMBER' ? 'turn-action' : 'interrupt';
}

function getLoToGameOver(state: LoToState): GameOverResult | null {
  if (state.winnerId === null) return null;
  return {
    winnerIds: [state.winnerId],
    reason: 'LO_TO_KINH',
    scores: state.scores,
  };
}

function getLoToActingPlayerIds(state: LoToState): readonly string[] {
  if (state.winnerId !== null) return [];
  if (state.deck.drawPile.length === 0) return state.players.map((player) => player.id);
  const callerId = getLoToCallerId(state);
  return callerId ? [callerId] : [];
}

/** Platform GameDefinition plugin exposing Lô Tô Hội Xuân to generic room hosts and checks. */
export const loToGameDefinition: GameDefinition<
  LoToState,
  LoToPlayerView,
  LoToCommand,
  LoToEvent,
  LoToGameConfig
> = {
  id: 'lo-to',
  version: 1,
  genre: 'party',
  capabilities: {
    minPlayers: 2,
    maxPlayers: 20,
    turnMode: 'sequential',
    hasHiddenInfo: true,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: LoToGameConfigSchema,
  commandSchema: LoToCommandSchema,
  defaultConfig: LoToGameConfigSchema.parse({}),
  createInitialState: createInitialLoToState,
  applyCommand(state, command) {
    return applyLoToCommand(state, command);
  },
  getActingPlayerIds: getLoToActingPlayerIds,
  getLegalCommandTypes: getLoToLegalCommandTypes,
  isGameOver: getLoToGameOver,
  projectStateForPlayer: projectLoToStateForPlayer,
  classifyCommand: classifyLoToCommand,
  chooseBotCommand: chooseLoToBotCommand,
  chooseTimeoutCommand: chooseLoToTimeoutCommand,
  getTimerPolicy() {
    return { durationSeconds: 12, allowExtend: false };
  },
};
