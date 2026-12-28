import { describe, expect, it } from 'vitest';
import {
  createShuffledDeck,
  type DeckState,
  dealHands,
  discardCard,
  drawFromDeck,
  getTopDiscard,
  projectHandsForViewer,
} from '../deckKit';
import { normalizeSeed } from '../rng';

const SAMPLE_CARDS = ['R1', 'R2', 'R3', 'G1', 'G2', 'G3', 'B1', 'B2', 'B3', 'Y1', 'Y2', 'Y3'];

describe('@bil/game-core DeckKit — createShuffledDeck', () => {
  it('shuffles deterministically without mutating the input array', () => {
    const input = [...SAMPLE_CARDS];
    const deckA = createShuffledDeck(input, 42, true);
    const deckB = createShuffledDeck(input, 42, true);

    expect(input).toEqual(SAMPLE_CARDS);
    expect(deckA).toEqual(deckB);
    expect(deckA.discardPile).toEqual([]);
    expect([...deckA.drawPile].sort()).toEqual([...SAMPLE_CARDS].sort());
    expect(deckA.drawPile).not.toEqual(SAMPLE_CARDS);
  });

  it('normalizes zero seeds only when normalize is true and preserves rngState otherwise', () => {
    const normalized = createShuffledDeck(SAMPLE_CARDS, 0, true);
    const fromNormalizedState = createShuffledDeck(SAMPLE_CARDS, normalizeSeed(0), false);
    const rawState = createShuffledDeck(SAMPLE_CARDS, 0);

    expect(normalized).toEqual(fromNormalizedState);
    expect(rawState.rngState).not.toBe(normalized.rngState);
  });
});

describe('@bil/game-core DeckKit — drawFromDeck', () => {
  it('draws from the front of drawPile and treats zero/negative counts as no-ops', () => {
    const deck: DeckState<string> = {
      drawPile: ['C1', 'C2', 'C3', 'C4'],
      discardPile: [],
      rngState: normalizeSeed(7),
    };

    expect(drawFromDeck(deck, 0)).toEqual({ drawn: [], deck, reshuffled: false });
    expect(drawFromDeck(deck, -3)).toEqual({ drawn: [], deck, reshuffled: false });

    const res = drawFromDeck(deck, 2);
    expect(res.drawn).toEqual(['C1', 'C2']);
    expect(res.deck.drawPile).toEqual(['C3', 'C4']);
    expect(res.reshuffled).toBe(false);
    expect(deck.drawPile).toEqual(['C1', 'C2', 'C3', 'C4']);
  });

  it('auto-reshuffles discardPile while preserving the top discard when keepTopDiscard = 1', () => {
    const initial: DeckState<string> = {
      drawPile: ['D1'],
      discardPile: ['X1', 'X2', 'X3', 'TOP'],
      rngState: normalizeSeed(99),
    };

    const resA = drawFromDeck(initial, 3, 1);
    const resB = drawFromDeck(initial, 3, 1);

    expect(resA).toEqual(resB);
    expect(resA.reshuffled).toBe(true);
    expect(resA.drawn[0]).toBe('D1');
    expect(resA.drawn).toHaveLength(3);
    expect(resA.deck.discardPile).toEqual(['TOP']);
    expect(resA.deck.drawPile).toHaveLength(1);
    expect([...resA.drawn, ...resA.deck.drawPile, ...resA.deck.discardPile].sort()).toEqual(
      ['D1', 'TOP', 'X1', 'X2', 'X3'].sort(),
    );
  });

  it('recycles the entire discardPile when keepTopDiscard = 0', () => {
    const initial: DeckState<string> = {
      drawPile: [],
      discardPile: ['A', 'B', 'C'],
      rngState: normalizeSeed(123),
    };

    const res = drawFromDeck(initial, 2, 0);
    expect(res.reshuffled).toBe(true);
    expect(res.drawn).toHaveLength(2);
    expect(res.deck.discardPile).toEqual([]);
    expect(res.deck.drawPile).toHaveLength(1);
    expect([...res.drawn, ...res.deck.drawPile].sort()).toEqual(['A', 'B', 'C']);
  });

  it('stops gracefully when drawPile and recyclable discards are exhausted', () => {
    const initial: DeckState<string> = {
      drawPile: ['D1'],
      discardPile: ['ONLY_TOP'],
      rngState: normalizeSeed(55),
    };

    const res = drawFromDeck(initial, 5, 1);
    expect(res.drawn).toEqual(['D1']);
    expect(res.deck.drawPile).toEqual([]);
    expect(res.deck.discardPile).toEqual(['ONLY_TOP']);
    expect(res.reshuffled).toBe(false);

    const emptyRes = drawFromDeck(res.deck, 2, 1);
    expect(emptyRes.drawn).toEqual([]);
    expect(emptyRes.reshuffled).toBe(false);
    expect(emptyRes.deck.discardPile).toEqual(['ONLY_TOP']);
  });
});

