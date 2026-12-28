import {
  createChipLedger,
  createShuffledDeck,
  createSimultaneousCollector,
  createStandard52Deck,
  type MatchPlayerSeat,
  type StandardCard,
  type ViewerId,
  verifyGameDefinition,
} from '@bil/game-core';
import { describe, expect, it } from 'vitest';
import {
  applyXiDachCommand,
  chooseXiDachBotCommand,
  chooseXiDachTimeoutCommand,
  compareXiDachHands,
  createInitialXiDachState,
  evaluateXiDachHand,
  getXiDachLegalCommandTypes,
  projectXiDachStateForPlayer,
  type XiDachCommand,
  XiDachCommandSchema,
  XiDachGameConfigSchema,
  type XiDachPlayerView,
  type XiDachState,
  xiDachGameDefinition,
} from '../index';

function card(rank: StandardCard['rank'], suit: StandardCard['suit'] = 'hearts'): StandardCard {
  return { id: `${suit}-${rank}`, suit, rank };
}

function makeSeats(count: number): MatchPlayerSeat[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: idx > 0,
    color: '#ef4444',
  }));
}

function checkHiddenPhaseLeak(
  state: XiDachState,
  viewerId: ViewerId,
  projected: XiDachPlayerView,
): string | null {
  if (projected.revealedHands !== null || projected.revealedEvals !== null) {
    return 'Projected state exposed revealedHands before REVEALED';
  }
  if (viewerId === 'spectator') {
    return projected.myHand.length > 0
      ? 'Spectator received private cards during hidden phase'
      : null;
  }
  const ownCards = state.hands[viewerId] ?? [];
  return projected.myHand.length !== ownCards.length ? 'Viewer hand length mismatch' : null;
}

function checkNoSecretLeak(
  state: XiDachState,
  viewerId: ViewerId,
  projected: XiDachPlayerView,
): string | null {
  const raw = JSON.stringify(projected);
  if (raw.includes('drawPile') || raw.includes('rngState')) {
    return 'Projected state leaked deck or rngState key';
  }
  if (state.phase === 'REVEALED' || state.phase === 'GAME_OVER') return null;
  return checkHiddenPhaseLeak(state, viewerId, projected);
}

function makeCustomHandState(
  hands: Record<string, StandardCard[]>,
  phase: XiDachState['phase'],
  bets: Record<string, number>,
  startingChips = 1000,
): XiDachState {
  const seats = makeSeats(Object.keys(hands).length);
  const playerIds = seats.map((s) => s.id);
  const base = createInitialXiDachState({
    seed: 123,
    players: seats,
    config: XiDachGameConfigSchema.parse({ startingChips, maxRounds: 8 }),
  }).state;

  const balances: Record<string, number> = {};
  const betMap: Record<string, { slot: 'hand'; amount: number }[]> = {};
  for (const id of playerIds) {
    const wager = bets[id] ?? 0;
    balances[id] = startingChips - wager;
    betMap[id] = wager > 0 ? [{ slot: 'hand', amount: wager }] : [];
  }

  return {
    ...base,
    phase,
    ledger: { ...createChipLedger<'hand'>(playerIds, startingChips), balances, bets: betMap },
    lockCollector: createSimultaneousCollector<true>([]),
    deck: createShuffledDeck(createStandard52Deck(), 99, true),
    hands,
    activeTurnIds: playerIds.slice(1),
    turnCursor: 0,
  };
}

