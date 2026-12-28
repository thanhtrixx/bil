import { getCurrentTurnPlayer } from '@bil/game-core';
import { canPlayUnoCard, getUnoCardPoints } from './deck';
import { UNO_COLORS, type UnoCard, type UnoColor, type UnoCommand, type UnoState } from './types';

function pickBestUnoWildColor(hand: readonly UnoCard[]): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of hand) {
    if (card.color !== 'wild') counts[card.color] += 1;
  }
  let bestColor: UnoColor = 'red';
  let bestCount = 0;
  for (const color of UNO_COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      bestColor = color;
    }
  }
  return bestColor;
}

function compareUnoPlayPriority(a: UnoCard, b: UnoCard): number {
  const aWild = a.color === 'wild' ? 1 : 0;
  const bWild = b.color === 'wild' ? 1 : 0;
  if (aWild !== bWild) return aWild - bWild;
  return getUnoCardPoints(b) - getUnoCardPoints(a);
}

/** Choose a deterministic bot command for botId (calls UNO if vulnerable, prefers high-point non-wilds). */
export function chooseUnoBotCommand(state: UnoState, botId: string): UnoCommand | null {
  if (state.winnerId !== null) return null;
  if (state.unoVulnerablePlayerId === botId) {
    return { type: 'CALL_UNO', playerId: botId };
  }
  if (getCurrentTurnPlayer(state.turnRing) !== botId) return null;

  const hand = state.hands[botId] ?? [];
  const playable = hand.filter((card) => canPlayUnoCard(state, card));
  if (playable.length > 0) {
    const chosen = [...playable].sort(compareUnoPlayPriority)[0]!;
    return chosen.color === 'wild'
      ? {
          type: 'PLAY_CARD',
          playerId: botId,
          cardId: chosen.id,
          chosenColor: pickBestUnoWildColor(hand),
        }
      : { type: 'PLAY_CARD', playerId: botId, cardId: chosen.id };
  }
  if (state.drawnPlayableCardId !== null) {
    return { type: 'PASS_TURN', playerId: botId };
  }
  return { type: 'DRAW_CARD', playerId: botId };
}

/** Choose a safe deterministic timeout command when playerId's turn timer expires. */
export function chooseUnoTimeoutCommand(state: UnoState, playerId: string): UnoCommand | null {
  if (state.winnerId !== null || getCurrentTurnPlayer(state.turnRing) !== playerId) {
    return null;
  }
  if (state.drawnPlayableCardId !== null) {
    if (!state.config.forcePlayAfterDraw) {
      return { type: 'PASS_TURN', playerId };
    }
    const drawnCard = (state.hands[playerId] ?? []).find((c) => c.id === state.drawnPlayableCardId);
    if (!drawnCard) return null;
    return drawnCard.color === 'wild'
      ? { type: 'PLAY_CARD', playerId, cardId: drawnCard.id, chosenColor: 'red' }
      : { type: 'PLAY_CARD', playerId, cardId: drawnCard.id };
  }
  return { type: 'DRAW_CARD', playerId };
}
