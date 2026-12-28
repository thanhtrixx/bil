import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  acquireProceduralTextures,
  getContactShadowTexture,
  releaseProceduralTextures,
} from '../board/proceduralTextureFactory';
import { computeDiePose, type DiceRollPose, separateDicePositions } from './diceMotion';
import { createAtlasBeveledDieGeometry } from './diceTextures';

/** Motion snapshot read every frame by Dice3D without triggering React re-renders. */
export interface Dice3DMotionSnapshot {
  values: readonly number[];
  rolling: boolean;
  progress: number;
  seed?: number;
}

/** Props for the reusable N-dice 3D renderer with shared contact shadows and pairwise separation. */
export interface Dice3DProps {
  count: number;
  dieSize?: number;
  restPositions: readonly (readonly [number, number, number])[];
  restYaws: readonly number[];
  material: THREE.MeshStandardMaterial;
  geometry?: THREE.BufferGeometry;
  surfaceY: number;
  maxBounceHeight?: number;
  swayAmplitude?: number;
  rollSlideZ?: number;
  getMotion: () => Dice3DMotionSnapshot;
  getIdleLiftY?: (index: number, isHovered: boolean, reducedMotion: boolean) => number;
  canInteract?: boolean;
  onClickDie?: (index: number) => void;
  shadowEnabled?: boolean;
}

function applyDiceFrameTransforms(params: {
  count: number;
  poses: readonly DiceRollPose[];
  positions: readonly (readonly [number, number, number])[];
  meshRefs: (THREE.Mesh | null)[];
  shadows: THREE.InstancedMesh | null;
  shadowMat: THREE.MeshBasicMaterial;
  surfaceY: number;
  dummy: THREE.Object3D;
  shadowColor: THREE.Color;
}): void {
  const { count, poses, positions, meshRefs, shadows, shadowMat, surfaceY, dummy, shadowColor } =
    params;
  let avgOpacity = 0;

  for (let i = 0; i < count; i++) {
    const pose = poses[i]!;
    const pos = positions[i]!;
    const mesh = meshRefs[i];
    if (mesh) {
      mesh.position.set(pos[0], pos[1], pos[2]);
      // Apply 'YXZ' so restYaw rotates around world +Y last, keeping faces 2 & 5 dead-flat on +Y.
      mesh.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2], 'YXZ');
    }
    if (!shadows) continue;
    dummy.position.set(pos[0], surfaceY + 0.005, pos[2]);
    dummy.rotation.set(-Math.PI / 2, 0, pose.rotation[1]);
    dummy.scale.setScalar(pose.shadowScale);
    dummy.updateMatrix();
    shadows.setMatrixAt(i, dummy.matrix);
    const lum = Math.max(0.18, pose.shadowOpacity / 0.46);
    shadowColor.setRGB(lum, lum, lum);
    shadows.setColorAt(i, shadowColor);
    avgOpacity += pose.shadowOpacity;
  }

  if (!shadows) return;
  shadows.count = count;
  shadows.instanceMatrix.needsUpdate = true;
  if (shadows.instanceColor) shadows.instanceColor.needsUpdate = true;
  shadowMat.opacity = count > 0 ? avgOpacity / count : 0;
}

/** Renders 1..N beveled 3D dice driven by damped multi-bounce physics, pairwise separation, and a single instanced shadow pass. */
export function Dice3D({
  count,
  dieSize = 0.4,
  restPositions,
  restYaws,
  material,
  geometry,
  surfaceY,
  maxBounceHeight = 0.85,
  swayAmplitude,
  rollSlideZ = -0.95,
  getMotion,
  getIdleLiftY,
  canInteract = false,
  onClickDie,
  shadowEnabled = true,
}: Dice3DProps) {
  const { invalidate } = useThree();
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const shadowMeshRef = useRef<THREE.InstancedMesh>(null);
  const hoveredRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const shadowColor = useMemo(() => new THREE.Color(), []);

  const internalGeo = useMemo(
    () => (geometry ? null : createAtlasBeveledDieGeometry(dieSize, dieSize * 0.17, 4)),
    [geometry, dieSize],
  );
  const activeGeo = geometry ?? internalGeo!;

  const shadowGeo = useMemo(
    () => new THREE.PlaneGeometry(dieSize * 1.48, dieSize * 1.48),
    [dieSize],
  );
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    [shadowTex],
  );

  useEffect(() => {
    if (!canInteract && hoveredRef.current !== null) {
      hoveredRef.current = null;
      document.body.style.cursor = 'auto';
    }
  }, [canInteract]);

  useEffect(() => {
    acquireProceduralTextures();
    return () => {
      if (hoveredRef.current !== null) {
        hoveredRef.current = null;
        document.body.style.cursor = 'auto';
      }
      internalGeo?.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      releaseProceduralTextures();
    };
  }, [internalGeo, shadowGeo, shadowMat]);

  const dieIndices = useMemo(() => Array.from({ length: count }, (_, i) => i), [count]);

  useFrame(() => {
    const motion = getMotion();
    const isHovered = hoveredRef.current !== null;
    const poses = dieIndices.map((idx) =>
      computeDiePose({
        index: idx,
        faceValue: motion.values[idx] ?? 1,
        rolling: motion.rolling,
        progress: motion.progress,
        restPos: restPositions[idx] ?? ([0, surfaceY + dieSize / 2, 0] as const),
        restYaw: restYaws[idx] ?? 0,
        idleLiftY: getIdleLiftY ? getIdleLiftY(idx, isHovered, reducedMotionRef.current) : 0,
        surfaceY,
        maxBounceHeight,
        swayAmplitude,
        rollSlideZ,
        seed: (motion.seed ?? 0) + idx,
      }),
    );

    const positions = motion.rolling
      ? separateDicePositions(
          poses.map((p) => p.position),
          dieSize * 1.32,
        )
      : poses.map((p) => p.position);

    applyDiceFrameTransforms({
      count,
      poses,
      positions,
      meshRefs: meshRefs.current,
      shadows: shadowMeshRef.current,
      shadowMat,
      surfaceY,
      dummy,
      shadowColor,
    });
  });

  return (
    <group>
      {dieIndices.map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          geometry={activeGeo}
          material={material}
          castShadow={shadowEnabled}
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            if (canInteract && !getMotion().rolling) onClickDie?.(idx);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            if (!canInteract) return;
            hoveredRef.current = idx;
            document.body.style.cursor = 'pointer';
            invalidate();
          }}
          onPointerOut={() => {
            if (hoveredRef.current === idx) {
              hoveredRef.current = null;
              document.body.style.cursor = 'auto';
              invalidate();
            }
          }}
        />
      ))}

      <instancedMesh
        ref={shadowMeshRef}
        args={[shadowGeo, shadowMat, Math.max(1, count)]}
        frustumCulled={false}
      />
    </group>
  );
}