describe('@bil/game-core DeckKit — discardCard & getTopDiscard', () => {
  it('returns null on an empty discardPile and tracks the top card immutably', () => {
    const deck = createShuffledDeck(SAMPLE_CARDS, 11, true);
    expect(getTopDiscard(deck)).toBeNull();

    const afterFirst = discardCard(deck, 'R1');
    const afterSecond = discardCard(afterFirst, 'G2');

    expect(deck.discardPile).toEqual([]);
    expect(getTopDiscard(afterFirst)).toBe('R1');
    expect(getTopDiscard(afterSecond)).toBe('G2');
    expect(afterSecond.discardPile).toEqual(['R1', 'G2']);
  });
});

describe('@bil/game-core DeckKit — dealHands', () => {
  it('deals evenly across players and conserves all cards', () => {
    const initial = createShuffledDeck(SAMPLE_CARDS, 2026, true);
    const { hands, deck } = dealHands(initial, ['p1', 'p2', 'p3'], 3);

    expect(hands.p1).toHaveLength(3);
    expect(hands.p2).toHaveLength(3);
    expect(hands.p3).toHaveLength(3);
    expect(deck.drawPile).toHaveLength(3);

    const dealtCount = Object.values(hands).reduce((sum, cards) => sum + cards.length, 0);
    expect(dealtCount + deck.drawPile.length).toBe(SAMPLE_CARDS.length);

    const allCards = [...hands.p1!, ...hands.p2!, ...hands.p3!, ...deck.drawPile];
    expect(allCards.sort()).toEqual([...SAMPLE_CARDS].sort());
  });
});

describe('@bil/game-core DeckKit — projectHandsForViewer', () => {
  const hands = {
    p1: ['SECRET_A1', 'SECRET_A2'],
    p2: ['SECRET_B1', 'SECRET_B2', 'SECRET_B3'],
    p3: ['SECRET_C1'],
  } as const;

  it('exposes only the viewing player hand and public counts with zero opponent leakage', () => {
    const viewA = projectHandsForViewer(hands, 'p1');
    expect(viewA.myHand).toEqual(['SECRET_A1', 'SECRET_A2']);
    expect(viewA.handCounts).toEqual({ p1: 2, p2: 3, p3: 1 });
    expect(JSON.stringify(viewA)).not.toContain('SECRET_B');
    expect(JSON.stringify(viewA)).not.toContain('SECRET_C');

    const viewB = projectHandsForViewer(hands, 'p2');
    expect(viewB.myHand).toEqual(['SECRET_B1', 'SECRET_B2', 'SECRET_B3']);
    expect(viewB.handCounts).toEqual({ p1: 2, p2: 3, p3: 1 });
    expect(JSON.stringify(viewB)).not.toContain('SECRET_A');
    expect(JSON.stringify(viewB)).not.toContain('SECRET_C');
  });

  it('hides all cards from spectators and unknown viewers', () => {
    const spectatorView = projectHandsForViewer(hands, 'spectator');
    expect(spectatorView.myHand).toEqual([]);
    expect(spectatorView.handCounts).toEqual({ p1: 2, p2: 3, p3: 1 });
    expect(JSON.stringify(spectatorView)).not.toContain('SECRET_');

    const unknownView = projectHandsForViewer(hands, 'outsider');
    expect(unknownView.myHand).toEqual([]);
    expect(unknownView.handCounts).toEqual({ p1: 2, p2: 3, p3: 1 });
    expect(JSON.stringify(unknownView)).not.toContain('SECRET_');
  });
});
