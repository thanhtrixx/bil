import {
  BOT_PERSONALITIES,
  type BotPersonality,
  type CreateRoomBody,
  DEFAULT_HOUSE_RULES,
  type HouseRulesConfig,
  type MapId,
  type RoomSeat,
  type TokenKind,
} from '@bil/engine';
import {
  DEFAULT_TURN_TIMER_SECONDS,
  findSeat,
  generateSeatToken,
  pickUnusedColor,
  pickUnusedToken,
  type RoomActionResult,
  type RoomInternalState,
  requireHostLobby,
} from './roomTypes';

/** Create a fresh lobby RoomInternalState with the host seated at index 0. */
export function createInitialRoom(
  roomCode: string,
  options: CreateRoomBody,
  nowMs: number,
): { room: RoomInternalState; hostPlayerId: string; hostSeatToken: string } {
  const hostPlayerId = `p-${crypto.randomUUID().slice(0, 8)}`;
  const hostSeatToken = generateSeatToken();
  const hostSeat: RoomSeat = {
    seatIndex: 0,
    playerId: hostPlayerId,
    name: options.hostName ?? 'Host',
    token: options.token ?? 'tophat',
    color: options.color ?? '#ef4444',
    isBot: false,
    connected: false,
    isHost: true,
    afkConsecutiveTurns: 0,
    botTakeover: false,
  };

  const room: RoomInternalState = {
    roomCode,
    status: 'lobby',
    mapId: options.mapId ?? 'vietnam',
    houseRules: { ...DEFAULT_HOUSE_RULES, ...options.houseRules },
    turnTimerSeconds: options.turnTimerSeconds ?? DEFAULT_TURN_TIMER_SECONDS,
    seats: [hostSeat],
    seatTokens: { [hostPlayerId]: hostSeatToken },
    gameState: null,
    turnDeadlineMs: null,
    timerExtendedThisTurn: false,
    version: 1,
    lastActivityMs: nowMs,
  };

  return { room, hostPlayerId, hostSeatToken };
}

/** Join a room as a new player or reconnect using an existing seatToken. */
export function joinRoom(
  room: RoomInternalState,
  payload: { name: string; token?: TokenKind; color?: string; seatToken?: string },
  nowMs: number,
): RoomActionResult<{ playerId: string; seatToken: string; isHost: boolean }> {
  if (payload.seatToken) {
    const entry = Object.entries(room.seatTokens).find(([, tok]) => tok === payload.seatToken);
    if (!entry) {
      return { ok: false, code: 'INVALID_SEAT_TOKEN', message: 'Invalid or expired seat token.' };
    }
    const [playerId, seatToken] = entry;
    const seat = findSeat(room, playerId);
    if (!seat) {
      return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat no longer exists.' };
    }
    const seats = room.seats.map((s) => (s.playerId === playerId ? { ...s, connected: true } : s));
    return {
      ok: true,
      room: { ...room, seats, version: room.version + 1, lastActivityMs: nowMs },
      playerId,
      seatToken,
      isHost: seat.isHost,
    };
  }

  if (room.status !== 'lobby') {
    return { ok: false, code: 'ROOM_STARTED', message: 'Match has already started.' };
  }
  if (room.seats.length >= 6) {
    return { ok: false, code: 'ROOM_FULL', message: 'Room is full (max 6 players).' };
  }

  const playerId = `p-${crypto.randomUUID().slice(0, 8)}`;
  const seatToken = generateSeatToken();
  const newSeat: RoomSeat = {
    seatIndex: room.seats.length,
    playerId,
    name: payload.name.trim(),
    token: pickUnusedToken(room.seats, payload.token),
    color: pickUnusedColor(room.seats, payload.color),
    isBot: false,
    connected: true,
    isHost: false,
    afkConsecutiveTurns: 0,
    botTakeover: false,
  };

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

/** Update a player's own name, token, or color while in lobby. */
export function updateSeat(
  room: RoomInternalState,
  playerId: string,
  payload: { name?: string; token?: TokenKind; color?: string },
  nowMs: number,
): RoomActionResult {
  if (room.status !== 'lobby') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot edit seat after game starts.' };
  }
  const seat = findSeat(room, playerId);
  if (!seat) {
    return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat not found.' };
  }
  const seats = room.seats.map((s) =>
    s.playerId === playerId
      ? {
          ...s,
          name: payload.name?.trim() || s.name,
          token: payload.token ?? s.token,
          color: payload.color ?? s.color,
        }
      : s,
  );
  return {
    ok: true,
    room: { ...room, seats, version: room.version + 1, lastActivityMs: nowMs },
  };
}

/** Update room map, house rules, or turn timer (host only, lobby only). */
export function updateRoomConfig(
  room: RoomInternalState,
  actorId: string,
  payload: { mapId?: MapId; houseRules?: Partial<HouseRulesConfig>; turnTimerSeconds?: number },
  nowMs: number,
): RoomActionResult {
  const err = requireHostLobby(room, actorId);
  if (err) return err;

  return {
    ok: true,
    room: {
      ...room,
      mapId: payload.mapId ?? room.mapId,
      houseRules: payload.houseRules
        ? { ...room.houseRules, ...payload.houseRules }
        : room.houseRules,
      turnTimerSeconds: payload.turnTimerSeconds ?? room.turnTimerSeconds,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}

/** Add an AI bot seat to the lobby (host only, max 6 seats). */
export function addBotSeat(
  room: RoomInternalState,
  actorId: string,
  personality: BotPersonality | undefined,
  nowMs: number,
): RoomActionResult {
  const err = requireHostLobby(room, actorId);
  if (err) return err;
  if (room.seats.length >= 6) {
    return { ok: false, code: 'ROOM_FULL', message: 'Room is full (max 6 players).' };
  }

  const botCount = room.seats.filter((s) => s.isBot).length;
  const botSeat: RoomSeat = {
    seatIndex: room.seats.length,
    playerId: `bot-${crypto.randomUUID().slice(0, 8)}`,
    name: `Bot ${botCount + 1}`,
    token: pickUnusedToken(room.seats),
    color: pickUnusedColor(room.seats),
    isBot: true,
    personality: personality ?? BOT_PERSONALITIES[botCount % BOT_PERSONALITIES.length]!,
    connected: true,
    isHost: false,
    afkConsecutiveTurns: 0,
    botTakeover: false,
  };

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

  const seats = room.seats.map((s) => ({
    ...s,
    afkConsecutiveTurns: 0,
    botTakeover: false,
  }));

  return {
    ok: true,
    room: {
      ...room,
      status: 'lobby',
      seats,
      gameState: null,
      turnDeadlineMs: null,
      timerExtendedThisTurn: false,
      version: room.version + 1,
      lastActivityMs: nowMs,
    },
  };
}
