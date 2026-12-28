import type { DeckState } from '@bil/game-core';
import { z } from 'zod';

/** Lowest ball number in a standard Vietnamese Lô Tô drum. */
export const LO_TO_MIN_BALL = 1;

/** Highest ball number in a standard Vietnamese Lô Tô drum. */
export const LO_TO_MAX_BALL = 90;

/** Number of rows on an authentic Vietnamese Lô Tô ticket. */
export const LO_TO_ROWS = 3;

/** Number of decade columns on an authentic Vietnamese Lô Tô ticket. */
export const LO_TO_COLS = 9;

/** Exact count of numbers placed on each row of a Vietnamese Lô Tô ticket. */
export const LO_TO_NUMBERS_PER_ROW = 5;

/** Authentic 3x9 Vietnamese Lô Tô ticket grid (5 numbers and 4 null blanks per row). */
export type LoToTicket = readonly (readonly (number | null)[])[];

/** Public seat metadata for a player participating in a Lô Tô match. */
export interface LoToPlayerInfo {
  readonly id: string;
  readonly name: string;
  readonly avatar: string;
  readonly color: string;
  readonly isBot: boolean;
}

/** Zod schema validating configurable Lô Tô house rules. */
export const LoToGameConfigSchema = z.object({
  autoMark: z.boolean().default(true),
});

/** Validated Lô Tô match configuration inferred from LoToGameConfigSchema. */
export type LoToGameConfig = z.infer<typeof LoToGameConfigSchema>;

/** Zod discriminated union validating all commands accepted by the Lô Tô plugin. */
export const LoToCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('DRAW_NUMBER'),
    playerId: z.string().min(1),
  }),
  z.object({
    type: z.literal('MARK_NUMBER'),
    playerId: z.string().min(1),
    value: z.number().int().min(LO_TO_MIN_BALL).max(LO_TO_MAX_BALL),
  }),
  z.object({
    type: z.literal('CLAIM_KINH'),
    playerId: z.string().min(1),
  }),
]);

/** Strongly-typed command union accepted by applyLoToCommand and loToGameDefinition. */
export type LoToCommand = z.infer<typeof LoToCommandSchema>;

/** Discriminated domain events emitted by Lô Tô state transitions. */
export type LoToEvent =
  | { readonly type: 'LO_TO_STARTED'; readonly totalBalls: number }
  | { readonly type: 'LO_TO_NUMBER_DRAWN'; readonly value: number; readonly remaining: number }
  | { readonly type: 'LO_TO_NUMBER_MARKED'; readonly playerId: string; readonly value: number }
  | { readonly type: 'LO_TO_FALSE_KINH'; readonly playerId: string }
  | {
      readonly type: 'LO_TO_GAME_WON';
      readonly winnerId: string;
      readonly winningRow: readonly number[];
    };

/** Authoritative server-side Lô Tô state including hidden draw pile, PRNG state, and false-Kinh cooldowns. */
export interface LoToState {
  readonly deck: DeckState<number>;
  readonly players: readonly LoToPlayerInfo[];
  readonly tickets: Readonly<Record<string, LoToTicket>>;
  readonly marked: Readonly<Record<string, readonly number[]>>;
  readonly falseKinhLockoutUntilDrawnCount: Readonly<Record<string, number>>;
  readonly callerIndex: number;
  readonly config: LoToGameConfig;
  readonly winnerId: string | null;
  readonly winningRow: readonly number[];
  readonly scores: Readonly<Record<string, number>>;
}

/** Public progress summary showing how close a player's ticket is to completing a row. */
export interface LoToTicketSummary {
  readonly playerId: string;
  readonly bestRowMatched: number;
  readonly rowProgress: readonly number[];
  readonly totalMarked: number;
}

/** Viewer-safe Lô Tô projection omitting deck.drawPile and deck.rngState. */
export interface LoToPlayerView {
  readonly players: readonly LoToPlayerInfo[];
  readonly calledNumbers: readonly number[];
  readonly lastNumber: number | null;
  readonly remainingCount: number;
  readonly myTicket: LoToTicket | null;
  readonly myMarked: readonly number[];
  readonly myLockoutUntilDrawnCount: number;
  readonly ticketSummaries: Readonly<Record<string, LoToTicketSummary>>;
  readonly allTickets: Readonly<Record<string, LoToTicket>>;
  readonly callerPlayerId: string | null;
  readonly config: LoToGameConfig;
  readonly winnerId: string | null;
  readonly winningRow: readonly number[];
  readonly scores: Readonly<Record<string, number>>;
}
