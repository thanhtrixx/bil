import type { DeckState, TurnDirection, TurnRingState } from '@bil/game-core';
import { z } from 'zod';

/** Canonical four suit colors used on UNO cards and wild color choices. */
export const UNO_COLORS = ['red', 'yellow', 'green', 'blue'] as const;

/** Zod schema validating one of the four UNO suit colors. */
export const UnoColorSchema = z.enum(UNO_COLORS);

/** One of the four playable UNO suit colors. */
export type UnoColor = z.infer<typeof UnoColorSchema>;

/** Face value of a standard 108-card UNO card (numbers, actions, and wilds). */
export type UnoCardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

/** Immutable UNO card instance with a unique deterministic ID, color, and face value. */
export interface UnoCard {
  readonly id: string;
  readonly color: UnoColor | 'wild';
  readonly value: UnoCardValue;
}

/** Public seat metadata for a player participating in a UNO match. */
export interface UnoPlayerInfo {
  readonly id: string;
  readonly name: string;
  readonly avatar: string;
  readonly color: string;
  readonly isBot: boolean;
}

/** Zod schema validating configurable UNO house rules and starting hand size. */
export const UnoGameConfigSchema = z.object({
  handSize: z.number().int().min(5).max(10).default(7),
  stackDrawTwo: z.boolean().default(true),
  stackWildFour: z.boolean().default(false),
  forcePlayAfterDraw: z.boolean().default(false),
});

/** Validated UNO match configuration inferred from UnoGameConfigSchema. */
export type UnoGameConfig = z.infer<typeof UnoGameConfigSchema>;

/** Zod discriminated union validating all player commands accepted by the UNO plugin. */
export const UnoCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLAY_CARD'),
    playerId: z.string().min(1),
    cardId: z.string().min(1),
    chosenColor: UnoColorSchema.optional(),
  }),
  z.object({
    type: z.literal('DRAW_CARD'),
    playerId: z.string().min(1),
  }),
  z.object({
    type: z.literal('PASS_TURN'),
    playerId: z.string().min(1),
  }),
  z.object({
    type: z.literal('CALL_UNO'),
    playerId: z.string().min(1),
  }),
  z.object({
    type: z.literal('CATCH_UNO'),
    playerId: z.string().min(1),
    targetPlayerId: z.string().min(1),
  }),
]);

/** Strongly-typed command union accepted by applyUnoCommand and unoGameDefinition. */
export type UnoCommand = z.infer<typeof UnoCommandSchema>;

/** Source card type currently driving a stacked pending draw penalty. */
export type UnoPendingDrawSource = 'draw2' | 'wild4' | null;

/** Reason why cards were drawn into a player's hand. */
export type UnoDrawReason = 'draw' | 'stack' | 'penalty';

/** Domain events emitted by UNO state transitions (projected per viewer for secret safety). */
export type UnoEvent =
  | {
      readonly type: 'UNO_MATCH_STARTED';
      readonly starterCard: UnoCard;
      readonly activeColor: UnoColor;
    }
  | {
      readonly type: 'UNO_CARD_PLAYED';
      readonly playerId: string;
      readonly card: UnoCard;
      readonly activeColor: UnoColor;
      readonly nextPlayerId: string | null;
    }
  | {
      readonly type: 'UNO_CARDS_DRAWN';
      readonly playerId: string;
      readonly count: number;
      readonly drawnCards?: readonly UnoCard[];
      readonly reason: UnoDrawReason;
    }
  | {
      readonly type: 'UNO_TURN_PASSED';
      readonly playerId: string;
      readonly nextPlayerId: string | null;
    }
  | {
      readonly type: 'UNO_CALLED';
      readonly playerId: string;
    }
  | {
      readonly type: 'UNO_CAUGHT';
      readonly catcherId: string;
      readonly targetPlayerId: string;
      readonly penaltyCount: number;
    }
  | {
      readonly type: 'UNO_GAME_WON';
      readonly winnerId: string;
      readonly scores: Readonly<Record<string, number>>;
    };

/** Authoritative server-side UNO match state (contains hidden drawPile, hands, and rngState). */
export interface UnoState {
  readonly deck: DeckState<UnoCard>;
  readonly hands: Readonly<Record<string, readonly UnoCard[]>>;
  readonly players: readonly UnoPlayerInfo[];
  readonly turnRing: TurnRingState;
  readonly activeColor: UnoColor;
  readonly pendingDrawCount: number;
  readonly pendingDrawSource: UnoPendingDrawSource;
  readonly drawnPlayableCardId: string | null;
  readonly unoCalledIds: readonly string[];
  readonly unoVulnerablePlayerId: string | null;
  readonly config: UnoGameConfig;
  readonly turnNumber: number;
  readonly winnerId: string | null;
  readonly scores: Readonly<Record<string, number>>;
}

/** Viewer-safe projected UNO state omitting deck.drawPile, rngState, and opponent cards. */
export interface UnoPlayerView {
  readonly players: readonly UnoPlayerInfo[];
  readonly handCounts: Readonly<Record<string, number>>;
  readonly myHand: readonly UnoCard[];
  readonly drawPileCount: number;
  readonly topDiscard: UnoCard | null;
  readonly recentDiscards: readonly UnoCard[];
  readonly activeColor: UnoColor;
  readonly activePlayerId: string | null;
  readonly direction: TurnDirection;
  readonly pendingDrawCount: number;
  readonly pendingDrawSource: UnoPendingDrawSource;
  readonly drawnPlayableCardId: string | null;
  readonly unoCalledIds: readonly string[];
  readonly unoVulnerablePlayerId: string | null;
  readonly turnNumber: number;
  readonly winnerId: string | null;
  readonly scores: Readonly<Record<string, number>>;
  readonly config: UnoGameConfig;
  readonly playableCardIds: readonly string[];
}
