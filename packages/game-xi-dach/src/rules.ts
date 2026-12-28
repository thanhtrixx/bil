import {
  type ChipLedger,
  clearPlayerBets,
  createChipLedger,
  createShuffledDeck,
  createSimultaneousCollector,
  createStandard52Deck,
  drawFromDeck,
  getPendingPlayerIds,
  getPlayerBetTotal,
  isSimultaneousComplete,
  type MatchSetup,
  mapMatchPlayers,
  placeChipBet,
  type SimultaneousCollector,
  type StandardCard,
  settleChipBets,
  submitSimultaneousAction,
  type TransitionResult,
} from '@bil/game-core';
import {
  canDealerReveal,
  canPlayerStand,
  compareXiDachHands,
  evaluateXiDachHand,
  getXiDachWinMultiplier,
  toXiDachOutcome,
  XI_DACH_MAX_HAND_SIZE,
} from './scoring';
import type {
  XiDachCommand,
  XiDachEvent,
  XiDachGameConfig,
  XiDachHandEvaluation,
  XiDachSettlementEntry,
  XiDachState,
} from './types';

type Result = TransitionResult<XiDachState, XiDachEvent>;

const readBalance = (ledger: ChipLedger<'hand'>, id: string): number =>
  Object.hasOwn(ledger.balances, id) ? (ledger.balances[id] ?? 0) : 0;
const getBettorIds = (state: XiDachState): string[] => state.players.slice(1).map((p) => p.id);
const getActiveBettors = (state: XiDachState): string[] =>
  getBettorIds(state).filter((id) => getPlayerBetTotal(state.ledger, id) > 0);
const currentTurnId = (state: XiDachState): string | null =>
  state.phase === 'PLAYER_TURNS' ? (state.activeTurnIds[state.turnCursor] ?? null) : null;
const isNatural = (ev: XiDachHandEvaluation): boolean =>
  ev.rank === 'xi_bang' || ev.rank === 'xi_dach';

function computeWinners(state: XiDachState, ledger: ChipLedger<'hand'>): string[] {
  const bettors = getBettorIds(state);
  const topScore = Math.max(...bettors.map((id) => readBalance(ledger, id)));
  return bettors.filter((id) => readBalance(ledger, id) === topScore);
}

function settlePlayerBet(
  ledger: ChipLedger<'hand'>,
  playerId: string,
  outcome: 'win' | 'loss' | 'push',
  playerEval: XiDachHandEvaluation,
): { ledger: ChipLedger<'hand'>; payout: number; delta: number } {
  const bet = getPlayerBetTotal(ledger, playerId);
  if (outcome === 'push')
    return { ledger: clearPlayerBets(ledger, playerId), payout: bet, delta: 0 };
  const single: ChipLedger<'hand'> = {
    balances: { [playerId]: ledger.balances[playerId] ?? 0 },
    bets: { [playerId]: ledger.bets[playerId] ?? [] },
  };
  const mult = outcome === 'win' ? getXiDachWinMultiplier(playerEval) : 0;
  const settled = settleChipBets(single, () => mult);
  return {
    ledger: {
      balances: { ...ledger.balances, [playerId]: settled.ledger.balances[playerId] ?? 0 },
      bets: { ...ledger.bets, [playerId]: [] },
    },
    payout: settled.payouts[playerId] ?? 0,
    delta: settled.deltas[playerId] ?? 0,
  };
}

function finalizeRound(state: XiDachState, events: XiDachEvent[]): Result {
  const dealerEval = evaluateXiDachHand(state.hands[state.dealerId] ?? []);
  let nextLedger = state.ledger;
  const settlements: XiDachSettlementEntry[] = [];
  for (const playerId of getActiveBettors(state)) {
    const bet = getPlayerBetTotal(nextLedger, playerId);
    const hand = evaluateXiDachHand(state.hands[playerId] ?? []);
    const outcome = toXiDachOutcome(compareXiDachHands(hand, dealerEval));
    const settled = settlePlayerBet(nextLedger, playerId, outcome, hand);
    nextLedger = settled.ledger;
    settlements.push({
      playerId,
      bet,
      outcome,
      payout: settled.payout,
      delta: settled.delta,
      hand,
    });
  }
  const allBroke = getBettorIds(state).every((id) => readBalance(nextLedger, id) <= 0);
  const finished = state.round >= state.config.maxRounds || allBroke;
  const winnerIds = finished ? computeWinners(state, nextLedger) : [];
  return {
    ok: true,
    state: {
      ...state,
      phase: finished ? 'GAME_OVER' : 'REVEALED',
      ledger: nextLedger,
      dealerHandEval: dealerEval,
      lastSettlements: settlements,
      winnerIds,
    },
    events: [
      ...events,
      { type: 'ROUND_REVEALED', round: state.round, dealerHand: dealerEval, settlements },
      ...(finished ? [{ type: 'GAME_FINISHED' as const, winnerIds }] : []),
    ],
  };
}

