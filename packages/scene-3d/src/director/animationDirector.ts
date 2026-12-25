import type { DomainEvent, GameState } from '@bil/engine';
import type { AnimationSpeed } from '@bil/shared';
import { create } from 'zustand';
import { applyEventToContext } from './_internal/eventHandlers';
import { computeTickUpdate, extractPositions } from './_internal/tickHelpers';
import type { AnimationDirectorData, EnqueueContext } from './_internal/types';

export type { AnimationSpeed };

interface AnimationDirectorStore extends AnimationDirectorData {
  setSpeed: (speed: AnimationSpeed) => void;
  syncImmediate: (state: GameState) => void;
  enqueueEvents: (events: readonly DomainEvent[], nextState: GameState) => void;
  tick: (deltaSec: number, gameState: GameState) => void;
}

function syncNonHoppingPositions(
  positions: Record<string, number>,
  nextState: GameState,
  activeHopPlayerId: string | null,
): void {
  for (const p of nextState.players) {
    if (activeHopPlayerId !== p.id) {
      positions[p.id] = p.position;
    }
  }
}

/** Zustand store orchestrating 3D dice rolls, token hops, VFX bursts, coin arcs, and floating badges. */
export const useAnimationDirector = create<AnimationDirectorStore>((set, get) => ({
  isAnimating: false,
  speed: 'normal',
  displayedPositions: {},
  activeHop: null,
  dice: { values: [1, 1], rolling: false, progress: 1, key: 0 },
  vfxBursts: [],
  buildingPopTimes: {},
  coinArcs: [],
  floatingBadges: [],
  cardFlip: null,
  jailAnim: null,
  monopolyFlash: null,
  celebrationConfetti: [],

  setSpeed: (speed) => set({ speed }),

  syncImmediate: (state) => {
    set({
      isAnimating: false,
      displayedPositions: extractPositions(state),
      activeHop: null,
      dice: {
        values: state.lastDice ?? [1, 1],
        rolling: false,
        progress: 1,
        key: get().dice.key + 1,
      },
      vfxBursts: [],
      coinArcs: [],
      floatingBadges: [],
      cardFlip: null,
      jailAnim: null,
      monopolyFlash: null,
      celebrationConfetti: [],
    });
  },

  enqueueEvents: (events, nextState) => {
    const state = get();
    if (state.speed === 'instant' || events.length === 0) {
      state.syncImmediate(nextState);
      return;
    }

    const ctx: EnqueueContext = {
      nextState,
      dice: state.dice,
      hop: null,
      bursts: [...state.vfxBursts],
      popTimes: { ...state.buildingPopTimes },
      positions: { ...state.displayedPositions },
      coinArcs: [...state.coinArcs],
      floatingBadges: [...state.floatingBadges],
      cardFlip: state.cardFlip,
      jailAnim: state.jailAnim,
      monopolyFlash: state.monopolyFlash,
      confetti: [...state.celebrationConfetti],
    };

    for (const ev of events) {
      applyEventToContext(ev, ctx);
    }

    syncNonHoppingPositions(ctx.positions, nextState, ctx.hop?.playerId ?? null);

    set({
      isAnimating: ctx.dice.rolling || ctx.hop !== null,
      displayedPositions: ctx.positions,
      activeHop: ctx.hop,
      dice: ctx.dice,
      vfxBursts: ctx.bursts.slice(-8),
      buildingPopTimes: ctx.popTimes,
      coinArcs: ctx.coinArcs.slice(-6),
      floatingBadges: ctx.floatingBadges.slice(-6),
      cardFlip: ctx.cardFlip,
      jailAnim: ctx.jailAnim,
      monopolyFlash: ctx.monopolyFlash,
      celebrationConfetti: ctx.confetti.slice(-4),
    });
  },

  tick: (deltaSec, gameState) => {
    const patch = computeTickUpdate(get(), deltaSec, gameState);
    if (patch) set(patch);
  },
}));