describe('evaluateXiDachHand', () => {
  it('detects Xi Bang and Xi Dach two-card naturals', () => {
    const xiBang = evaluateXiDachHand([card('A', 'spades'), card('A', 'hearts')]);
    expect(xiBang).toEqual({ rank: 'xi_bang', total: 21, cardCount: 2, isSpecial: true });

    for (const tenRank of ['10', 'J', 'Q', 'K'] as const) {
      const xiDach = evaluateXiDachHand([card('A'), card(tenRank, 'clubs')]);
      expect(xiDach).toEqual({ rank: 'xi_dach', total: 21, cardCount: 2, isSpecial: true });
    }
  });

  it('evaluates smart Aces for 2 and 3+ card hands', () => {
    expect(evaluateXiDachHand([card('A'), card('9')])).toMatchObject({ rank: 'normal', total: 20 });
    expect(evaluateXiDachHand([card('A'), card('4')])).toMatchObject({ rank: 'non', total: 15 });
    expect(evaluateXiDachHand([card('A'), card('5'), card('6')])).toMatchObject({
      rank: 'normal',
      total: 21,
    });
    expect(evaluateXiDachHand([card('A'), card('A', 'clubs'), card('9')])).toMatchObject({
      rank: 'normal',
      total: 21,
    });
    expect(
      evaluateXiDachHand([card('A'), card('A', 'clubs'), card('K'), card('10')]),
    ).toMatchObject({ rank: 'bust', total: 22 });
  });

  it('classifies Ngu Linh, normal, non, and bust hands', () => {
    expect(evaluateXiDachHand([card('2'), card('3'), card('4'), card('5'), card('6')])).toEqual({
      rank: 'ngu_linh',
      total: 20,
      cardCount: 5,
      isSpecial: true,
    });
    expect(evaluateXiDachHand([card('10'), card('6')])).toMatchObject({
      rank: 'normal',
      total: 16,
    });
    expect(evaluateXiDachHand([card('9'), card('6')])).toMatchObject({ rank: 'non', total: 15 });
    expect(evaluateXiDachHand([card('10'), card('9'), card('5')])).toMatchObject({
      rank: 'bust',
      total: 24,
    });
  });
});

describe('compareXiDachHands', () => {
  it('orders hand tiers correctly and resolves Ngu Linh lower-wins and bust pushes', () => {
    const xiBang = evaluateXiDachHand([card('A'), card('A', 'spades')]);
    const xiDach = evaluateXiDachHand([card('A'), card('K')]);
    const nguLinh15 = evaluateXiDachHand([
      card('2'),
      card('2', 'clubs'),
      card('3'),
      card('4'),
      card('4', 'clubs'),
    ]);
    const nguLinh20 = evaluateXiDachHand([card('2'), card('3'), card('4'), card('5'), card('6')]);
    const normal20 = evaluateXiDachHand([card('10'), card('Q')]);
    const normal18 = evaluateXiDachHand([card('10'), card('8')]);
    const non14 = evaluateXiDachHand([card('8'), card('6')]);
    const bust23 = evaluateXiDachHand([card('10'), card('8'), card('5')]);
    const bust25 = evaluateXiDachHand([card('10'), card('9'), card('6')]);

    expect(compareXiDachHands(xiBang, xiDach)).toBe(1);
    expect(compareXiDachHands(xiDach, nguLinh15)).toBe(1);
    expect(compareXiDachHands(nguLinh15, nguLinh20)).toBe(1);
    expect(compareXiDachHands(nguLinh20, nguLinh15)).toBe(-1);
    expect(compareXiDachHands(nguLinh20, nguLinh20)).toBe(0);
    expect(compareXiDachHands(nguLinh20, normal20)).toBe(1);
    expect(compareXiDachHands(normal20, normal18)).toBe(1);
    expect(compareXiDachHands(normal18, non14)).toBe(1);
    expect(compareXiDachHands(non14, bust23)).toBe(1);
    expect(compareXiDachHands(bust23, bust25)).toBe(0);
    expect(compareXiDachHands(xiBang, xiBang)).toBe(0);
    expect(compareXiDachHands(xiDach, xiDach)).toBe(0);
  });
});

