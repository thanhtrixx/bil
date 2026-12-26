import {
  applyCommand,
  createInitialState,
  type DomainEvent,
  type GameCommand,
  type GameState,
  getActingPlayerId,
  type RoomSeat,
} from '@bil/engine';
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
const FAST_RESPONSE_TIMER_CAP_SECONDS = 20;

const MANAGEMENT_COMMANDS = new Set<GameCommand['type']>([
  'BUILD_HOUSE',
  'SELL_HOUSE',
  'MORTGAGE_PROPERTY',
  'UNMORTGAGE_PROPERTY',
  'UPDATE_TRADE_PREFERENCES',
]);

function computeNextDeadline(
  room: RoomInternalState,
  state: GameState,
  nowMs: number,
): number | null {
  if (state.phase === 'GAME_OVER') return null;
  const actingId = getActingPlayerId(state);
  if (!actingId) return null;
  const seat = findSeat(room, actingId);
  if (!seat || seat.isBot || seat.botTakeover) return null;
  const isFastDecision = state.phase === 'AUCTION' || state.pendingTrade !== null;
  const seconds = isFastDecision
    ? Math.min(room.turnTimerSeconds, FAST_RESPONSE_TIMER_CAP_SECONDS)
    : room.turnTimerSeconds;
  return nowMs + seconds * 1000;
}

function advanceRoomAfterCommand(
  room: RoomInternalState,
  seats: RoomSeat[],
  prevState: GameState,
  nextState: GameState,
  commandType: GameCommand['type'],
  nowMs: number,
): RoomInternalState {
  const nextStatus = nextState.phase === 'GAME_OVER' ? 'finished' : 'playing';
  const sameActor = getActingPlayerId(prevState) === getActingPlayerId(nextState);
  const sameTurn = prevState.turnNumber === nextState.turnNumber;
  const preserveTimer =
    sameActor &&
    sameTurn &&
    prevState.phase === nextState.phase &&
    MANAGEMENT_COMMANDS.has(commandType) &&
    room.turnDeadlineMs !== null;

  const nextRoomBase: RoomInternalState = {
    ...room,
    status: nextStatus,
    seats,
    gameState: nextState,
    timerExtendedThisTurn: sameActor && sameTurn ? room.timerExtendedThisTurn : false,
    version: room.version + 1,
    lastActivityMs: nowMs,
  };
  return {
    ...nextRoomBase,
    turnDeadlineMs: preserveTimer
      ? room.turnDeadlineMs
      : computeNextDeadline(nextRoomBase, nextState, nowMs),
  };
}

/** Start the Monopoly match from the lobby (host only, requires >= 2 seats). */
export function startGame(
  room: RoomInternalState,
  actorId: string,
  nowMs: number,
): RoomActionResult<{ events: DomainEvent[] }> {
  const err = requireHostLobby(room, actorId);
  if (err) return err;
  if (room.seats.length < 2) {
    return { ok: false, code: 'NOT_ENOUGH_PLAYERS', message: 'At least 2 seats are required.' };
  }

  const { state, events } = createInitialState({
    mapId: room.mapId,
    seed: generateCryptoSeed(),
    houseRules: room.houseRules,
    players: room.seats.map((s) => ({
      id: s.playerId,
      name: s.name,
      isBot: s.isBot,
      personality: s.personality,
      token: s.token,
      color: s.color,
    })),
  });

  const turnDeadlineMs = computeNextDeadline(room, state, nowMs);
  return {
    ok: true,
    room: {
      ...room,
      status: 'playing',
      gameState: state,
      turnDeadlineMs,
      timerExtendedThisTurn: false,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
    events,
  };
}

/** Validate sender authorization and apply a GameCommand to the active match. */
export function dispatchPlayerCommand(
  room: RoomInternalState,
  senderId: string,
  command: GameCommand,
  nowMs: number,
): RoomActionResult<{ events: DomainEvent[]; gameState: GameState }> {
  if (room.status !== 'playing' || !room.gameState) {
    return { ok: false, code: 'NOT_PLAYING', message: 'Game is not in progress.' };
  }
  if (senderId !== command.playerId) {
    return { ok: false, code: 'FORBIDDEN', message: 'Cannot act on behalf of another player.' };
  }
  const seat = findSeat(room, senderId);
  if (!seat || seat.botTakeover) {
    return { ok: false, code: 'BOT_TAKEOVER_ACTIVE', message: 'Resume control before acting.' };
  }

  const result = applyCommand(room.gameState, command);
  if (!result.ok) {
    return { ok: false, code: 'COMMAND_REJECTED', message: result.error };
  }

  const seats = room.seats.map((s) =>
    s.playerId === senderId ? { ...s, afkConsecutiveTurns: 0 } : s,
  );
  return {
    ok: true,
    room: advanceRoomAfterCommand(room, seats, room.gameState, result.state, command.type, nowMs),
    events: result.events,
    gameState: result.state,
  };
}

/** Apply an automated bot or timeout command during alarm() execution. */
export function applyAutomatedCommand(
  room: RoomInternalState,
  actingId: string,
  command: GameCommand,
  isTimeout: boolean,
  nowMs: number,
): RoomActionResult<{ events: DomainEvent[]; gameState: GameState; takeoverTriggered: boolean }> {
  if (!room.gameState) {
    return { ok: false, code: 'NOT_PLAYING', message: 'No active gameState.' };
  }
  const result = applyCommand(room.gameState, command);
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
    room: advanceRoomAfterCommand(room, seats, room.gameState, result.state, command.type, nowMs),
    events: result.events,
    gameState: result.state,
    takeoverTriggered,
  };
}

/** Restore human control for a seat currently under AFK botTakeover. */
export function resumeControl(
  room: RoomInternalState,
  playerId: string,
  nowMs: number,
): RoomActionResult {
  if (room.status !== 'playing' || !room.gameState) {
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
  const actingId = getActingPlayerId(room.gameState);
  const turnDeadlineMs =
    actingId === playerId ? nowMs + room.turnTimerSeconds * 1000 : room.turnDeadlineMs;

  return {
    ok: true,
    room: {
      ...room,
      seats,
      turnDeadlineMs,
      timerExtendedThisTurn: actingId === playerId ? false : room.timerExtendedThisTurn,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Extend the active turn deadline by +15s once per turn for the acting player. */
export function extendTurnTimer(
  room: RoomInternalState,
  playerId: string,
  nowMs: number,
): RoomActionResult {
  if (room.status !== 'playing' || !room.gameState || room.turnDeadlineMs === null) {
    return { ok: false, code: 'NOT_PLAYING', message: 'No active turn timer.' };
  }
  if (getActingPlayerId(room.gameState) !== playerId) {
    return { ok: false, code: 'NOT_ACTING_PLAYER', message: 'Only the acting player can extend.' };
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
