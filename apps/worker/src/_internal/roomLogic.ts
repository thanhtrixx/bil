import {
  applyCommand,
  type BotPersonality,
  createInitialState,
  DEFAULT_HOUSE_RULES,
  type DomainEvent,
  type GameCommand,
  type GameState,
  getActingPlayerId,
  type HouseRulesConfig,
  type MapId,
  ROOM_CODE_ALPHABET,
  type RoomSeat,
  RoomSeatSchema,
  type RoomSnapshot,
  RoomSnapshotSchema,
  redactStateForClient,
  type TokenKind,
} from '@bil/engine';
import { z } from 'zod';

/** Default turn timer duration in seconds for online rooms. */
export const DEFAULT_TURN_TIMER_SECONDS = 45;
/** Delay in milliseconds before a bot or bot-takeover seat executes its next command. */
export const BOT_TURN_DELAY_MS = 550;
/** Extra milliseconds granted when a player uses EXTEND_TURN_TIMER. */
export const TURN_EXTEND_MS = 15_000;
/** Number of consecutive AFK timeouts before botTakeover activates for a seat. */
export const AFK_TAKEOVER_THRESHOLD = 2;
/** Idle duration (2 hours) after which a lobby or finished room is purged from SQLite. */
export const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000;

const TOKEN_ORDER: readonly TokenKind[] = ['tophat', 'car', 'ship', 'crown', 'rocket', 'gem'];
const COLOR_ORDER: readonly string[] = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#ec4899',
];
const BOT_PERSONALITIES: readonly BotPersonality[] = ['balanced', 'aggressive', 'conservative'];

const EMOTE_WINDOW_MS = 5_000;
const EMOTE_MAX_IN_WINDOW = 4;

const MapIdSchema = RoomSnapshotSchema.shape.mapId;
const HouseRulesConfigSchema = RoomSnapshotSchema.shape.houseRules;
const TokenKindSchema = RoomSeatSchema.shape.token;

/** Zod schema validating POST /api/rooms request body. */
export const CreateRoomBodySchema = z.object({
  hostName: z.string().trim().min(1).max(24).optional(),
  mapId: MapIdSchema.optional(),
  houseRules: HouseRulesConfigSchema.partial().optional(),
  turnTimerSeconds: z.number().int().min(15).max(120).optional(),
  token: TokenKindSchema.optional(),
  color: z.string().trim().min(1).max(32).optional(),
});

/** Validated options for creating a new online room. */
export type CreateRoomBody = z.infer<typeof CreateRoomBodySchema>;

/** Authoritative persisted room state stored in SQLite. */
export interface RoomInternalState {
  roomCode: string;
  status: 'lobby' | 'playing' | 'finished';
  mapId: MapId;
  houseRules: HouseRulesConfig;
  turnTimerSeconds: number;
  seats: RoomSeat[];
  seatTokens: Record<string, string>;
  gameState: GameState | null;
  turnDeadlineMs: number | null;
  timerExtendedThisTurn: boolean;
  version: number;
  lastActivityMs: number;
}

/** Public room preview returned by GET /api/rooms/:code. */
export interface RoomPreview {
  roomCode: string;
  status: 'lobby' | 'playing' | 'finished';
  mapId: MapId;
  seatCount: number;
  maxSeats: number;
  playerNames: string[];
}

export type RoomActionResult<T = object> =
  ({ ok: true; room: RoomInternalState } & T) | { ok: false; code: string; message: string };

/** Generate a cryptographically random 6-character room code using ROOM_CODE_ALPHABET. */
export function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) {
    code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length]!;
  }
  return code;
}

/** Generate a cryptographically random seat reconnect token. */
export function generateSeatToken(): string {
  return crypto.randomUUID();
}

function generateCryptoSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 1;
}

function pickUnusedToken(seats: readonly RoomSeat[], preferred?: TokenKind): TokenKind {
  const used = new Set(seats.map((s) => s.token));
  if (preferred && !used.has(preferred)) return preferred;
  return TOKEN_ORDER.find((t) => !used.has(t)) ?? preferred ?? 'tophat';
}

function pickUnusedColor(seats: readonly RoomSeat[], preferred?: string): string {
  const used = new Set(seats.map((s) => s.color));
  if (preferred && !used.has(preferred)) return preferred;
  return COLOR_ORDER.find((c) => !used.has(c)) ?? preferred ?? '#ef4444';
}

function findSeat(room: RoomInternalState, playerId: string): RoomSeat | undefined {
  return room.seats.find((s) => s.playerId === playerId);
}

function requireHostLobby(
  room: RoomInternalState,
  actorId: string,
): { ok: false; code: string; message: string } | null {
  const seat = findSeat(room, actorId);
  if (!seat?.isHost) {
    return { ok: false, code: 'FORBIDDEN', message: 'Only the host can perform this action.' };
  }
  if (room.status !== 'lobby') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Action is only allowed in the lobby.' };
  }
  return null;
}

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

/** Build a client-safe RoomSnapshot with RNG seed and undealt decks stripped. */
export function toRedactedSnapshot(room: RoomInternalState): RoomSnapshot {
  return {
    roomCode: room.roomCode,
    status: room.status,
    mapId: room.mapId,
    houseRules: room.houseRules,
    turnTimerSeconds: room.turnTimerSeconds,
    seats: room.seats,
    gameState: room.gameState ? redactStateForClient(room.gameState) : null,
    turnDeadlineMs: room.turnDeadlineMs,
    timerExtendedThisTurn: room.timerExtendedThisTurn,
    version: room.version,
  };
}

/** Build a lightweight preview summary for GET /api/rooms/:code. */
export function toRoomPreview(room: RoomInternalState): RoomPreview {
  return {
    roomCode: room.roomCode,
    status: room.status,
    mapId: room.mapId,
    seatCount: room.seats.length,
    maxSeats: 6,
    playerNames: room.seats.map((s) => s.name),
  };
}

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
