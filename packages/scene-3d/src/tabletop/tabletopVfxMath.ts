import { clamp } from '@bil/shared';

/** Canonical celebration confetti color palette shared by tabletop VFX layers. */
export const TABLETOP_CONFETTI_PALETTE = [
  '#facc15',
  '#ef4444',
  '#3b82f6',
  '#22c55e',
  '#ec4899',
] as const;

/** Computed transform and opacity for an expanding tabletop burst ring. */
export interface BurstRingTransform {
  yOffset: number;
  scale: number;
  opacity: number;
}

/** Computed transform for a single coin travelling along a staggered parabolic arc. */
export interface CoinArcInstancePose {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

/** Computed transform and color index for a single ballistic confetti piece. */
export interface ConfettiInstancePose {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  paletteIndex: number;
}

/** Computes expanding rise, scale, and fade opacity for a burst ring VFX at normalized progress `t` in [0, 1]. */
export function computeBurstRingTransform(age: number, duration: number): BurstRingTransform {
  const t = clamp(age / Math.max(0.001, duration), 0, 1);
  return {
    yOffset: 0.08 + t * 0.55,
    scale: 0.5 + t * 1.1,
    opacity: (1 - t) * 0.85,
  };
}

/** Computes parabolic position and spinning Euler rotation for coin `index` along an arc, or null if inactive. */
export function computeCoinArcInstance(params: {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  age: number;
  duration: number;
  index: number;
  elapsedTime: number;
  arcHeight?: number;
  staggerStep?: number;
}): CoinArcInstancePose | null {
  const baseT = clamp(params.age / Math.max(0.001, params.duration), 0, 1);
  const stagger = params.index * (params.staggerStep ?? 0.07);
  const denom = Math.max(0.05, 1 - stagger * 0.5);
  const localT = clamp((baseT - stagger) / denom, 0, 1);
  if (localT <= 0 || localT >= 1) return null;

  const arcHeight = params.arcHeight ?? 1.65;
  const x = params.from[0] + (params.to[0] - params.from[0]) * localT;
  const z = params.from[2] + (params.to[2] - params.from[2]) * localT;
  const y =
    params.from[1] +
    (params.to[1] - params.from[1]) * localT +
    Math.sin(localT * Math.PI) * arcHeight;

  return {
    position: [x, y, z],
    rotation: [Math.PI / 2, params.elapsedTime * 8 + params.index, localT * Math.PI * 2],
    scale: 1,
  };
}

/** Computes deterministic ballistic confetti position, tumble rotation, scale, and palette index. */
export function computeConfettiInstance(params: {
  origin: readonly [number, number, number];
  age: number;
  duration: number;
  index: number;
  seed: number;
  surfaceY: number;
  paletteSize: number;
  gravity?: number;
}): ConfettiInstancePose {
  const t = clamp(params.age / Math.max(0.001, params.duration), 0, 1);
  const i = params.index;
  const ang = ((params.seed + i * 137.5) % 360) * (Math.PI / 180);
  const speed = 0.8 + ((i * 19) % 10) * 0.12;
  const vx = Math.cos(ang) * speed;
  const vz = Math.sin(ang) * speed;
  const vy = 2.4 + ((i * 7) % 5) * 0.25;
  const gravity = params.gravity ?? 2.2;

  return {
    position: [
      params.origin[0] + vx * t,
      Math.max(params.surfaceY + 0.02, params.origin[1] + vy * t - gravity * t * t),
      params.origin[2] + vz * t,
    ],
    rotation: [t * 7 + i, t * 5 + i, t * 6],
    scale: 1 - t * 0.4,
    paletteIndex: i % Math.max(1, params.paletteSize),
  };
}
