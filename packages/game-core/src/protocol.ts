import { BOT_PERSONALITIES, ONLINE_EMOTES } from '@bil/shared';
import { z } from 'zod';

/** Unambiguous 32-character alphabet used for 6-character multiplayer room codes. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Zod schema validating a 6-character uppercase multiplayer room code. */
export const RoomCodeSchema = z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);

/** Zod schema validating a lowercase kebab-case game plugin identifier (e.g. 'monopoly', 'uno', 'bau-cua'). */
export const GameIdSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .min(1)
  .max(32);

/** Zod schema validating supported quick-reaction emotes in online rooms. */
export const OnlineEmoteIdSchema = z.enum(ONLINE_EMOTES);

/** Zod schema validating generic room lifecycle phases across all board games. */
export const RoomStatusSchema = z.enum(['lobby', 'playing', 'finished']);

/** Lifecycle status of an online multiplayer room. */
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

const ROOM_SEAT_RUNTIME_FIELDS = {
  isBot: z.boolean(),
  personality: z.enum(BOT_PERSONALITIES).optional(),
  connected: z.boolean(),
  isHost: z.boolean(),
  afkConsecutiveTurns: z.number().int().min(0),
  botTakeover: z.boolean(),
} as const;

const ROOM_TIMING_FIELDS = {
  turnDeadlineMs: z.number().int().nullable(),
  timerExtendedThisTurn: z.boolean(),
  version: z.number().int().min(0),
} as const;

const COMMON_CLIENT_WS_MESSAGES = [
  z.object({
    type: z.literal('ADD_BOT'),
    personality: z.enum(BOT_PERSONALITIES).optional(),
  }),
  z.object({
    type: z.literal('REMOVE_SEAT'),
    playerId: z.string().min(1),
  }),
  z.object({ type: z.literal('START_GAME') }),
  z.object({ type: z.literal('RESUME_CONTROL') }),
  z.object({
    type: z.literal('SEND_EMOTE'),
    emoteId: OnlineEmoteIdSchema,
  }),
  z.object({ type: z.literal('EXTEND_TURN_TIMER') }),
  z.object({ type: z.literal('REMATCH') }),
] as const;

const COMMON_SERVER_WS_MESSAGES = [
  z.object({
    type: z.literal('EMOTE_BROADCAST'),
    playerId: z.string(),
    emoteId: OnlineEmoteIdSchema,
  }),
  z.object({
    type: z.literal('COMMAND_REJECTED'),
    error: z.string(),
    clientSeq: z.number().int().optional(),
  }),
  z.object({
    type: z.literal('ERROR'),
    code: z.string(),
    message: z.string(),
  }),
] as const;

/** Zod schema validating a generic player or bot seat in any platform room. */
export const GenericRoomSeatSchema = z.object({
  seatIndex: z.number().int().min(0),
  playerId: z.string().min(1),
  name: z.string().min(1).max(24),
  avatar: z.string().min(1).max(32),
  color: z.string().min(1).max(32),
  teamId: z.string().min(1).max(24).optional(),
  ...ROOM_SEAT_RUNTIME_FIELDS,
});

/** Runtime seat metadata shared by all games in the generic room engine. */
export type GenericRoomSeat = z.infer<typeof GenericRoomSeatSchema>;

/** Zod schema validating public room preview metadata returned by GET /api/rooms/:code. */
export const GenericRoomPreviewSchema = z.object({
  roomCode: RoomCodeSchema,
  gameId: GameIdSchema,
  status: RoomStatusSchema,
  seatCount: z.number().int().min(0),
  maxSeats: z.number().int().min(1),
  playerNames: z.array(z.string()),
});

/** Public preview summary for a multiplayer room of any registered game. */
export type GenericRoomPreview = z.infer<typeof GenericRoomPreviewSchema>;

/** Zod schema validating POST /api/rooms payload for creating any registered game room. */
export const GenericCreateRoomBodySchema = z.object({
  gameId: GameIdSchema.default('monopoly'),
  hostName: z.string().trim().min(1).max(24).optional(),
  avatar: z.string().trim().min(1).max(32).optional(),
  color: z.string().trim().min(1).max(32).optional(),
  turnTimerSeconds: z.number().int().min(10).max(300).optional(),
  gameConfig: z.unknown().optional(),
});

/** Validated options for creating a generic multiplayer room. */
export type GenericCreateRoomBody = z.infer<typeof GenericCreateRoomBodySchema>;

/** Zod schema validating a redacted room snapshot sent to a specific player or spectator. */
export const GenericRoomSnapshotSchema = z.object({
  roomCode: RoomCodeSchema,
  gameId: GameIdSchema,
  status: RoomStatusSchema,
  turnTimerSeconds: z.number().int().min(10).max(300),
  gameConfig: z.unknown(),
  seats: z.array(GenericRoomSeatSchema).min(1),
  spectatorCount: z.number().int().min(0),
  gameState: z.unknown().nullable(),
  ...ROOM_TIMING_FIELDS,
});

/** Player-projected online room snapshot synchronized between Generic GameRoomDO and clients. */
export type GenericRoomSnapshot = z.infer<typeof GenericRoomSnapshotSchema>;

/** Zod schema validating generic client-to-server WebSocket protocol messages across all games. */
export const GenericClientWsMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('JOIN_ROOM'),
    name: z.string().trim().min(1).max(24),
    avatar: z.string().trim().min(1).max(32).optional(),
    color: z.string().trim().min(1).max(32).optional(),
    seatToken: z.string().optional(),
    asSpectator: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('UPDATE_SEAT'),
    name: z.string().trim().min(1).max(24).optional(),
    avatar: z.string().trim().min(1).max(32).optional(),
    color: z.string().trim().min(1).max(32).optional(),
    teamId: z.string().trim().min(1).max(24).optional(),
  }),
  z.object({
    type: z.literal('UPDATE_ROOM_CONFIG'),
    turnTimerSeconds: z.number().int().min(10).max(300).optional(),
    gameConfig: z.unknown().optional(),
  }),
  z.object({
    type: z.literal('SWITCH_GAME'),
    gameId: GameIdSchema,
    gameConfig: z.unknown().optional(),
  }),
  z.object({
    type: z.literal('DISPATCH_COMMAND'),
    command: z.object({ type: z.string().min(1), playerId: z.string().min(1) }).passthrough(),
    clientSeq: z.number().int().optional(),
  }),
  ...COMMON_CLIENT_WS_MESSAGES,
]);

/** Client-to-server WebSocket protocol message for the generic room engine. */
export type GenericClientWsMessage = z.infer<typeof GenericClientWsMessageSchema>;

/** Zod schema validating generic server-to-client WebSocket protocol messages across all games. */
export const GenericServerWsMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('WELCOME'),
    playerId: z.string().nullable(),
    seatToken: z.string().nullable(),
    isHost: z.boolean(),
    isSpectator: z.boolean(),
    room: GenericRoomSnapshotSchema,
  }),
  z.object({
    type: z.literal('ROOM_SYNC'),
    room: GenericRoomSnapshotSchema,
  }),
  z.object({
    type: z.literal('EVENTS_BROADCAST'),
    events: z.array(z.object({ type: z.string().min(1) }).passthrough()),
    gameState: z.unknown(),
    ...ROOM_TIMING_FIELDS,
  }),
  ...COMMON_SERVER_WS_MESSAGES,
]);

/** Server-to-client WebSocket protocol message for the generic room engine. */
export type GenericServerWsMessage = z.infer<typeof GenericServerWsMessageSchema>;
