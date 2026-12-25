import { chooseBotCommand, type GameState } from '@bil/engine';
import { useAnimationDirector } from '@bil/scene-3d';
import type { AnimationSpeed } from '@bil/shared';
import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';

const BOT_DELAY_MS: Record<AnimationSpeed, number> = {
  instant: 10,
  fast: 140,
  normal: 380,
};

function getActingPlayerId(state: GameState): string | undefined {
  if (state.pendingTrade) return state.pendingTrade.toPlayerId;
  if (state.phase === 'AUCTION' && state.auction) return state.auction.currentTurnBidderId;
  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt) return state.pendingDebt.debtorId;
  return state.players[state.activePlayerIndex]?.id;
}

function findActiveBotId(state: GameState | null): string | null {
  if (!state || state.phase === 'GAME_OVER') return null;
  const actingId = getActingPlayerId(state);
  if (!actingId) return null;
  const actor = state.players.find((p) => p.id === actingId);
  return actor?.isBot && !actor.bankrupt ? actor.id : null;
}

function resolveBotEffectiveSpeed(userSpeed: AnimationSpeed, accelerate: boolean): AnimationSpeed {
  if (!accelerate) return userSpeed;
  return userSpeed === 'normal' ? 'fast' : 'instant';
}

/** React hook that automatically schedules bot commands and handles bot fast-forward speed. */
export function useBotController() {
  const gameState = useGameStore((s) => s.gameState);
  const screen = useGameStore((s) => s.screen);
  const fastForwardBots = useGameStore((s) => s.fastForwardBots);
  const userSpeed = useGameStore((s) => s.userSpeed);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const isAnimating = useAnimationDirector((s) => s.isAnimating);
  const [shiftHeld, setShiftHeld] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(false);
    };
    const onBlur = () => setShiftHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const botId = screen === 'playing' ? findActiveBotId(gameState) : null;
  const effectiveSpeed = resolveBotEffectiveSpeed(
    userSpeed,
    Boolean(botId && (fastForwardBots || shiftHeld)),
  );

  useEffect(() => {
    if (useAnimationDirector.getState().speed !== effectiveSpeed) {
      useAnimationDirector.getState().setSpeed(effectiveSpeed);
    }
  }, [effectiveSpeed]);

  useEffect(() => {
    if (screen !== 'playing' || isAnimating || !gameState || !botId) return;

    const timer = window.setTimeout(() => {
      dispatchCommand(chooseBotCommand(gameState, botId));
    }, BOT_DELAY_MS[effectiveSpeed]);

    return () => window.clearTimeout(timer);
  }, [gameState, screen, botId, isAnimating, effectiveSpeed, dispatchCommand]);
}
