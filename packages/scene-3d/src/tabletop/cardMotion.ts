import { clamp, nextMulberry32 } from '@bil/shared';

/** Canonical playing card width in tabletop world units. */
export const CARD_WIDTH = 0.72;
/** Canonical playing card height (length) in tabletop world units. */
export const CARD_HEIGHT = 1.0;
/** Canonical playing card thickness in tabletop world units. */
export const CARD_THICKNESS = 0.016;

/** Computed 3D transform pose for a card mesh using Euler `'YXZ'` convention. */
export interface CardPose3D {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

/** Elliptical seat anchor position and inward-facing Y yaw around a tabletop center. */
export interface SeatArcAnchor {
  position: [number, number, number];
  yaw: number;
  angleRad: number;
}

/** Computes a parabolic deal-flight pose from `from` to `to` for normalized `progress` in [0, 1]. */
export function computeCardDealArcPose(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  progress: number,
  arcHeight = 0.9,
  yawSpin = Math.PI * 0.35,
): CardPose3D {
  const t = clamp(progress, 0, 1);
  const eased = t * t * (3 - 2 * t);
  const arc = Math.sin(t * Math.PI);
  return {
    position: [
      from[0] + (to[0] - from[0]) * eased,
      from[1] + (to[1] - from[1]) * eased + arc * arcHeight,
      from[2] + (to[2] - from[2]) * eased,
    ],
    rotation: [arc * 0.14, yawSpin * (1 - eased), 0],
    scale: 1,
  };
}

/** Computes an accelerated slam-play pose from `from` to `to` settling flat at `targetYaw`. */
export function computeCardSlamPose(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  progress: number,
  targetYaw = 0,
): CardPose3D {
  const t = clamp(progress, 0, 1);
  const travel = t < 0.78 ? (t / 0.78) ** 2 : 1;
  const arc = Math.sin(t * Math.PI);
  const dropLift = t < 0.78 ? Math.sin((t / 0.78) * Math.PI) * 0.65 : 0;
  const rebound = t >= 0.78 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.035 : 0;
  return {
    position: [
      from[0] + (to[0] - from[0]) * travel,
      from[1] + (to[1] - from[1]) * travel + dropLift + rebound,
      from[2] + (to[2] - from[2]) * travel,
    ],
    rotation: [-arc * 0.28, targetYaw, 0],
    scale: 1 + arc * 0.12,
  };
}

/** Computes a non-clipping flip-reveal pose lifting off the felt while rotating `z` from `Math.PI` (face-down) to `0` (face-up). */
export function computeCardFlipRevealPose(
  basePos: readonly [number, number, number],
  baseYaw: number,
  progress: number,
  arcLift = 0.42,
): CardPose3D {
  const t = clamp(progress, 0, 1);
  const eased = t * t * (3 - 2 * t);
  const rotZ = Math.PI * (1 - eased);
  const minClearance = Math.abs(Math.sin(rotZ)) * (CARD_WIDTH * 0.5);
  const lift = Math.max(Math.sin(t * Math.PI) * arcLift, minClearance);
  return {
    position: [basePos[0], basePos[1] + lift, basePos[2]],
    rotation: [0, baseYaw, rotZ],
    scale: 1,
  };
}

/** Computes curved face-down opponent hand fan poses with `'YXZ'` Euler rotation and vertical stagger to prevent z-fighting. */
export function computeOpponentFanPoses(
  count: number,
  anchorPos: readonly [number, number, number],
  anchorYaw: number,
  spreadWidth = 1.45,
  arcDepth = 0.24,
): CardPose3D[] {
  if (count <= 0) return [];
  const cosY = Math.cos(anchorYaw);
  const sinY = Math.sin(anchorYaw);
  const poses: CardPose3D[] = [];
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : i / (count - 1) - 0.5;
    const localX = u * spreadWidth;
    const localZ = -(u * u * 4) * arcDepth;
    const y = anchorPos[1] + i * (CARD_THICKNESS * 0.65);
    poses.push({
      position: [
        anchorPos[0] + localX * cosY + localZ * sinY,
        y,
        anchorPos[2] - localX * sinY + localZ * cosY,
      ],
      rotation: [0, anchorYaw - u * 0.34, Math.PI],
      scale: 1,
    });
  }
  return poses;
}

/** Computes a deterministic scattered discard-pile pose using Mulberry32 jitter around `centerPos`. */
export function computeDiscardJitterPose(
  index: number,
  total: number,
  centerPos: readonly [number, number, number],
  seed: number,
  surfaceY?: number,
): CardPose3D {
  const initialState = ((seed | 0) ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  const r1 = nextMulberry32(initialState);
  const r2 = nextMulberry32(r1.nextState);
  const r3 = nextMulberry32(r2.nextState);
  const layerStep = total > 18 ? CARD_THICKNESS * 0.35 : CARD_THICKNESS * 0.65;
  const baseY = surfaceY ?? centerPos[1];
  return {
    position: [
      centerPos[0] + (r1.value - 0.5) * 0.36,
      baseY + index * layerStep + CARD_THICKNESS * 0.5,
      centerPos[2] + (r2.value - 0.5) * 0.36,
    ],
    rotation: [0, (r3.value - 0.5) * 0.9, 0],
    scale: 1,
  };
}

/** Computes stacked face-down deck layer poses quantized up to `maxVisualLayers` (default 28). */
export function computeDeckStackPoses(
  count: number,
  basePos: readonly [number, number, number],
  maxVisualLayers = 28,
  baseYaw = 0,
): CardPose3D[] {
  const layers = Math.min(Math.floor(count), Math.floor(maxVisualLayers));
  if (layers <= 0) return [];
  const poses: CardPose3D[] = [];
  for (let i = 0; i < layers; i++) {
    poses.push({
      position: [basePos[0], basePos[1] + (i + 0.5) * CARD_THICKNESS, basePos[2]],
      rotation: [0, baseYaw, Math.PI],
      scale: 1,
    });
  }
  return poses;
}

/** Computes evenly distributed elliptical seat anchors starting at `startAngleRad` (0 = south `+Z`) with inward-facing yaw. */
export function computeSeatArcAnchors(
  seatCount: number,
  radiusX: number,
  radiusZ: number,
  startAngleRad = 0,
): SeatArcAnchor[] {
  if (seatCount <= 0) return [];
  const anchors: SeatArcAnchor[] = [];
  for (let i = 0; i < seatCount; i++) {
    const angleRad = startAngleRad + (i / seatCount) * Math.PI * 2;
    const x = Math.sin(angleRad) * radiusX;
    const z = Math.cos(angleRad) * radiusZ;
    anchors.push({
      position: [x, 0, z],
      yaw: Math.atan2(-x, -z),
      angleRad,
    });
  }
  return anchors;
}
