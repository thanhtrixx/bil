import { getPendingPlayerIds, getPlayerBetTotal } from '@bil/game-core';
import { clamp } from '@bil/shared';
import { BAU_CUA_MASCOTS, type BauCuaCommand, type BauCuaState } from './types';

function computeBotBetAmount(balance: number): number {
  if (balance <= 10) return balance;
  return clamp(Math.floor(balance * 0.25), 10, balance);
}

function hashBotMascotInput(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Choose a deterministic bot command for Bầu Cua during BETTING; returns null during REVEALED or GAME_OVER. */
export function chooseBauCuaBotCommand(state: BauCuaState, botId: string): BauCuaCommand | null {
  if (state.phase !== 'BETTING') return null;
  if (!getPendingPlayerIds(state.lockCollector).includes(botId)) return null;

  const balance = state.ledger.balances[botId] ?? 0;
  if (getPlayerBetTotal(state.ledger, botId) === 0 && balance > 0) {
    const hash = hashBotMascotInput(`${botId}:${state.round}:${state.players.length}`);
    const mascotIndex = hash % BAU_CUA_MASCOTS.length;
    return {
      type: 'PLACE_BET',
      playerId: botId,
      mascot: BAU_CUA_MASCOTS[mascotIndex]!,
      amount: computeBotBetAmount(balance),
    };
  }
  return { type: 'LOCK_BET', playerId: botId };
}

/** Choose a safe deterministic timeout command when a Bầu Cua phase timer expires. */
export function chooseBauCuaTimeoutCommand(
  state: BauCuaState,
  playerId: string,
): BauCuaCommand | null {
  if (state.phase === 'BETTING') {
    return getPendingPlayerIds(state.lockCollector).includes(playerId)
      ? { type: 'LOCK_BET', playerId }
      : null;
  }
  if (state.phase === 'REVEALED' && Object.hasOwn(state.ledger.balances, playerId)) {
    return { type: 'NEXT_ROUND', playerId };
  }
  return null;
}