function partitionDealtBettors(
  activeBettors: readonly string[],
  hands: Readonly<Record<string, readonly StandardCard[]>>,
): { stoodIds: string[]; activeTurnIds: string[] } {
  const stoodIds: string[] = [];
  const activeTurnIds: string[] = [];
  for (const id of activeBettors) {
    if (isNatural(evaluateXiDachHand(hands[id] ?? []))) stoodIds.push(id);
    else activeTurnIds.push(id);
  }
  return { stoodIds, activeTurnIds };
}

function startDealPhase(
  state: XiDachState,
  lockCollector: SimultaneousCollector<true>,
  events: XiDachEvent[],
): Result {
  const activeBettors = getActiveBettors(state);
  if (activeBettors.length === 0) {
    return finalizeRound({ ...state, lockCollector, hands: {}, activeTurnIds: [] }, events);
  }
  let deck = createShuffledDeck(createStandard52Deck(), state.rngState, true);
  const hands: Record<string, StandardCard[]> = {};
  for (const id of [...activeBettors, state.dealerId]) {
    const deal = drawFromDeck(deck, 2, 0);
    hands[id] = deal.drawn;
    deck = deal.deck;
  }
  const dealtEvents: XiDachEvent[] = [
    ...events,
    {
      type: 'CARDS_DEALT',
      round: state.round,
      dealerId: state.dealerId,
      participantIds: activeBettors,
    },
  ];
  const base: XiDachState = {
    ...state,
    lockCollector,
    deck,
    hands,
    rngState: deck.rngState,
    lastSettlements: [],
  };
  const dealerEval = evaluateXiDachHand(hands[state.dealerId] ?? []);
  if (isNatural(dealerEval)) return finalizeRound(base, dealtEvents);

  const { stoodIds, activeTurnIds } = partitionDealtBettors(activeBettors, hands);
  if (activeTurnIds.length === 0) {
    return {
      ok: true,
      state: {
        ...base,
        phase: 'DEALER_TURN',
        activeTurnIds: [],
        turnCursor: 0,
        stoodIds,
        dealerHandEval: dealerEval,
      },
      events: [...dealtEvents, { type: 'DEALER_TURN_STARTED', dealerId: state.dealerId }],
    };
  }
  return {
    ok: true,
    state: {
      ...base,
      phase: 'PLAYER_TURNS',
      activeTurnIds,
      turnCursor: 0,
      stoodIds,
      dealerHandEval: null,
    },
    events: dealtEvents,
  };
}

function advanceTurn(state: XiDachState, playerId: string, events: XiDachEvent[]): Result {
  const stoodIds = state.stoodIds.includes(playerId)
    ? state.stoodIds
    : [...state.stoodIds, playerId];
  const nextCursor = state.turnCursor + 1;
  if (nextCursor >= state.activeTurnIds.length) {
    return {
      ok: true,
      state: {
        ...state,
        phase: 'DEALER_TURN',
        turnCursor: nextCursor,
        stoodIds,
        dealerHandEval: evaluateXiDachHand(state.hands[state.dealerId] ?? []),
      },
      events: [...events, { type: 'DEALER_TURN_STARTED', dealerId: state.dealerId }],
    };
  }
  return { ok: true, state: { ...state, turnCursor: nextCursor, stoodIds }, events };
}

function assertPendingBettor(state: XiDachState, playerId: string): string | null {
  if (state.phase !== 'BETTING') return 'Command is only allowed during BETTING';
  return getPendingPlayerIds(state.lockCollector).includes(playerId)
    ? null
    : 'Player is not pending in the current betting round';
}

function validateHitTarget(state: XiDachState, playerId: string): { isDealer: boolean } | string {
  const isDealer = state.phase === 'DEALER_TURN' && playerId === state.dealerId;
  if (!isDealer && currentTurnId(state) !== playerId) return 'It is not this player turn to hit';
  const hand = state.hands[playerId] ?? [];
  if (hand.length >= XI_DACH_MAX_HAND_SIZE) return 'Hand already has maximum 5 cards';
  const ev = evaluateXiDachHand(hand);
  if (ev.rank === 'bust' || ev.isSpecial) return 'Cannot hit on a finished or special hand';
  return { isDealer };
}

function applyHit(state: XiDachState, playerId: string): Result {
  const target = validateHitTarget(state, playerId);
  if (typeof target === 'string') return { ok: false, error: target };
  const draw = drawFromDeck(state.deck, 1, 0);
  if (draw.drawn.length === 0) return { ok: false, error: 'Draw pile is empty' };
  const hand = [...(state.hands[playerId] ?? []), draw.drawn[0]!];
  const ev = evaluateXiDachHand(hand);
  const next: XiDachState = {
    ...state,
    deck: draw.deck,
    rngState: draw.deck.rngState,
    hands: { ...state.hands, [playerId]: hand },
  };
  const events: XiDachEvent[] = [
    { type: 'PLAYER_HIT', playerId, cardCount: hand.length, busted: ev.rank === 'bust' },
  ];
  const done = ev.rank === 'bust' || hand.length >= XI_DACH_MAX_HAND_SIZE;
  if (target.isDealer) {
    return done
      ? finalizeRound(next, events)
      : { ok: true, state: { ...next, dealerHandEval: ev }, events };
  }
  return done ? advanceTurn(next, playerId, events) : { ok: true, state: next, events };
}

