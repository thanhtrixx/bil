import type {
  ChipLedger,
  DeckState,
  MatchPlayerSummary,
  SimultaneousCollector,
  StandardCard,
} from '@bil/game-core';
import { z } from 'zod';

/** Minimum number of seated players required for Xì Dách Tết (1 dealer + 1 player). */
export const XI_DACH_MIN_PLAYERS = 2;

/** Maximum number of seated players supported in a Xì Dách Tết table. */
export const XI_DACH_MAX_PLAYERS = 8;

/** Ordered lifecycle phases of a Xì Dách Tết match. */
export const XI_DACH_PHASES = [
  'BETTING',
  'PLAYER_TURNS',
  'DEALER_TURN',
  'REVEALED',
  'GAME_OVER',
] as const;

/** Current phase union for a Xì Dách Tết state machine. */
export type XiDachPhase = (typeof XI_DACH_PHASES)[number];

/** Xì Dách hand ranks ordered from weakest (bust) to strongest (xi_bang). */
export const XI_DACH_HAND_RANKS = [
  'bust',
  'non',
  'normal',
  'ngu_linh',
  'xi_dach',
  'xi_bang',
] as const;

/** Rank union classifying a evaluated Xì Dách hand. */
export type XiDachHandRank = (typeof XI_DACH_HAND_RANKS)[number];

/** Result of evaluating a Xì Dách hand under Vietnamese Ace and special-hand rules. */
export interface XiDachHandEvaluation {
  readonly rank: XiDachHandRank;
  readonly total: number;
  readonly cardCount: number;
  readonly isSpecial: boolean;
}

/** Head-to-head outcome for a player hand compared against the dealer hand. */
export type XiDachOutcome = 'win' | 'loss' | 'push';

/** Per-player payout record produced when a Xì Dách round is revealed and settled. */
export interface XiDachSettlementEntry {
  readonly playerId: string;
  readonly bet: number;
  readonly outcome: XiDachOutcome;
  readonly payout: number;
  readonly delta: number;
  readonly hand: XiDachHandEvaluation;
}

/** Zod schema validating configurable Xì Dách Tết match settings. */
export const XiDachGameConfigSchema = z.object({
  startingChips: z.number().int().min(100).max(100_000).default(1000),
  maxRounds: z.number().int().min(1).max(20).default(8),
});

/** Validated configuration object for a Xì Dách Tết match. */
export type XiDachGameConfig = z.infer<typeof XiDachGameConfigSchema>;

const playerIdField = z.string().min(1);

const unitCommand = <TType extends string>(type: TType) =>
  z.object({
    type: z.literal(type),
    playerId: playerIdField,
  });

/** Zod discriminated union of all legal player commands in Xì Dách Tết. */
export const XiDachCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLACE_BET'),
    playerId: playerIdField,
    amount: z.number().int().min(1).max(1_000_000),
  }),
  unitCommand('CLEAR_BETS'),
  unitCommand('LOCK_BET'),
  unitCommand('HIT'),
  unitCommand('STAND'),
  unitCommand('REVEAL_ALL'),
  unitCommand('NEXT_ROUND'),
]);

/** Strongly-typed command union accepted by the Xì Dách Tết engine. */
export type XiDachCommand = z.infer<typeof XiDachCommandSchema>;

/** Public domain events emitted by Xì Dách Tết transitions without leaking hidden cards. */
export type XiDachEvent =
  | { readonly type: 'ROUND_STARTED'; readonly round: number }
  | { readonly type: 'BET_PLACED'; readonly playerId: string; readonly amount: number }
  | { readonly type: 'BETS_CLEARED'; readonly playerId: string }
  | { readonly type: 'BET_LOCKED'; readonly playerId: string }
  | {
      readonly type: 'CARDS_DEALT';
      readonly round: number;
      readonly dealerId: string;
      readonly participantIds: readonly string[];
    }
  | {
      readonly type: 'PLAYER_HIT';
      readonly playerId: string;
      readonly cardCount: number;
      readonly busted: boolean;
    }
  | { readonly type: 'PLAYER_STOOD'; readonly playerId: string }
  | { readonly type: 'DEALER_TURN_STARTED'; readonly dealerId: string }
  | {
      readonly type: 'ROUND_REVEALED';
      readonly round: number;
      readonly dealerHand: XiDachHandEvaluation;
      readonly settlements: readonly XiDachSettlementEntry[];
    }
  | { readonly type: 'GAME_FINISHED'; readonly winnerIds: readonly string[] };

/** Authoritative server-side state for a Xì Dách Tết match (contains hidden deck and hands). */
export interface XiDachState {
  readonly phase: XiDachPhase;
  readonly round: number;
  readonly config: XiDachGameConfig;
  readonly players: readonly MatchPlayerSummary[];
  readonly dealerId: string;
  readonly ledger: ChipLedger<'hand'>;
  readonly lockCollector: SimultaneousCollector<true>;
  readonly deck: DeckState<StandardCard>;
  readonly hands: Readonly<Record<string, readonly StandardCard[]>>;
  readonly activeTurnIds: readonly string[];
  readonly turnCursor: number;
  readonly stoodIds: readonly string[];
  readonly lastSettlements: readonly XiDachSettlementEntry[];
  readonly dealerHandEval: XiDachHandEvaluation | null;
  readonly winnerIds: readonly string[];
  readonly rngState: number;
}

/** Viewer-safe projected state exposing only the viewer's cards until round reveal. */
export interface XiDachPlayerView {
  readonly phase: XiDachPhase;
  readonly round: number;
  readonly maxRounds: number;
  readonly players: readonly MatchPlayerSummary[];
  readonly dealerId: string;
  readonly balances: Readonly<Record<string, number>>;
  readonly bets: Readonly<Record<string, number>>;
  readonly pendingBetIds: readonly string[];
  readonly activePlayerId: string | null;
  readonly stoodIds: readonly string[];
  readonly myHand: readonly StandardCard[];
  readonly myHandEval: XiDachHandEvaluation | null;
  readonly handCounts: Readonly<Record<string, number>>;
  readonly revealedHands: Readonly<Record<string, readonly StandardCard[]>> | null;
  readonly revealedEvals: Readonly<Record<string, XiDachHandEvaluation>> | null;
  readonly lastSettlements: readonly XiDachSettlementEntry[];
  readonly winnerIds: readonly string[];
}
