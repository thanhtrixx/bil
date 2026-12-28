import { TOKEN_KINDS } from '@bil/shared';
import { GameIdSchema } from './protocol';
import type { AnyGameDefinition, MatchPlayerSeat, MatchPlayerSummary } from './types';

/** Map MatchPlayerSeat inputs into normalized public player summaries with fallback avatars. */
export function mapMatchPlayers(seats: readonly MatchPlayerSeat[]): {
  players: MatchPlayerSummary[];
  playerIds: string[];
} {
  const players: MatchPlayerSummary[] = seats.map((seat, idx) => ({
    id: seat.id,
    name: seat.name,
    avatar: seat.avatar ?? TOKEN_KINDS[idx % TOKEN_KINDS.length]!,
    color: seat.color,
    isBot: seat.isBot,
  }));
  return { players, playerIds: players.map((p) => p.id) };
}

/** Lookup registry holding all active GameDefinition plugins by gameId. */
export interface GameRegistry {
  register(definition: AnyGameDefinition): void;
  get(gameId: string): AnyGameDefinition | undefined;
  require(gameId: string): AnyGameDefinition;
  has(gameId: string): boolean;
  ids(): string[];
  list(): AnyGameDefinition[];
}

/** Create a GameRegistry pre-populated with optional GameDefinition plugins, rejecting duplicate or invalid IDs. */
export function createGameRegistry(definitions: readonly AnyGameDefinition[] = []): GameRegistry {
  const byId = new Map<string, AnyGameDefinition>();

  const register = (definition: AnyGameDefinition): void => {
    const parsedId = GameIdSchema.safeParse(definition.id);
    if (!parsedId.success) {
      throw new Error(`Invalid gameId "${definition.id}": must be lowercase kebab-case.`);
    }
    if (byId.has(definition.id)) {
      throw new Error(`Duplicate gameId "${definition.id}" in GameRegistry.`);
    }
    byId.set(definition.id, definition);
  };

  for (const def of definitions) register(def);

  return {
    register,
    get: (gameId) => byId.get(gameId),
    require: (gameId) => {
      const found = byId.get(gameId);
      if (!found) throw new Error(`Unknown gameId "${gameId}".`);
      return found;
    },
    has: (gameId) => byId.has(gameId),
    ids: () => Array.from(byId.keys()),
    list: () => Array.from(byId.values()),
  };
}
