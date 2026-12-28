import { getTopDiscard } from '@bil/game-core';
import { UNO_COLORS, type UnoCard, type UnoCardValue, type UnoState } from './types';

const UNO_DUPLICATE_NUMBERS: readonly UnoCardValue[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
];
const UNO_ACTION_VALUES: readonly UnoCardValue[] = ['skip', 'reverse', 'draw2'];
const UNO_NUMBER_SET: ReadonlySet<UnoCardValue> = new Set(['0', ...UNO_DUPLICATE_NUMBERS]);

/** Return true when the card is a non-wild numeric card (0 through 9). */
export function isUnoNumberCard(card: UnoCard): boolean {
  return card.color !== 'wild' && UNO_NUMBER_SET.has(card.value);
}

/** Build the standard 108-card UNO deck with unique deterministic fixed-format IDs. */
export function createUnoStandardDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  for (const color of UNO_COLORS) {
    deck.push({ id: `${color}-00-a`, color, value: '0' });
    for (const num of UNO_DUPLICATE_NUMBERS) {
      const padded = `0${num}`;
      deck.push({ id: `${color}-${padded}-a`, color, value: num });
      deck.push({ id: `${color}-${padded}-b`, color, value: num });
    }
    for (const action of UNO_ACTION_VALUES) {
      deck.push({ id: `${color}-${action}-a`, color, value: action });
      deck.push({ id: `${color}-${action}-b`, color, value: action });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `wild-0${i}`, color: 'wild', value: 'wild' });
    deck.push({ id: `wild4-0${i}`, color: 'wild', value: 'wild4' });
  }
  return deck;
}

/** Return official UNO scoring points for a single card (0-9 face value, 20 action, 50 wild). */
export function getUnoCardPoints(card: UnoCard): number {
  if (card.value === 'wild' || card.value === 'wild4') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value);
}

function canStackOnPendingDraw(state: UnoState, card: UnoCard): boolean {
  if (state.pendingDrawSource === 'draw2') {
    return state.config.stackDrawTwo && card.value === 'draw2';
  }
  if (state.pendingDrawSource === 'wild4') {
    return state.config.stackWildFour && card.value === 'wild4';
  }
  return false;
}

/** Check whether a card can legally be played against the current UNO state and stacking rules. */
export function canPlayUnoCard(state: UnoState, card: UnoCard): boolean {
  if (state.winnerId !== null) return false;
  if (state.drawnPlayableCardId !== null) return card.id === state.drawnPlayableCardId;
  if (state.pendingDrawCount > 0) return canStackOnPendingDraw(state, card);
  const topDiscard = getTopDiscard(state.deck);
  return (
    card.color === 'wild' ||
    card.color === state.activeColor ||
    (topDiscard !== null && card.value === topDiscard.value)
  );
}
