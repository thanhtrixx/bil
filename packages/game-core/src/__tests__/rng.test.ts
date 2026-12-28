import { describe, expect, it } from 'vitest';
import { nextInt, nextRandom, normalizeSeed, rollDie, shuffleArray } from '../rng';

describe('@bil/game-core rng', () => {
  it('normalizes zero and negative seeds into non-zero uint32', () => {
    expect(normalizeSeed(0)).toBe(0x6d2b79f5);
    expect(normalizeSeed(-1)).toBe(0xffffffff);
    expect(normalizeSeed(42)).toBe(42);
  });

  it('produces identical deterministic sequences for identical seeds', () => {
    let a = normalizeSeed(2026);
    let b = normalizeSeed(2026);
    for (let i = 0; i < 50; i++) {
      const ra = nextRandom(a);
      const rb = nextRandom(b);
      expect(ra).toEqual(rb);
      expect(ra.value).toBeGreaterThanOrEqual(0);
      expect(ra.value).toBeLessThan(1);
      a = ra.nextState;
      b = rb.nextState;
    }
  });

  it('generates bounded integers with nextInt and validates maxExclusive', () => {
    let state = normalizeSeed(99);
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) {
      const res = nextInt(state, 5);
      expect(Number.isInteger(res.value)).toBe(true);
      expect(res.value).toBeGreaterThanOrEqual(0);
      expect(res.value).toBeLessThan(5);
      seen.add(res.value);
      state = res.nextState;
    }
    expect(seen.size).toBe(5);
    expect(() => nextInt(state, 0)).toThrow(RangeError);
    expect(() => nextInt(state, -3)).toThrow(RangeError);
    expect(() => nextInt(state, 2.5)).toThrow(RangeError);
  });

  it('rolls fair dice with default 6 sides and custom side counts', () => {
    let state = normalizeSeed(777);
    for (let i = 0; i < 60; i++) {
      const d6 = rollDie(state);
      expect(d6.die).toBeGreaterThanOrEqual(1);
      expect(d6.die).toBeLessThanOrEqual(6);
      const d20 = rollDie(d6.nextState, 20);
      expect(d20.die).toBeGreaterThanOrEqual(1);
      expect(d20.die).toBeLessThanOrEqual(20);
      state = d20.nextState;
    }
  });

  it('shuffles deterministically without mutating input array', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const r1 = shuffleArray(input, normalizeSeed(12345));
    const r2 = shuffleArray(input, normalizeSeed(12345));
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r1).toEqual(r2);
    expect([...r1.items].sort((x, y) => x - y)).toEqual(input);
    expect(r1.items).not.toEqual(input);
  });
});
