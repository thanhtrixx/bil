import {
  type CardRank,
  type CardSuit,
  createStandard52Deck,
  createTurnRing,
  type MatchPlayerSeat,
  type StandardCard,
  type ViewerId,
  verifyGameDefinition,
} from '@bil/game-core';
import { describe, expect, it } from 'vitest';
import {
  applyTienLenCommand,
  canBeatTienLenCombo,
  chooseTienLenBotCommand,
  chooseTienLenTimeoutCommand,
  createInitialTienLenState,
  detectTienLenCombo,
  getTienLenCardPower,
  isTienLenBombCut,
  projectTienLenStateForPlayer,
  type TienLenPlayerView,
  type TienLenState,
  tienLenGameDefinition,
} from '../index';

function card(rank: CardRank, suit: CardSuit): StandardCard {
  return { id: `${suit}-${rank}`, rank, suit };
}

function makeSeats(count: number): MatchPlayerSeat[] {
  const colors = ['#e11d48', '#2563eb', '#16a34a', '#d97706'];
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: false,
    color: colors[idx % colors.length]!,
  }));
}

function findOpponentCardLeak(
  hands: TienLenState['hands'],
  viewerId: ViewerId,
  visibleIds: ReadonlySet<string>,
): string | null {
  for (const [ownerId, hand] of Object.entries(hands)) {
    if (ownerId === viewerId) continue;
    const leaked = hand.find((c) => visibleIds.has(c.id));
    if (leaked) return `Viewer leaked opponent card ${leaked.id} belonging to ${ownerId}.`;
  }
  return null;
}

function checkTienLenSecretLeak(
  state: TienLenState,
  viewerId: ViewerId,
  projected: TienLenPlayerView,
): string | null {
  const raw = projected as unknown as Record<string, unknown>;
  if ('rngState' in raw || 'deck' in raw || 'hands' in raw) {
    return 'Projected state leaked private fields.';
  }
  const visibleIds = new Set(projected.myHand.map((c) => c.id));
  if (viewerId === 'spectator' && visibleIds.size > 0) {
    return 'Spectator should not see any hand cards.';
  }
  const cardLeak = findOpponentCardLeak(state.hands, viewerId, visibleIds);
  if (cardLeak) return cardLeak;
  if (projected.requiredOpeningCardId !== null && viewerId !== projected.activePlayerId) {
    return 'requiredOpeningCardId leaked to non-active viewer.';
  }
  return null;
}

describe('Tiến Lên card power ordering', () => {
  it('assigns strict total ordering 0..51 from 3♠ to 2♥', () => {
    const deck = createStandard52Deck();
    const powers = deck.map((c) => getTienLenCardPower(c));
    expect(new Set(powers).size).toBe(52);
    expect(Math.min(...powers)).toBe(0);
    expect(Math.max(...powers)).toBe(51);
    expect(getTienLenCardPower(card('3', 'spades'))).toBe(0);
    expect(getTienLenCardPower(card('3', 'hearts'))).toBe(3);
    expect(getTienLenCardPower(card('A', 'hearts'))).toBe(47);
    expect(getTienLenCardPower(card('2', 'spades'))).toBe(48);
    expect(getTienLenCardPower(card('2', 'hearts'))).toBe(51);
  });
});

