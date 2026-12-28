import { clamp } from '@bil/shared';

/** Canonical display order of the six Bầu Cua Tôm Cá mascots on dice and betting mat. */
export const BAU_CUA_MASCOT_ORDER = ['bau', 'cua', 'tom', 'ca', 'ga', 'nai'] as const;

/** Mascot union key for the Bầu Cua 3D parlor stage. */
export type BauCuaMascotKey = (typeof BAU_CUA_MASCOT_ORDER)[number];

/** High-level round phase controlling the Bầu Cua bowl animation. */
export type BauCuaBowlPhase = 'closed' | 'shaking' | 'revealed';

/** Layout coordinates for the ceramic plate, dice, and 3x2 betting mat zones on the felt surface. */
export const BAU_CUA_SURFACE_Y = 0;
export const BAU_CUA_PLATE_POS: readonly [number, number, number] = [0, BAU_CUA_SURFACE_Y, -1.55];
export const BAU_CUA_PLATE_RADIUS = 1.72;
export const BAU_CUA_BOWL_RADIUS = 1.34;
export const BAU_CUA_BOWL_HEIGHT = 1.08;
export const BAU_CUA_DIE_SIZE = 0.44;

/** Resting positions of the three mascot dice clustered cleanly inside the ceramic plate and bowl dome. */
export const BAU_CUA_DICE_REST_POSITIONS: readonly (readonly [number, number, number])[] = [
  [-0.38, BAU_CUA_SURFACE_Y + 0.08 + BAU_CUA_DIE_SIZE / 2, -1.78],
  [0.38, BAU_CUA_SURFACE_Y + 0.08 + BAU_CUA_DIE_SIZE / 2, -1.76],
  [0.0, BAU_CUA_SURFACE_Y + 0.08 + BAU_CUA_DIE_SIZE / 2, -1.11],
];

/** Default resting Y-yaw angles for the three mascot dice inside the plate. */
export const BAU_CUA_DICE_REST_YAWS: readonly number[] = [0.28, -0.34, 0.14];

/** 3x2 betting mat zone dimensions and center positions facing the player. */
export const BAU_CUA_ZONE_WIDTH = 1.9;
export const BAU_CUA_ZONE_DEPTH = 1.5;

const ZONE_COLS = [-2.12, 0, 2.12] as const;
const ZONE_ROWS = [1.05, 2.75] as const;

/** World-space center position for each of the 6 betting mat mascot zones. */
export const BAU_CUA_ZONE_POSITIONS: Record<BauCuaMascotKey, readonly [number, number, number]> = {
  bau: [ZONE_COLS[0], BAU_CUA_SURFACE_Y + 0.02, ZONE_ROWS[0]],
  cua: [ZONE_COLS[1], BAU_CUA_SURFACE_Y + 0.02, ZONE_ROWS[0]],
  tom: [ZONE_COLS[2], BAU_CUA_SURFACE_Y + 0.02, ZONE_ROWS[0]],
  ca: [ZONE_COLS[0], BAU_CUA_SURFACE_Y + 0.02, ZONE_ROWS[1]],
  ga: [ZONE_COLS[1], BAU_CUA_SURFACE_Y + 0.02, ZONE_ROWS[1]],
  nai: [ZONE_COLS[2], BAU_CUA_SURFACE_Y + 0.02, ZONE_ROWS[1]],
};

/** Input snapshot for computing the lacquered bowl's deterministic world transform. */
export interface BauCuaBowlPoseInput {
  phase: BauCuaBowlPhase;
  /** Progress in [0, 1] for the active shake burst. */
  shakeProgress: number;
  /** Smooth openness value in [0, 1] (0 = fully seated on plate, 1 = lifted off to side). */
  openProgress: number;
  /** Interactive drag-to-peek ratio in [0, 1]. */
  dragPeek: number;
}

/** Computed transform for the inverted lacquered Bầu Cua bowl. */
export interface BauCuaBowlPose {
  position: [number, number, number];
  rotation: [number, number, number];
}

/** Clamps interactive drag-to-peek offset smoothly into [0, 1]. */
export function clampBowlPeek(rawPeek: number): number {
  if (!Number.isFinite(rawPeek)) return 0;
  return clamp(rawPeek, 0, 1);
}

/** Smoothly advances the bowl openness factor toward the phase target (1 when revealed, 0 otherwise). */
export function stepBowlOpenProgress(
  current: number,
  phase: BauCuaBowlPhase,
  deltaSec: number,
): number {
  const target = phase === 'revealed' ? 1 : 0;
  const speed = phase === 'revealed' ? 3.2 : 4.6;
  const next = current + (target - current) * clamp(deltaSec * speed, 0, 1);
  return Math.abs(target - next) < 0.002 ? target : clamp(next, 0, 1);
}

/** Computes the damped shake offset and tilt impulse during a bowl rattle burst. */
export function computeBowlShakeOffset(shakeProgress: number): {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  tiltZ: number;
  tiltX: number;
} {
  const t = clamp(shakeProgress, 0, 1);
  if (t <= 0 || t >= 1) {
    return { offsetX: 0, offsetY: 0, offsetZ: 0, tiltZ: 0, tiltX: 0 };
  }
  const decay = (1 - t) * Math.sin(clamp(t * 6, 0, 1) * (Math.PI / 2));
  return {
    offsetX: Math.sin(t * Math.PI * 10) * 0.22 * decay,
    offsetY: Math.abs(Math.sin(t * Math.PI * 5)) * 0.16 * decay,
    offsetZ: Math.cos(t * Math.PI * 8) * 0.12 * decay,
    tiltZ: Math.sin(t * Math.PI * 10) * 0.18 * decay,
    tiltX: Math.cos(t * Math.PI * 7) * 0.1 * decay,
  };
}

/** Computes the inverted Bầu Cua bowl position and rotation combining shake, open lift, and drag-peek. */
export function computeBauCuaBowlPose(input: BauCuaBowlPoseInput): BauCuaBowlPose {
  const open = clamp(input.openProgress, 0, 1);
  const peek = clampBowlPeek(input.dragPeek);
  const effectiveOpen = Math.max(open, peek * 0.72);
  const eased = effectiveOpen * effectiveOpen * (3 - 2 * effectiveOpen);

  const shake =
    input.phase === 'shaking'
      ? computeBowlShakeOffset(input.shakeProgress)
      : { offsetX: 0, offsetY: 0, offsetZ: 0, tiltZ: 0, tiltX: 0 };

  const baseX = BAU_CUA_PLATE_POS[0];
  const baseY = BAU_CUA_SURFACE_Y + 0.08;
  const baseZ = BAU_CUA_PLATE_POS[2];

  // Open slides smoothly left and tilts toward the plate while clamping Y so the lowest rim stays >= 0.06 above the table.
  const openX = -2.25 * eased;
  const openZ = -0.25 * eased;
  const rotX = -0.06 * eased + shake.tiltX;
  const rotZ = 0.34 * eased + shake.tiltZ;
  const rimDrop = BAU_CUA_BOWL_RADIUS * Math.hypot(Math.sin(rotZ), Math.sin(rotX) * Math.cos(rotZ));
  const minCenterY = BAU_CUA_SURFACE_Y + 0.06 + rimDrop;
  const liftY = Math.sin(eased * Math.PI) * 1.1;
  const centerY = Math.max(baseY + liftY + shake.offsetY, minCenterY);

  return {
    position: [baseX + openX + shake.offsetX, centerY, baseZ + openZ + shake.offsetZ],
    rotation: [rotX, 0, rotZ],
  };
}
