import { getCurrentTurnPlayer, type ViewerId, verifyGameDefinition } from '@bil/game-core';
import { describe, expect, it } from 'vitest';
import { createUnoStandardDeck, getUnoCardPoints } from '../deck';
import { unoGameDefinition } from '../definition';
import type { UnoCard, UnoPlayerView, UnoState } from '../types';

function makeUnoMatch(playerCount: number, overrides: Partial<UnoState['config']> = {}) {
  const players = Array.from({ length: playerCount }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: false,
    color: '#ef4444',
  }));
  const config = {
    handSize: 7,
    stackDrawTwo: true,
    stackWildFour: false,
    forcePlayAfterDraw: false,
    ...overrides,
  };
  return unoGameDefinition.createInitialState({ seed: 2026, players, config }).state;
}

function findLeakedCardId(serialized: string, cards: readonly UnoCard[]): string | null {
  return cards.find((card) => serialized.includes(`"${card.id}"`))?.id ?? null;
}

function checkUnoSecretLeak(state: UnoState, viewerId: ViewerId, projected: UnoPlayerView) {
  const serialized = JSON.stringify(projected);
  if (serialized.includes('"drawPile"') || serialized.includes('"rngState"')) {
    return 'Exposed drawPile or rngState';
  }
  const leakedDraw = findLeakedCardId(serialized, state.deck.drawPile);
  if (leakedDraw) return `Leaked drawPile card ${leakedDraw}`;
  for (const [ownerId, cards] of Object.entries(state.hands)) {
    if (ownerId === viewerId) continue;
    const leaked = findLeakedCardId(serialized, cards);
    if (leaked) return `Leaked opponent ${ownerId} card ${leaked}`;
  }
  return null;
}

function withCustomState(base: UnoState, patch: Partial<UnoState>): UnoState {
  return { ...base, ...patch };
}

function card(id: string, color: UnoCard['color'], value: UnoCard['value']): UnoCard {
  return { id, color, value };
}