function applyStand(state: XiDachState, playerId: string): Result {
  if (currentTurnId(state) !== playerId)
    return { ok: false, error: 'It is not this player turn to stand' };
  if (!canPlayerStand(evaluateXiDachHand(state.hands[playerId] ?? []))) {
    return { ok: false, error: 'Must have at least 16 points to stand' };
  }
  return advanceTurn(state, playerId, [{ type: 'PLAYER_STOOD', playerId }]);
}

function applyRevealAll(state: XiDachState, playerId: string): Result {
  if (state.phase !== 'DEALER_TURN' || playerId !== state.dealerId) {
    return { ok: false, error: 'Only the dealer can reveal during DEALER_TURN' };
  }
  if (!canDealerReveal(evaluateXiDachHand(state.hands[state.dealerId] ?? []))) {
    return { ok: false, error: 'Dealer must have at least 15 points to reveal' };
  }
  return finalizeRound(state, []);
}

function applyXiDachNextRound(state: XiDachState, playerId: string): Result {
  if (state.phase !== 'REVEALED')
    return { ok: false, error: 'NEXT_ROUND is only allowed during REVEALED' };
  if (!state.players.some((p) => p.id === playerId)) return { ok: false, error: 'Unknown player' };
  const eligible = getBettorIds(state).filter((id) => readBalance(state.ledger, id) > 0);
  if (eligible.length === 0) {
    const winnerIds = computeWinners(state, state.ledger);
    return {
      ok: true,
      state: { ...state, phase: 'GAME_OVER', winnerIds },
      events: [{ type: 'GAME_FINISHED', winnerIds }],
    };
  }
  const round = state.round + 1;
  return {
    ok: true,
    state: {
      ...state,
      phase: 'BETTING',
      round,
      lockCollector: createSimultaneousCollector<true>(eligible),
      hands: {},
      activeTurnIds: [],
      turnCursor: 0,
      stoodIds: [],
      lastSettlements: [],
      dealerHandEval: null,
    },
    events: [{ type: 'ROUND_STARTED', round }],
  };
}

/** Initialize a deterministic Xì Dách Tết match state starting in the BETTING phase. */
export function createInitialXiDachState(setup: MatchSetup<XiDachGameConfig>): {
  state: XiDachState;
  events: readonly XiDachEvent[];
} {
  const { players, playerIds } = mapMatchPlayers(setup.players);
  const deck = createShuffledDeck(createStandard52Deck(), setup.seed, true);
  return {
    state: {
      phase: 'BETTING',
      round: 1,
      config: setup.config,
      players,
      dealerId: playerIds[0]!,
      ledger: createChipLedger<'hand'>(playerIds, setup.config.startingChips),
      lockCollector: createSimultaneousCollector<true>(playerIds.slice(1)),
      deck,
      hands: {},
      activeTurnIds: [],
      turnCursor: 0,
      stoodIds: [],
      lastSettlements: [],
      dealerHandEval: null,
      winnerIds: [],
      rngState: deck.rngState,
    },
    events: [{ type: 'ROUND_STARTED', round: 1 }],
  };
}

/** Apply a single validated Xì Dách Tết command and return the next immutable state and events. */
export function applyXiDachCommand(state: XiDachState, command: XiDachCommand): Result {
  if (command.type === 'HIT') return applyHit(state, command.playerId);
  if (command.type === 'STAND') return applyStand(state, command.playerId);
  if (command.type === 'REVEAL_ALL') return applyRevealAll(state, command.playerId);
  if (command.type === 'NEXT_ROUND') return applyXiDachNextRound(state, command.playerId);

  const invalid = assertPendingBettor(state, command.playerId);
  if (invalid) return { ok: false, error: invalid };
  if (command.type === 'CLEAR_BETS') {
    return {
      ok: true,
      state: { ...state, ledger: clearPlayerBets(state.ledger, command.playerId) },
      events: [{ type: 'BETS_CLEARED', playerId: command.playerId }],
    };
  }
  if (command.type === 'PLACE_BET') {
    const placed = placeChipBet(state.ledger, command.playerId, 'hand', command.amount);
    if (!placed.ok) return placed;
    return {
      ok: true,
      state: { ...state, ledger: placed.ledger },
      events: [{ type: 'BET_PLACED', playerId: command.playerId, amount: command.amount }],
    };
  }
  const nextCollector = submitSimultaneousAction(state.lockCollector, command.playerId, true);
  const events: XiDachEvent[] = [{ type: 'BET_LOCKED', playerId: command.playerId }];
  return isSimultaneousComplete(nextCollector)
    ? startDealPhase(state, nextCollector, events)
    : { ok: true, state: { ...state, lockCollector: nextCollector }, events };
}
