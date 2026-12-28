import type {
  AnyGameDefinition,
  BaseGameCommand,
  BaseGameEvent,
  GenericRoomSeat,
  MatchSetup,
} from '@bil/game-core';
import {
  AFK_TAKEOVER_THRESHOLD,
  findSeat,
  generateCryptoSeed,
  type RoomActionResult,
  type RoomInternalState,
  requireHostLobby,
  TURN_EXTEND_MS,
} from './roomTypes';

const EMOTE_WINDOW_MS = 5_000;
const EMOTE_MAX_IN_WINDOW = 4;

function getActingKey(def: AnyGameDefinition, state: unknown): string {
  return [...def.getActingPlayerIds(state)].sort().join('\0');
}

/** Compute the next authoritative turn deadline for human acting seats, or null if none apply. */
export function computeNextDeadline(
  room: RoomInternalState,
  def: AnyGameDefinition,
  state: unknown,
  nowMs: number,
): number | null {
  if (def.isGameOver(state) !== null) return null;
  const actingIds = def.getActingPlayerIds(state);
  const hasHumanActor = actingIds.some((id) => {
    const seat = findSeat(room, id);
    return seat !== undefined && !seat.isBot && !seat.botTakeover;
  });
  if (!hasHumanActor) return null;

  const policy = def.getTimerPolicy?.(state, room.gameConfig);
  const seconds = policy
    ? Math.min(room.turnTimerSeconds, policy.durationSeconds)
    : room.turnTimerSeconds;
  return nowMs + seconds * 1000;
}

function advanceRoomAfterCommand(
  room: RoomInternalState,
  def: AnyGameDefinition,
  seats: GenericRoomSeat[],
  prevState: unknown,
  nextState: unknown,
  command: BaseGameCommand,
  nowMs: number,
): RoomInternalState {
  const nextStatus = def.isGameOver(nextState) !== null ? 'finished' : 'playing';
  const sameActors = getActingKey(def, prevState) === getActingKey(def, nextState);
  const classification = def.classifyCommand?.(command) ?? 'turn-action';
  const preserveTimer =
    classification !== 'turn-action' &&
    sameActors &&
    room.turnDeadlineMs !== null &&
    nextStatus === 'playing';

  const nextRoomBase: RoomInternalState = {
    ...room,
    status: nextStatus,
    seats,
    gameState: nextState,
    timerExtendedThisTurn: preserveTimer ? room.timerExtendedThisTurn : false,
    version: room.version + 1,
    lastActivityMs: nowMs,
  };
  return {
    ...nextRoomBase,
    turnDeadlineMs: preserveTimer
      ? room.turnDeadlineMs
      : computeNextDeadline(nextRoomBase, def, nextState, nowMs),
  };
}

