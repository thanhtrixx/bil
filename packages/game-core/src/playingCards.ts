/** Four standard French playing-card suits ordered from weakest to strongest in Vietnamese games. */
export const CARD_SUITS = ['spades', 'clubs', 'diamonds', 'hearts'] as const;

/** Standard playing-card suit union ordered weak-to-strong (spades < clubs < diamonds < hearts). */
export type CardSuit = (typeof CARD_SUITS)[number];

/** Thirteen standard French playing-card ranks ordered Ace-low to King. */
export const CARD_RANKS = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;

/** Standard playing-card rank union. */
export type CardRank = (typeof CARD_RANKS)[number];

/** Immutable standard 52-card instance with a unique deterministic ID, suit, and rank. */
export interface StandardCard {
  readonly id: string;
  readonly suit: CardSuit;
  readonly rank: CardRank;
}

const SUIT_SYMBOL: Record<CardSuit, string> = {
  spades: '♠',
  clubs: '♣',
  diamonds: '♦',
  hearts: '♥',
};

/** Return the Unicode symbol for a standard card suit (♠, ♣, ♦, ♥). */
export function getCardSuitSymbol(suit: CardSuit): string {
  return SUIT_SYMBOL[suit];
}

/** Return true if the suit is red (diamonds or hearts). */
export function isRedCardSuit(suit: CardSuit): boolean {
  return suit === 'diamonds' || suit === 'hearts';
}

/** Build the standard 52-card French deck with unique deterministic IDs (e.g. 'spades-3'). */
export function createStandard52Deck(): StandardCard[] {
  const deck: StandardCard[] = [];
  for (const suit of CARD_SUITS) {
    for (const rank of CARD_RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}
