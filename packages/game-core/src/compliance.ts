import { clamp, PLAYER_COLORS } from '@bil/shared';
import { GameIdSchema } from './protocol';
import type {
  BaseGameCommand,
  BaseGameEvent,
  GameDefinition,
  MatchPlayerSeat,
  ViewerId,
} from './types';

/** Configuration for automated GameDefinition compliance verification. */
export interface ComplianceOptions<TState, TPlayerView, TCommand extends BaseGameCommand, TConfig> {
  readonly playerCount?: number;
  readonly config?: TConfig;
  readonly fuzzMatches?: number;
  readonly maxCommandsPerMatch?: number;
  readonly baseSeed?: number;
  readonly chooseCommand?: (state: TState, actingPlayerId: string) => TCommand | null;
  readonly checkSecretLeak?: (
    state: TState,
    viewerId: ViewerId,
    projected: TPlayerView,
  ) => string | null;
}

/** Aggregated result returned by verifyGameDefinition after running all platform invariants. */
export interface ComplianceReport {
  readonly ok: boolean;
  readonly gameId: string;
  readonly matchesFuzzed: number;
  readonly totalCommandsApplied: number;
  readonly errors: readonly string[];
}

function buildTestSeats(count: number): MatchPlayerSeat[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: true,
    personality: 'balanced',
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length]!,
  }));
}

function safeJsonClone<T>(value: T): { ok: true; serialized: string; parsed: T } | { ok: false } {
  try {
    const serialized = JSON.stringify(value);
    return { ok: true, serialized, parsed: JSON.parse(serialized) as T };
  } catch {
    return { ok: false };
  }
}

function checkStaticMetadata<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  def: GameDefinition<TState, TPlayerView, TCommand, TEvent, TConfig>,
  config: TConfig,
  playerCount: number,
  errors: string[],
): void {
  if (!GameIdSchema.safeParse(def.id).success) {
    errors.push(`[metadata] Invalid game id "${def.id}".`);
  }
  const { minPlayers, maxPlayers } = def.capabilities;
  if (minPlayers < 1 || maxPlayers < minPlayers) {
    errors.push(`[metadata] Invalid player range [${minPlayers}, ${maxPlayers}].`);
  }
  if (playerCount < minPlayers || playerCount > maxPlayers) {
    errors.push(
      `[metadata] Test playerCount ${playerCount} outside [${minPlayers}, ${maxPlayers}].`,
    );
  }
  const parsedCfg = def.configSchema.safeParse(config);
  if (!parsedCfg.success) {
    errors.push(`[metadata] Config failed configSchema validation: ${parsedCfg.error.message}`);
  }
}

function checkProjections<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  def: GameDefinition<TState, TPlayerView, TCommand, TEvent, TConfig>,
  state: TState,
  events: readonly TEvent[],
  viewers: readonly ViewerId[],
  checkSecretLeak: ComplianceOptions<TState, TPlayerView, TCommand, TConfig>['checkSecretLeak'],
  errors: string[],
): void {
  for (const viewerId of viewers) {
    const projected = def.projectStateForPlayer(state, viewerId);
    if (!safeJsonClone(projected).ok) {
      errors.push(`[projection] Projected state for "${viewerId}" is not JSON-serializable.`);
      continue;
    }
    const leak = checkSecretLeak?.(state, viewerId, projected);
    if (leak) errors.push(`[secret-leak] Viewer "${viewerId}": ${leak}`);

    if (def.projectEventsForPlayer) {
      const projectedEvents = def.projectEventsForPlayer(events, viewerId);
      if (!safeJsonClone(projectedEvents).ok) {
        errors.push(`[projection] Projected events for "${viewerId}" are not JSON-serializable.`);
      }
    }
  }
}

function pickCommand<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  def: GameDefinition<TState, TPlayerView, TCommand, TEvent, TConfig>,
  state: TState,
  actingId: string,
  customChooser?: (state: TState, actingPlayerId: string) => TCommand | null,
): TCommand | null {
  if (customChooser) return customChooser(state, actingId);
  if (def.chooseBotCommand) return def.chooseBotCommand(state, actingId);
  if (def.chooseTimeoutCommand) return def.chooseTimeoutCommand(state, actingId);
  return null;
}

interface ReplayTrace<TCommand> {
  readonly seed: number;
  readonly commands: TCommand[];
  readonly finalSerialized: string;
}

function verifyReplayDeterminism<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  def: GameDefinition<TState, TPlayerView, TCommand, TEvent, TConfig>,
  seats: readonly MatchPlayerSeat[],
  config: TConfig,
  trace: ReplayTrace<TCommand>,
  errors: string[],
): void {
  let state = def.createInitialState({ seed: trace.seed, players: seats, config }).state;
  for (let i = 0; i < trace.commands.length; i++) {
    const res = def.applyCommand(state, trace.commands[i]!, { nowMs: 1_000_000 + i * 1_000 });
    if (!res.ok) {
      errors.push(`[determinism] Replay failed at step ${i} (seed=${trace.seed}): ${res.error}`);
      return;
    }
    state = res.state;
  }
  const cloned = safeJsonClone(state);
  if (!cloned.ok || cloned.serialized !== trace.finalSerialized) {
    errors.push(`[determinism] Replayed state diverged for seed=${trace.seed}.`);
  }
}

