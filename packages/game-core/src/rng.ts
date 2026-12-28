import { nextMulberry32 } from '@bil/shared';

/**
 * Pure deterministic Mulberry32 seed normalizer.
 * Converts any numeric seed into a non-zero 32-bit unsigned integer for replayable RNG.
 */
export function normalizeSeed(seed: number): number {
  const s = (seed | 0) >>> 0;
  return s === 0 ? 0x6d2b79f5 : s;
}

/** Advance the Mulberry32 PRNG by one step, returning a uniform [0, 1) float and next 32-bit unsigned state. */
export function nextRandom(rngState: number): { value: number; nextState: number } {
  return nextMulberry32(rngState);
}

/** Return a deterministic integer in [0, maxExclusive) and the updated rngState. */
export function nextInt(
  rngState: number,
  maxExclusive: number,
): { value: number; nextState: number } {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError('maxExclusive must be a positive integer');
  }
  const { value, nextState } = nextRandom(rngState);
  return { value: Math.floor(value * maxExclusive), nextState };
}

/** Roll a fair die (1..sides, default 6) deterministically from rngState, returning the die value and next state. */
export function rollDie(rngState: number, sides = 6): { die: number; nextState: number } {
  const { value, nextState } = nextInt(rngState, sides);
  return { die: value + 1, nextState };
}

/** Return a deterministically Fisher-Yates shuffled copy of items and the updated rngState. */
export function shuffleArray<T>(
  items: readonly T[],
  rngState: number,
): { items: T[]; nextState: number } {
  const arr = [...items];
  let state = rngState;
  for (let i = arr.length - 1; i > 0; i--) {
    const step = nextInt(state, i + 1);
    state = step.nextState;
    const j = step.value;
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return { items: arr, nextState: state };
}
