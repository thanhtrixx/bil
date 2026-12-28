import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeDiePose,
  DIE_ATLAS_FACE_ORDER,
  DIE_FACE_ROTATIONS,
  separateDicePositions,
} from '../tabletop/diceMotion';
import {
  computeBurstRingTransform,
  computeCoinArcInstance,
  computeConfettiInstance,
  TABLETOP_CONFETTI_PALETTE,
} from '../tabletop/tabletopVfxMath';

describe('diceMotion', () => {
  it('settles onto exact target rotation for all 6 faces at progress = 1', () => {
    for (let face = 1; face <= 6; face++) {
      const pose = computeDiePose({
        index: 0,
        faceValue: face,
        rolling: true,
        progress: 1,
        restPos: [0.2, 0.2, 0.4],
        restYaw: 0.3,
        surfaceY: 0,
      });
      const expected = DIE_FACE_ROTATIONS[face]!;
      expect(pose.rotation[0]).toBeCloseTo(expected[0], 6);
      expect(pose.rotation[1]).toBeCloseTo(0.3, 6);
      expect(pose.rotation[2]).toBeCloseTo(expected[2], 6);
      expect(pose.position).toEqual([0.2, 0.2, 0.4]);
    }
  });

  it("lands all 6 faces dead-flat on +Y under 'YXZ' Euler order for arbitrary restYaw", () => {
    // Matches BoxGeometry UV atlas face order: +X, -X, +Y, -Y, +Z, -Z
    const localNormals: readonly (readonly [number, number, number])[] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    const up = new THREE.Vector3(0, 1, 0);
    const yaws = [0, 0.25, -0.34, 1.15, -2.4, Math.PI];

    for (let face = 1; face <= 6; face++) {
      const normalIdx = DIE_ATLAS_FACE_ORDER.indexOf(face);
      const localN = localNormals[normalIdx]!;
      for (const restYaw of yaws) {
        const pose = computeDiePose({
          index: 0,
          faceValue: face,
          rolling: false,
          progress: 1,
          restPos: [0, 0.2, 0],
          restYaw,
          surfaceY: 0,
        });
        const euler = new THREE.Euler(pose.rotation[0], pose.rotation[1], pose.rotation[2], 'YXZ');
        const worldN = new THREE.Vector3(localN[0], localN[1], localN[2]).applyEuler(euler);
        expect(worldN.distanceTo(up)).toBeLessThan(1e-6);
      }
    }
  });

  it('respects custom swayAmplitude for confined dice cups', () => {
    const pose = computeDiePose({
      index: 0,
      faceValue: 2,
      rolling: true,
      progress: 0.5,
      restPos: [0, 0.3, 0],
      restYaw: 0,
      surfaceY: 0.08,
      swayAmplitude: 0.05,
    });
    expect(Math.abs(pose.position[0])).toBeLessThanOrEqual(0.0501);
  });

  it('produces height-scaled contact shadow shrinking opacity and expanding radius mid-bounce', () => {
    const mid = computeDiePose({
      index: 0,
      faceValue: 4,
      rolling: true,
      progress: 0.2,
      restPos: [0, 0.2, 0],
      restYaw: 0,
      surfaceY: 0,
      maxBounceHeight: 1.0,
    });
    const rest = computeDiePose({
      index: 0,
      faceValue: 4,
      rolling: false,
      progress: 1,
      restPos: [0, 0.2, 0],
      restYaw: 0,
      surfaceY: 0,
      maxBounceHeight: 1.0,
    });
    expect(mid.position[1]).toBeGreaterThan(rest.position[1]);
    expect(mid.shadowScale).toBeGreaterThan(rest.shadowScale);
    expect(mid.shadowOpacity).toBeLessThan(rest.shadowOpacity);
  });

  it('applies idleLiftY cleanly when not rolling', () => {
    const pose = computeDiePose({
      index: 1,
      faceValue: 6,
      rolling: false,
      progress: 0,
      restPos: [-0.5, 0.2, 1.2],
      restYaw: -0.25,
      idleLiftY: 0.08,
      surfaceY: 0,
    });
    expect(pose.position).toEqual([-0.5, 0.28, 1.2]);
    expect(pose.rotation[1]).toBeCloseTo(-0.25, 6);
  });

  it('is strictly deterministic for identical inputs and seeds', () => {
    const input = {
      index: 1,
      faceValue: 5,
      rolling: true,
      progress: 0.84,
      restPos: [0.3, 0.2, -1.0] as const,
      restYaw: 0.15,
      surfaceY: 0,
      seed: 42,
    };
    expect(computeDiePose(input)).toEqual(computeDiePose(input));
  });

  it('separates overlapping 2 and 3 dice deterministically without NaN', () => {
    const two = separateDicePositions(
      [
        [0, 0.2, 0],
        [0, 0.2, 0],
      ],
      0.6,
    );
    const d2 = Math.hypot(two[1]![0] - two[0]![0], two[1]![2] - two[0]![2]);
    expect(d2).toBeGreaterThanOrEqual(0.599);

    const three = separateDicePositions(
      [
        [0, 0.2, 0],
        [0.05, 0.2, 0.02],
        [0.02, 0.2, -0.04],
      ],
      0.65,
      8,
    );
    for (let i = 0; i < three.length; i++) {
      expect(Number.isFinite(three[i]![0])).toBe(true);
      expect(Number.isFinite(three[i]![2])).toBe(true);
      for (let j = i + 1; j < three.length; j++) {
        const d = Math.hypot(three[j]![0] - three[i]![0], three[j]![2] - three[i]![2]);
        expect(d).toBeGreaterThanOrEqual(0.64);
      }
    }
  });
});

describe('tabletopVfxMath', () => {
  it('lifts coins along a parabolic arc and hides completed coins', () => {
    const mid = computeCoinArcInstance({
      from: [0, 0.2, 0],
      to: [2, 0.2, 2],
      age: 0.5,
      duration: 1,
      index: 0,
      elapsedTime: 1,
      arcHeight: 1.5,
    });
    expect(mid).not.toBeNull();
    expect(mid!.position[1]).toBeCloseTo(1.7, 4);

    const done = computeCoinArcInstance({
      from: [0, 0.2, 0],
      to: [2, 0.2, 2],
      age: 1.2,
      duration: 1,
      index: 0,
      elapsedTime: 2,
    });
    expect(done).toBeNull();
  });

  it('expands and fades burst rings monotonically', () => {
    const start = computeBurstRingTransform(0, 1);
    const end = computeBurstRingTransform(1, 1);
    expect(end.scale).toBeGreaterThan(start.scale);
    expect(start.opacity).toBeGreaterThan(0.8);
    expect(end.opacity).toBe(0);
  });

  it('clamps ballistic confetti to floor height and selects valid palette index', () => {
    const late = computeConfettiInstance({
      origin: [0, 0.5, 0],
      age: 1.0,
      duration: 1.0,
      index: 7,
      seed: 13,
      surfaceY: 0,
      paletteSize: TABLETOP_CONFETTI_PALETTE.length,
    });
    expect(late.position[1]).toBeGreaterThanOrEqual(0.02);
    expect(late.paletteIndex).toBeGreaterThanOrEqual(0);
    expect(late.paletteIndex).toBeLessThan(TABLETOP_CONFETTI_PALETTE.length);
  });
});