describe('payouts and rule enforcement', () => {
  it('pays 3x for special wins, 2x for normal wins, refunds push, and forfeits loss', () => {
    const state = makeCustomHandState(
      {
        p1: [card('10'), card('7')], // dealer 17
        p2: [card('A'), card('A', 'spades')], // xi_bang -> win 3x (+200)
        p3: [card('10'), card('8')], // normal 18 -> win 2x (+100)
        p4: [card('9'), card('8')], // normal 17 -> push (0)
        p5: [card('10'), card('6')], // normal 16 -> loss (-100)
      },
      'DEALER_TURN',
      { p2: 100, p3: 100, p4: 100, p5: 100 },
      1000,
    );

    const res = applyXiDachCommand(state, { type: 'REVEAL_ALL', playerId: 'p1' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.phase).toBe('REVEALED');
    expect(res.state.ledger.balances).toEqual({
      p1: 1000,
      p2: 1200,
      p3: 1100,
      p4: 1000,
      p5: 900,
    });
    expect(
      res.state.lastSettlements.map((s) => [s.playerId, s.outcome, s.payout, s.delta]),
    ).toEqual([
      ['p2', 'win', 300, 200],
      ['p3', 'win', 200, 100],
      ['p4', 'push', 100, 0],
      ['p5', 'loss', 0, -100],
    ]);
  });

  it('rejects player STAND below 16 and dealer REVEAL_ALL below 15', () => {
    const playerLow = makeCustomHandState(
      { p1: [card('10'), card('4')], p2: [card('9'), card('6')] },
      'PLAYER_TURNS',
      { p2: 100 },
    );
    expect(getXiDachLegalCommandTypes(playerLow, 'p2')).toEqual(['HIT']);
    expect(applyXiDachCommand(playerLow, { type: 'STAND', playerId: 'p2' }).ok).toBe(false);

    const dealerLow = makeCustomHandState(
      { p1: [card('10'), card('4')], p2: [card('10'), card('8')] },
      'DEALER_TURN',
      { p2: 100 },
    );
    expect(getXiDachLegalCommandTypes(dealerLow, 'p1')).toEqual(['HIT']);
    expect(applyXiDachCommand(dealerLow, { type: 'REVEAL_ALL', playerId: 'p1' }).ok).toBe(false);
  });

  it('refunds bets on CLEAR_BETS and auto-advances REVEALED with zero AFK strikes', () => {
    const init = createInitialXiDachState({
      seed: 7,
      players: makeSeats(2),
      config: XiDachGameConfigSchema.parse({}),
    }).state;
    const bet = applyXiDachCommand(init, { type: 'PLACE_BET', playerId: 'p2', amount: 250 });
    expect(bet.ok).toBe(true);
    if (!bet.ok) return;
    expect(bet.state.ledger.balances.p2).toBe(750);

    const cleared = applyXiDachCommand(bet.state, { type: 'CLEAR_BETS', playerId: 'p2' });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.state.ledger.balances.p2).toBe(1000);

    const revealedState = makeCustomHandState(
      { p1: [card('10'), card('7')], p2: [card('10'), card('8')] },
      'REVEALED',
      {},
    );
    expect(xiDachGameDefinition.getTimerPolicy?.(revealedState, revealedState.config)).toEqual({
      durationSeconds: 10,
      allowExtend: false,
      autoAdvance: true,
    });
    expect(chooseXiDachBotCommand(revealedState, 'p1')).toBeNull();
    expect(chooseXiDachTimeoutCommand(revealedState, 'p1')).toEqual({
      type: 'NEXT_ROUND',
      playerId: 'p1',
    });
  });

  it('masks hidden hands strictly during PLAYER_TURNS and DEALER_TURN and reveals after', () => {
    const hands = {
      p1: [card('10'), card('7')],
      p2: [card('9'), card('8')],
      p3: [card('A'), card('5')],
    };

    for (const phase of ['PLAYER_TURNS', 'DEALER_TURN'] as const) {
      const state = makeCustomHandState(hands, phase, { p2: 100, p3: 100 });
      for (const viewer of ['p1', 'p2', 'p3', 'spectator'] as const) {
        const projected = projectXiDachStateForPlayer(state, viewer);
        expect(checkNoSecretLeak(state, viewer, projected)).toBeNull();
        expect(projected.handCounts).toEqual({ p1: 2, p2: 2, p3: 2 });
        if (viewer !== 'spectator') {
          expect(projected.myHand).toEqual(hands[viewer]);
        }
      }
    }

    const revealed = makeCustomHandState(hands, 'REVEALED', {});
    const specView = projectXiDachStateForPlayer(revealed, 'spectator');
    expect(specView.revealedHands).toEqual(hands);
    expect(specView.revealedEvals?.p1?.total).toBe(17);
  });

  it('scores Ngũ Linh Aces at lowest valid total and strips busted flag on PLAYER_HIT for non-owners', () => {
    const aceFive = evaluateXiDachHand([
      card('A'),
      card('2', 'spades'),
      card('2', 'clubs'),
      card('2', 'diamonds'),
      card('3'),
    ]);
    const nonAceFive = evaluateXiDachHand([
      card('2', 'hearts'),
      card('2', 'spades'),
      card('3', 'clubs'),
      card('4', 'diamonds'),
      card('4', 'hearts'),
    ]);
    expect(aceFive.rank).toBe('ngu_linh');
    expect(aceFive.total).toBe(10);
    expect(compareXiDachHands(aceFive, nonAceFive)).toBe(1);

    const sampleEvent = [
      { type: 'PLAYER_HIT' as const, playerId: 'p2', cardCount: 3, busted: true },
    ];
    const ownerEvents = xiDachGameDefinition.projectEventsForPlayer!(sampleEvent, 'p2');
    const dealerEvents = xiDachGameDefinition.projectEventsForPlayer!(sampleEvent, 'p1');
    const specEvents = xiDachGameDefinition.projectEventsForPlayer!(sampleEvent, 'spectator');
    expect(ownerEvents[0]?.type === 'PLAYER_HIT' && ownerEvents[0].busted).toBe(true);
    expect(dealerEvents[0]?.type === 'PLAYER_HIT' && dealerEvents[0].busted).toBe(false);
    expect(specEvents[0]?.type === 'PLAYER_HIT' && specEvents[0].busted).toBe(false);
  });
});

