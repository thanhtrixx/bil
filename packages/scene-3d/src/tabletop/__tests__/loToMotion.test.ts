import { describe, expect, it } from 'vitest';
import {
  computeLoToDrumSpinAngle,
  computeLoToHeroBallPose,
  computeLoToInnerBallPose,
  computeLoToRailSlotPosition,
  getLoToBallBandIndex,
  LO_TO_DRUM_LENGTH,
  LO_TO_DRUM_RADIUS,
} from '../loToMotion';

describe('loToMotion', () => {
  it('maps balls 1..90 evenly across 6 festive bands', () => {
    expect(getLoToBallBandIndex(1)).toBe(0);
    expect(getLoToBallBandIndex(15)).toBe(0);
    expect(getLoToBallBandIndex(16)).toBe(1);
    expect(getLoToBallBandIndex(90)).toBe(5);
  });

  it('spins drum cage forward smoothly and settles at target revolutions', () => {
    const start = computeLoToDrumSpinAngle(0, 1.0, 0.5, 2);
    const mid = computeLoToDrumSpinAngle(0.5, 1.0, 0.5, 2);
    const end = computeLoToDrumSpinAngle(1.0, 1.0, 0.5, 2);
    expect(start).toBeCloseTo(0.5, 5);
    expect(mid).toBeGreaterThan(start);
    expect(end).toBeCloseTo(0.5 + Math.PI * 4, 5);
  });

  it('keeps tumbling inner balls strictly inside cylindrical drum bounds', () => {
    for (let i = 0; i < 36; i++) {
      const pose = computeLoToInnerBallPose(i, 36, 1.25);
      expect(Math.abs(pose.position[0])).toBeLessThan(LO_TO_DRUM_LENGTH * 0.5);
      const radial = Math.hypot(pose.position[1], pose.position[2]);
      expect(radial).toBeLessThan(LO_TO_DRUM_RADIUS);
    }
  });

  it('rolls hero ball down chute, pops up, and hovers cleanly at rest', () => {
    const origin = [-0.55, 0.85, 0.1] as const;
    const rest = [1.4, 0.96, -0.15] as const;
    const early = computeLoToHeroBallPose(0.05, 1.0, origin, rest);
    const pop = computeLoToHeroBallPose(0.62, 1.0, origin, rest);
    const settled = computeLoToHeroBallPose(1.5, 1.0, origin, rest, 0);
    expect(early.scale).toBeLessThan(pop.scale);
    expect(settled.position[0]).toBeCloseTo(rest[0], 5);
    expect(settled.position[2]).toBeCloseTo(rest[2], 5);
  });

  it('centers recent ball rail slots symmetrically around x=0', () => {
    const left = computeLoToRailSlotPosition(0, 5, 0.6);
    const mid = computeLoToRailSlotPosition(2, 5, 0.6);
    const right = computeLoToRailSlotPosition(4, 5, 0.6);
    expect(mid[0]).toBeCloseTo(0, 5);
    expect(left[0] + right[0]).toBeCloseTo(0, 5);
  });
});
