import type {
  CommandClassification,
  GameDefinition,
  GameOverResult,
  MatchPlayerSeat,
} from '@bil/game-core';
import { TOKEN_KINDS, type TokenKind } from '@bil/shared';
import { z } from 'zod';
import { chooseBotCommand } from './bot/botAgent';
import { type GameCommand, GameCommandSchema } from './commands';
import type { DomainEvent } from './events';
import { redactStateForClient } from './multiplayer';
import { applyCommand, createInitialState, getLegalCommandTypes } from './reducer/applyCommand';
import { calculateNetWorth, getActingPlayerId } from './rules/helpers';
import {
  DEFAULT_HOUSE_RULES,
  type GameState,
  HouseRulesConfigSchema,
  MapIdSchema,
  type PlayerSetupConfig,
  TokenKindSchema,
} from './types';

/** Zod schema validating Monopoly match configuration passed to monopolyGameDefinition. */
export const MonopolyGameConfigSchema = z.object({
  mapId: MapIdSchema.default('vietnam'),
  houseRules: HouseRulesConfigSchema.default(DEFAULT_HOUSE_RULES),
});

/** Validated Monopoly match configuration inferred from MonopolyGameConfigSchema. */
export type MonopolyGameConfig = z.infer<typeof MonopolyGameConfigSchema>;

const MANAGEMENT_COMMAND_TYPES = new Set<GameCommand['type']>([
  'BUILD_HOUSE',
  'SELL_HOUSE',
  'MORTGAGE_PROPERTY',
  'UNMORTGAGE_PROPERTY',
  'UPDATE_TRADE_PREFERENCES',
]);

function parseValidSeatToken(avatar: string | undefined): TokenKind | undefined {
  const parsed = TokenKindSchema.safeParse(avatar);
  return parsed.success ? parsed.data : undefined;
}

function mapSeatsToMonopolyPlayers(seats: readonly MatchPlayerSeat[]): PlayerSetupConfig[] {
  const explicitTokens = seats.map((seat) => parseValidSeatToken(seat.avatar));
  const used = new Set<TokenKind>(explicitTokens.filter((t): t is TokenKind => t !== undefined));

  return seats.map((seat, idx) => {
    const token =
      explicitTokens[idx] ??
      TOKEN_KINDS.find((kind) => !used.has(kind)) ??
      TOKEN_KINDS[idx % TOKEN_KINDS.length]!;
    used.add(token);
    return {
      id: seat.id,
      name: seat.name,
      isBot: seat.isBot,
      personality: seat.personality,
      token,
      color: seat.color,
    };
  });
}

function classifyMonopolyCommand(command: GameCommand): CommandClassification {
  return MANAGEMENT_COMMAND_TYPES.has(command.type) ? 'management' : 'turn-action';
}

function getMonopolyGameOver(state: GameState): GameOverResult | null {
  if (state.phase !== 'GAME_OVER') return null;
  const winnerIds = state.winnerId
    ? [state.winnerId]
    : state.players.filter((p) => !p.bankrupt).map((p) => p.id);
  const scores = Object.fromEntries(
    state.players.map((p) => [p.id, calculateNetWorth(state, p.id)]),
  );
  return { winnerIds, reason: 'MONOPOLY_FINISHED', scores };
}

/** Choose the safe default GameCommand to dispatch when playerId's turn or response timer expires. */
export function chooseMonopolyTimeoutCommand(
  state: GameState,
  playerId: string,
): GameCommand | null {
  if (state.pendingTrade && state.pendingTrade.toPlayerId === playerId) {
    return { type: 'REJECT_TRADE', playerId, reason: 'manual' };
  }
  switch (state.phase) {
    case 'PRE_ROLL':
      return { type: 'ROLL_DICE', playerId };
    case 'AWAITING_BUY_DECISION':
      return { type: 'DECLINE_PROPERTY', playerId };
    case 'AUCTION':
      return { type: 'PASS_AUCTION', playerId };
    case 'DEBT_RESOLUTION':
      return chooseBotCommand(state, playerId);
    case 'POST_ROLL':
      return { type: 'END_TURN', playerId };
    case 'GAME_OVER':
      return null;
  }
}

/** Platform GameDefinition plugin exposing Monopoly to generic room hosts, registries, and compliance checks. */
export const monopolyGameDefinition: GameDefinition<
  GameState,
  GameState,
  GameCommand,
  DomainEvent,
  MonopolyGameConfig
> = {
  id: 'monopoly',
  version: 1,
  genre: 'strategy',
  capabilities: {
    minPlayers: 2,
    maxPlayers: 6,
    turnMode: 'sequential',
    hasHiddenInfo: false,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: MonopolyGameConfigSchema,
  commandSchema: GameCommandSchema,
  defaultConfig: {
    mapId: 'vietnam',
    houseRules: DEFAULT_HOUSE_RULES,
  },
  createInitialState(setup) {
    return createInitialState({
      mapId: setup.config.mapId,
      seed: setup.seed,
      houseRules: setup.config.houseRules,
      players: mapSeatsToMonopolyPlayers(setup.players),
    });
  },
  applyCommand(state, command) {
    return applyCommand(state, command);
  },
  getActingPlayerIds(state) {
    const id = getActingPlayerId(state);
    return id ? [id] : [];
  },
  getLegalCommandTypes(state, playerId) {
    return getLegalCommandTypes(state, playerId);
  },
  isGameOver: getMonopolyGameOver,
  projectStateForPlayer(state) {
    return redactStateForClient(state);
  },
  classifyCommand: classifyMonopolyCommand,
  chooseBotCommand(state, botId) {
    return chooseBotCommand(state, botId);
  },
  chooseTimeoutCommand(state, playerId) {
    return chooseMonopolyTimeoutCommand(state, playerId);
  },
  getTimerPolicy(state) {
    return state.phase === 'AUCTION' || state.pendingTrade !== null
      ? { durationSeconds: 20, allowExtend: true }
      : null;
  },
};