describe('Tiến Lên combo detection', () => {
  it('detects single, pair, triple, and quad combinations', () => {
    expect(detectTienLenCombo([card('7', 'diamonds')])?.kind).toBe('single');
    expect(detectTienLenCombo([card('7', 'spades'), card('7', 'hearts')])?.kind).toBe('pair');
    expect(
      detectTienLenCombo([card('J', 'spades'), card('J', 'clubs'), card('J', 'hearts')])?.kind,
    ).toBe('triple');
    expect(
      detectTienLenCombo([
        card('Q', 'spades'),
        card('Q', 'clubs'),
        card('Q', 'diamonds'),
        card('Q', 'hearts'),
      ])?.kind,
    ).toBe('quad');
  });

  it('detects valid straights and rejects straights with 2, gaps, or <3 cards', () => {
    const straight = detectTienLenCombo([
      card('5', 'hearts'),
      card('3', 'spades'),
      card('4', 'clubs'),
    ]);
    expect(straight?.kind).toBe('straight');
    expect(straight?.length).toBe(3);
    expect(straight?.rank).toBe('5');

    expect(
      detectTienLenCombo([card('Q', 'spades'), card('K', 'clubs'), card('A', 'hearts')])?.kind,
    ).toBe('straight');
    expect(
      detectTienLenCombo([card('K', 'spades'), card('A', 'clubs'), card('2', 'hearts')]),
    ).toBeNull();
    expect(
      detectTienLenCombo([card('3', 'spades'), card('4', 'clubs'), card('6', 'hearts')]),
    ).toBeNull();
    expect(detectTienLenCombo([card('3', 'spades'), card('4', 'clubs')])).toBeNull();
  });

  it('detects 3-pair and 4-pair runs and rejects invalid pair runs', () => {
    const run3 = detectTienLenCombo([
      card('3', 'spades'),
      card('3', 'clubs'),
      card('4', 'spades'),
      card('4', 'hearts'),
      card('5', 'diamonds'),
      card('5', 'clubs'),
    ]);
    expect(run3?.kind).toBe('pair_run');
    expect(run3?.length).toBe(3);

    const run4 = detectTienLenCombo([
      card('6', 'spades'),
      card('6', 'clubs'),
      card('7', 'spades'),
      card('7', 'clubs'),
      card('8', 'spades'),
      card('8', 'clubs'),
      card('9', 'spades'),
      card('9', 'clubs'),
    ]);
    expect(run4?.kind).toBe('pair_run');
    expect(run4?.length).toBe(4);

    // Rejects pair run containing '2'
    expect(
      detectTienLenCombo([
        card('K', 'spades'),
        card('K', 'clubs'),
        card('A', 'spades'),
        card('A', 'clubs'),
        card('2', 'spades'),
        card('2', 'clubs'),
      ]),
    ).toBeNull();
    // Rejects duplicate cards
    expect(detectTienLenCombo([card('3', 'spades'), card('3', 'spades')])).toBeNull();
  });
});

describe('Tiến Lên beat rules & chặt heo bombs', () => {
  const singleTwoSpades = detectTienLenCombo([card('2', 'spades')])!;
  const singleTwoHearts = detectTienLenCombo([card('2', 'hearts')])!;
  const pairTwos = detectTienLenCombo([card('2', 'spades'), card('2', 'hearts')])!;
  const pairAces = detectTienLenCombo([card('A', 'spades'), card('A', 'hearts')])!;
  const quad3 = detectTienLenCombo([
    card('3', 'spades'),
    card('3', 'clubs'),
    card('3', 'diamonds'),
    card('3', 'hearts'),
  ])!;
  const quad9 = detectTienLenCombo([
    card('9', 'spades'),
    card('9', 'clubs'),
    card('9', 'diamonds'),
    card('9', 'hearts'),
  ])!;
  const run3Low = detectTienLenCombo([
    card('3', 'spades'),
    card('3', 'clubs'),
    card('4', 'spades'),
    card('4', 'clubs'),
    card('5', 'spades'),
    card('5', 'clubs'),
  ])!;
  const run3High = detectTienLenCombo([
    card('4', 'spades'),
    card('4', 'clubs'),
    card('5', 'spades'),
    card('5', 'clubs'),
    card('6', 'spades'),
    card('6', 'clubs'),
  ])!;
  const run4 = detectTienLenCombo([
    card('3', 'spades'),
    card('3', 'clubs'),
    card('4', 'spades'),
    card('4', 'clubs'),
    card('5', 'spades'),
    card('5', 'clubs'),
    card('6', 'spades'),
    card('6', 'clubs'),
  ])!;

  it('compares same kind and length by highest card power', () => {
    expect(canBeatTienLenCombo(singleTwoSpades, singleTwoHearts)).toBe(true);
    expect(isTienLenBombCut(singleTwoSpades, singleTwoHearts)).toBe(false);
    expect(canBeatTienLenCombo(pairAces, pairTwos)).toBe(true);
    expect(canBeatTienLenCombo(run3Low, run3High)).toBe(true);
    expect(canBeatTienLenCombo(quad3, quad9)).toBe(true);
    expect(canBeatTienLenCombo(quad9, quad3)).toBe(false);
  });

  it('enforces chặt heo bomb cuts on single 2, pair of 2s, 3-pair pine, and quad', () => {
    expect(canBeatTienLenCombo(singleTwoHearts, quad3)).toBe(true);
    expect(isTienLenBombCut(singleTwoHearts, quad3)).toBe(true);
    expect(canBeatTienLenCombo(singleTwoHearts, run3Low)).toBe(true);
    expect(isTienLenBombCut(singleTwoHearts, run3Low)).toBe(true);

    expect(canBeatTienLenCombo(pairTwos, run3Low)).toBe(false);
    expect(canBeatTienLenCombo(pairTwos, quad3)).toBe(true);
    expect(canBeatTienLenCombo(pairTwos, run4)).toBe(true);

    expect(canBeatTienLenCombo(run3Low, quad3)).toBe(true);
    expect(canBeatTienLenCombo(run3Low, run4)).toBe(true);

    expect(canBeatTienLenCombo(quad9, run3Low)).toBe(false);
    expect(canBeatTienLenCombo(quad9, run4)).toBe(true);

    // Bombs cannot cut regular non-2 singles or pairs
    const singleAce = detectTienLenCombo([card('A', 'hearts')])!;
    expect(canBeatTienLenCombo(singleAce, quad3)).toBe(false);
    expect(canBeatTienLenCombo(pairAces, quad3)).toBe(false);
  });
});

