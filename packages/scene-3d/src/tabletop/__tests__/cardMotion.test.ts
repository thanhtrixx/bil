import { describe, expect, it } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  computeCardDealArcPose,
  computeCardFlipRevealPose,
  computeCardSlamPose,
  computeDeckStackPoses,
  computeDiscardJitterPose,
  computeOpponentFanPoses,
  computeSeatArcAnchors,
} from '../cardMotion';
import { computeResponsiveTableFraming } from '../ResponsiveTableCameraRig';

describe('cardMotion', () => {
  it('exposes canonical positive card dimensions', () => {
    expect(CARD_WIDTH).toBeGreaterThan(0);
    expect(CARD_HEIGHT).toBeGreaterThan(CARD_WIDTH);
    expect(CARD_THICKNESS).toBeGreaterThan(0);
  });

  it('interpolates deal arc cleanly between exact endpoints and peaks mid-flight', () => {
    const from: [number, number, number] = [0, 0.2, 0];
    const to: [number, number, number] = [2, 0.1, -3];
    const start = computeCardDealArcPose(from, to, 0, 1.0);
    const mid = computeCardDealArcPose(from, to, 0.5, 1.0);
    const end = computeCardDealArcPose(from, to, 1, 1.0);

    expect(start.position).toEqual(from);
    expect(end.position[0]).toBeCloseTo(to[0], 6);
    expect(end.position[1]).toBeCloseTo(to[1], 6);
    expect(end.position[2]).toBeCloseTo(to[2], 6);
    expect(end.rotation[0]).toBeCloseTo(0, 6);
    expect(end.rotation[1]).toBeCloseTo(0, 6);
    expect(end.rotation[2]).toBeCloseTo(0, 6);
    expect(mid.position[1]).toBeGreaterThan(1.1);
  });

  it('lands slam pose cleanly at target position and yaw', () => {
    const from: [number, number, number] = [-1, 0.5, 2];
    const to: [number, number, number] = [0.2, 0.05, 0];
    const start = computeCardSlamPose(from, to, 0, 0.4);
    const mid = computeCardSlamPose(from, to, 0.4, 0.4);
    const end = computeCardSlamPose(from, to, 1, 0.4);

    expect(start.position).toEqual(from);
    expect(start.scale).toBeCloseTo(1, 5);
    expect(mid.scale).toBeGreaterThan(1);
    expect(end.position[0]).toBeCloseTo(to[0], 6);
    expect(end.position[1]).toBeCloseTo(to[1], 6);
    expect(end.position[2]).toBeCloseTo(to[2], 6);
    expect(end.rotation[0]).toBeCloseTo(0, 6);
    expect(end.rotation[1]).toBeCloseTo(0.4, 6);
    expect(end.rotation[2]).toBeCloseTo(0, 6);
    expect(end.scale).toBeCloseTo(1, 5);
  });

  it('lifts flip-reveal card off the felt so no corner ever clips while flipping z from PI to 0', () => {
    const base: [number, number, number] = [0.5, 0.1, -0.5];
    const start = computeCardFlipRevealPose(base, 0.25, 0);
    const mid = computeCardFlipRevealPose(base, 0.25, 0.5);
    const end = computeCardFlipRevealPose(base, 0.25, 1);

    expect(start.rotation[2]).toBeCloseTo(Math.PI, 6);
    expect(start.position[1]).toBeCloseTo(base[1], 6);
    expect(end.rotation[2]).toBeCloseTo(0, 6);
    expect(end.position[1]).toBeCloseTo(base[1], 6);
    expect(mid.position[1]).toBeGreaterThan(base[1] + CARD_WIDTH * 0.49);

    for (let i = 0; i <= 20; i++) {
      const pose = computeCardFlipRevealPose(base, 0, i / 20, 0.1);
      const halfDrop = Math.abs(Math.sin(pose.rotation[2])) * (CARD_WIDTH * 0.5);
      expect(pose.position[1] - halfDrop).toBeGreaterThanOrEqual(base[1] - 1e-6);
    }
  });

  it('builds a curved face-down opponent fan with strictly increasing y stagger', () => {
    expect(computeOpponentFanPoses(0, [0, 0.1, -2], 0)).toEqual([]);
    const poses = computeOpponentFanPoses(5, [0, 0.1, -2], 0, 1.6, 0.3);
    expect(poses).toHaveLength(5);
    for (let i = 0; i < poses.length; i++) {
      expect(poses[i]!.rotation[2]).toBeCloseTo(Math.PI, 6);
      if (i > 0) {
        expect(poses[i]!.position[1]).toBeGreaterThan(poses[i - 1]!.position[1]);
      }
    }
    expect(poses[0]!.position[0]).toBeLessThan(poses[2]!.position[0]);
    expect(poses[4]!.position[0]).toBeGreaterThan(poses[2]!.position[0]);
    expect(poses[0]!.position[2]).toBeCloseTo(poses[4]!.position[2], 6);
    expect(poses[2]!.position[2]).toBeGreaterThan(poses[0]!.position[2]);
  });

  it('generates deterministic discard jitter poses with non-overlapping layers', () => {
    const a = computeDiscardJitterPose(3, 12, [0, 0.05, 0], 42);
    const b = computeDiscardJitterPose(3, 12, [0, 0.05, 0], 42);
    const c = computeDiscardJitterPose(3, 12, [0, 0.05, 0], 99);
    const next = computeDiscardJitterPose(4, 12, [0, 0.05, 0], 42);

    expect(a).toEqual(b);
    expect(a.position).not.toEqual(c.position);
    expect(next.position[1]).toBeGreaterThan(a.position[1]);
  });

  it('caps deck stack layers at maxVisualLayers and keeps cards flush on base surface', () => {
    expect(computeDeckStackPoses(0, [0, 0, 0])).toEqual([]);
    const capped = computeDeckStackPoses(52, [1, 0.2, -1]);
    expect(capped).toHaveLength(28);
    expect(capped[0]!.position[1]).toBeCloseTo(0.2 + CARD_THICKNESS * 0.5, 6);
    expect(capped[27]!.position[1]).toBeGreaterThan(capped[0]!.position[1]);
    expect(capped[0]!.rotation[2]).toBeCloseTo(Math.PI, 6);
    expect(computeDeckStackPoses(10, [0, 0, 0], 6)).toHaveLength(6);
  });

  it('places seat arc anchors symmetrically with seat 0 at south +Z facing inward', () => {
    const anchors = computeSeatArcAnchors(4, 3.0, 2.5);
    expect(anchors).toHaveLength(4);
    expect(anchors[0]!.position[0]).toBeCloseTo(0, 6);
    expect(anchors[0]!.position[2]).toBeCloseTo(2.5, 6);
    expect(Math.abs(anchors[0]!.yaw)).toBeCloseTo(Math.PI, 6);
    expect(anchors[1]!.position[0]).toBeCloseTo(3.0, 6);
    expect(anchors[1]!.position[2]).toBeCloseTo(0, 6);
    expect(anchors[1]!.yaw).toBeCloseTo(-Math.PI / 2, 6);
    expect(anchors[2]!.position[0]).toBeCloseTo(0, 6);
    expect(anchors[2]!.position[2]).toBeCloseTo(-2.5, 6);
    expect(anchors[2]!.yaw).toBeCloseTo(0, 6);
    expect(anchors[3]!.position[0]).toBeCloseTo(-3.0, 6);
    expect(anchors[3]!.position[2]).toBeCloseTo(0, 6);
    expect(anchors[3]!.yaw).toBeCloseTo(Math.PI / 2, 6);
  });
});

