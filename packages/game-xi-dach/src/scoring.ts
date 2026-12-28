import type { StandardCard } from '@bil/game-core';
import {
  XI_DACH_HAND_RANKS,
  type XiDachHandEvaluation,
  type XiDachHandRank,
  type XiDachOutcome,
} from './types';

/** Maximum cards a player or dealer may hold in a Xì Dách Tết hand. */
export const XI_DACH_MAX_HAND_SIZE = 5;

/** Minimum total required for a non-dealer player to stand without a special hand. */
export const XI_DACH_PLAYER_STAND_MIN = 16;

/** Minimum total required for the dealer to reveal all hands without a special hand. */
export const XI_DACH_DEALER_REVEAL_MIN = 15;

const RANK_TIER: Record<XiDachHandRank, number> = {
  bust: XI_DACH_HAND_RANKS.indexOf('bust'),
  non: XI_DACH_HAND_RANKS.indexOf('non'),
  normal: XI_DACH_HAND_RANKS.indexOf('normal'),
  ngu_linh: XI_DACH_HAND_RANKS.indexOf('ngu_linh'),
  xi_dach: XI_DACH_HAND_RANKS.indexOf('xi_dach'),
  xi_bang: XI_DACH_HAND_RANKS.indexOf('xi_bang'),
};

const ACE_VALUES = [1, 10, 11] as const;

function getNonAceCardValue(card: StandardCard): number {
  if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 10;
  return Number(card.rank);
}

function expandAceTotals(totals: ReadonlySet<number>): Set<number> {
  const next = new Set<number>();
  for (const current of totals) {
    for (const value of ACE_VALUES) {
      next.add(current + value);
    }
  }
  return next;
}

function pickOptimalTotal(totals: ReadonlySet<number>, preferLowest: boolean): number {
  const valid = [...totals].filter((total) => total <= 21);
  if (valid.length > 0) return preferLowest ? Math.min(...valid) : Math.max(...valid);
  return Math.min(...totals);
}

function resolveBestTotal(baseTotal: number, aceCount: number, preferLowest = false): number {
  let totals = new Set<number>([baseTotal]);
  for (let i = 0; i < aceCount; i++) {
    totals = expandAceTotals(totals);
  }
  return pickOptimalTotal(totals, preferLowest);
}

function classifyNormalHand(total: number, cardCount: number): XiDachHandEvaluation {
  if (total > 21) {
    return { rank: 'bust', total, cardCount, isSpecial: false };
  }
  if (cardCount === XI_DACH_MAX_HAND_SIZE) {
    return { rank: 'ngu_linh', total, cardCount, isSpecial: true };
  }
  if (total >= XI_DACH_PLAYER_STAND_MIN) {
    return { rank: 'normal', total, cardCount, isSpecial: false };
  }
  return { rank: 'non', total, cardCount, isSpecial: false };
}

/** Evaluate a Xì Dách Tết hand using Vietnamese Ace rules (1/10/11) and special hands. */
export function evaluateXiDachHand(cards: readonly StandardCard[]): XiDachHandEvaluation {
  const cardCount = cards.length;
  if (cardCount === 0) {
    return { rank: 'non', total: 0, cardCount: 0, isSpecial: false };
  }

  let aceCount = 0;
  let nonAceTotal = 0;
  let hasTenValue = false;
  for (const card of cards) {
    if (card.rank === 'A') {
      aceCount += 1;
      continue;
    }
    const value = getNonAceCardValue(card);
    nonAceTotal += value;
    if (value === 10) hasTenValue = true;
  }

  if (cardCount === 2 && aceCount === 2) {
    return { rank: 'xi_bang', total: 21, cardCount: 2, isSpecial: true };
  }
  if (cardCount === 2 && aceCount === 1 && hasTenValue) {
    return { rank: 'xi_dach', total: 21, cardCount: 2, isSpecial: true };
  }
  const isFiveCard = cardCount === XI_DACH_MAX_HAND_SIZE;
  return classifyNormalHand(resolveBestTotal(nonAceTotal, aceCount, isFiveCard), cardCount);
}

function compareSameRankTotals(
  rank: XiDachHandRank,
  playerTotal: number,
  dealerTotal: number,
): -1 | 0 | 1 {
  if (rank === 'xi_bang' || rank === 'xi_dach' || playerTotal === dealerTotal) return 0;
  if (rank === 'ngu_linh') {
    return playerTotal < dealerTotal ? 1 : -1;
  }
  return playerTotal > dealerTotal ? 1 : -1;
}

/** Compare player hand against dealer hand: 1 = player wins, -1 = dealer wins, 0 = push. */
export function compareXiDachHands(
  playerHand: XiDachHandEvaluation,
  dealerHand: XiDachHandEvaluation,
): -1 | 0 | 1 {
  if (playerHand.rank === 'bust' && dealerHand.rank === 'bust') return 0;
  if (playerHand.rank === 'bust') return -1;
  if (dealerHand.rank === 'bust') return 1;

  const playerTier = RANK_TIER[playerHand.rank];
  const dealerTier = RANK_TIER[dealerHand.rank];
  if (playerTier !== dealerTier) {
    return playerTier > dealerTier ? 1 : -1;
  }
  return compareSameRankTotals(playerHand.rank, playerHand.total, dealerHand.total);
}

/** Map a numeric comparison result (-1, 0, 1) to a Xì Dách outcome label. */
export function toXiDachOutcome(comparison: -1 | 0 | 1): XiDachOutcome {
  if (comparison === 1) return 'win';
  if (comparison === -1) return 'loss';
  return 'push';
}

/** Return the settleChipBets win multiplier (1 for normal win, 2 for special win). */
export function getXiDachWinMultiplier(hand: XiDachHandEvaluation): 1 | 2 {
  return hand.isSpecial ? 2 : 1;
}

/** Check whether a non-dealer player hand meets Vietnamese stand requirements. */
export function canPlayerStand(hand: XiDachHandEvaluation): boolean {
  return (
    hand.isSpecial ||
    hand.rank === 'bust' ||
    hand.cardCount >= XI_DACH_MAX_HAND_SIZE ||
    hand.total >= XI_DACH_PLAYER_STAND_MIN
  );
}

/** Check whether the dealer hand meets Vietnamese reveal-all requirements. */
export function canDealerReveal(hand: XiDachHandEvaluation): boolean {
  return (
    hand.isSpecial ||
    hand.rank === 'bust' ||
    hand.cardCount >= XI_DACH_MAX_HAND_SIZE ||
    hand.total >= XI_DACH_DEALER_REVEAL_MIN
  );
}
