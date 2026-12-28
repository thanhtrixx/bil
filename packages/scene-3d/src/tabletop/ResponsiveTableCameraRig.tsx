import { useFrame, useThree } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useRef } from 'react';
import type * as THREE from 'three';

/** Mutable decaying camera micro-shake state updated inside `useFrame` without React re-renders. */
export interface TableCameraShakeState {
  age: number;
  duration: number;
  intensity: number;
}

/** Computed camera position, look-at target, and maximum orbit distance for a viewport size. */
export interface ResponsiveTableFraming {
  pos: [number, number, number];
  target: [number, number, number];
  maxDistance: number;
}

/** Input camera geometry and viewport dimensions for `computeResponsiveTableFraming`. */
export interface ResponsiveTableFramingInput {
  width: number;
  height: number;
  basePosition: readonly [number, number, number];
  baseTarget: readonly [number, number, number];
  portraitTarget?: readonly [number, number, number];
  fov: number;
  fitHalfWidth: number;
  minMaxDistance?: number;
  maxDistanceMultiplier?: number;
}

/** Props for the responsive tabletop camera framing rig with optional decaying micro-shake. */
export interface ResponsiveTableCameraRigProps
  extends Omit<ResponsiveTableFramingInput, 'width' | 'height'> {
  shakeRef?: MutableRefObject<TableCameraShakeState>;
  onMaxDistanceChange?: (maxDist: number) => void;
}

interface OrbitControlsHandle {
  target: THREE.Vector3;
  update: () => void;
}

/** Computes responsive camera position, target, and max orbit distance for landscape vs portrait viewports. */
export function computeResponsiveTableFraming(
  input: ResponsiveTableFramingInput,
): ResponsiveTableFraming {
  const aspect = Math.max(0.35, input.width / Math.max(1, input.height));
  const baseTarget = input.baseTarget;
  const portraitTarget = input.portraitTarget ?? baseTarget;
  const target: [number, number, number] =
    aspect < 1
      ? [portraitTarget[0], portraitTarget[1], portraitTarget[2]]
      : [baseTarget[0], baseTarget[1], baseTarget[2]];
  const dirX = input.basePosition[0] - baseTarget[0];
  const dirY = input.basePosition[1] - baseTarget[1];
  const dirZ = input.basePosition[2] - baseTarget[2];
  const baseDist = Math.hypot(dirX, dirY, dirZ);
  const tanHalfV = Math.tan(((input.fov * Math.PI) / 180) * 0.5);
  const baseHalfW = baseDist * tanHalfV * aspect;
  // On portrait viewports, zoom out so the table width plus side margins fit horizontally.
  const scale = aspect < 1 ? Math.max(1, input.fitHalfWidth / baseHalfW) : 1;
  const minMaxDistance = input.minMaxDistance ?? 16;
  const multiplier = input.maxDistanceMultiplier ?? 1.35;
  return {
    pos: [target[0] + dirX * scale, target[1] + dirY * scale, target[2] + dirZ * scale],
    target,
    maxDistance: Math.max(minMaxDistance, baseDist * scale * multiplier),
  };
}

function restoreCameraPose(
  camera: THREE.Camera,
  orbit: OrbitControlsHandle | null,
  basePos: readonly [number, number, number],
  baseTarget: readonly [number, number, number],
): void {
  camera.position.set(basePos[0], basePos[1], basePos[2]);
  if (orbit?.target) {
    orbit.target.set(baseTarget[0], baseTarget[1], baseTarget[2]);
    orbit.update();
  } else {
    camera.lookAt(baseTarget[0], baseTarget[1], baseTarget[2]);
  }
}

