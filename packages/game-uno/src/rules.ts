import {
  advanceTurnRing,
  createShuffledDeck,
  createTurnRing,
  dealHands,
  drawFromDeck,
  getCurrentTurnPlayer,
  getTopDiscard,
  type MatchSetup,
  mapMatchPlayers,
  projectHandsForViewer,
  type TransitionResult,
  type ViewerId,
} from '@bil/game-core';
import {
  applyUnoCallCommand,
  applyUnoCatchCommand,
  applyUnoPlayCommand,
  canPlayerCallUno,
  pickUnoStarterCard,
  removeUnoCalledId,
} from './_internal/actions';
import { canPlayUnoCard, createUnoStandardDeck } from './deck';
import {
  type UnoCommand,
  type UnoEvent,
  type UnoGameConfig,
  UnoGameConfigSchema,
  type UnoPlayerView,
  type UnoState,
} from './types';

function applyUnoDrawCommand(
  state: UnoState,
  playerId: string,
): TransitionResult<UnoState, UnoEvent> {
  if (getCurrentTurnPlayer(state.turnRing) !== playerId) {
    return { ok: false, error: 'Not your turn' };
  }
  if (state.drawnPlayableCardId !== null) {
    return { ok: false, error: 'Already drew a playable card this turn' };
  }
  const hand = state.hands[playerId] ?? [];
  const cleanedUnoCalledIds = removeUnoCalledId(state.unoCalledIds, playerId);

  if (state.pendingDrawCount > 0) {
    const drawResult = drawFromDeck(state.deck, state.pendingDrawCount, 1);
    return {
      ok: true,
      state: {
        ...state,
        deck: drawResult.deck,
        hands: { ...state.hands, [playerId]: [...hand, ...drawResult.drawn] },
        turnRing: advanceTurnRing(state.turnRing, 1),
        pendingDrawCount: 0,
        pendingDrawSource: null,
        unoCalledIds: cleanedUnoCalledIds,
        unoVulnerablePlayerId: null,
        turnNumber: state.turnNumber + 1,
      },
      events: [
        {
          type: 'UNO_CARDS_DRAWN',
          playerId,
          count: drawResult.drawn.length,
          drawnCards: drawResult.drawn,
          reason: 'stack',
        },
      ],
    };
  }

  const drawResult = drawFromDeck(state.deck, 1, 1);
  const baseState: UnoState = {
    ...state,
    deck: drawResult.deck,
    hands: { ...state.hands, [playerId]: [...hand, ...drawResult.drawn] },
    unoCalledIds: cleanedUnoCalledIds,
    unoVulnerablePlayerId: null,
  };
  const drawnCard = drawResult.drawn[0] ?? null;
  const drawnEvent: UnoEvent = {
    type: 'UNO_CARDS_DRAWN',
    playerId,
    count: drawResult.drawn.length,
    drawnCards: drawResult.drawn,
    reason: 'draw',
  };
  if (drawnCard !== null && canPlayUnoCard(baseState, drawnCard)) {
    return {
      ok: true,
      state: { ...baseState, drawnPlayableCardId: drawnCard.id },
      events: [drawnEvent],
    };
  }
  return {
    ok: true,
    state: {
      ...baseState,
      turnRing: advanceTurnRing(state.turnRing, 1),
      turnNumber: state.turnNumber + 1,
    },
    events: [drawnEvent],
  };
}

function applyUnoPassCommand(
  state: UnoState,
  playerId: string,
): TransitionResult<UnoState, UnoEvent> {
  if (getCurrentTurnPlayer(state.turnRing) !== playerId) {
    return { ok: false, error: 'Not your turn' };
  }
  if (state.drawnPlayableCardId === null) {
    return { ok: false, error: 'Can only pass after drawing a playable card' };
  }
  if (state.config.forcePlayAfterDraw) {
    return { ok: false, error: 'Must play the drawn card when forcePlayAfterDraw is enabled' };
  }
  const nextRing = advanceTurnRing(state.turnRing, 1);
  return {
    ok: true,
    state: {
      ...state,
      turnRing: nextRing,
      drawnPlayableCardId: null,
      unoVulnerablePlayerId: null,
      turnNumber: state.turnNumber + 1,
    },
    events: [{ type: 'UNO_TURN_PASSED', playerId, nextPlayerId: getCurrentTurnPlayer(nextRing) }],
  };
}

