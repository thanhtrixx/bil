import { clamp, nextMulberry32 } from '@bil/shared';

/** Base sphere radius for balls tumbling inside the Lô Tô rotary drum. */
export const LO_TO_INNER_BALL_RADIUS = 0.145;

/** Radius of the rotating cylindrical Lô Tô brass wire drum cage. */
export const LO_TO_DRUM_RADIUS = 1.05;

/** Width of the rotating cylindrical Lô Tô brass wire drum cage. */
export const LO_TO_DRUM_LENGTH = 1.38;

/** Color band definition matching HUD ball styles for numbers 1..90. */
export interface LoToBallBandPalette {
  readonly baseHex: string;
  readonly darkHex: string;
  readonly textHex: string;
}

/** Six festive spring color bands used across Lô Tô 3D balls (15 numbers per band). */
export const LO_TO_BALL_BAND_PALETTES: readonly LoToBallBandPalette[] = [
  { baseHex: '#ef4444', darkHex: '#be123c', textHex: '#7f1d1d' },
  { baseHex: '#f59e0b', darkHex: '#ea580c', textHex: '#7c2d12' },
  { baseHex: '#10b981', darkHex: '#0f766e', textHex: '#064e3b' },
  { baseHex: '#f43f5e', darkHex: '#b91c1c', textHex: '#881337' },
  { baseHex: '#facc15', darkHex: '#d97706', textHex: '#78350f' },
  { baseHex: '#14b8a6', darkHex: '#047857', textHex: '#134e4a' },
] as const;

/** Spatial pose returned for an animated 3D Lô Tô ball. */
export interface LoToBallPose {
  readonly position: [number, number, number];
  readonly rotation: [number, number, number];
  readonly scale: number;
}

/** Resolve the 0..5 festive color band index for a Lô Tô ball number (1..90). */
export function getLoToBallBandIndex(ballNumber: number): number {
  const safe = Math.max(1, Math.floor(ballNumber));
  return Math.floor((safe - 1) / 15) % LO_TO_BALL_BAND_PALETTES.length;
}

/** Resolve the primary hex palette for a Lô Tô ball number (1..90). */
export function getLoToBallPalette(ballNumber: number): LoToBallBandPalette {
  const idx = getLoToBallBandIndex(ballNumber);
  return LO_TO_BALL_BAND_PALETTES[idx] ?? LO_TO_BALL_BAND_PALETTES[0]!;
}

/** Compute the drum cage rotation angle (radians) for an active spin impulse. */
export function computeLoToDrumSpinAngle(
  ageSec: number,
  durationSec: number,
  baseAngle: number,
  revolutions = 2.6,
): number {
  const dur = Math.max(0.05, durationSec);
  const t = clamp(ageSec / dur, 0, 1);
  // Smooth ease-out cubic spin burst settling crisply.
  const eased = 1 - (1 - t) ** 3;
  return baseAngle + eased * Math.PI * 2 * revolutions;
}

/** Compute deterministic tumbling position for a ball inside the cylindrical drum cage. */
export function computeLoToInnerBallPose(
  index: number,
  totalVisible: number,
  drumAngle: number,
  seed = 777,
): LoToBallPose {
  let state = (seed + index * 2654435761) >>> 0;
  const r1 = nextMulberry32(state);
  state = r1.nextState;
  const r2 = nextMulberry32(state);
  state = r2.nextState;
  const r3 = nextMulberry32(state);

  const safeTotal = Math.max(1, totalVisible);
  const fillRatio = clamp(safeTotal / 36, 0.25, 1);
  const maxR = (LO_TO_DRUM_RADIUS - LO_TO_INNER_BALL_RADIUS - 0.12) * Math.sqrt(fillRatio);
  const phase = r1.value * Math.PI * 2 + drumAngle * (0.65 + (index % 3) * 0.22);
  const lift = Math.abs(Math.sin(phase * 0.5 + index)) * maxR * 0.85;
  const xHalf = LO_TO_DRUM_LENGTH * 0.5 - LO_TO_INNER_BALL_RADIUS - 0.1;
  const x = (r2.value * 2 - 1) * xHalf;
  const y = -maxR * 0.72 + lift * 0.92;
  const z = Math.cos(phase + r3.value * 1.4) * maxR * 0.74;

  return {
    position: [x, y, z],
    rotation: [phase, drumAngle + r2.value * 3, phase * 0.5],
    scale: 1,
  };
}

/** Compute the 3-stage chute drop, hero pop, and idle hover pose for the announced ball. */
export function computeLoToHeroBallPose(
  ageSec: number,
  durationSec: number,
  chuteOrigin: readonly [number, number, number],
  restPos: readonly [number, number, number],
  idleTimeSec = 0,
): LoToBallPose {
  const dur = Math.max(0.05, durationSec);
  const rawT = clamp(ageSec / dur, 0, 1);

  if (rawT >= 1) {
    const hover = Math.sin(idleTimeSec * 2.1) * 0.04;
    const yaw = Math.sin(idleTimeSec * 0.9) * 0.1;
    // Pitch upward so the equator medallion faces the elevated tabletop camera directly.
    return {
      position: [restPos[0], restPos[1] + hover, restPos[2]],
      rotation: [-0.54, yaw, 0],
      scale: 1,
    };
  }

  if (rawT < 0.36) {
    const u = rawT / 0.36;
    const ease = u * u;
    const x = chuteOrigin[0] + (restPos[0] - chuteOrigin[0]) * ease * 0.65;
    const y =
      chuteOrigin[1] + (restPos[1] - 0.25 - chuteOrigin[1]) * ease + Math.sin(u * Math.PI) * 0.2;
    const z = chuteOrigin[2] + (restPos[2] - chuteOrigin[2]) * ease * 0.65;
    return {
      position: [x, y, z],
      rotation: [u * Math.PI * 2.2, (1 - u) * -0.9, 0],
      scale: 0.52 + u * 0.34,
    };
  }

  const v = (rawT - 0.36) / 0.64;
  const spring = 1 + Math.sin(v * Math.PI) * 0.28 * (1 - v * 0.35);
  const ease = 1 - (1 - v) ** 3;
  const startX = chuteOrigin[0] + (restPos[0] - chuteOrigin[0]) * 0.65;
  const startZ = chuteOrigin[2] + (restPos[2] - chuteOrigin[2]) * 0.65;
  const y = restPos[1] - 0.25 + 0.25 * ease + Math.sin(v * Math.PI) * 0.48;
  return {
    position: [startX + (restPos[0] - startX) * ease, y, startZ + (restPos[2] - startZ) * ease],
    rotation: [-0.54 + (1 - ease) * Math.PI * 2, (1 - ease) * Math.PI * 1.1, 0],
    scale: 0.86 + 0.14 * spring,
  };
}

/** Compute horizontal rack coordinates for up to maxSlots recently drawn Lô Tô balls. */
export function computeLoToRailSlotPosition(
  index: number,
  count: number,
  spacing = 0.62,
  centerZ = 1.18,
  baseY = 0.24,
): [number, number, number] {
  const safeCount = Math.max(1, count);
  const x = (index - (safeCount - 1) / 2) * spacing;
  return [x, baseY, centerZ];
}