/** Start a match from the lobby using the active GameDefinition plugin (host only). */
export function startGame(
  room: RoomInternalState,
  def: AnyGameDefinition,
  actorId: string,
  nowMs: number,
): RoomActionResult<{ events: readonly BaseGameEvent[] }> {
  const err = requireHostLobby(room, actorId);
  if (err) return err;
  if (room.seats.length < def.capabilities.minPlayers) {
    return {
      ok: false,
      code: 'NOT_ENOUGH_PLAYERS',
      message: `At least ${def.capabilities.minPlayers} seats are required.`,
    };
  }

  const setup: MatchSetup = {
    seed: generateCryptoSeed(),
    config: room.gameConfig,
    players: room.seats.map((s) => ({
      id: s.playerId,
      name: s.name,
      isBot: s.isBot,
      personality: s.personality,
      color: s.color,
      avatar: s.avatar,
      teamId: s.teamId,
    })),
  };
  const { state, events } = def.createInitialState(setup);
  const turnDeadlineMs = computeNextDeadline(room, def, state, nowMs);

  return {
    ok: true,
    room: {
      ...room,
      status: def.isGameOver(state) !== null ? 'finished' : 'playing',
      gameState: state,
      turnDeadlineMs,
      timerExtendedThisTurn: false,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
    events,
  };
}

/** Validate sender authorization and command schema, then apply it via GameDefinition.applyCommand. */
export function dispatchPlayerCommand(
  room: RoomInternalState,
  def: AnyGameDefinition,
  senderId: string,
  rawCommand: unknown,
  nowMs: number,
): RoomActionResult<{ events: readonly BaseGameEvent[]; gameState: unknown }> {
  if (room.status !== 'playing' || room.gameState === null) {
    return { ok: false, code: 'NOT_PLAYING', message: 'Game is not in progress.' };
  }
  const parsed = def.commandSchema.safeParse(rawCommand);
  if (!parsed.success) {
    return { ok: false, code: 'COMMAND_REJECTED', message: parsed.error.message };
  }
  const command = parsed.data as BaseGameCommand;
  if (senderId !== command.playerId) {
    return { ok: false, code: 'FORBIDDEN', message: 'Cannot act on behalf of another player.' };
  }
  const seat = findSeat(room, senderId);
  if (!seat || seat.botTakeover) {
    return { ok: false, code: 'BOT_TAKEOVER_ACTIVE', message: 'Resume control before acting.' };
  }

  const result = def.applyCommand(room.gameState, command, { nowMs });
  if (!result.ok) {
    return { ok: false, code: 'COMMAND_REJECTED', message: result.error };
  }

  const seats = room.seats.map((s) =>
    s.playerId === senderId ? { ...s, afkConsecutiveTurns: 0 } : s,
  );
  return {
    ok: true,
    room: advanceRoomAfterCommand(room, def, seats, room.gameState, result.state, command, nowMs),
    events: result.events,
    gameState: result.state,
  };
}

/** Apply an automated bot or timeout command during alarm() execution. */
export function applyAutomatedCommand(
  room: RoomInternalState,
  def: AnyGameDefinition,
  actingId: string,
  command: BaseGameCommand,
  isTimeout: boolean,
  nowMs: number,
): RoomActionResult<{
  events: readonly BaseGameEvent[];
  gameState: unknown;
  takeoverTriggered: boolean;
}> {
  if (room.gameState === null) {
    return { ok: false, code: 'NOT_PLAYING', message: 'No active gameState.' };
  }
  const result = def.applyCommand(room.gameState, command, { nowMs });
  if (!result.ok) {
    return { ok: false, code: 'COMMAND_REJECTED', message: result.error };
  }

  let takeoverTriggered = false;
  const seats = room.seats.map((s) => {
    if (s.playerId !== actingId || !isTimeout) return s;
    const nextAfk = s.afkConsecutiveTurns + 1;
    const nextTakeover = nextAfk >= AFK_TAKEOVER_THRESHOLD;
    if (nextTakeover && !s.botTakeover) takeoverTriggered = true;
    return { ...s, afkConsecutiveTurns: nextAfk, botTakeover: nextTakeover };
  });

  return {
    ok: true,
    room: advanceRoomAfterCommand(room, def, seats, room.gameState, result.state, command, nowMs),
    events: result.events,
    gameState: result.state,
    takeoverTriggered,
  };
}

/** Restore human control for a seat currently under AFK botTakeover. */
export function resumeControl(
  room: RoomInternalState,
  def: AnyGameDefinition,
  playerId: string,
  nowMs: number,
): RoomActionResult {
  if (room.status !== 'playing' || room.gameState === null) {
    return { ok: false, code: 'NOT_PLAYING', message: 'Game is not in progress.' };
  }
  const seat = findSeat(room, playerId);
  if (!seat) {
    return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat not found.' };
  }
  if (!seat.botTakeover) {
    return { ok: false, code: 'NOT_TAKEN_OVER', message: 'Seat is not under bot takeover.' };
  }

  const seats = room.seats.map((s) =>
    s.playerId === playerId ? { ...s, botTakeover: false, afkConsecutiveTurns: 0 } : s,
  );
  const isActing = def.getActingPlayerIds(room.gameState).includes(playerId);
  const turnDeadlineMs = isActing ? nowMs + room.turnTimerSeconds * 1000 : room.turnDeadlineMs;

  return {
    ok: true,
    room: {
      ...room,
      seats,
      turnDeadlineMs,
      timerExtendedThisTurn: isActing ? false : room.timerExtendedThisTurn,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Extend the active turn deadline by +15s once per turn when permitted by game TimerPolicy. */
export function extendTurnTimer(
  room: RoomInternalState,
  def: AnyGameDefinition,
  playerId: string,
  nowMs: number,
): RoomActionResult {
  if (room.status !== 'playing' || room.gameState === null || room.turnDeadlineMs === null) {
    return { ok: false, code: 'NOT_PLAYING', message: 'No active turn timer.' };
  }
  if (!def.getActingPlayerIds(room.gameState).includes(playerId)) {
    return { ok: false, code: 'NOT_ACTING_PLAYER', message: 'Only an acting player can extend.' };
  }
  if (def.getTimerPolicy?.(room.gameState, room.gameConfig)?.allowExtend === false) {
    return {
      ok: false,
      code: 'EXTEND_DISABLED',
      message: 'Timer extension is not allowed in this phase.',
    };
  }
  if (room.timerExtendedThisTurn) {
    return { ok: false, code: 'ALREADY_EXTENDED', message: 'Timer already extended this turn.' };
  }

  return {
    ok: true,
    room: {
      ...room,
      turnDeadlineMs: room.turnDeadlineMs + TURN_EXTEND_MS,
      timerExtendedThisTurn: true,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Check and record per-player emote rate limit in memory (4 emotes per 5 seconds). */
export function allowEmote(
  history: Map<string, number[]>,
  playerId: string,
  nowMs: number,
): boolean {
  const recent = (history.get(playerId) ?? []).filter((ts) => nowMs - ts < EMOTE_WINDOW_MS);
  if (recent.length >= EMOTE_MAX_IN_WINDOW) {
    history.set(playerId, recent);
    return false;
  }
  recent.push(nowMs);
  history.set(playerId, recent);
  return true;
}