/** Deterministically create initial UNO match state, hands, and starter discard card. */
export function createInitialUnoState(setup: MatchSetup<UnoGameConfig>): {
  state: UnoState;
  events: readonly UnoEvent[];
} {
  const config = UnoGameConfigSchema.parse(setup.config);
  const { players, playerIds } = mapMatchPlayers(setup.players);
  const shuffled = createShuffledDeck(createUnoStandardDeck(), setup.seed, true);
  const dealt = dealHands(shuffled, playerIds, config.handSize);
  const starter = pickUnoStarterCard(dealt.deck);
  const scores = Object.fromEntries(playerIds.map((id) => [id, 0]));

  return {
    state: {
      deck: starter.deck,
      hands: dealt.hands,
      players,
      turnRing: createTurnRing(playerIds),
      activeColor: starter.activeColor,
      pendingDrawCount: 0,
      pendingDrawSource: null,
      drawnPlayableCardId: null,
      unoCalledIds: [],
      unoVulnerablePlayerId: null,
      config,
      turnNumber: 1,
      winnerId: null,
      scores,
    },
    events: [
      {
        type: 'UNO_MATCH_STARTED',
        starterCard: starter.starterCard,
        activeColor: starter.activeColor,
      },
    ],
  };
}

/** Apply a validated UNO command to state, returning the next immutable state and events. */
export function applyUnoCommand(
  state: UnoState,
  command: UnoCommand,
): TransitionResult<UnoState, UnoEvent> {
  if (state.winnerId !== null) return { ok: false, error: 'Game is already over' };
  if (!Object.hasOwn(state.hands, command.playerId)) {
    return { ok: false, error: 'Unknown player' };
  }
  switch (command.type) {
    case 'CALL_UNO':
      return applyUnoCallCommand(state, command.playerId);
    case 'CATCH_UNO':
      return applyUnoCatchCommand(state, command.playerId, command.targetPlayerId);
    case 'PLAY_CARD':
      return applyUnoPlayCommand(state, command);
    case 'DRAW_CARD':
      return applyUnoDrawCommand(state, command.playerId);
    case 'PASS_TURN':
      return applyUnoPassCommand(state, command.playerId);
  }
}

function collectActiveUnoLegalCommands(
  state: UnoState,
  hand: readonly UnoState['hands'][string][number][],
): UnoCommand['type'][] {
  const active: UnoCommand['type'][] = [];
  if (hand.some((card) => canPlayUnoCard(state, card))) active.push('PLAY_CARD');
  if (state.drawnPlayableCardId === null) active.push('DRAW_CARD');
  if (state.drawnPlayableCardId !== null && !state.config.forcePlayAfterDraw) {
    active.push('PASS_TURN');
  }
  return active;
}

/** Return the list of UNO command types currently legal for playerId (including interrupts). */
export function getUnoLegalCommandTypes(
  state: UnoState,
  playerId: string,
): readonly UnoCommand['type'][] {
  if (state.winnerId !== null || !Object.hasOwn(state.hands, playerId)) return [];
  const isActive = getCurrentTurnPlayer(state.turnRing) === playerId;
  const hand = state.hands[playerId] ?? [];
  const legal = isActive ? collectActiveUnoLegalCommands(state, hand) : [];
  if (canPlayerCallUno(state, playerId, isActive)) legal.push('CALL_UNO');
  if (state.unoVulnerablePlayerId !== null && state.unoVulnerablePlayerId !== playerId) {
    legal.push('CATCH_UNO');
  }
  return legal;
}

/** Project authoritative UNO state into a viewer-safe payload without deck.drawPile, rngState, or opponent cards. */
export function projectUnoStateForPlayer(state: UnoState, viewerId: ViewerId): UnoPlayerView {
  const { myHand, handCounts } = projectHandsForViewer(state.hands, viewerId);
  const activePlayerId = state.winnerId !== null ? null : getCurrentTurnPlayer(state.turnRing);
  const isViewerActive = viewerId !== 'spectator' && viewerId === activePlayerId;
  const playableCardIds = isViewerActive
    ? myHand.filter((card) => canPlayUnoCard(state, card)).map((card) => card.id)
    : [];

  return {
    players: state.players,
    handCounts,
    myHand,
    drawPileCount: state.deck.drawPile.length,
    topDiscard: getTopDiscard(state.deck),
    recentDiscards: state.deck.discardPile.slice(-3),
    activeColor: state.activeColor,
    activePlayerId,
    direction: state.turnRing.direction,
    pendingDrawCount: state.pendingDrawCount,
    pendingDrawSource: state.pendingDrawSource,
    drawnPlayableCardId: isViewerActive ? state.drawnPlayableCardId : null,
    unoCalledIds: state.unoCalledIds,
    unoVulnerablePlayerId: state.unoVulnerablePlayerId,
    turnNumber: state.turnNumber,
    winnerId: state.winnerId,
    scores: state.scores,
    config: state.config,
    playableCardIds,
  };
}

/** Strip private drawnCards payloads from UNO_CARDS_DRAWN events for viewers other than the drawing player. */
export function projectUnoEventsForPlayer(
  events: readonly UnoEvent[],
  viewerId: ViewerId,
): readonly UnoEvent[] {
  return events.map((event) => {
    if (event.type !== 'UNO_CARDS_DRAWN' || viewerId === event.playerId) return event;
    return {
      type: event.type,
      playerId: event.playerId,
      count: event.count,
      reason: event.reason,
    };
  });
}
