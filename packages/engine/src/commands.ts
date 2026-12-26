import { z } from 'zod';
import { TradeOfferSchema, TradeRejectReasonSchema } from './types';

/** Zod discriminated union schema validating all legal Monopoly player/bot commands. */
export const GameCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ROLL_DICE'), playerId: z.string() }),
  z.object({ type: z.literal('PAY_JAIL_FINE'), playerId: z.string() }),
  z.object({ type: z.literal('USE_JAIL_CARD'), playerId: z.string() }),
  z.object({ type: z.literal('BUY_PROPERTY'), playerId: z.string() }),
  z.object({ type: z.literal('DECLINE_PROPERTY'), playerId: z.string() }),
  z.object({
    type: z.literal('PLACE_BID'),
    playerId: z.string(),
    amount: z.number().int().positive(),
  }),
  z.object({ type: z.literal('PASS_AUCTION'), playerId: z.string() }),
  z.object({
    type: z.literal('BUILD_HOUSE'),
    playerId: z.string(),
    tileIndex: z.number().int().min(0).max(39),
  }),
  z.object({
    type: z.literal('SELL_HOUSE'),
    playerId: z.string(),
    tileIndex: z.number().int().min(0).max(39),
  }),
  z.object({
    type: z.literal('MORTGAGE_PROPERTY'),
    playerId: z.string(),
    tileIndex: z.number().int().min(0).max(39),
  }),
  z.object({
    type: z.literal('UNMORTGAGE_PROPERTY'),
    playerId: z.string(),
    tileIndex: z.number().int().min(0).max(39),
  }),
  z.object({ type: z.literal('PROPOSE_TRADE'), playerId: z.string(), offer: TradeOfferSchema }),
  z.object({ type: z.literal('ACCEPT_TRADE'), playerId: z.string() }),
  z.object({
    type: z.literal('REJECT_TRADE'),
    playerId: z.string(),
    reason: TradeRejectReasonSchema.optional(),
    lockRequestedTiles: z.boolean().optional(),
    muteProposerTurns: z.union([z.number().int().positive(), z.literal('match')]).optional(),
  }),
  z.object({ type: z.literal('CANCEL_TRADE'), playerId: z.string() }),
  z.object({
    type: z.literal('UPDATE_TRADE_PREFERENCES'),
    playerId: z.string(),
    toggleNotForSaleTile: z.number().int().min(0).max(39).optional(),
    muteProposerId: z.string().optional(),
    muteUntilTurn: z.number().int().min(0).nullable().optional(),
    autoDeclineBotTrades: z.boolean().optional(),
  }),
  z.object({ type: z.literal('SETTLE_DEBT'), playerId: z.string() }),
  z.object({ type: z.literal('DECLARE_BANKRUPTCY'), playerId: z.string() }),
  z.object({ type: z.literal('CONCEDE'), playerId: z.string() }),
  z.object({ type: z.literal('END_TURN'), playerId: z.string() }),
]);

/** Validated command dispatched to applyCommand or LocalGameSession. */
export type GameCommand = z.infer<typeof GameCommandSchema>;
/** Discriminant tag union of all supported GameCommand types. */
export type GameCommandType = GameCommand['type'];
