import type { GameState } from '@bil/engine';
import type {
  ActiveTokenHop,
  AnimationDirectorData,
  DiceVisualState,
  FloatingBadge,
} from './types';

export function extractPositions(state: GameState): Record<string, number> {
  const pos: Record<string, number> = {};
  for (const p of state.players) {
    pos[p.id] = p.position;
  }
  return pos;
}

function advanceDice(
  dice: DiceVisualState,
  dt: number,
): { dice: DiceVisualState; changed: boolean } {
  if (!dice.rolling) return { dice, changed: false };
  const nextProgress = Math.min(1, dice.progress + dt / 0.45);
  return {
    dice: { ...dice, progress: nextProgress, rolling: nextProgress < 1 },
    changed: true,
  };
}

function advanceHop(
  activeHop: ActiveTokenHop | null,
  diceRolling: boolean,
  displayedPositions: Record<string, number>,
  dt: number,
  gameState: GameState,
): {
  activeHop: ActiveTokenHop | null;
  displayedPositions: Record<string, number>;
  changed: boolean;
} {
  if (diceRolling || !activeHop) {
    return { activeHop, displayedPositions, changed: false };
  }

  let nextStepProg = activeHop.stepProgress + dt / 0.14;
  let nextStepIdx = activeHop.stepIndex;
  let nextPositions = displayedPositions;

  while (nextStepProg >= 1 && nextStepIdx < activeHop.path.length) {
    const landedTile = activeHop.path[nextStepIdx]!;
    nextPositions = { ...nextPositions, [activeHop.playerId]: landedTile };
    nextStepIdx += 1;
    nextStepProg -= 1;
  }

  if (nextStepIdx >= activeHop.path.length) {
    return { activeHop: null, displayedPositions: extractPositions(gameState), changed: true };
  }

  return {
    activeHop: { ...activeHop, stepIndex: nextStepIdx, stepProgress: nextStepProg },
    displayedPositions: nextPositions,
    changed: true,
  };
}

function advanceAgedList<T extends { age: number; duration: number }>(
  items: T[],
  dt: number,
): { items: T[]; changed: boolean } {
  if (items.length === 0) return { items, changed: false };
  return {
    items: items.map((item) => ({ ...item, age: item.age + dt })).filter((i) => i.age < i.duration),
    changed: true,
  };
}

function advanceTimedState<T extends { age: number; duration: number }>(
  item: T | null,
  dt: number,
): { item: T | null; changed: boolean } {
  if (!item) return { item: null, changed: false };
  const nextAge = item.age + dt;
  return {
    item: nextAge < item.duration ? { ...item, age: nextAge } : null,
    changed: true,
  };
}

// Mutate badge ages in-place and only replace array when a badge expires,
// so React subscribers (<Html>) do not re-render every frame.
function advanceFloatingBadges(
  badges: FloatingBadge[],
  dt: number,
): { badges: FloatingBadge[]; changed: boolean } {
  if (badges.length === 0) return { badges, changed: false };
  let anyExpired = false;
  for (const b of badges) {
    b.age += dt;
    if (b.age >= b.duration) anyExpired = true;
  }
  if (!anyExpired) return { badges, changed: false };
  return { badges: badges.filter((b) => b.age < b.duration), changed: true };
}

export function computeTickUpdate(
  state: AnimationDirectorData,
  deltaSec: number,
  gameState: GameState,
): Partial<AnimationDirectorData> | null {
  const mult = state.speed === 'fast' ? 2.2 : 1.0;
  const dt = Math.min(deltaSec, 0.05) * mult;

  const diceRes = advanceDice(state.dice, dt);
  const hopRes = advanceHop(
    state.activeHop,
    diceRes.dice.rolling,
    state.displayedPositions,
    dt,
    gameState,
  );
  const burstsRes = advanceAgedList(state.vfxBursts, dt);
  const coinsRes = advanceAgedList(state.coinArcs, dt);
  const badgesRes = advanceFloatingBadges(state.floatingBadges, dt);
  const cardRes = advanceTimedState(state.cardFlip, dt);
  const jailRes = advanceTimedState(state.jailAnim, dt);
  const monopolyRes = advanceTimedState(state.monopolyFlash, dt);
  const confettiRes = advanceAgedList(state.celebrationConfetti, dt);

  const stillAnimating = diceRes.dice.rolling || hopRes.activeHop !== null;
  const anyChanged = [
    diceRes.changed,
    hopRes.changed,
    burstsRes.changed,
    coinsRes.changed,
    badgesRes.changed,
    cardRes.changed,
    jailRes.changed,
    monopolyRes.changed,
    confettiRes.changed,
    state.isAnimating !== stillAnimating,
  ].some(Boolean);

  if (!anyChanged) return null;

  return {
    dice: diceRes.dice,
    activeHop: hopRes.activeHop,
    displayedPositions: hopRes.displayedPositions,
    vfxBursts: burstsRes.items,
    coinArcs: coinsRes.items,
    floatingBadges: badgesRes.badges,
    cardFlip: cardRes.item,
    jailAnim: jailRes.item,
    monopolyFlash: monopolyRes.item,
    celebrationConfetti: confettiRes.items,
    isAnimating: stillAnimating,
  };
}
