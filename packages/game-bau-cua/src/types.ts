import type { ChipBet, ChipLedger, SimultaneousCollector } from '@bil/game-core';
import { z } from 'zod';

/** Ordered list of the six Bầu Cua Tôm Cá dice mascots (index matches die face - 1). */
export const BAU_CUA_MASCOTS = ['bau', 'cua', 'tom', 'ca', 'ga', 'nai'] as const;

/** Zod schema validating one of the six Bầu Cua mascots. */
export const BauCuaMascotSchema = z.enum(BAU_CUA_MASCOTS);

/** Union type of the six Bầu Cua dice mascots. */
export type BauCuaMascot = z.infer<typeof BauCuaMascotSchema>;

/** Three-die roll result tuple of Bầu Cua mascots. */
export type BauCuaDiceRoll = readonly [BauCuaMascot, BauCuaMascot, BauCuaMascot];

/** Static seated player metadata stored in Bầu Cua match state and projections. */
export interface BauCuaPlayerInfo {
  readonly id: string;
  readonly name: string;
  readonly avatar: string;
  readonly color: string;
  readonly isBot: boolean;
}

/** High-level round phase for a Bầu Cua Tôm Cá match. */
export type BauCuaPhase = 'BETTING' | 'REVEALED' | 'GAME_OVER';

/** Zod schema validating configurable Bầu Cua match rules and defaults. */
export const BauCuaGameConfigSchema = z.object({
  startingChips: z.number().int().min(100).max(100_000).default(1000),
  maxRounds: z.number().int().min(1).max(30).default(10),
});

/** Validated Bầu Cua match configuration. */
export type BauCuaGameConfig = z.infer<typeof BauCuaGameConfigSchema>;

/** Discriminated Zod schema for all legal Bầu Cua player commands. */
export const BauCuaCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLACE_BET'),
    playerId: z.string().min(1),
    mascot: BauCuaMascotSchema,
    amount: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('CLEAR_BETS'),
    playerId: z.string().min(1),
  }),
  z.object({
    type: z.literal('LOCK_BET'),
    playerId: z.string().min(1),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
    playerId: z.string().min(1),
  }),
]);

/** Command union accepted by the Bầu Cua transition engine. */
export type BauCuaCommand = z.infer<typeof BauCuaCommandSchema>;

/** Domain events emitted by Bầu Cua state transitions for UI, audio, and logs. */
export type BauCuaEvent =
  | {
      readonly type: 'BAU_CUA_BET_PLACED';
      readonly playerId: string;
      readonly mascot: BauCuaMascot;
      readonly amount: number;
    }
  | {
      readonly type: 'BAU_CUA_BETS_CLEARED';
      readonly playerId: string;
    }
  | {
      readonly type: 'BAU_CUA_PLAYER_LOCKED';
      readonly playerId: string;
    }
  | {
      readonly type: 'BAU_CUA_ROUND_REVEALED';
      readonly round: number;
      readonly dice: BauCuaDiceRoll;
      readonly payouts: Readonly<Record<string, number>>;
      readonly deltas: Readonly<Record<string, number>>;
    }
  | {
      readonly type: 'BAU_CUA_ROUND_STARTED';
      readonly round: number;
    }
  | {
      readonly type: 'BAU_CUA_GAME_WON';
      readonly winnerIds: readonly string[];
      readonly scores: Readonly<Record<string, number>>;
    };

/** Shared round-outcome summary embedded in both authoritative state and viewer projections. */
export interface BauCuaRoundSummary {
  readonly lastDice: BauCuaDiceRoll | null;
  readonly lastPayouts: Readonly<Record<string, number>>;
  readonly lastDeltas: Readonly<Record<string, number>>;
  readonly lastRoundBets: Readonly<Record<string, readonly ChipBet<BauCuaMascot>[]>>;
  readonly winnerIds: readonly string[];
}

/** Authoritative deterministic state for an in-progress or completed Bầu Cua match. */
export interface BauCuaState extends BauCuaRoundSummary {
  readonly rngState: number;
  readonly players: readonly BauCuaPlayerInfo[];
  readonly phase: BauCuaPhase;
  readonly round: number;
  readonly config: BauCuaGameConfig;
  readonly ledger: ChipLedger<BauCuaMascot>;
  readonly lockCollector: SimultaneousCollector<true>;
}

/** Public viewer-safe Bầu Cua projection with rngState stripped for client consumption. */
export interface BauCuaPlayerView extends BauCuaRoundSummary {
  readonly players: readonly BauCuaPlayerInfo[];
  readonly phase: BauCuaPhase;
  readonly round: number;
  readonly maxRounds: number;
  readonly config: BauCuaGameConfig;
  readonly balances: Readonly<Record<string, number>>;
  readonly bets: Readonly<Record<string, readonly ChipBet<BauCuaMascot>[]>>;
  readonly lockedPlayerIds: readonly string[];
  readonly pendingPlayerIds: readonly string[];
  readonly scores: Readonly<Record<string, number>>;
}
