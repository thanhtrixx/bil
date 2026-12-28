import { normalizeSeed, shuffleArray } from './rng';
import type { ViewerId } from './types';

/** Immutable draw and discard pile state paired with deterministic PRNG state. */
export interface DeckState<TCard> {
  readonly drawPile: readonly TCard[];
  readonly discardPile: readonly TCard[];
  readonly rngState: number;
}

/** Viewer-safe hand projection exposing only the viewer's own cards and public hand counts. */
export interface ProjectedHands<TCard> {
  readonly myHand: readonly TCard[];
  readonly handCounts: Readonly<Record<string, number>>;
}

/** Create a deterministically shuffled DeckState without mutating the input card array. */
export function createShuffledDeck<TCard>(
  cards: readonly TCard[],
  seedOrRngState: number,
  normalize = false,
): DeckState<TCard> {
  const state = normalize ? normalizeSeed(seedOrRngState) : seedOrRngState;
  const shuffled = shuffleArray(cards, state);
  return {
    drawPile: shuffled.items,
    discardPile: [],
    rngState: shuffled.nextState,
  };
}

function recycleDiscardPile<TCard>(
  discardPile: readonly TCard[],
  rngState: number,
  keepTopDiscard: number,
): { drawPile: TCard[]; discardPile: TCard[]; rngState: number } | null {
  const keep = Math.max(0, keepTopDiscard);
  if (discardPile.length <= keep) return null;
  const splitIndex = discardPile.length - keep;
  const shuffled = shuffleArray(discardPile.slice(0, splitIndex), rngState);
  return {
    drawPile: shuffled.items,
    discardPile: discardPile.slice(splitIndex),
    rngState: shuffled.nextState,
  };
}

/** Draw up to count cards from drawPile, auto-reshuffling recyclable discards when empty. */
export function drawFromDeck<TCard>(
  deck: DeckState<TCard>,
  count: number,
  keepTopDiscard = 1,
): { drawn: TCard[]; deck: DeckState<TCard>; reshuffled: boolean } {
  const target = Math.floor(count);
  if (target <= 0) return { drawn: [], deck, reshuffled: false };

  const drawn: TCard[] = [];
  let drawPile = [...deck.drawPile];
  let discardPile = [...deck.discardPile];
  let rngState = deck.rngState;
  let reshuffled = false;

  while (drawn.length < target) {
    if (drawPile.length === 0) {
      const recycled = recycleDiscardPile(discardPile, rngState, keepTopDiscard);
      if (!recycled) break;
      drawPile = recycled.drawPile;
      discardPile = recycled.discardPile;
      rngState = recycled.rngState;
      reshuffled = true;
    }
    const needed = target - drawn.length;
    drawn.push(...drawPile.splice(0, needed));
  }

  return {
    drawn,
    deck: { drawPile, discardPile, rngState },
    reshuffled,
  };
}

/** Return a new DeckState with the given card appended to the top (end) of the discard pile. */
export function discardCard<TCard>(deck: DeckState<TCard>, card: TCard): DeckState<TCard> {
  return {
    ...deck,
    discardPile: [...deck.discardPile, card],
  };
}

/** Return the top (most recently discarded) card on the discard pile, or null if empty. */
export function getTopDiscard<TCard>(deck: DeckState<TCard>): TCard | null {
  return deck.discardPile[deck.discardPile.length - 1] ?? null;
}

/** Deal cardsPerPlayer cards to each player deterministically via drawFromDeck (keepTopDiscard = 0). */
export function dealHands<TCard>(
  deck: DeckState<TCard>,
  playerIds: readonly string[],
  cardsPerPlayer: number,
): { hands: Record<string, TCard[]>; deck: DeckState<TCard> } {
  const hands: Record<string, TCard[]> = {};
  let currentDeck = deck;
  for (const playerId of playerIds) {
    const result = drawFromDeck(currentDeck, cardsPerPlayer, 0);
    hands[playerId] = result.drawn;
    currentDeck = result.deck;
  }
  return { hands, deck: currentDeck };
}

/** Project hands for a viewer, returning only their own cards and public hand counts for all seats. */
export function projectHandsForViewer<TCard>(
  hands: Readonly<Record<string, readonly TCard[]>>,
  viewerId: ViewerId,
): ProjectedHands<TCard> {
  const handCounts: Record<string, number> = {};
  for (const [playerId, cards] of Object.entries(hands)) {
    handCounts[playerId] = cards.length;
  }
  const myHand =
    viewerId !== 'spectator' && Object.hasOwn(hands, viewerId) ? [...(hands[viewerId] ?? [])] : [];
  return { myHand, handCounts };
}
