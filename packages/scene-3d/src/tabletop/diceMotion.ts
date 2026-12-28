import { clamp } from '@bil/shared';

/** BoxGeometry UV atlas face order mapped to 3x2 grid indices (`+X, -X, +Y, -Y, +Z, -Z`). */
export const DIE_ATLAS_FACE_ORDER: readonly number[] = [3, 4, 1, 6, 2, 5];

/** Target Euler rotations (radians, Euler order `'YXZ'`) placing die face 1..6 facing upward on `+Y`. */
export const DIE_FACE_ROTATIONS: Record<number, readonly [number, number, number]> = {
  1: [0, 0, 0], // +Y
  2: [-Math.PI / 2, 0, 0], // +Z -> +Y
  3: [0, 0, Math.PI / 2], // +X -> +Y
  4: [0, 0, -Math.PI / 2], // -X -> +Y
  5: [Math.PI / 2, 0, 0], // -Z -> +Y
  6: [Math.PI, 0, 0], // -Y -> +Y
};

/** Input parameters for computing a single die's deterministic roll or rest pose. */
export interface DicePoseInput {
  index: number;
  faceValue: number;
  rolling: boolean;
  progress: number;
  restPos: readonly [number, number, number];
  restYaw: number;
  idleLiftY?: number;
  surfaceY: number;
  maxBounceHeight?: number;
  swayOffsetX?: number;
  /** Optional symmetric horizontal sway amplitude (defaults to `0.32` for Monopoly parity). */
  swayAmplitude?: number;
  rollSlideZ?: number;
  spinTurns?: readonly [number, number, number];
  seed?: number;
}

/** Computed position, `'YXZ'` Euler rotation, and height-scaled contact shadow metrics for a die. */
export interface DiceRollPose {
  position: [number, number, number];
  rotation: [number, number, number];
  shadowPos: [number, number, number];
  shadowScale: number;
  shadowOpacity: number;
}

const DEFAULT_MAX_BOUNCE = 0.85;
const DEFAULT_SPIN: readonly [number, number, number] = [4, 3, 2];

function computeBounceArc(progress: number, maxHeight: number): number {
  const t = clamp(progress, 0, 1);
  if (t >= 1) return 0;
  // Warped phase gives faster, lower subsequent bounces like damped gravity.
  const warpedPhase = t ** 0.78 * Math.PI * 3.0;
  const decay = (1 - t) * (1 - t * 0.42);
  return Math.abs(Math.sin(warpedPhase)) * decay * maxHeight;
}

function computeSettleWobble(progress: number, seed: number): [number, number] {
  if (progress < 0.78 || progress >= 1) return [0, 0];
  const local = (progress - 0.78) / 0.22;
  const amp = (1 - local) * 0.08;
  const dir = seed % 2 === 0 ? 1 : -1;
  return [Math.sin(local * Math.PI * 3) * amp * dir, Math.cos(local * Math.PI * 2) * amp];
}

function computeShadowFromLift(
  liftY: number,
  maxHeight: number,
): {
  scale: number;
  opacity: number;
} {
  const norm = clamp(liftY / Math.max(0.25, maxHeight), 0, 1);
  return {
    scale: 1 + norm * 0.42,
    opacity: clamp(0.46 * (1 - norm * 0.65), 0.1, 0.5),
  };
}

function computeRestPose(
  input: DicePoseInput,
  targetRot: readonly [number, number, number],
  maxBounce: number,
  lift: number,
): DiceRollPose {
  const [rx, ry, rz] = input.restPos;
  const shadow = computeShadowFromLift(lift, maxBounce);
  return {
    position: [rx, ry + lift, rz],
    rotation: [targetRot[0], input.restYaw, targetRot[2]],
    shadowPos: [rx, input.surfaceY + 0.004, rz],
    shadowScale: shadow.scale,
    shadowOpacity: shadow.opacity,
  };
}

function computeRollingPose(
  input: DicePoseInput,
  targetRot: readonly [number, number, number],
  maxBounce: number,
  t: number,
): DiceRollPose {
  const [rx, ry, rz] = input.restPos;
  const remaining = 1 - t;
  const smoothRem = remaining * remaining;
  const bounceY = computeBounceArc(t, maxBounce);
  const amp = input.swayAmplitude ?? 0.32;
  const swayX = (input.swayOffsetX ?? (input.index % 2 === 0 ? -amp : amp)) * Math.sin(t * Math.PI);
  const slideZ = (input.rollSlideZ ?? -0.95) * smoothRem;
  const spin = input.spinTurns ?? DEFAULT_SPIN;
  const [wobX, wobZ] = computeSettleWobble(t, input.seed ?? input.index);

  const px = rx + swayX;
  const pz = rz + slideZ;
  const shadow = computeShadowFromLift(bounceY, maxBounce);

  return {
    position: [px, ry + bounceY, pz],
    rotation: [
      targetRot[0] + smoothRem * Math.PI * spin[0] + wobX,
      input.restYaw + smoothRem * Math.PI * spin[1],
      targetRot[2] + smoothRem * Math.PI * spin[2] + wobZ,
    ],
    shadowPos: [px, input.surfaceY + 0.004, pz],
    shadowScale: shadow.scale,
    shadowOpacity: shadow.opacity,
  };
}

/** Computes a deterministic damped multi-bounce pose (`'YXZ'` Euler order) and contact shadow for a single 3D die. */
export function computeDiePose(input: DicePoseInput): DiceRollPose {
  const targetRot = DIE_FACE_ROTATIONS[input.faceValue] ?? DIE_FACE_ROTATIONS[1]!;
  const maxBounce = input.maxBounceHeight ?? DEFAULT_MAX_BOUNCE;
  const t = clamp(input.progress, 0, 1);

  if (!input.rolling || t >= 1) {
    return computeRestPose(input, targetRot, maxBounce, input.rolling ? 0 : (input.idleLiftY ?? 0));
  }
  return computeRollingPose(input, targetRot, maxBounce, t);
}

function repelPair(
  a: [number, number, number],
  b: [number, number, number],
  idxA: number,
  idxB: number,
  minDist: number,
): void {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return;

  const dist = Math.sqrt(distSq);
  const angle = (idxA * 2.1 + idxB * 1.3 + 0.4) % (Math.PI * 2);
  const nx = dist > 1e-5 ? dx / dist : Math.cos(angle);
  const nz = dist > 1e-5 ? dz / dist : Math.sin(angle);
  const push = (minDist - dist) * 0.5;

  a[0] -= nx * push;
  a[2] -= nz * push;
  b[0] += nx * push;
  b[2] += nz * push;
}

/** Deterministically separates overlapping dice positions on the XZ plane so cubes never clip. */
export function separateDicePositions(
  positions: readonly (readonly [number, number, number])[],
  minDist: number,
  iterations = 4,
): [number, number, number][] {
  const out = positions.map(([x, y, z]): [number, number, number] => [x, y, z]);
  if (out.length < 2 || minDist <= 0) return out;

  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        repelPair(out[i]!, out[j]!, i, j, minDist);
      }
    }
  }
  return out;
}
