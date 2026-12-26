import {
  type CreateRoomBody,
  type GameState,
  type HouseRulesConfig,
  type MapId,
  PLAYER_COLORS,
  ROOM_CODE_ALPHABET,
  type RoomPreview,
  type RoomSeat,
  type RoomSnapshot,
  redactStateForClient,
  TOKEN_KINDS,
  type TokenKind,
} from '@bil/engine';

export type { CreateRoomBody, RoomPreview };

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

/** Discriminated result returned by room state transition helpers. */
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

/** Generate a cryptographically random 32-bit unsigned seed for match RNG. */
export function generateCryptoSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 1;
}

/** Pick an unused board token kind, honoring preferred if still available. */
export function pickUnusedToken(seats: readonly RoomSeat[], preferred?: TokenKind): TokenKind {
  const used = new Set(seats.map((s) => s.token));
  if (preferred && !used.has(preferred)) return preferred;
  return TOKEN_KINDS.find((t) => !used.has(t)) ?? preferred ?? 'tophat';
}

/** Pick an unused player color hex string, honoring preferred if still available. */
export function pickUnusedColor(seats: readonly RoomSeat[], preferred?: string): string {
  const used = new Set(seats.map((s) => s.color));
  if (preferred && !used.has(preferred)) return preferred;
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? preferred ?? '#ef4444';
}

/** Find a seat in the room by playerId, or undefined if not seated. */
export function findSeat(room: RoomInternalState, playerId: string): RoomSeat | undefined {
  return room.seats.find((s) => s.playerId === playerId);
}

/** Validate that actorId is the room host and the room is currently in the lobby phase. */
export function requireHostLobby(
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
