import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type ComponentRef, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import { getTileTransform } from './boardLayout';

/** Named tabletop camera angle preset identifier. */
export type CameraPreset = 'overview' | 'isometric' | 'topDown';

/** Explicit 3D camera position and OrbitControls look-at target vector pair. */
export interface CameraTargetSpec {
  pos: [number, number, number];
  target: [number, number, number];
}

/** Canonical camera positions and targets for each CameraPreset. */
export const CAMERA_PRESETS: Record<CameraPreset, CameraTargetSpec> = {
  overview: { pos: [0, 12.5, 13.5], target: [0, 0, 0.3] },
  isometric: { pos: [11.5, 10.5, 11.5], target: [0, 0, 0] },
  topDown: { pos: [0, 16.5, 0.8], target: [0, 0, 0] },
};

/** Compute a crisp elevated CameraTargetSpec framing a specific board tile (0-39). */
export function getTileCameraTarget(tileIndex: number): CameraTargetSpec {
  const t = getTileTransform(tileIndex);
  const tx = t.position[0] * 0.72;
  const tz = t.position[2] * 0.72;
  const len = Math.hypot(t.position[0], t.position[2]) || 1;
  const nx = t.position[0] / len;
  const nz = t.position[2] / len;
  return {
    pos: [tx + nx * 6.2, 7.6, tz + nz * 6.2],
    target: [tx, 0.2, tz],
  };
}

const ATTRACT_START_ANGLE = 0.35;
const ATTRACT_ORBIT_RADIUS = 15.2;
const ATTRACT_ORBIT_HEIGHT = 11.2;
const ATTRACT_ORBIT_SPEED = 0.14;
const ATTRACT_TARGET: [number, number, number] = [0, -0.3, 0];

function applyCameraView(
  camera: THREE.Camera,
  controls: ComponentRef<typeof OrbitControls> | null,
  pos: [number, number, number],
  target: [number, number, number],
): void {
  camera.position.set(...pos);
  if (controls) {
    controls.target.set(...target);
    controls.update();
    return;
  }
  camera.lookAt(...target);
}

function applyAttractAngle(
  camera: THREE.Camera,
  controls: ComponentRef<typeof OrbitControls> | null,
  angle: number,
): void {
  applyCameraView(
    camera,
    controls,
    [
      Math.sin(angle) * ATTRACT_ORBIT_RADIUS,
      ATTRACT_ORBIT_HEIGHT,
      Math.cos(angle) * ATTRACT_ORBIT_RADIUS,
    ],
    ATTRACT_TARGET,
  );
}

function followActiveHop(
  controls: ComponentRef<typeof OrbitControls>,
  desiredTarget: THREE.Vector3,
  delta: number,
): void {
  const dir = useAnimationDirector.getState();
  const hop = dir.activeHop;
  if (!hop || dir.dice.rolling) return;

  const tileIdx = hop.path[hop.stepIndex] ?? dir.displayedPositions[hop.playerId] ?? 0;
  const t = getTileTransform(tileIdx);
  desiredTarget.set(t.position[0] * 0.25, 0, t.position[2] * 0.25);

  controls.target.lerp(desiredTarget, Math.min(1, delta * 3.5));
  controls.update();
}

/** OrbitControls camera controller supporting presets, active-hop auto-follow, and attract-mode orbit. */
export function CameraRig({
  cameraOverride,
  autoFollowCamera = true,
  attractMode = false,
}: {
  cameraOverride: CameraTargetSpec | null;
  autoFollowCamera?: boolean;
  attractMode?: boolean;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const userPausedUntilRef = useRef(0);
  const desiredTargetRef = useRef(new THREE.Vector3());
  const attractAngleRef = useRef(ATTRACT_START_ANGLE);
  const wasAttractModeRef = useRef(attractMode);
  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );
  const { camera, invalidate } = useThree();

  useEffect(() => {
    if (attractMode) {
      wasAttractModeRef.current = true;
      applyAttractAngle(camera, controlsRef.current, attractAngleRef.current);
      invalidate();
      return;
    }

    const leavingAttract = wasAttractModeRef.current;
    wasAttractModeRef.current = false;
    const spec = cameraOverride ?? (leavingAttract ? CAMERA_PRESETS.overview : null);
    if (!spec) return;
    userPausedUntilRef.current = 0;
    applyCameraView(camera, controlsRef.current, spec.pos, spec.target);
    invalidate();
  }, [attractMode, camera, cameraOverride, invalidate]);

  useFrame((_, delta) => {
    if (attractMode) {
      if (!reducedMotionRef.current) {
        attractAngleRef.current += Math.min(delta, 0.1) * ATTRACT_ORBIT_SPEED;
      }
      applyAttractAngle(camera, controlsRef.current, attractAngleRef.current);
      return;
    }

    if (!autoFollowCamera || !controlsRef.current) return;
    if (performance.now() < userPausedUntilRef.current) return;
    followActiveHop(controlsRef.current, desiredTargetRef.current, delta);
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!attractMode}
      enableDamping
      dampingFactor={0.08}
      minDistance={6.5}
      maxDistance={24}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.25}
      onChange={() => {
        if (!attractMode) invalidate();
      }}
      onStart={() => {
        userPausedUntilRef.current = performance.now() + 4000;
      }}
    />
  );
}
