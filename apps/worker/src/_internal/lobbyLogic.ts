import type { AnyGameDefinition, GenericCreateRoomBody, GenericRoomSeat } from '@bil/game-core';
import { BOT_PERSONALITIES, type BotPersonality, PLAYER_COLORS, TOKEN_KINDS } from '@bil/shared';
import {
  DEFAULT_TURN_TIMER_SECONDS,
  findSeat,
  generateSeatToken,
  pickUnusedAvatar,
  pickUnusedColor,
  ROOM_SCHEMA_VERSION,
  type RoomActionResult,
  type RoomInternalState,
  requireHostLobby,
  resolveValidatedConfig,
} from './roomTypes';

interface BuildSeatParams {
  seatIndex: number;
  playerId: string;
  name: string;
  avatar: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
  personality?: BotPersonality;
}

function buildSeat(params: BuildSeatParams): GenericRoomSeat {
  const { personality, ...base } = params;
  return {
    ...base,
    ...(personality !== undefined ? { personality } : {}),
    afkConsecutiveTurns: 0,
    botTakeover: false,
  };
}

function checkRoomCapacity(
  room: RoomInternalState,
  maxPlayers: number,
): { ok: false; code: string; message: string } | null {
  if (room.seats.length >= maxPlayers) {
    return {
      ok: false,
      code: 'ROOM_FULL',
      message: `Room is full (max ${maxPlayers} players).`,
    };
  }
  return null;
}

function resetSeatAfk(seats: readonly GenericRoomSeat[]): GenericRoomSeat[] {
  return seats.map((s) => ({ ...s, afkConsecutiveTurns: 0, botTakeover: false }));
}

function resetRoomToLobby(
  room: RoomInternalState,
  nowMs: number,
  overrides?: Pick<RoomInternalState, 'gameId' | 'gameConfig'>,
): RoomInternalState {
  return {
    ...room,
    ...overrides,
    status: 'lobby',
    seats: resetSeatAfk(room.seats),
    gameState: null,
    turnDeadlineMs: null,
    timerExtendedThisTurn: false,
    version: room.version + 1,
    lastActivityMs: nowMs,
  };
}

function reconnectSeat(
  room: RoomInternalState,
  seatToken: string,
  nowMs: number,
): RoomActionResult<{ playerId: string; seatToken: string; isHost: boolean }> {
  const entry = Object.entries(room.seatTokens).find(([, tok]) => tok === seatToken);
  if (!entry) {
    return { ok: false, code: 'INVALID_SEAT_TOKEN', message: 'Invalid or expired seat token.' };
  }
  const [playerId, matchedToken] = entry;
  const seat = findSeat(room, playerId);
  if (!seat) {
    return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat no longer exists.' };
  }
  const seats = room.seats.map((s) => (s.playerId === playerId ? { ...s, connected: true } : s));
  return {
    ok: true,
    room: { ...room, seats, version: room.version + 1, lastActivityMs: nowMs },
    playerId,
    seatToken: matchedToken,
    isHost: seat.isHost,
  };
}

/** Create a fresh lobby RoomInternalState for the given game plugin with the host seated at index 0. */
export function createInitialRoom(
  roomCode: string,
  options: GenericCreateRoomBody,
  def: AnyGameDefinition,
  nowMs: number,
): RoomActionResult<{ hostPlayerId: string; hostSeatToken: string }> {
  const resolved = resolveValidatedConfig(def, options.gameConfig);
  if (!resolved.ok) return resolved;

  const hostPlayerId = `p-${crypto.randomUUID().slice(0, 8)}`;
  const hostSeatToken = generateSeatToken();
  const hostSeat = buildSeat({
    seatIndex: 0,
    playerId: hostPlayerId,
    name: options.hostName ?? 'Host',
    avatar: options.avatar ?? TOKEN_KINDS[0],
    color: options.color ?? PLAYER_COLORS[0],
    isBot: false,
    connected: false,
    isHost: true,
  });

  return {
    ok: true,
    room: {
      schemaVersion: ROOM_SCHEMA_VERSION,
      roomCode,
      gameId: def.id,
      status: 'lobby',
      gameConfig: resolved.config,
      turnTimerSeconds: options.turnTimerSeconds ?? DEFAULT_TURN_TIMER_SECONDS,
      seats: [hostSeat],
      seatTokens: { [hostPlayerId]: hostSeatToken },
      gameState: null,
      turnDeadlineMs: null,
      timerExtendedThisTurn: false,
      version: 1,
      lastActivityMs: nowMs,
    },
    hostPlayerId,
    hostSeatToken,
  };
}