describe('@bil/game-uno deck & rules', () => {
  it('builds the exact 108-card standard UNO deck with unique IDs and points', () => {
    const deck = createUnoStandardDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((c) => c.id)).size).toBe(108);
    expect(getUnoCardPoints(card('a', 'red', '0'))).toBe(0);
    expect(getUnoCardPoints(card('b', 'blue', '9'))).toBe(9);
    expect(getUnoCardPoints(card('c', 'green', 'skip'))).toBe(20);
    expect(getUnoCardPoints(card('d', 'yellow', 'reverse'))).toBe(20);
    expect(getUnoCardPoints(card('e', 'red', 'draw2'))).toBe(20);
    expect(getUnoCardPoints(card('f', 'wild', 'wild'))).toBe(50);
    expect(getUnoCardPoints(card('g', 'wild', 'wild4'))).toBe(50);
  });

  it('treats Reverse as Skip in 2-player games and flips direction in 4-player games', () => {
    const two = makeUnoMatch(2);
    const rev = card('red-rev-x', 'red', 'reverse');
    const s2 = withCustomState(two, {
      activeColor: 'red',
      hands: {
        p1: [rev, card('blue-01-x', 'blue', '1')],
        p2: [card('red-02-x', 'red', '2'), card('green-03-x', 'green', '3')],
      },
    });
    const res2 = unoGameDefinition.applyCommand(
      s2,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: rev.id },
      { nowMs: 1 },
    );
    expect(res2.ok).toBe(true);
    if (!res2.ok) return;
    expect(getCurrentTurnPlayer(res2.state.turnRing)).toBe('p1');

    const four = makeUnoMatch(4);
    const s4 = withCustomState(four, {
      activeColor: 'red',
      hands: {
        p1: [rev, card('blue-01-x', 'blue', '1')],
        p2: [card('red-02-x', 'red', '2')],
        p3: [card('red-03-x', 'red', '3')],
        p4: [card('red-04-x', 'red', '4')],
      },
    });
    const res4 = unoGameDefinition.applyCommand(
      s4,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: rev.id },
      { nowMs: 1 },
    );
    expect(res4.ok).toBe(true);
    if (!res4.ok) return;
    expect(res4.state.turnRing.direction).toBe(-1);
    expect(getCurrentTurnPlayer(res4.state.turnRing)).toBe('p4');
  });

  it('handles Skip and Draw +2 stacking vs non-stacking', () => {
    const base = makeUnoMatch(3, { stackDrawTwo: true });
    const d1 = card('r-d2-1', 'red', 'draw2');
    const d2 = card('b-d2-2', 'blue', 'draw2');
    const s0 = withCustomState(base, {
      activeColor: 'red',
      hands: {
        p1: [d1, card('r-1', 'red', '1')],
        p2: [d2, card('g-2', 'green', '2')],
        p3: [card('y-3', 'yellow', '3'), card('y-4', 'yellow', '4')],
      },
    });
    const r1 = unoGameDefinition.applyCommand(
      s0,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: d1.id },
      { nowMs: 1 },
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.pendingDrawCount).toBe(2);

    const r2 = unoGameDefinition.applyCommand(
      r1.state,
      { type: 'PLAY_CARD', playerId: 'p2', cardId: d2.id },
      { nowMs: 2 },
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.pendingDrawCount).toBe(4);

    // p3 cannot play normal card under stack, must draw 4
    const bad = unoGameDefinition.applyCommand(
      r2.state,
      { type: 'PLAY_CARD', playerId: 'p3', cardId: 'y-3' },
      { nowMs: 3 },
    );
    expect(bad.ok).toBe(false);

    const drawn = unoGameDefinition.applyCommand(
      r2.state,
      { type: 'DRAW_CARD', playerId: 'p3' },
      { nowMs: 4 },
    );
    expect(drawn.ok).toBe(true);
    if (!drawn.ok) return;
    expect(drawn.state.hands.p3).toHaveLength(6);
    expect(drawn.state.pendingDrawCount).toBe(0);
    expect(getCurrentTurnPlayer(drawn.state.turnRing)).toBe('p1');
  });

  it('requires chosenColor on Wild +4 and supports stackWildFour toggle', () => {
    const base = makeUnoMatch(2, { stackWildFour: true });
    const w1 = card('w4-1', 'wild', 'wild4');
    const w2 = card('w4-2', 'wild', 'wild4');
    const s0 = withCustomState(base, {
      activeColor: 'red',
      hands: {
        p1: [w1, card('r-1', 'red', '1')],
        p2: [w2, card('g-2', 'green', '2')],
      },
    });

    const missingColor = unoGameDefinition.applyCommand(
      s0,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: w1.id },
      { nowMs: 1 },
    );
    expect(missingColor.ok).toBe(false);

    const r1 = unoGameDefinition.applyCommand(
      s0,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: w1.id, chosenColor: 'green' },
      { nowMs: 2 },
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.activeColor).toBe('green');
    expect(r1.state.pendingDrawCount).toBe(4);

    const r2 = unoGameDefinition.applyCommand(
      r1.state,
      { type: 'PLAY_CARD', playerId: 'p2', cardId: w2.id, chosenColor: 'blue' },
      { nowMs: 3 },
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.activeColor).toBe('blue');
    expect(r2.state.pendingDrawCount).toBe(8);
  });

  it('supports CATCH_UNO penalty (+2) and event secret stripping', () => {
    const base = makeUnoMatch(2);
    const s0 = withCustomState(base, {
      activeColor: 'red',
      hands: {
        p1: [card('r-1', 'red', '1'), card('r-2', 'red', '2')],
        p2: [card('b-1', 'blue', '1'), card('b-2', 'blue', '2')],
      },
    });

    const played = unoGameDefinition.applyCommand(
      s0,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: 'r-1' },
      { nowMs: 1 },
    );
    if (!played.ok) throw new Error('play failed');
    expect(played.state.unoVulnerablePlayerId).toBe('p1');

    const caught = unoGameDefinition.applyCommand(
      played.state,
      { type: 'CATCH_UNO', playerId: 'p2', targetPlayerId: 'p1' },
      { nowMs: 2 },
    );
    if (!caught.ok) throw new Error('catch failed');
    expect(caught.state.hands.p1).toHaveLength(3);
    expect(caught.state.unoVulnerablePlayerId).toBeNull();

    const p1Draw = unoGameDefinition.projectEventsForPlayer!(caught.events, 'p1').find(
      (e) => e.type === 'UNO_CARDS_DRAWN',
    );
    const p2Draw = unoGameDefinition.projectEventsForPlayer!(caught.events, 'p2').find(
      (e) => e.type === 'UNO_CARDS_DRAWN',
    );
    const specDraw = unoGameDefinition.projectEventsForPlayer!(caught.events, 'spectator').find(
      (e) => e.type === 'UNO_CARDS_DRAWN',
    );
    expect(p1Draw?.type === 'UNO_CARDS_DRAWN' && p1Draw.drawnCards?.length).toBe(2);
    expect(p2Draw?.type === 'UNO_CARDS_DRAWN' && 'drawnCards' in p2Draw).toBe(false);
    expect(specDraw?.type === 'UNO_CARDS_DRAWN' && 'drawnCards' in specDraw).toBe(false);
  });

  it('protects a player who pre-calls CALL_UNO at 2 cards', () => {
    const base = makeUnoMatch(2);
    const s0 = withCustomState(base, {
      activeColor: 'red',
      hands: {
        p1: [card('r-1', 'red', '1'), card('r-2', 'red', '2')],
        p2: [card('b-1', 'blue', '1'), card('b-2', 'blue', '2')],
      },
    });
    const preCall = unoGameDefinition.applyCommand(
      s0,
      { type: 'CALL_UNO', playerId: 'p1' },
      { nowMs: 3 },
    );
    if (!preCall.ok) throw new Error('preCall failed');
    const safePlay = unoGameDefinition.applyCommand(
      preCall.state,
      { type: 'PLAY_CARD', playerId: 'p1', cardId: 'r-1' },
      { nowMs: 4 },
    );
    if (!safePlay.ok) throw new Error('safePlay failed');
    expect(safePlay.state.unoVulnerablePlayerId).toBeNull();
  });

  it('supports drawing a playable card and passing turn, plus discard reshuffle', () => {
    const base = makeUnoMatch(2);
    const s0 = withCustomState(base, {
      activeColor: 'red',
      deck: {
        drawPile: [card('r-9', 'red', '9')],
        discardPile: [
          card('g-1', 'green', '1'),
          card('g-2', 'green', '2'),
          card('r-5', 'red', '5'),
        ],
        rngState: 12345,
      },
      hands: {
        p1: [card('b-1', 'blue', '1')],
        p2: [card('y-2', 'yellow', '2')],
      },
    });

    const drawn = unoGameDefinition.applyCommand(
      s0,
      { type: 'DRAW_CARD', playerId: 'p1' },
      { nowMs: 1 },
    );
    expect(drawn.ok).toBe(true);
    if (!drawn.ok) return;
    expect(drawn.state.drawnPlayableCardId).toBe('r-9');

    const passed = unoGameDefinition.applyCommand(
      drawn.state,
      { type: 'PASS_TURN', playerId: 'p1' },
      { nowMs: 2 },
    );
    expect(passed.ok).toBe(true);
    if (!passed.ok) return;
    expect(getCurrentTurnPlayer(passed.state.turnRing)).toBe('p2');

    // Drawing 2 forces reshuffle of earlier discard pile while keeping top discard r-5
    const reshuffled = unoGameDefinition.applyCommand(
      passed.state,
      { type: 'DRAW_CARD', playerId: 'p2' },
      { nowMs: 3 },
    );
    expect(reshuffled.ok).toBe(true);
    if (!reshuffled.ok) return;
    expect(reshuffled.state.deck.discardPile.at(-1)?.id).toBe('r-5');
  });

  it('passes verifyGameDefinition compliance & secret-leak checks for 2, 4, and 6 players', () => {
    for (const playerCount of [2, 4, 6]) {
      const report = verifyGameDefinition(unoGameDefinition, {
        playerCount,
        fuzzMatches: playerCount === 4 ? 20 : 8,
        maxCommandsPerMatch: 250,
        checkSecretLeak: checkUnoSecretLeak,
      });
      expect(report.errors).toEqual([]);
      expect(report.ok).toBe(true);
    }
  });
});