function stepCameraShake(
  shake: TableCameraShakeState,
  delta: number,
  camera: THREE.Camera,
  orbit: OrbitControlsHandle | null,
  basePosRef: MutableRefObject<[number, number, number] | null>,
  baseTargetRef: MutableRefObject<[number, number, number] | null>,
  shakingRef: MutableRefObject<boolean>,
  invalidate: () => void,
): void {
  const isActive = shake.duration > 0 && shake.intensity > 0 && shake.age < shake.duration;
  if (!isActive) {
    if (shakingRef.current && basePosRef.current && baseTargetRef.current) {
      restoreCameraPose(camera, orbit, basePosRef.current, baseTargetRef.current);
      shakingRef.current = false;
      invalidate();
    }
    return;
  }

  if (!shakingRef.current || !basePosRef.current || !baseTargetRef.current) {
    basePosRef.current = [camera.position.x, camera.position.y, camera.position.z];
    baseTargetRef.current = orbit?.target
      ? [orbit.target.x, orbit.target.y, orbit.target.z]
      : [0, 0, 0];
    shakingRef.current = true;
  }

  const basePos = basePosRef.current;
  const baseTarget = baseTargetRef.current;
  const t = shake.age / shake.duration;
  const decay = (1 - t) * (1 - t);
  const ox = Math.sin(t * 47.0) * shake.intensity * decay;
  const oy = Math.sin(t * 63.0 + 1.1) * shake.intensity * 0.65 * decay;
  const oz = Math.cos(t * 53.0 + 0.5) * shake.intensity * 0.5 * decay;

  const tx = baseTarget[0] + ox * 0.45;
  const ty = baseTarget[1] + oy * 0.35;
  const tz = baseTarget[2] + oz * 0.45;
  restoreCameraPose(
    camera,
    orbit,
    [basePos[0] + ox, basePos[1] + oy, basePos[2] + oz],
    [tx, ty, tz],
  );

  shake.age = Math.min(shake.duration, shake.age + Math.min(delta, 0.08));
  invalidate();
}

/** Adapts tabletop camera framing to viewport size and optionally applies decaying micro-shake in `useFrame`. */
export function ResponsiveTableCameraRig({
  basePosition,
  baseTarget,
  portraitTarget,
  fov,
  fitHalfWidth,
  minMaxDistance,
  maxDistanceMultiplier,
  shakeRef,
  onMaxDistanceChange,
}: ResponsiveTableCameraRigProps) {
  const { camera, size, controls, invalidate } = useThree();
  const lastKeyRef = useRef('');
  const shakingRef = useRef(false);
  const basePosRef = useRef<[number, number, number] | null>(null);
  const baseTargetRef = useRef<[number, number, number] | null>(null);

  const bx = basePosition[0];
  const by = basePosition[1];
  const bz = basePosition[2];
  const tx = baseTarget[0];
  const ty = baseTarget[1];
  const tz = baseTarget[2];
  const px = portraitTarget ? portraitTarget[0] : tx;
  const py = portraitTarget ? portraitTarget[1] : ty;
  const pz = portraitTarget ? portraitTarget[2] : tz;

  useEffect(() => {
    const key = [
      Math.round(size.width),
      Math.round(size.height),
      bx,
      by,
      bz,
      tx,
      ty,
      tz,
      px,
      py,
      pz,
      fov,
      fitHalfWidth,
      minMaxDistance ?? '',
      maxDistanceMultiplier ?? '',
    ].join('|');
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;
    const framing = computeResponsiveTableFraming({
      width: size.width,
      height: size.height,
      basePosition: [bx, by, bz],
      baseTarget: [tx, ty, tz],
      portraitTarget: [px, py, pz],
      fov,
      fitHalfWidth,
      minMaxDistance,
      maxDistanceMultiplier,
    });
    const orbit = controls as unknown as OrbitControlsHandle | null;
    restoreCameraPose(camera, orbit, framing.pos, framing.target);
    basePosRef.current = [...framing.pos];
    baseTargetRef.current = [...framing.target];
    shakingRef.current = false;
    onMaxDistanceChange?.(framing.maxDistance);
    invalidate();
  }, [
    bx,
    by,
    bz,
    camera,
    controls,
    fitHalfWidth,
    fov,
    invalidate,
    maxDistanceMultiplier,
    minMaxDistance,
    onMaxDistanceChange,
    px,
    py,
    pz,
    size.height,
    size.width,
    tx,
    ty,
    tz,
  ]);

  useFrame((_, delta) => {
    if (!shakeRef) return;
    const orbit = controls as unknown as OrbitControlsHandle | null;
    stepCameraShake(
      shakeRef.current,
      delta,
      camera,
      orbit,
      basePosRef,
      baseTargetRef,
      shakingRef,
      invalidate,
    );
  });

  return null;
}
