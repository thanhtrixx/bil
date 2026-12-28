import {
  advanceTurnRing,
  createShuffledDeck,
  createStandard52Deck,
  createTurnRing,
  dealHands,
  eliminateFromTurnRing,
  getCurrentTurnPlayer,
  type MatchSetup,
  mapMatchPlayers,
  projectHandsForViewer,
  type StandardCard,
  type TransitionResult,
  type TurnRingState,
  type ViewerId,
} from '@bil/game-core';
import {
  canBeatTienLenCombo,
  detectTienLenCombo,
  getTienLenCardPower,
  isTienLenBombCut,
  sortTienLenCards,
  trickToTienLenCombo,
} from './combos';
import {
  TIEN_LEN_CARDS_PER_PLAYER,
  type TienLenCombo,
  type TienLenCommand,
  type TienLenEvent,
  type TienLenGameConfig,
  type TienLenPlayerView,
  type TienLenState,
  type TienLenTrickState,
} from './types';

const OPENING_THREE_SPADES_ID = 'spades-3';

function findStarterAndOpeningCard(
  playerIds: readonly string[],
  hands: Readonly<Record<string, readonly StandardCard[]>>,
): { starterIndex: number; lowestCardId: string } {
  let starterIndex = 0;
  let lowestCardId = '';
  let lowestPower = Number.POSITIVE_INFINITY;

  for (let i = 0; i < playerIds.length; i++) {
    const hand = hands[playerIds[i]!] ?? [];
    for (const card of hand) {
      if (card.id === OPENING_THREE_SPADES_ID) {
        return { starterIndex: i, lowestCardId: card.id };
      }
      const power = getTienLenCardPower(card);
      if (power < lowestPower) {
        lowestPower = power;
        lowestCardId = card.id;
        starterIndex = i;
      }
    }
  }
  return { starterIndex, lowestCardId };
}

function advanceToNextEligibleTurn(
  ring: TurnRingState,
  passedIds: readonly string[],
): TurnRingState {
  const passed = new Set(passedIds);
  let nextRing = ring;
  for (let step = 0; step < ring.order.length; step++) {
    nextRing = advanceTurnRing(nextRing, 1);
    const candidate = getCurrentTurnPlayer(nextRing);
    if (candidate !== null && !passed.has(candidate)) {
      return nextRing;
    }
  }
  return nextRing;
}

function setTurnToPlayer(ring: TurnRingState, playerId: string): TurnRingState {
  const idx = ring.order.indexOf(playerId);
  return idx >= 0 ? { ...ring, currentIndex: idx } : ring;
}

function pickCardsFromHand(
  hand: readonly StandardCard[],
  cardIds: readonly string[],
): { ok: true; cards: StandardCard[]; remaining: StandardCard[] } | { ok: false; error: string } {
  const requested = new Set(cardIds);
  if (requested.size !== cardIds.length) {
    return { ok: false, error: 'Duplicate card IDs in play command.' };
  }
  const byId = new Map(hand.map((card) => [card.id, card]));
  const cards: StandardCard[] = [];
  for (const id of cardIds) {
    const found = byId.get(id);
    if (!found) return { ok: false, error: `Card "${id}" is not in player's hand.` };
    cards.push(found);
  }
  const remaining = hand.filter((card) => !requested.has(card.id));
  return { ok: true, cards, remaining };
}

function calculateWinScores(
  playerIds: readonly string[],
  hands: Readonly<Record<string, readonly StandardCard[]>>,
  winnerId: string,
): Record<string, number> {
  let opponentRemaining = 0;
  for (const id of playerIds) {
    if (id !== winnerId) opponentRemaining += (hands[id] ?? []).length;
  }
  const scores: Record<string, number> = {};
  for (const id of playerIds) {
    scores[id] = id === winnerId ? opponentRemaining * 10 : 0;
  }
  return scores;
}

