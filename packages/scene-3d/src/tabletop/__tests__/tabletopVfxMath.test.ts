import { describe, expect, it } from 'vitest';
import {
  computeBurstRingTransform,
  computeCoinArcInstance,
  computeConfettiInstance,
  TABLETOP_CONFETTI_PALETTE,
} from '../tabletopVfxMath';

describe('tabletopVfxMath', () => {
  it('defines five valid hex colors in the confetti palette', () => {
    expect(TABLETOP_CONFETTI_PALETTE).toHaveLength(5);
    for (const hex of TABLETOP_CONFETTI_PALETTE) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  describe('computeBurstRingTransform', () => {
    it('clamps negative age to t=0 and age beyond duration to t=1', () => {
      expect(computeBurstRingTransform(-0.5, 2)).toEqual(computeBurstRingTransform(0, 2));
      expect(computeBurstRingTransform(5, 2)).toEqual(computeBurstRingTransform(2, 2));
    });

    it('guards non-positive duration without NaN', () => {
      const zero = computeBurstRingTransform(0.1, 0);
      const negative = computeBurstRingTransform(0.1, -3);
      expect(zero).toEqual(computeBurstRingTransform(1, 1));
      expect(negative).toEqual(computeBurstRingTransform(1, 1));
      expect(Number.isFinite(zero.yOffset)).toBe(true);
      expect(Number.isFinite(zero.scale)).toBe(true);
      expect(Number.isFinite(zero.opacity)).toBe(true);
    });

    it('rises, scales up, and fades monotonically across normalized samples', () => {
      const samples = [0, 0.25, 0.5, 0.75, 1].map((t) => computeBurstRingTransform(t, 1));
      for (let i = 1; i < samples.length; i++) {
        expect(samples[i]!.yOffset).toBeGreaterThan(samples[i - 1]!.yOffset);
        expect(samples[i]!.scale).toBeGreaterThan(samples[i - 1]!.scale);
        expect(samples[i]!.opacity).toBeLessThan(samples[i - 1]!.opacity);
      }
      expect(samples[0]!.yOffset).toBeCloseTo(0.08, 6);
      expect(samples[0]!.scale).toBeCloseTo(0.5, 6);
      expect(samples[0]!.opacity).toBeCloseTo(0.85, 6);
      expect(samples[4]!.yOffset).toBeCloseTo(0.63, 6);
      expect(samples[4]!.scale).toBeCloseTo(1.6, 6);
      expect(samples[4]!.opacity).toBeCloseTo(0, 6);
    });
  });

  describe('computeCoinArcInstance', () => {
    const endpoints = {
      from: [1, 0.4, -2] as const,
      to: [-3, 1.2, 4] as const,
    };

    it('returns null at localT boundaries 0 and 1', () => {
      expect(
        computeCoinArcInstance({
          ...endpoints,
          age: 0,
          duration: 1.5,
          index: 0,
          elapsedTime: 0.2,
        }),
      ).toBeNull();
      expect(
        computeCoinArcInstance({
          ...endpoints,
          age: 1.5,
          duration: 1.5,
          index: 0,
          elapsedTime: 2.0,
        }),
      ).toBeNull();
    });

    it('staggers launches for higher indices and respects custom staggerStep', () => {
      const delayedDefault = computeCoinArcInstance({
        ...endpoints,
        age: 0.1,
        duration: 2,
        index: 2,
        elapsedTime: 0.1,
      });
      const delayedCustom = computeCoinArcInstance({
        ...endpoints,
        age: 0.25,
        duration: 1,
        index: 2,
        elapsedTime: 0.25,
        staggerStep: 0.15,
      });
      const launchedCustom = computeCoinArcInstance({
        ...endpoints,
        age: 0.35,
        duration: 1,
        index: 2,
        elapsedTime: 0.35,
        staggerStep: 0.15,
      });
      expect(delayedDefault).toBeNull();
      expect(delayedCustom).toBeNull();
      expect(launchedCustom).not.toBeNull();
    });

    it('linearly interpolates when arcHeight is 0 and computes spin rotation and unit scale', () => {
      const elapsedTime = 1.25;
      const index = 0;
      const pose = computeCoinArcInstance({
        ...endpoints,
        age: 0.25,
        duration: 1,
        index,
        elapsedTime,
        arcHeight: 0,
      });
      expect(pose).not.toBeNull();
      expect(pose!.position[0]).toBeCloseTo(0, 6);
      expect(pose!.position[1]).toBeCloseTo(0.6, 6);
      expect(pose!.position[2]).toBeCloseTo(-0.5, 6);
      expect(pose!.rotation[0]).toBeCloseTo(Math.PI / 2, 6);
      expect(pose!.rotation[1]).toBeCloseTo(elapsedTime * 8 + index, 6);
      expect(pose!.rotation[2]).toBeCloseTo(0.25 * Math.PI * 2, 6);
      expect(pose!.scale).toBe(1);
    });

    it('guards non-positive duration safely', () => {
      expect(
        computeCoinArcInstance({
          ...endpoints,
          age: 0,
          duration: 0,
          index: 0,
          elapsedTime: 0,
        }),
      ).toBeNull();
      expect(
        computeCoinArcInstance({
          ...endpoints,
          age: 0.5,
          duration: -2,
          index: 0,
          elapsedTime: 0.5,
        }),
      ).toBeNull();
    });
  });

  describe('computeConfettiInstance', () => {
    it('starts at exact origin when age is 0', () => {
      const pose = computeConfettiInstance({
        origin: [1.5, 0.9, -0.75],
        age: 0,
        duration: 2,
        index: 3,
        seed: 21,
        surfaceY: 0,
        paletteSize: 5,
      });
      expect(pose.position).toEqual([1.5, 0.9, -0.75]);
      expect(pose.scale).toBeCloseTo(1, 6);
    });

    it('clamps floor strictly to surfaceY + 0.02 and scales linearly from 1 to 0.6', () => {
      const surfaceY = 0.35;
      const mid = computeConfettiInstance({
        origin: [0, 0.4, 0],
        age: 0.5,
        duration: 1,
        index: 4,
        seed: 7,
        surfaceY,
        paletteSize: 5,
        gravity: 50,
      });
      const end = computeConfettiInstance({
        origin: [0, 0.4, 0],
        age: 1,
        duration: 1,
        index: 4,
        seed: 7,
        surfaceY,
        paletteSize: 5,
        gravity: 50,
      });
      expect(mid.position[1]).toBeCloseTo(surfaceY + 0.02, 6);
      expect(end.position[1]).toBeCloseTo(surfaceY + 0.02, 6);
      expect(mid.scale).toBeCloseTo(0.8, 6);
      expect(end.scale).toBeCloseTo(0.6, 6);
    });

    it('is deterministic for identical inputs and varies with seed', () => {
      const params = {
        origin: [0, 1, 0] as const,
        age: 0.4,
        duration: 1,
        index: 2,
        surfaceY: 0,
        paletteSize: 5,
      };
      const first = computeConfettiInstance({ ...params, seed: 42 });
      const repeat = computeConfettiInstance({ ...params, seed: 42 });
      const shifted = computeConfettiInstance({ ...params, seed: 132 });
      expect(first).toEqual(repeat);
      expect(shifted.position[0]).not.toBeCloseTo(first.position[0], 4);
      expect(shifted.position[2]).not.toBeCloseTo(first.position[2], 4);
    });

    it('handles paletteSize 0 and 1 safely and wraps larger indices modulo paletteSize', () => {
      const base = {
        origin: [0, 1, 0] as const,
        age: 0.3,
        duration: 1,
        seed: 11,
        surfaceY: 0,
      };
      const zeroPalette = computeConfettiInstance({ ...base, index: 9, paletteSize: 0 });
      const onePalette = computeConfettiInstance({ ...base, index: 9, paletteSize: 1 });
      const wrapped = computeConfettiInstance({ ...base, index: 12, paletteSize: 5 });
      expect(zeroPalette.paletteIndex).toBe(0);
      expect(Number.isNaN(zeroPalette.paletteIndex)).toBe(false);
      expect(onePalette.paletteIndex).toBe(0);
      expect(wrapped.paletteIndex).toBe(2);
    });
  });
});
