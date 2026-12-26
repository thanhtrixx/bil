import { z } from 'zod';
import {
  CardDeckTypeSchema,
  ColorGroupSchema,
  LocalizedTextSchema,
  MapIdSchema,
  TradeOfferSchema,
  TradeRejectReasonSchema,
} from './types';

/** Zod discriminated union schema validating all DomainEvents emitted by applyCommand. */
export const DomainEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('GAME_STARTED'), mapId: MapIdSchema, seed: z.number() }),
  z.object({
    type: z.literal('DICE_ROLLED'),
    playerId: z.string(),
    dice: z.tuple([z.number(), z.number()]),
    isDoubles: z.boolean(),
  }),
  z.object({
    type: z.literal('PLAYER_MOVED'),
    playerId: z.string(),
    from: z.number(),
    to: z.number(),
    steps: z.number(),
    passedGo: z.boolean(),
    reason: z.enum(['roll', 'card', 'jail']),
  }),
  z.object({ type: z.literal('PASSED_GO'), playerId: z.string(), amount: z.number() }),
  z.object({
    type: z.literal('PROPERTY_BOUGHT'),
    playerId: z.string(),
    tileIndex: z.number(),
    price: z.number(),
  }),
  z.object({ type: z.literal('AUCTION_STARTED'), tileIndex: z.number() }),
  z.object({
    type: z.literal('AUCTION_BID'),
    playerId: z.string(),
    tileIndex: z.number(),
    amount: z.number(),
  }),
  z.object({ type: z.literal('AUCTION_PASSED'), playerId: z.string(), tileIndex: z.number() }),
  z.object({
    type: z.literal('AUCTION_WON'),
    playerId: z.string(),
    tileIndex: z.number(),
    amount: z.number(),
  }),
  z.object({ type: z.literal('AUCTION_NO_SALE'), tileIndex: z.number() }),
  z.object({
    type: z.literal('RENT_PAID'),
    fromPlayerId: z.string(),
    toPlayerId: z.string(),
    tileIndex: z.number(),
    amount: z.number(),
  }),
  z.object({
    type: z.literal('TAX_PAID'),
    playerId: z.string(),
    tileIndex: z.number(),
    amount: z.number(),
  }),
  z.object({
    type: z.literal('CARD_DRAWN'),
    playerId: z.string(),
    deck: CardDeckTypeSchema,
    cardId: z.string(),
    text: LocalizedTextSchema,
  }),
  z.object({
    type: z.literal('HOUSE_BUILT'),
    playerId: z.string(),
    tileIndex: z.number(),
    houses: z.number(),
    cost: z.number(),
  }),
  z.object({
    type: z.literal('HOUSE_SOLD'),
    playerId: z.string(),
    tileIndex: z.number(),
    houses: z.number(),
    refund: z.number(),
  }),
  z.object({
    type: z.literal('PROPERTY_MORTGAGED'),
    playerId: z.string(),
    tileIndex: z.number(),
    amount: z.number(),
  }),
  z.object({
    type: z.literal('PROPERTY_UNMORTGAGED'),
    playerId: z.string(),
    tileIndex: z.number(),
    cost: z.number(),
  }),
  z.object({
    type: z.literal('SENT_TO_JAIL'),
    playerId: z.string(),
    reason: z.enum(['tile', 'three_doubles', 'card']),
  }),
  z.object({
    type: z.literal('RELEASED_FROM_JAIL'),
    playerId: z.string(),
    method: z.enum(['doubles', 'fine', 'card', 'third_turn_fine']),
  }),
  z.object({
    type: z.literal('TRADE_PROPOSED'),
    fromPlayerId: z.string(),
    toPlayerId: z.string(),
  }),
  z.object({
    type: z.literal('TRADE_ACCEPTED'),
    fromPlayerId: z.string(),
    toPlayerId: z.string(),
    offer: TradeOfferSchema.optional(),
  }),
  z.object({
    type: z.literal('TRADE_REJECTED'),
    fromPlayerId: z.string(),
    toPlayerId: z.string(),
    offer: TradeOfferSchema.optional(),
    reason: TradeRejectReasonSchema.optional(),
  }),
  z.object({
    type: z.literal('TRADE_CANCELLED'),
    fromPlayerId: z.string(),
    toPlayerId: z.string(),
  }),
  z.object({
    type: z.literal('DEBT_CREATED'),
    debtorId: z.string(),
    creditorId: z.string(),
    amount: z.number(),
    reason: z.string(),
  }),
  z.object({
    type: z.literal('DEBT_SETTLED'),
    debtorId: z.string(),
    creditorId: z.string(),
    amount: z.number(),
  }),
  z.object({
    type: z.literal('PLAYER_BANKRUPT'),
    playerId: z.string(),
    creditorId: z.string(),
  }),
  z.object({
    type: z.literal('TURN_ENDED'),
    nextPlayerId: z.string(),
    turnNumber: z.number(),
  }),
  z.object({ type: z.literal('GAME_WON'), winnerId: z.string() }),
  z.object({
    type: z.literal('MONOPOLY_COMPLETED'),
    playerId: z.string(),
    group: ColorGroupSchema,
    tileIndices: z.array(z.number()),
  }),
  z.object({
    type: z.literal('FREE_PARKING_COLLECTED'),
    playerId: z.string(),
    amount: z.number(),
  }),
  z.object({
    type: z.literal('BOT_CHAT'),
    playerId: z.string(),
    mood: z.enum(['buy', 'auction', 'build', 'jail', 'trade', 'rent']),
  }),
]);

/** Immutable domain event emitted by applyCommand to drive 3D animations, audio SFX, and UI feeds. */
export type DomainEvent = z.infer<typeof DomainEventSchema>;
