import { getPendingPlayerIds, getPlayerBetTotal } from '@bil/game-core';
import {
  canDealerReveal,
  canPlayerStand,
  evaluateXiDachHand,
  XI_DACH_MAX_HAND_SIZE,
} from './scoring';
import type { XiDachCommand, XiDachState } from './types';

function fnv1aDigest(seedText: string): number {
  let digest = 2166136261;
  for (let idx = 0; idx < seedText.length; idx++) {
    digest ^= seedText.charCodeAt(idx);
    digest = Math.imul(digest, 16777619);
  }
  return digest >>> 0;
}

function chooseDeterministicStake(balance: number, botId: string, round: number): number {
  if (balance <= 10) return balance;
  const tiers = [0.15, 0.25, 0.35] as const;
  const pick = fnv1aDigest(`${botId}#r${round}#xd`) % tiers.length;
  const raw = Math.floor(balance * tiers[pick]!);
  const floored = Math.max(raw, 10);
  return Math.min(floored, balance);
}

function chooseBotTurnAction(state: XiDachState, botId: string): XiDachCommand | null {
  const current = state.activeTurnIds[state.turnCursor];
  if (current !== botId) return null;
  const hand = state.hands[botId] ?? [];
  const evalResult = evaluateXiDachHand(hand);
  const shouldHit =
    hand.length < XI_DACH_MAX_HAND_SIZE &&
    !evalResult.isSpecial &&
    (evalResult.total < 16 || (hand.length === 2 && evalResult.total < 17));
  return { type: shouldHit ? 'HIT' : 'STAND', playerId: botId };
}

function chooseBotDealerAction(state: XiDachState, botId: string): XiDachCommand | null {
  if (botId !== state.dealerId) return null;
  const hand = state.hands[botId] ?? [];
  const evalResult = evaluateXiDachHand(hand);
  const shouldHit =
    hand.length < XI_DACH_MAX_HAND_SIZE && !evalResult.isSpecial && evalResult.total < 17;
  return { type: shouldHit ? 'HIT' : 'REVEAL_ALL', playerId: botId };
}

const isPendingBettor = (state: XiDachState, playerId: string): boolean =>
  getPendingPlayerIds(state.lockCollector).includes(playerId);

/** Choose a deterministic bot command for Xì Dách Tết without exposing rngState; returns null in REVEALED/GAME_OVER. */
export function chooseXiDachBotCommand(state: XiDachState, botId: string): XiDachCommand | null {
  if (state.phase === 'BETTING') {
    if (!isPendingBettor(state, botId)) return null;
    const balance = state.ledger.balances[botId] ?? 0;
    const needsStake = getPlayerBetTotal(state.ledger, botId) === 0 && balance > 0;
    return needsStake
      ? {
          type: 'PLACE_BET',
          playerId: botId,
          amount: chooseDeterministicStake(balance, botId, state.round),
        }
      : { type: 'LOCK_BET', playerId: botId };
  }
  if (state.phase === 'PLAYER_TURNS') return chooseBotTurnAction(state, botId);
  if (state.phase === 'DEALER_TURN') return chooseBotDealerAction(state, botId);
  return null;
}

function chooseTimeoutTurnAction(state: XiDachState, playerId: string): XiDachCommand | null {
  const isTurn =
    state.phase === 'PLAYER_TURNS' && state.activeTurnIds[state.turnCursor] === playerId;
  if (isTurn) {
    const canStand = canPlayerStand(evaluateXiDachHand(state.hands[playerId] ?? []));
    return { type: canStand ? 'STAND' : 'HIT', playerId };
  }
  const isDealer = state.phase === 'DEALER_TURN' && playerId === state.dealerId;
  if (isDealer) {
    const canReveal = canDealerReveal(evaluateXiDachHand(state.hands[playerId] ?? []));
    return { type: canReveal ? 'REVEAL_ALL' : 'HIT', playerId };
  }
  return null;
}

/** Choose a safe deterministic timeout command when a Xì Dách Tết phase timer expires. */
export function chooseXiDachTimeoutCommand(
  state: XiDachState,
  playerId: string,
): XiDachCommand | null {
  if (state.phase === 'BETTING') {
    return isPendingBettor(state, playerId) ? { type: 'LOCK_BET', playerId } : null;
  }
  if (state.phase === 'REVEALED') {
    return state.players.some((p) => p.id === playerId) ? { type: 'NEXT_ROUND', playerId } : null;
  }
  return chooseTimeoutTurnAction(state, playerId);
}
