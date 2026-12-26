import { z } from 'zod';
import { GameCommandSchema } from './commands';
import {
  BotPersonalitySchema,
  type GameState,
  GameStateSchema,
  HouseRulesConfigSchema,
  MapIdSchema,
  TokenKindSchema,
} from './types';

/** Unambiguous 32-character alphabet used for 6-character multiplayer room codes. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Zod schema validating a 6-character uppercase multiplayer room code. */
export const RoomCodeSchema = z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);

/** Zod schema validating supported quick-reaction emotes in online rooms. */
export const OnlineEmoteIdSchema = z.enum([
  'gg',
  'luck',
  'ouch',
  'deal',
  'hurry',
  'clap',
  'sweat',
  'crown',
]);

/** Zod schema validating a single player or bot seat inside an online room. */
export const RoomSeatSchema = z.object({
  seatIndex: z.number().int().min(0).max(5),
  playerId: z.string(),
  name: z.string().min(1).max(24),
  token: TokenKindSchema,
  color: z.string(),
  isBot: z.boolean(),
  personality: BotPersonalitySchema.optional(),
  connected: z.boolean(),
  isHost: z.boolean(),
  afkConsecutiveTurns: z.number().int().min(0),
  botTakeover: z.boolean(),
});
/** Runtime seat metadata in an online multiplayer room. */
export type RoomSeat = z.infer<typeof RoomSeatSchema>;

/** Zod schema validating the authoritative multiplayer room snapshot. */
export const RoomSnapshotSchema = z.object({
  roomCode: RoomCodeSchema,
  status: z.enum(['lobby', 'playing', 'finished']),
  mapId: MapIdSchema,
  houseRules: HouseRulesConfigSchema,
  turnTimerSeconds: z.number().int().min(15).max(120),
  seats: z.array(RoomSeatSchema).min(1).max(6),
  gameState: GameStateSchema.nullable(),
  turnDeadlineMs: z.number().int().nullable(),
  timerExtendedThisTurn: z.boolean(),
  version: z.number().int().min(0),
});
/** Authoritative online room snapshot synchronized between Cloudflare Durable Object and clients. */
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

/** Zod schema validating all client-to-server WebSocket messages in online rooms. */
export const ClientWsMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('JOIN_ROOM'),
    name: z.string().min(1).max(24),
    token: TokenKindSchema.optional(),
    color: z.string().optional(),
    seatToken: z.string().optional(),
  }),
  z.object({
    type: z.literal('UPDATE_SEAT'),
    name: z.string().min(1).max(24).optional(),
    token: TokenKindSchema.optional(),
    color: z.string().optional(),
  }),
  z.object({
    type: z.literal('UPDATE_ROOM_CONFIG'),
    mapId: MapIdSchema.optional(),
    houseRules: HouseRulesConfigSchema.partial().optional(),
    turnTimerSeconds: z.number().int().min(15).max(120).optional(),
  }),
  z.object({
    type: z.literal('ADD_BOT'),
    personality: BotPersonalitySchema.optional(),
  }),
  z.object({
    type: z.literal('REMOVE_SEAT'),
    playerId: z.string(),
  }),
  z.object({ type: z.literal('START_GAME') }),
  z.object({
    type: z.literal('DISPATCH_COMMAND'),
    command: GameCommandSchema,
    clientSeq: z.number().int().optional(),
  }),
  z.object({ type: z.literal('RESUME_CONTROL') }),
  z.object({
    type: z.literal('SEND_EMOTE'),
    emoteId: OnlineEmoteIdSchema,
  }),
  z.object({ type: z.literal('EXTEND_TURN_TIMER') }),
  z.object({ type: z.literal('REMATCH') }),
]);
/** Client-to-server WebSocket protocol message. */
export type ClientWsMessage = z.infer<typeof ClientWsMessageSchema>;

/** Zod schema validating all server-to-client WebSocket messages in online rooms. */
export const ServerWsMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('WELCOME'),
    playerId: z.string(),
    seatToken: z.string(),
    isHost: z.boolean(),
    room: RoomSnapshotSchema,
  }),
  z.object({
    type: z.literal('ROOM_SYNC'),
    room: RoomSnapshotSchema,
  }),
  z.object({
    type: z.literal('EVENTS_BROADCAST'),
    events: z.array(z.unknown()),
    gameState: GameStateSchema,
    turnDeadlineMs: z.number().int().nullable(),
    timerExtendedThisTurn: z.boolean(),
    version: z.number().int().min(0),
  }),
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
]);
/** Server-to-client WebSocket protocol message. */
export type ServerWsMessage = z.infer<typeof ServerWsMessageSchema>;

/** Strip RNG seed, internal PRNG state, and undealt card decks before sending GameState to clients. */
export function redactStateForClient(state: GameState): GameState {
  return {
    ...state,
    seed: 0,
    rngState: 0,
    chanceDeck: [],
    chestDeck: [],
  };
}
