import type { BotPersonality } from '@bil/shared';
import type { z } from 'zod';

/** High-level genre classification for catalog filtering and platform defaults. */
export type GameGenre = 'strategy' | 'card' | 'social' | 'party';

/** Turn coordination pattern supported by the generic room engine. */
export type TurnMode = 'sequential' | 'simultaneous' | 'realtime';

/** Command category informing timer preservation and out-of-turn validation. */
export type CommandClassification = 'turn-action' | 'management' | 'interrupt';

/** Viewer identity passed to state/event projection ('spectator' receives public-only views). */
export type ViewerId = string | 'spectator';

/** Static metadata declaring what platform capabilities a game plugin requires or supports. */
export interface GameCapabilities {
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly turnMode: TurnMode;
  readonly hasHiddenInfo: boolean;
  readonly supportsBots: boolean;
  readonly supportsSpectators: boolean;
}

/** Player seat descriptor passed into GameDefinition.createInitialState. */
export interface MatchPlayerSeat {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly personality?: BotPersonality;
  readonly color: string;
  readonly avatar?: string;
  readonly teamId?: string;
}

/** Input payload used to deterministically initialize a match of any game plugin. */
export interface MatchSetup<TConfig = unknown> {
  readonly seed: number;
  readonly players: readonly MatchPlayerSeat[];
  readonly config: TConfig;
}

/** Minimal command shape every game plugin command must satisfy. */
export interface BaseGameCommand {
  readonly type: string;
  readonly playerId: string;
}

/** Minimal domain event shape every game plugin event must satisfy. */
export interface BaseGameEvent {
  readonly type: string;
}

/** Execution context injected by the runtime (room or local runner) when applying commands. */
export interface CommandContext {
  readonly nowMs: number;
}

/** Discriminated state transition result returned by createInitialState and applyCommand. */
export type TransitionResult<TState, TEvent extends BaseGameEvent = BaseGameEvent> =
  | { readonly ok: true; readonly state: TState; readonly events: readonly TEvent[] }
  | { readonly ok: false; readonly error: string };

/** Structured end-of-match outcome returned when a game reaches a terminal state. */
export interface GameOverResult {
  readonly winnerIds: readonly string[];
  readonly reason: string;
  readonly scores?: Readonly<Record<string, number>>;
}

/** Optional per-phase timer instruction emitted by a game plugin for the room engine. */
export interface TimerPolicy {
  readonly durationSeconds: number;
  readonly allowExtend: boolean;
  /** When true, the room waits the full duration then triggers timeout without charging AFK strikes. */
  readonly autoAdvance?: boolean;
}

/** Normalized public player summary mapped from MatchPlayerSeat for game engines. */
export interface MatchPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly avatar: string;
  readonly color: string;
  readonly isBot: boolean;
}

/**
 * Core plugin contract every board/card/party game implements.
 * One pure deterministic definition runs identically offline, in Cloudflare Durable Objects, and in tests.
 */
export interface GameDefinition<
  TState = unknown,
  TPlayerView = unknown,
  TCommand extends BaseGameCommand = BaseGameCommand,
  TEvent extends BaseGameEvent = BaseGameEvent,
  TConfig = unknown,
> {
  readonly id: string;
  readonly version: number;
  readonly genre: GameGenre;
  readonly capabilities: GameCapabilities;
  readonly configSchema: z.ZodType<TConfig>;
  readonly commandSchema: z.ZodType<TCommand>;
  readonly defaultConfig: TConfig;

  createInitialState(setup: MatchSetup<TConfig>): { state: TState; events: readonly TEvent[] };
  applyCommand(
    state: TState,
    command: TCommand,
    ctx: CommandContext,
  ): TransitionResult<TState, TEvent>;
  getActingPlayerIds(state: TState): readonly string[];
  getLegalCommandTypes(state: TState, playerId: string): readonly string[];
  isGameOver(state: TState): GameOverResult | null;

  projectStateForPlayer(state: TState, viewerId: ViewerId): TPlayerView;
  projectEventsForPlayer?(events: readonly TEvent[], viewerId: ViewerId): readonly TEvent[];

  classifyCommand?(command: TCommand): CommandClassification;
  chooseBotCommand?(state: TState, botId: string): TCommand | null;
  chooseTimeoutCommand?(state: TState, playerId: string): TCommand | null;
  getTimerPolicy?(state: TState, config: TConfig): TimerPolicy | null;
}

/** Type-erased GameDefinition alias used by registries and generic multiplayer room hosts. */
// biome-ignore lint/suspicious/noExplicitAny: Registry stores heterogeneous strongly-typed GameDefinition plugins.
export type AnyGameDefinition = GameDefinition<any, any, any, any, any>;
