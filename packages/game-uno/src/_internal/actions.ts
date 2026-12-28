import {
  advanceTurnRing,
  type DeckState,
  discardCard,
  drawFromDeck,
  getCurrentTurnPlayer,
  reverseTurnRing,
  shuffleArray,
  type TransitionResult,
  type TurnRingState,
} from '@bil/game-core';
import { canPlayUnoCard, getUnoCardPoints, isUnoNumberCard } from '../deck';
import type {
  UnoCard,
  UnoColor,
  UnoCommand,
  UnoEvent,
  UnoPendingDrawSource,
  UnoPlayerInfo,
  UnoState,
} from '../types';

/** Remove playerId from the protected unoCalledIds list. */
export function removeUnoCalledId(unoCalledIds: readonly string[], playerId: string): string[] {
  return unoCalledIds.filter((id) => id !== playerId);
}

/** Add playerId to the protected unoCalledIds list if not already present. */
export function addUnoCalledId(unoCalledIds: readonly string[], playerId: string): string[] {
  return unoCalledIds.includes(playerId) ? [...unoCalledIds] : [...unoCalledIds, playerId];
}

/** Return true if playerId can legally call UNO right now (1 card, or 2 cards on own turn). */
export function canPlayerCallUno(state: UnoState, playerId: string, isActive: boolean): boolean {
  const hand = state.hands[playerId];
  if (!hand) return false;
  const alreadySafe =
    state.unoCalledIds.includes(playerId) && state.unoVulnerablePlayerId !== playerId;
  if (alreadySafe) return false;
  return hand.length === 1 || (hand.length === 2 && isActive);
}

/** Pick the starter discard card (preferring a non-wild number card) and shuffle back skipped cards. */
export function pickUnoStarterCard(deck: DeckState<UnoCard>): {
  starterCard: UnoCard;
  activeColor: UnoColor;
  deck: DeckState<UnoCard>;
} {
  let idx = deck.drawPile.findIndex(isUnoNumberCard);
  if (idx === -1) idx = deck.drawPile.findIndex((card) => card.color !== 'wild');
  if (idx === -1) idx = 0;

  const starterCard = deck.drawPile[idx]!;
  const remaining = [...deck.drawPile.slice(0, idx), ...deck.drawPile.slice(idx + 1)];
  const nextPile =
    idx > 0
      ? shuffleArray(remaining, deck.rngState)
      : { items: remaining, nextState: deck.rngState };
  const nextDeck = discardCard(
    { drawPile: nextPile.items, discardPile: deck.discardPile, rngState: nextPile.nextState },
    starterCard,
  );
  const activeColor: UnoColor = starterCard.color === 'wild' ? 'red' : starterCard.color;
  return { starterCard, activeColor, deck: nextDeck };
}

function computeUnoWinScores(
  players: readonly UnoPlayerInfo[],
  hands: Readonly<Record<string, readonly UnoCard[]>>,
  winnerId: string,
): Record<string, number> {
  let winnerPoints = 0;
  for (const player of players) {
    if (player.id === winnerId) continue;
    for (const card of hands[player.id] ?? []) {
      winnerPoints += getUnoCardPoints(card);
    }
  }
  return Object.fromEntries(players.map((p) => [p.id, p.id === winnerId ? winnerPoints : 0]));
}

function resolveUnoStatusAfterPlay(
  unoCalledIds: readonly string[],
  playerId: string,
  remainingCount: number,
): { unoCalledIds: string[]; unoVulnerablePlayerId: string | null } {
  if (remainingCount === 1) {
    const protectedByCall = unoCalledIds.includes(playerId);
    return {
      unoCalledIds: [...unoCalledIds],
      unoVulnerablePlayerId: protectedByCall ? null : playerId,
    };
  }
  return {
    unoCalledIds: removeUnoCalledId(unoCalledIds, playerId),
    unoVulnerablePlayerId: null,
  };
}

function resolveUnoActionEffect(
  state: UnoState,
  card: UnoCard,
): {
  turnRing: TurnRingState;
  pendingDrawCount: number;
  pendingDrawSource: UnoPendingDrawSource;
} {
  if (card.value === 'reverse') {
    const turnRing =
      state.players.length === 2
        ? advanceTurnRing(state.turnRing, 2)
        : advanceTurnRing(reverseTurnRing(state.turnRing), 1);
    return { turnRing, pendingDrawCount: 0, pendingDrawSource: null };
  }
  if (card.value === 'skip') {
    return {
      turnRing: advanceTurnRing(state.turnRing, 2),
      pendingDrawCount: 0,
      pendingDrawSource: null,
    };
  }
  if (card.value === 'draw2') {
    return {
      turnRing: advanceTurnRing(state.turnRing, 1),
      pendingDrawCount: state.pendingDrawCount + 2,
      pendingDrawSource: 'draw2',
    };
  }
  if (card.value === 'wild4') {
    return {
      turnRing: advanceTurnRing(state.turnRing, 1),
      pendingDrawCount: state.pendingDrawCount + 4,
      pendingDrawSource: 'wild4',
    };
  }
  return {
    turnRing: advanceTurnRing(state.turnRing, 1),
    pendingDrawCount: 0,
    pendingDrawSource: null,
  };
}