interface FuzzStepContext<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
> {
  readonly def: GameDefinition<TState, TPlayerView, TCommand, TEvent, TConfig>;
  readonly seats: readonly MatchPlayerSeat[];
  readonly viewers: readonly ViewerId[];
  readonly config: TConfig;
  readonly maxCommands: number;
  readonly options: ComplianceOptions<TState, TPlayerView, TCommand, TConfig>;
  readonly errors: string[];
}

function applySingleFuzzStep<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  ctx: FuzzStepContext<TState, TPlayerView, TCommand, TEvent, TConfig>,
  state: TState,
  seed: number,
  step: number,
): { nextState: TState; command: TCommand } | null {
  if (ctx.def.isGameOver(state)) return null;
  const actingId = ctx.def.getActingPlayerIds(state)[0];
  if (!actingId) return null;

  const cmd = pickCommand(ctx.def, state, actingId, ctx.options.chooseCommand);
  if (!cmd) return null;

  if (!ctx.def.commandSchema.safeParse(cmd).success) {
    ctx.errors.push(`[schema] Command "${cmd.type}" failed commandSchema (seed=${seed}).`);
    return null;
  }
  const res = ctx.def.applyCommand(state, cmd, { nowMs: 1_000_000 + step * 1_000 });
  if (!res.ok) {
    ctx.errors.push(`[fuzz] Chosen command "${cmd.type}" rejected (seed=${seed}): ${res.error}`);
    return null;
  }
  const cloned = safeJsonClone(res.state);
  if (!cloned.ok) {
    ctx.errors.push(`[serialization] State not JSON-serializable at step ${step} (seed=${seed}).`);
    return null;
  }
  checkProjections(
    ctx.def,
    cloned.parsed,
    res.events,
    ctx.viewers,
    ctx.options.checkSecretLeak,
    ctx.errors,
  );
  return { nextState: cloned.parsed, command: cmd };
}

function runSingleFuzzMatch<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  ctx: FuzzStepContext<TState, TPlayerView, TCommand, TEvent, TConfig>,
  seed: number,
  checkDeterminism: boolean,
): number {
  const init = ctx.def.createInitialState({ seed, players: ctx.seats, config: ctx.config });
  let state = init.state;
  checkProjections(
    ctx.def,
    state,
    init.events,
    ctx.viewers,
    ctx.options.checkSecretLeak,
    ctx.errors,
  );

  const commands: TCommand[] = [];
  for (let step = 0; step < ctx.maxCommands; step++) {
    const applied = applySingleFuzzStep(ctx, state, seed, step);
    if (!applied) break;
    commands.push(applied.command);
    state = applied.nextState;
  }

  if (checkDeterminism) {
    const finalClone = safeJsonClone(state);
    if (finalClone.ok) {
      verifyReplayDeterminism(
        ctx.def,
        ctx.seats,
        ctx.config,
        { seed, commands, finalSerialized: finalClone.serialized },
        ctx.errors,
      );
    }
  }
  return commands.length;
}

/**
 * Run automated platform compliance checks against any GameDefinition plugin.
 * Verifies metadata/schemas, determinism, JSON round-trip serialization, secret projection, and fuzz stability.
 */
export function verifyGameDefinition<
  TState,
  TPlayerView,
  TCommand extends BaseGameCommand,
  TEvent extends BaseGameEvent,
  TConfig,
>(
  def: GameDefinition<TState, TPlayerView, TCommand, TEvent, TConfig>,
  options: ComplianceOptions<TState, TPlayerView, TCommand, TConfig> = {},
): ComplianceReport {
  const errors: string[] = [];
  const config = options.config ?? def.defaultConfig;
  const playerCount =
    options.playerCount ?? clamp(2, def.capabilities.minPlayers, def.capabilities.maxPlayers);
  const fuzzMatches = options.fuzzMatches ?? 10;
  const maxCommands = options.maxCommandsPerMatch ?? 150;
  const baseSeed = options.baseSeed ?? 2026;

  checkStaticMetadata(def, config, playerCount, errors);
  if (errors.length > 0) {
    return { ok: false, gameId: def.id, matchesFuzzed: 0, totalCommandsApplied: 0, errors };
  }

  const seats = buildTestSeats(playerCount);
  const viewers: ViewerId[] = [
    ...seats.map((s) => s.id),
    ...(def.capabilities.supportsSpectators ? (['spectator'] as const) : []),
  ];
  const ctx: FuzzStepContext<TState, TPlayerView, TCommand, TEvent, TConfig> = {
    def,
    seats,
    viewers,
    config,
    maxCommands,
    options,
    errors,
  };

  let totalCommandsApplied = 0;
  for (let m = 0; m < fuzzMatches; m++) {
    totalCommandsApplied += runSingleFuzzMatch(ctx, baseSeed + m * 97, m < 3);
  }

  return {
    ok: errors.length === 0,
    gameId: def.id,
    matchesFuzzed: fuzzMatches,
    totalCommandsApplied,
    errors,
  };
}