function validatePlayAgainstState(
  state: TienLenState,
  cardIds: readonly string[],
  combo: TienLenCombo | null,
): string | null {
  if (!combo) return 'Selected cards do not form a valid Tiến Lên combination.';
  if (
    state.isFirstTurn &&
    state.requiredOpeningCardId !== null &&
    !cardIds.includes(state.requiredOpeningCardId)
  ) {
    return `Opening play must include "${state.requiredOpeningCardId}".`;
  }
  if (state.currentTrick !== null) {
    const prev = trickToTienLenCombo(state.currentTrick);
    if (!canBeatTienLenCombo(prev, combo)) {
      return 'Played combination does not beat the current trick.';
    }
  }
  return null;
}

function applyPassCommand(
  state: TienLenState,
  playerId: string,
): TransitionResult<TienLenState, TienLenEvent> {
  if (state.currentTrick === null) {
    return { ok: false, error: 'Cannot pass when leading a new trick.' };
  }
  const passedIds = [...state.passedIds, playerId];
  const nextRing = advanceToNextEligibleTurn(state.turnRing, passedIds);
  const nextPlayer = getCurrentTurnPlayer(nextRing);
  const events: TienLenEvent[] = [{ type: 'TIEN_LEN_PASSED', playerId }];

  if (nextPlayer === state.currentTrick.ownerId) {
    const leaderId = state.currentTrick.ownerId;
    events.push({ type: 'TIEN_LEN_TRICK_RESET', leaderId });
    return {
      ok: true,
      state: {
        ...state,
        turnRing: setTurnToPlayer(state.turnRing, leaderId),
        currentTrick: null,
        passedIds: [],
      },
      events,
    };
  }

  return {
    ok: true,
    state: { ...state, turnRing: nextRing, passedIds },
    events,
  };
}

function applyPlayCardsCommand(
  state: TienLenState,
  playerId: string,
  cardIds: readonly string[],
): TransitionResult<TienLenState, TienLenEvent> {
  const hand = state.hands[playerId] ?? [];
  const picked = pickCardsFromHand(hand, cardIds);
  if (!picked.ok) return picked;

  const combo = detectTienLenCombo(picked.cards);
  const ruleError = validatePlayAgainstState(state, cardIds, combo);
  if (ruleError || !combo) return { ok: false, error: ruleError ?? 'Invalid combo.' };

  const prevCombo = state.currentTrick ? trickToTienLenCombo(state.currentTrick) : null;
  const isBombCut = prevCombo !== null && isTienLenBombCut(prevCombo, combo);
  const nextHands = { ...state.hands, [playerId]: picked.remaining };
  const events: TienLenEvent[] = [
    {
      type: 'TIEN_LEN_PLAYED',
      playerId,
      cards: combo.cards,
      comboKind: combo.kind,
      isBombCut,
    },
  ];

  if (picked.remaining.length === 0) {
    const scores = calculateWinScores(state.turnRing.order, nextHands, playerId);
    events.push({ type: 'TIEN_LEN_GAME_WON', winnerId: playerId, scores });
    return {
      ok: true,
      state: {
        ...state,
        hands: nextHands,
        turnRing: eliminateFromTurnRing(state.turnRing, playerId),
        currentTrick: null,
        passedIds: [],
        isFirstTurn: false,
        requiredOpeningCardId: null,
        winnerId: playerId,
        scores,
      },
      events,
    };
  }

  const nextTrick: TienLenTrickState = {
    ownerId: playerId,
    cards: combo.cards,
    kind: combo.kind,
    length: combo.length,
    rank: combo.rank,
    power: combo.power,
  };

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      turnRing: advanceToNextEligibleTurn(state.turnRing, state.passedIds),
      currentTrick: nextTrick,
      isFirstTurn: false,
      requiredOpeningCardId: null,
    },
    events,
  };
}