describe('schemas and GameDefinition compliance', () => {
  it('enforces config and command schema bounds', () => {
    expect(XiDachGameConfigSchema.parse({})).toEqual({ startingChips: 1000, maxRounds: 8 });
    expect(XiDachGameConfigSchema.safeParse({ startingChips: 50 }).success).toBe(false);
    expect(XiDachGameConfigSchema.safeParse({ startingChips: 200_000 }).success).toBe(false);
    expect(XiDachGameConfigSchema.safeParse({ maxRounds: 0 }).success).toBe(false);
    expect(XiDachGameConfigSchema.safeParse({ maxRounds: 21 }).success).toBe(false);

    expect(
      XiDachCommandSchema.safeParse({ type: 'PLACE_BET', playerId: 'p2', amount: 0 }).success,
    ).toBe(false);
    expect(XiDachCommandSchema.safeParse({ type: 'HIT', playerId: 'p2' }).success).toBe(true);
  });

  it('passes verifyGameDefinition fuzz, determinism, serialization, and secret-leak checks', () => {
    const report = verifyGameDefinition(xiDachGameDefinition, {
      playerCount: 4,
      fuzzMatches: 12,
      maxCommandsPerMatch: 250,
      chooseCommand: (state, actingId): XiDachCommand | null =>
        state.phase === 'REVEALED'
          ? chooseXiDachTimeoutCommand(state, actingId)
          : chooseXiDachBotCommand(state, actingId),
      checkSecretLeak: checkNoSecretLeak,
    });
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.matchesFuzzed).toBe(12);
    expect(report.totalCommandsApplied).toBeGreaterThan(0);
  });
});