describe('Tiến Lên rules, opening, trick reset & scoring', () => {
  it('opens with 3♠ when dealt (4p) and falls back to lowest card when absent (2p)', () => {
    const fourPlayer = createInitialTienLenState({
      seed: 42,
      players: makeSeats(4),
      config: { requireLowestOpening: true },
    });
    expect(fourPlayer.state.requiredOpeningCardId).toBe('spades-3');
    const starterId =
      fourPlayer.events[0]?.type === 'TIEN_LEN_STARTED' ? fourPlayer.events[0].starterId : '';
    expect(fourPlayer.state.hands[starterId]?.some((c) => c.id === 'spades-3')).toBe(true);

    // Find a 2-player seed where 3♠ is not dealt
    let fallbackFound = false;
    for (let seed = 1; seed < 30; seed++) {
      const twoPlayer = createInitialTienLenState({
        seed,
        players: makeSeats(2),
        config: { requireLowestOpening: true },
      });
      const dealtIds = Object.values(twoPlayer.state.hands).flatMap((h) => h.map((c) => c.id));
      if (!dealtIds.includes('spades-3')) {
        expect(twoPlayer.state.requiredOpeningCardId).not.toBe('spades-3');
        expect(dealtIds).toContain(twoPlayer.state.requiredOpeningCardId);
        fallbackFound = true;
        break;
      }
    }
    expect(fallbackFound).toBe(true);
  });

  it('rejects opening play missing the required card and rejects passing on a fresh lead', () => {
    const init = createInitialTienLenState({
      seed: 7,
      players: makeSeats(4),
      config: { requireLowestOpening: true },
    });
    const active = init.state.turnRing.order[init.state.turnRing.currentIndex]!;
    const hand = init.state.hands[active]!;
    const nonOpening = hand.find((c) => c.id !== init.state.requiredOpeningCardId)!;

    expect(applyTienLenCommand(init.state, { type: 'PASS', playerId: active }).ok).toBe(false);
    expect(
      applyTienLenCommand(init.state, {
        type: 'PLAY_CARDS',
        playerId: active,
        cardIds: [nonOpening.id],
      }).ok,
    ).toBe(false);
  });

  it('skips passed players, resets trick when all others pass, and awards winner score', () => {
    const customState: TienLenState = {
      players: makeSeats(3).map((s) => ({
        id: s.id,
        name: s.name,
        avatar: 'hat',
        color: s.color,
        isBot: false,
      })),
      turnRing: createTurnRing(['p1', 'p2', 'p3'], 0),
      hands: {
        p1: [card('9', 'hearts')],
        p2: [card('3', 'spades'), card('4', 'spades')],
        p3: [card('5', 'clubs'), card('6', 'clubs'), card('7', 'clubs')],
      },
      deck: [],
      rngState: 123,
      currentTrick: {
        ownerId: 'p3',
        cards: [card('8', 'spades')],
        kind: 'single',
        length: 1,
        rank: '8',
        power: getTienLenCardPower(card('8', 'spades')),
      },
      passedIds: [],
      isFirstTurn: false,
      requiredOpeningCardId: null,
      winnerId: null,
      scores: { p1: 0, p2: 0, p3: 0 },
      config: { requireLowestOpening: true },
    };

    // p1 passes on p3's 8♠ -> turn moves to p2 (not owner)
    const afterP1Pass = applyTienLenCommand(customState, { type: 'PASS', playerId: 'p1' });
    expect(afterP1Pass.ok).toBe(true);
    if (!afterP1Pass.ok) return;
    expect(afterP1Pass.state.currentTrick?.ownerId).toBe('p3');
    expect(afterP1Pass.state.turnRing.order[afterP1Pass.state.turnRing.currentIndex]).toBe('p2');

    // 3♠ cannot beat 8♠
    const invalidPlay = applyTienLenCommand(afterP1Pass.state, {
      type: 'PLAY_CARDS',
      playerId: 'p2',
      cardIds: ['spades-3'],
    });
    expect(invalidPlay.ok).toBe(false);

    // p2 also passes -> all other players passed, trick resets to p3
    const afterP2Pass = applyTienLenCommand(afterP1Pass.state, { type: 'PASS', playerId: 'p2' });
    expect(afterP2Pass.ok).toBe(true);
    if (!afterP2Pass.ok) return;
    expect(afterP2Pass.state.currentTrick).toBeNull();
    expect(afterP2Pass.state.passedIds).toEqual([]);
    expect(afterP2Pass.state.turnRing.order[afterP2Pass.state.turnRing.currentIndex]).toBe('p3');
    expect(afterP2Pass.events.some((e) => e.type === 'TIEN_LEN_TRICK_RESET')).toBe(true);

    // p1 plays last card (9♥ beats 8♠) and wins immediately (2 + 3 = 5 remaining * 10 = 50 points)
    const p1WinRes = applyTienLenCommand(customState, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['hearts-9'],
    });
    expect(p1WinRes.ok).toBe(true);
    if (!p1WinRes.ok) return;
    expect(p1WinRes.state.winnerId).toBe('p1');
    expect(p1WinRes.state.scores).toEqual({ p1: 50, p2: 0, p3: 0 });
    expect(p1WinRes.events.some((e) => e.type === 'TIEN_LEN_GAME_WON')).toBe(true);
  });

  it('projects viewer-safe state with sorted hand and zero secret leaks', () => {
    const init = createInitialTienLenState({
      seed: 99,
      players: makeSeats(4),
      config: { requireLowestOpening: true },
    });
    const active = init.state.turnRing.order[init.state.turnRing.currentIndex]!;
    const activeView = projectTienLenStateForPlayer(init.state, active);
    expect(checkTienLenSecretLeak(init.state, active, activeView)).toBeNull();
    expect(activeView.requiredOpeningCardId).toBe(init.state.requiredOpeningCardId);
    for (let i = 1; i < activeView.myHand.length; i++) {
      expect(getTienLenCardPower(activeView.myHand[i]!)).toBeGreaterThan(
        getTienLenCardPower(activeView.myHand[i - 1]!),
      );
    }

    const spectatorView = projectTienLenStateForPlayer(init.state, 'spectator');
    expect(checkTienLenSecretLeak(init.state, 'spectator', spectatorView)).toBeNull();
    expect(spectatorView.myHand).toEqual([]);
    expect(spectatorView.requiredOpeningCardId).toBeNull();
  });

  it('supports bot and timeout command helpers cleanly', () => {
    const init = createInitialTienLenState({
      seed: 123,
      players: makeSeats(4),
      config: { requireLowestOpening: true },
    });
    const active = init.state.turnRing.order[init.state.turnRing.currentIndex]!;
    const botCmd = chooseTienLenBotCommand(init.state, active);
    expect(botCmd?.type).toBe('PLAY_CARDS');
    const timeoutLead = chooseTienLenTimeoutCommand(init.state, active);
    expect(timeoutLead?.type).toBe('PLAY_CARDS');

    if (botCmd) {
      const next = applyTienLenCommand(init.state, botCmd);
      expect(next.ok).toBe(true);
      if (next.ok) {
        const nextActive = next.state.turnRing.order[next.state.turnRing.currentIndex]!;
        expect(chooseTienLenTimeoutCommand(next.state, nextActive)).toEqual({
          type: 'PASS',
          playerId: nextActive,
        });
      }
    }
  });
});

describe('Tiến Lên GameDefinition compliance', () => {
  it('passes verifyGameDefinition for 4, 3, and 2 players with zero secret leaks', () => {
    for (const playerCount of [4, 3, 2]) {
      const report = verifyGameDefinition(tienLenGameDefinition, {
        playerCount,
        fuzzMatches: playerCount === 4 ? 15 : 6,
        maxCommandsPerMatch: 250,
        checkSecretLeak: checkTienLenSecretLeak,
      });
      expect(report.errors).toEqual([]);
      expect(report.ok).toBe(true);
      expect(report.totalCommandsApplied).toBeGreaterThan(0);
    }
  });
});