describe('computeResponsiveTableFraming', () => {
  it('preserves exact Bầu Cua landscape framing and zooms out on portrait viewports', () => {
    const landscape = computeResponsiveTableFraming({
      width: 1280,
      height: 720,
      basePosition: [0, 9.6, 8.2],
      baseTarget: [0, 0.05, 0.85],
      portraitTarget: [0, 0.05, 0.7],
      fov: 39,
      fitHalfWidth: 3.9,
      minMaxDistance: 16,
    });
    expect(landscape.pos).toEqual([0, 9.6, 8.2]);
    expect(landscape.target).toEqual([0, 0.05, 0.85]);
    expect(landscape.maxDistance).toBeCloseTo(Math.hypot(0, 9.55, 7.35) * 1.35, 6);

    const portrait = computeResponsiveTableFraming({
      width: 390,
      height: 844,
      basePosition: [0, 9.6, 8.2],
      baseTarget: [0, 0.05, 0.85],
      portraitTarget: [0, 0.05, 0.7],
      fov: 39,
      fitHalfWidth: 3.9,
      minMaxDistance: 16,
    });
    expect(portrait.target).toEqual([0, 0.05, 0.7]);
    expect(portrait.pos[1]).toBeGreaterThan(landscape.pos[1]);
    expect(portrait.pos[2]).toBeGreaterThan(landscape.pos[2]);
    expect(portrait.maxDistance).toBeGreaterThan(landscape.maxDistance);
  });
});
