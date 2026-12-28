import type { CardRank, MatchPlayerSummary, StandardCard, TurnRingState } from '@bil/game-core';
import { z } from 'zod';

/** Number of cards dealt to each player in Tiến Lên Miền Nam. */
export const TIEN_LEN_CARDS_PER_PLAYER = 13;

/** All valid Tiến Lên Miền Nam play combination kinds. */
export const TIEN_LEN_COMBO_KINDS = [
  'single',
  'pair',
  'triple',
  'straight',
  'quad',
  'pair_run',
] as const;

/** Union of valid Tiến Lên Miền Nam combination kinds. */
export type TienLenComboKind = (typeof TIEN_LEN_COMBO_KINDS)[number];

/** Parsed and validated Tiến Lên Miền Nam card combination with comparison metadata. */
export interface TienLenCombo {
  readonly kind: TienLenComboKind;
  readonly cards: readonly StandardCard[];
  readonly length: number;
  readonly rank: CardRank;
  readonly power: number;
}

/** Zod schema validating optional rule configuration for a Tiến Lên Miền Nam match. */
export const TienLenGameConfigSchema = z.object({
  requireLowestOpening: z.boolean().default(true),
});

/** Match configuration for Tiến Lên Miền Nam. */
export type TienLenGameConfig = z.infer<typeof TienLenGameConfigSchema>;

/** Zod schema validating player commands accepted by Tiến Lên Miền Nam. */
export const TienLenCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLAY_CARDS'),
    playerId: z.string().min(1),
    cardIds: z.array(z.string().min(1)).min(1).max(TIEN_LEN_CARDS_PER_PLAYER),
  }),
  z.object({
    type: z.literal('PASS'),
    playerId: z.string().min(1),
  }),
]);

/** Discriminated union of legal command shapes in Tiến Lên Miền Nam. */
export type TienLenCommand = z.infer<typeof TienLenCommandSchema>;

/** Domain events emitted by Tiến Lên Miền Nam state transitions. */
export type TienLenEvent =
  | { readonly type: 'TIEN_LEN_STARTED'; readonly starterId: string }
  | {
      readonly type: 'TIEN_LEN_PLAYED';
      readonly playerId: string;
      readonly cards: readonly StandardCard[];
      readonly comboKind: TienLenComboKind;
      readonly isBombCut: boolean;
    }
  | { readonly type: 'TIEN_LEN_PASSED'; readonly playerId: string }
  | { readonly type: 'TIEN_LEN_TRICK_RESET'; readonly leaderId: string }
  | {
      readonly type: 'TIEN_LEN_GAME_WON';
      readonly winnerId: string;
      readonly scores: Readonly<Record<string, number>>;
    };

/** Internal representation of the active trick to beat on the table. */
export interface TienLenTrickState {
  readonly ownerId: string;
  readonly cards: readonly StandardCard[];
  readonly kind: TienLenComboKind;
  readonly length: number;
  readonly rank: CardRank;
  readonly power: number;
}

/** Viewer-safe summary of the active trick on the table. */
export interface TienLenProjectedTrick {
  readonly ownerId: string;
  readonly cards: readonly StandardCard[];
  readonly kind: TienLenComboKind;
  readonly power: number;
}

/** Authoritative server-side state for a Tiến Lên Miền Nam match. */
export interface TienLenState {
  readonly players: readonly MatchPlayerSummary[];
  readonly turnRing: TurnRingState;
  readonly hands: Readonly<Record<string, readonly StandardCard[]>>;
  readonly deck: readonly StandardCard[];
  readonly rngState: number;
  readonly currentTrick: TienLenTrickState | null;
  readonly passedIds: readonly string[];
  readonly isFirstTurn: boolean;
  readonly requiredOpeningCardId: string | null;
  readonly winnerId: string | null;
  readonly scores: Readonly<Record<string, number>>;
  readonly config: TienLenGameConfig;
}

/** Viewer-safe projected state excluding PRNG state, undealt deck, and opponent hands. */
export interface TienLenPlayerView {
  readonly players: readonly MatchPlayerSummary[];
  readonly activePlayerId: string | null;
  readonly myHand: readonly StandardCard[];
  readonly handCounts: Readonly<Record<string, number>>;
  readonly currentTrick: TienLenProjectedTrick | null;
  readonly passedIds: readonly string[];
  readonly requiredOpeningCardId: string | null;
  readonly winnerId: string | null;
  readonly scores: Readonly<Record<string, number>>;
  readonly config: TienLenGameConfig;
}
