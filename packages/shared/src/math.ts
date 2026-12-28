/** Clamp value into [min, max], preferring min if max < min. */
export function clamp(value: number, min: number, max: number): number {
  const upper = Math.min(value, max);
  return Math.max(upper, min);
}

/** Advance a pure deterministic 32-bit unsigned Mulberry32 PRNG step, returning [0, 1) float and nextState >>> 0. */
export function nextMulberry32(state: number): { value: number; nextState: number } {
  const nextState = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: nextState >>> 0 };
}