/** Join a room as a new seated player or reconnect using an existing seatToken. */
export function joinRoom(
  room: RoomInternalState,
  def: AnyGameDefinition,
  payload: { name: string; avatar?: string; color?: string; seatToken?: string },
  nowMs: number,
): RoomActionResult<{ playerId: string; seatToken: string; isHost: boolean }> {
  if (payload.seatToken) {
    return reconnectSeat(room, payload.seatToken, nowMs);
  }
  if (room.status !== 'lobby') {
    return { ok: false, code: 'ROOM_STARTED', message: 'Match has already started.' };
  }
  const capacityErr = checkRoomCapacity(room, def.capabilities.maxPlayers);
  if (capacityErr) return capacityErr;

  const playerId = `p-${crypto.randomUUID().slice(0, 8)}`;
  const seatToken = generateSeatToken();
  const newSeat = buildSeat({
    seatIndex: room.seats.length,
    playerId,
    name: payload.name.trim(),
    avatar: pickUnusedAvatar(room.seats, payload.avatar),
    color: pickUnusedColor(room.seats, payload.color),
    isBot: false,
    connected: true,
    isHost: false,
  });

  return {
    ok: true,
    room: {
      ...room,
      seats: [...room.seats, newSeat],
      seatTokens: { ...room.seatTokens, [playerId]: seatToken },
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
    playerId,
    seatToken,
    isHost: false,
  };
}

/** Update a player's own name, avatar, color, or teamId while in the lobby. */
export function updateSeat(
  room: RoomInternalState,
  playerId: string,
  payload: { name?: string; avatar?: string; color?: string; teamId?: string },
  nowMs: number,
): RoomActionResult {
  if (room.status !== 'lobby') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot edit seat after game starts.' };
  }
  if (!findSeat(room, playerId)) {
    return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat not found.' };
  }
  const seats = room.seats.map((s) =>
    s.playerId === playerId
      ? {
          ...s,
          name: payload.name?.trim() || s.name,
          avatar: payload.avatar ?? s.avatar,
          color: payload.color ?? s.color,
          teamId: payload.teamId ?? s.teamId,
        }
      : s,
  );
  return {
    ok: true,
    room: { ...room, seats, version: room.version + 1, lastActivityMs: nowMs },
  };
}