/** Deterministically initialize a 2-to-4 player Tiến Lên Miền Nam match dealing 13 cards each. */
export function createInitialTienLenState(setup: MatchSetup<TienLenGameConfig>): {
  state: TienLenState;
  events: readonly TienLenEvent[];
} {
  const { players, playerIds } = mapMatchPlayers(setup.players);
  const shuffled = createShuffledDeck(createStandard52Deck(), setup.seed, true);
  const dealt = dealHands(shuffled, playerIds, TIEN_LEN_CARDS_PER_PLAYER);

  const hands: Record<string, StandardCard[]> = {};
  for (const id of playerIds) {
    hands[id] = sortTienLenCards(dealt.hands[id] ?? []);
  }

  const { starterIndex, lowestCardId } = findStarterAndOpeningCard(playerIds, hands);
  const starterId = playerIds[starterIndex] ?? '';
  const scores: Record<string, number> = {};
  for (const id of playerIds) scores[id] = 0;

  return {
    state: {
      players,
      turnRing: createTurnRing(playerIds, starterIndex),
      hands,
      deck: dealt.deck.drawPile,
      rngState: dealt.deck.rngState,
      currentTrick: null,
      passedIds: [],
      isFirstTurn: true,
      requiredOpeningCardId: setup.config.requireLowestOpening ? lowestCardId : null,
      winnerId: null,
      scores,
      config: setup.config,
    },
    events: [{ type: 'TIEN_LEN_STARTED', starterId }],
  };
}

/** Return the command types currently legal for playerId in the given Tiến Lên state. */
export function getTienLenLegalCommandTypes(
  state: TienLenState,
  playerId: string,
): readonly string[] {
  if (state.winnerId !== null) return [];
  if (getCurrentTurnPlayer(state.turnRing) !== playerId) return [];
  return state.currentTrick === null ? ['PLAY_CARDS'] : ['PLAY_CARDS', 'PASS'];
}

/** Apply a validated PLAY_CARDS or PASS command to Tiến Lên Miền Nam state purely and immutably. */
export function applyTienLenCommand(
  state: TienLenState,
  command: TienLenCommand,
): TransitionResult<TienLenState, TienLenEvent> {
  if (state.winnerId !== null) {
    return { ok: false, error: 'Game is already over.' };
  }
  const activeId = getCurrentTurnPlayer(state.turnRing);
  if (command.playerId !== activeId) {
    return { ok: false, error: `It is not "${command.playerId}"'s turn.` };
  }
  if (command.type === 'PASS') {
    return applyPassCommand(state, command.playerId);
  }
  return applyPlayCardsCommand(state, command.playerId, command.cardIds);
}

/** Project Tiến Lên Miền Nam state for a viewer, stripping rngState, undealt deck, and opponent hands. */
export function projectTienLenStateForPlayer(
  state: TienLenState,
  viewerId: ViewerId,
): TienLenPlayerView {
  const activePlayerId = state.winnerId === null ? getCurrentTurnPlayer(state.turnRing) : null;
  const projectedHands = projectHandsForViewer(state.hands, viewerId);
  const currentTrick = state.currentTrick
    ? {
        ownerId: state.currentTrick.ownerId,
        cards: state.currentTrick.cards,
        kind: state.currentTrick.kind,
        power: state.currentTrick.power,
      }
    : null;

  return {
    players: state.players,
    activePlayerId,
    myHand: sortTienLenCards(projectedHands.myHand),
    handCounts: projectedHands.handCounts,
    currentTrick,
    passedIds: state.passedIds,
    requiredOpeningCardId:
      state.isFirstTurn && viewerId === activePlayerId ? state.requiredOpeningCardId : null,
    winnerId: state.winnerId,
    scores: state.scores,
    config: state.config,
  };
}

/** Project Tiến Lên Miền Nam domain events for a viewer (all emitted events contain public info only). */
export function projectTienLenEventsForPlayer(
  events: readonly TienLenEvent[],
  _viewerId: ViewerId,
): readonly TienLenEvent[] {
  return [...events];
}
