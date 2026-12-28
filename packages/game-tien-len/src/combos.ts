import { CARD_SUITS, type CardRank, type CardSuit, type StandardCard } from '@bil/game-core';
import type { TienLenCombo, TienLenTrickState } from './types';

/** Rank strength mapping for Tiến Lên Miền Nam ('3' weakest = 0 through '2' strongest = 12). */
export const TIEN_LEN_RANK_STRENGTH: Readonly<Record<CardRank, number>> = {
  '3': 0,
  '4': 1,
  '5': 2,
  '6': 3,
  '7': 4,
  '8': 5,
  '9': 6,
  '10': 7,
  J: 8,
  Q: 9,
  K: 10,
  A: 11,
  '2': 12,
};

/** Suit strength mapping ordered spades (0) < clubs (1) < diamonds (2) < hearts (3). */
export const TIEN_LEN_SUIT_STRENGTH: Readonly<Record<CardSuit, number>> = {
  [CARD_SUITS[0]]: 0,
  [CARD_SUITS[1]]: 1,
  [CARD_SUITS[2]]: 2,
  [CARD_SUITS[3]]: 3,
};

/** Return the numeric rank strength (0..12) for a card rank in Tiến Lên Miền Nam. */
export function getTienLenRankStrength(rank: CardRank): number {
  return TIEN_LEN_RANK_STRENGTH[rank];
}

/** Compute the strict total-ordering card power (0..51) using rankStrength * 4 + suitStrength. */
export function getTienLenCardPower(card: StandardCard): number {
  return TIEN_LEN_RANK_STRENGTH[card.rank] * 4 + TIEN_LEN_SUIT_STRENGTH[card.suit];
}

/** Return a new array of cards sorted ascending by Tiến Lên Miền Nam power score. */
export function sortTienLenCards(cards: readonly StandardCard[]): StandardCard[] {
  return [...cards].sort((a, b) => getTienLenCardPower(a) - getTienLenCardPower(b));
}

function hasUniqueCardIds(cards: readonly StandardCard[]): boolean {
  const seen = new Set<string>();
  for (const card of cards) {
    if (seen.has(card.id)) return false;
    seen.add(card.id);
  }
  return true;
}

function allSameRank(cards: readonly StandardCard[]): boolean {
  const rank = cards[0]!.rank;
  return cards.every((c) => c.rank === rank);
}

function hasTwoCard(cards: readonly StandardCard[]): boolean {
  return cards.some((c) => c.rank === '2');
}

function isStraight(sorted: readonly StandardCard[]): boolean {
  if (sorted.length < 3 || hasTwoCard(sorted)) return false;
  for (let i = 1; i < sorted.length; i++) {
    const diff =
      TIEN_LEN_RANK_STRENGTH[sorted[i]!.rank] - TIEN_LEN_RANK_STRENGTH[sorted[i - 1]!.rank];
    if (diff !== 1) return false;
  }
  return true;
}

function isPairRun(sorted: readonly StandardCard[]): boolean {
  if (sorted.length < 6 || sorted.length % 2 !== 0 || hasTwoCard(sorted)) return false;
  for (let i = 0; i < sorted.length; i += 2) {
    if (sorted[i]!.rank !== sorted[i + 1]!.rank) return false;
    if (i > 0) {
      const diff =
        TIEN_LEN_RANK_STRENGTH[sorted[i]!.rank] - TIEN_LEN_RANK_STRENGTH[sorted[i - 2]!.rank];
      if (diff !== 1) return false;
    }
  }
  return true;
}

function makeCombo(
  kind: TienLenCombo['kind'],
  sorted: readonly StandardCard[],
  length: number,
): TienLenCombo {
  const highest = sorted[sorted.length - 1]!;
  return {
    kind,
    cards: sorted,
    length,
    rank: highest.rank,
    power: getTienLenCardPower(highest),
  };
}

const SAME_RANK_KIND: Record<number, TienLenCombo['kind']> = {
  1: 'single',
  2: 'pair',
  3: 'triple',
  4: 'quad',
};

/** Validate and classify a card selection into a TienLenCombo, or return null if invalid. */
export function detectTienLenCombo(cards: readonly StandardCard[]): TienLenCombo | null {
  if (cards.length === 0 || !hasUniqueCardIds(cards)) return null;
  const sorted = sortTienLenCards(cards);
  const count = sorted.length;
  const sameRankKind = SAME_RANK_KIND[count];

  if (sameRankKind && allSameRank(sorted)) return makeCombo(sameRankKind, sorted, count);
  if (isStraight(sorted)) return makeCombo('straight', sorted, count);
  if (isPairRun(sorted)) return makeCombo('pair_run', sorted, count / 2);
  return null;
}

/** Convert an active table trick state into a TienLenCombo for beat comparison. */
export function trickToTienLenCombo(trick: TienLenTrickState): TienLenCombo {
  return {
    kind: trick.kind,
    cards: trick.cards,
    length: trick.length,
    rank: trick.rank,
    power: trick.power,
  };
}

function getBombTargetLevel(combo: TienLenCombo): number {
  if (combo.kind === 'single' && combo.rank === '2') return 1;
  if (combo.kind === 'pair' && combo.rank === '2') return 2;
  if (combo.kind === 'pair_run' && combo.length === 3) return 2;
  if (combo.kind === 'quad') return 3;
  return 0;
}

function getBombAttackerLevel(combo: TienLenCombo): number {
  if (combo.kind === 'quad') return 3;
  if (combo.kind === 'pair_run' && combo.length >= 4) return 4;
  if (combo.kind === 'pair_run' && combo.length === 3) return 2;
  return 0;
}

/** Return true when next beats prev via a Tiến Lên Miền Nam bomb-cut (chặt heo) rule. */
export function isTienLenBombCut(prev: TienLenCombo, next: TienLenCombo): boolean {
  const targetLevel = getBombTargetLevel(prev);
  return targetLevel > 0 && getBombAttackerLevel(next) > targetLevel;
}

/** Return true if next is a legal Tiến Lên Miền Nam play that beats prev. */
export function canBeatTienLenCombo(prev: TienLenCombo, next: TienLenCombo): boolean {
  if (prev.kind === next.kind && prev.length === next.length) {
    return next.power > prev.power;
  }
  return isTienLenBombCut(prev, next);
}