/** Update turn timer or validated gameConfig patch while in the lobby (host only). */
export function updateRoomConfig(
  room: RoomInternalState,
  def: AnyGameDefinition,
  actorId: string,
  payload: { turnTimerSeconds?: number; gameConfig?: unknown },
  nowMs: number,
): RoomActionResult {
  const err = requireHostLobby(room, actorId);
  if (err) return err;

  let nextConfig = room.gameConfig;
  if (payload.gameConfig !== undefined) {
    const resolved = resolveValidatedConfig(def, payload.gameConfig, room.gameConfig);
    if (!resolved.ok) return resolved;
    nextConfig = resolved.config;
  }

  return {
    ok: true,
    room: {
      ...room,
      gameConfig: nextConfig,
      turnTimerSeconds: payload.turnTimerSeconds ?? room.turnTimerSeconds,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Switch the room to another registered game plugin in lobby or after finish (host only). */
export function switchRoomGame(
  room: RoomInternalState,
  targetDef: AnyGameDefinition,
  actorId: string,
  rawConfig: unknown,
  nowMs: number,
): RoomActionResult {
  const seat = findSeat(room, actorId);
  if (!seat?.isHost) {
    return { ok: false, code: 'FORBIDDEN', message: 'Only the host can switch games.' };
  }
  if (room.status !== 'lobby' && room.status !== 'finished') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot switch games during a match.' };
  }
  if (room.seats.length > targetDef.capabilities.maxPlayers) {
    return {
      ok: false,
      code: 'TOO_MANY_PLAYERS',
      message: `Target game supports at most ${targetDef.capabilities.maxPlayers} players.`,
    };
  }
  const resolved = resolveValidatedConfig(targetDef, rawConfig);
  if (!resolved.ok) return resolved;

  return {
    ok: true,
    room: resetRoomToLobby(room, nowMs, { gameId: targetDef.id, gameConfig: resolved.config }),
  };
}

/** Add an AI bot seat to the lobby if supported by the active game plugin (host only). */
export function addBotSeat(
  room: RoomInternalState,
  def: AnyGameDefinition,
  actorId: string,
  personality: BotPersonality | undefined,
  nowMs: number,
): RoomActionResult {
  const err = requireHostLobby(room, actorId);
  if (err) return err;
  if (!def.capabilities.supportsBots) {
    return { ok: false, code: 'BOTS_DISABLED', message: 'Bots are not supported for this game.' };
  }
  const capacityErr = checkRoomCapacity(room, def.capabilities.maxPlayers);
  if (capacityErr) return capacityErr;

  const botCount = room.seats.filter((s) => s.isBot).length;
  const botSeat = buildSeat({
    seatIndex: room.seats.length,
    playerId: `bot-${crypto.randomUUID().slice(0, 8)}`,
    name: `Bot ${botCount + 1}`,
    avatar: pickUnusedAvatar(room.seats),
    color: pickUnusedColor(room.seats),
    isBot: true,
    personality: personality ?? BOT_PERSONALITIES[botCount % BOT_PERSONALITIES.length]!,
    connected: true,
    isHost: false,
  });

  return {
    ok: true,
    room: {
      ...room,
      seats: [...room.seats, botSeat],
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Remove a non-host seat from the lobby (host only). */
export function removeSeat(
  room: RoomInternalState,
  actorId: string,
  targetPlayerId: string,
  nowMs: number,
): RoomActionResult {
  const err = requireHostLobby(room, actorId);
  if (err) return err;
  if (targetPlayerId === actorId) {
    return { ok: false, code: 'INVALID_TARGET', message: 'Host cannot remove themselves.' };
  }
  if (!findSeat(room, targetPlayerId)) {
    return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Target seat not found.' };
  }

  const seats = room.seats
    .filter((s) => s.playerId !== targetPlayerId)
    .map((s, idx) => ({ ...s, seatIndex: idx }));
  const { [targetPlayerId]: _removed, ...restTokens } = room.seatTokens;

  return {
    ok: true,
    room: {
      ...room,
      seats,
      seatTokens: restTokens,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Mark a seat's connection status without mutating game state. */
export function setSeatConnected(
  room: RoomInternalState,
  playerId: string,
  connected: boolean,
  nowMs: number,
): RoomInternalState {
  const seats = room.seats.map((s) => (s.playerId === playerId ? { ...s, connected } : s));
  return { ...room, seats, version: room.version + 1, lastActivityMs: nowMs };
}

/** Return the room to lobby state for a rematch (host only, finished only). */
export function rematchRoom(
  room: RoomInternalState,
  actorId: string,
  nowMs: number,
): RoomActionResult {
  const seat = findSeat(room, actorId);
  if (!seat?.isHost) {
    return { ok: false, code: 'FORBIDDEN', message: 'Only the host can start a rematch.' };
  }
  if (room.status !== 'finished') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Match is not finished yet.' };
  }

  return {
    ok: true,
    room: resetRoomToLobby(room, nowMs),
  };
}
