/**
 * Pure deterministic Mulberry32 PRNG step.
 * Stores state as a 32-bit unsigned integer inside GameState so every command is 100% replayable.
 */
export function normalizeSeed(seed: number): number {
  const s = (seed | 0) >>> 0;
  return s === 0 ? 0x6d2b79f5 : s;
}

/** Advance the Mulberry32 PRNG by one step, returning a uniform [0, 1) float and next 32-bit unsigned state. */
export function nextRandom(rngState: number): { value: number; nextState: number } {
  const nextState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: nextState >>> 0 };
}

/** Roll a fair 6-sided die (1-6) deterministically from rngState, returning the die value and next state. */
export function rollDie(rngState: number): { die: number; nextState: number } {
  const { value, nextState } = nextRandom(rngState);
  return { die: Math.floor(value * 6) + 1, nextState };
}

/** Return a deterministically Fisher-Yates shuffled copy of items and the updated rngState. */
export function shuffleArray<T>(
  items: readonly T[],
  rngState: number,
): { items: T[]; nextState: number } {
  const arr = [...items];
  let state = rngState;
  for (let i = arr.length - 1; i > 0; i--) {
    const step = nextRandom(state);
    state = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return { items: arr, nextState: state };
}