/** Handle the CALL_UNO interrupt command. */
export function applyUnoCallCommand(
  state: UnoState,
  playerId: string,
): TransitionResult<UnoState, UnoEvent> {
  const isActive = getCurrentTurnPlayer(state.turnRing) === playerId;
  if (!canPlayerCallUno(state, playerId, isActive)) {
    return { ok: false, error: 'Cannot call UNO right now' };
  }
  return {
    ok: true,
    state: {
      ...state,
      unoCalledIds: addUnoCalledId(state.unoCalledIds, playerId),
      unoVulnerablePlayerId:
        state.unoVulnerablePlayerId === playerId ? null : state.unoVulnerablePlayerId,
    },
    events: [{ type: 'UNO_CALLED', playerId }],
  };
}

/** Handle the CATCH_UNO interrupt command, drawing 2 penalty cards for the target. */
export function applyUnoCatchCommand(
  state: UnoState,
  catcherId: string,
  targetPlayerId: string,
): TransitionResult<UnoState, UnoEvent> {
  if (catcherId === targetPlayerId) {
    return { ok: false, error: 'Cannot catch yourself' };
  }
  if (state.unoVulnerablePlayerId !== targetPlayerId) {
    return { ok: false, error: 'Target player is not vulnerable to UNO catch' };
  }
  const targetHand = state.hands[targetPlayerId];
  if (!targetHand) {
    return { ok: false, error: 'Unknown target player' };
  }
  const drawResult = drawFromDeck(state.deck, 2, 1);
  return {
    ok: true,
    state: {
      ...state,
      deck: drawResult.deck,
      hands: { ...state.hands, [targetPlayerId]: [...targetHand, ...drawResult.drawn] },
      unoCalledIds: removeUnoCalledId(state.unoCalledIds, targetPlayerId),
      unoVulnerablePlayerId: null,
    },
    events: [
      { type: 'UNO_CAUGHT', catcherId, targetPlayerId, penaltyCount: drawResult.drawn.length },
      {
        type: 'UNO_CARDS_DRAWN',
        playerId: targetPlayerId,
        count: drawResult.drawn.length,
        drawnCards: drawResult.drawn,
        reason: 'penalty',
      },
    ],
  };
}

function validateUnoPlayCommand(
  state: UnoState,
  command: Extract<UnoCommand, { type: 'PLAY_CARD' }>,
):
  | { ok: true; card: UnoCard; activeColor: UnoColor; hand: readonly UnoCard[] }
  | { ok: false; error: string } {
  if (getCurrentTurnPlayer(state.turnRing) !== command.playerId) {
    return { ok: false, error: 'Not your turn' };
  }
  const hand = state.hands[command.playerId] ?? [];
  const card = hand.find((c) => c.id === command.cardId);
  if (!card) return { ok: false, error: 'Card not found in hand' };
  if (!canPlayUnoCard(state, card)) return { ok: false, error: 'Card cannot be played right now' };
  if (card.color === 'wild' && !command.chosenColor) {
    return { ok: false, error: 'Wild card requires chosenColor' };
  }
  const activeColor: UnoColor = card.color === 'wild' ? command.chosenColor! : card.color;
  return { ok: true, card, activeColor, hand };
}

/** Handle the PLAY_CARD command including action effects, UNO protection, and win scoring. */
export function applyUnoPlayCommand(
  state: UnoState,
  command: Extract<UnoCommand, { type: 'PLAY_CARD' }>,
): TransitionResult<UnoState, UnoEvent> {
  const checked = validateUnoPlayCommand(state, command);
  if (!checked.ok) return checked;

  const { card, activeColor, hand } = checked;
  const remainingHand = hand.filter((c) => c.id !== card.id);
  const nextHands = { ...state.hands, [command.playerId]: remainingHand };
  const nextDeck = discardCard(state.deck, card);

  if (remainingHand.length === 0) {
    const scores = computeUnoWinScores(state.players, nextHands, command.playerId);
    return {
      ok: true,
      state: {
        ...state,
        deck: nextDeck,
        hands: nextHands,
        activeColor,
        pendingDrawCount: 0,
        pendingDrawSource: null,
        drawnPlayableCardId: null,
        unoVulnerablePlayerId: null,
        turnNumber: state.turnNumber + 1,
        winnerId: command.playerId,
        scores,
      },
      events: [
        {
          type: 'UNO_CARD_PLAYED',
          playerId: command.playerId,
          card,
          activeColor,
          nextPlayerId: null,
        },
        { type: 'UNO_GAME_WON', winnerId: command.playerId, scores },
      ],
    };
  }

  const unoStatus = resolveUnoStatusAfterPlay(
    state.unoCalledIds,
    command.playerId,
    remainingHand.length,
  );
  const effect = resolveUnoActionEffect(state, card);
  const nextPlayerId = getCurrentTurnPlayer(effect.turnRing);
  return {
    ok: true,
    state: {
      ...state,
      deck: nextDeck,
      hands: nextHands,
      turnRing: effect.turnRing,
      activeColor,
      pendingDrawCount: effect.pendingDrawCount,
      pendingDrawSource: effect.pendingDrawSource,
      drawnPlayableCardId: null,
      unoCalledIds: unoStatus.unoCalledIds,
      unoVulnerablePlayerId: unoStatus.unoVulnerablePlayerId,
      turnNumber: state.turnNumber + 1,
    },
    events: [
      { type: 'UNO_CARD_PLAYED', playerId: command.playerId, card, activeColor, nextPlayerId },
    ],
  };
}
