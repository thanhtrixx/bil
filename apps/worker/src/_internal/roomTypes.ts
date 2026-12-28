import {
  type AnyGameDefinition,
  type GenericRoomPreview,
  type GenericRoomSeat,
  type GenericRoomSnapshot,
  ROOM_CODE_ALPHABET,
  type RoomStatus,
  type ViewerId,
} from '@bil/game-core';
import { PLAYER_COLORS, TOKEN_KINDS } from '@bil/shared';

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
/** Number of routine in-game commands buffered between forced SQLite checkpoints. */
export const SQLITE_CHECKPOINT_INTERVAL = 8;
/** Current persisted RoomInternalState schema version (distinct from sync revision `version`). */
export const ROOM_SCHEMA_VERSION = 1;

/** Authoritative persisted generic room state stored in SQLite. */
export interface RoomInternalState {
  schemaVersion?: number;
  roomCode: string;
  gameId: string;
  status: RoomStatus;
  gameConfig: unknown;
  turnTimerSeconds: number;
  seats: GenericRoomSeat[];
  seatTokens: Record<string, string>;
  gameState: unknown | null;
  turnDeadlineMs: number | null;
  timerExtendedThisTurn: boolean;
  version: number;
  lastActivityMs: number;
}

/** Migrate a persisted SQLite room payload forward to ROOM_SCHEMA_VERSION without breaking newer rollbacks. */
export function migrateRoomState(raw: unknown): { room: RoomInternalState; migrated: boolean } {
  if (!isPlainObject(raw)) {
    throw new Error('Invalid persisted room state payload.');
  }
  const current = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;
  if (current >= ROOM_SCHEMA_VERSION) {
    return { room: raw as unknown as RoomInternalState, migrated: false };
  }
  // v0 (legacy pre-schemaVersion rooms) -> v1: attach schemaVersion while preserving sync revision `version`.
  return {
    room: {
      ...(raw as unknown as RoomInternalState),
      schemaVersion: ROOM_SCHEMA_VERSION,
    },
    migrated: true,
  };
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

/** Pick an unused avatar identifier, honoring preferred if still available. */
export function pickUnusedAvatar(seats: readonly GenericRoomSeat[], preferred?: string): string {
  const used = new Set(seats.map((s) => s.avatar));
  if (preferred && !used.has(preferred)) return preferred;
  return TOKEN_KINDS.find((kind) => !used.has(kind)) ?? preferred ?? TOKEN_KINDS[0];
}

/** Pick an unused player color hex string, honoring preferred if still available. */
export function pickUnusedColor(seats: readonly GenericRoomSeat[], preferred?: string): string {
  const used = new Set(seats.map((s) => s.color));
  if (preferred && !used.has(preferred)) return preferred;
  return PLAYER_COLORS.find((color) => !used.has(color)) ?? preferred ?? PLAYER_COLORS[0];
}

/** Find a seat in the room by playerId, or undefined if not seated. */
export function findSeat(room: RoomInternalState, playerId: string): GenericRoomSeat | undefined {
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeConfigPatch(
  base: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, patchVal] of Object.entries(patch)) {
    const baseVal = base[key];
    merged[key] =
      isPlainObject(baseVal) && isPlainObject(patchVal) ? { ...baseVal, ...patchVal } : patchVal;
  }
  return merged;
}

/** Resolve and validate a game configuration patch against the game's Zod configSchema. */
export function resolveValidatedConfig(
  def: AnyGameDefinition,
  rawPatch: unknown,
  baseConfig?: unknown,
): { ok: true; config: unknown } | { ok: false; code: string; message: string } {
  if (rawPatch === undefined && baseConfig === undefined) {
    return { ok: true, config: def.defaultConfig };
  }

  let candidate: unknown = rawPatch;
  if (baseConfig !== undefined) {
    if (rawPatch === undefined) {
      candidate = baseConfig;
    } else if (isPlainObject(baseConfig) && isPlainObject(rawPatch)) {
      candidate = mergeConfigPatch(baseConfig, rawPatch);
    }
  }

  const parsed = def.configSchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, code: 'INVALID_CONFIG', message: parsed.error.message };
  }
  return { ok: true, config: parsed.data };
}

/** Build a viewer-projected GenericRoomSnapshot using the game's state projector. */
export function toProjectedSnapshot(
  room: RoomInternalState,
  def: AnyGameDefinition,
  viewerId: ViewerId,
  spectatorCount: number,
): GenericRoomSnapshot {
  return {
    roomCode: room.roomCode,
    gameId: room.gameId,
    status: room.status,
    turnTimerSeconds: room.turnTimerSeconds,
    gameConfig: room.gameConfig,
    seats: room.seats,
    spectatorCount,
    gameState: room.gameState !== null ? def.projectStateForPlayer(room.gameState, viewerId) : null,
    turnDeadlineMs: room.turnDeadlineMs,
    timerExtendedThisTurn: room.timerExtendedThisTurn,
    version: room.version,
  };
}

/** Build a lightweight GenericRoomPreview summary for GET /api/rooms/:code. */
export function toRoomPreview(room: RoomInternalState, def: AnyGameDefinition): GenericRoomPreview {
  return {
    roomCode: room.roomCode,
    gameId: room.gameId,
    status: room.status,
    seatCount: room.seats.length,
    maxSeats: def.capabilities.maxPlayers,
    playerNames: room.seats.map((s) => s.name),
  };
}
