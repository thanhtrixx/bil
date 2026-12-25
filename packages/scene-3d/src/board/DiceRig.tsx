import { useFrame, useThree } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import { TILE_SURFACE_Y } from './boardLayout';

const FACE_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0], // +Y
  2: [-Math.PI / 2, 0, 0], // +Z -> +Y
  3: [0, 0, Math.PI / 2], // +X -> +Y
  4: [0, 0, -Math.PI / 2], // -X -> +Y
  5: [Math.PI / 2, 0, 0], // -Z -> +Y
  6: [Math.PI, 0, 0], // -Y -> +Y
};

const PIP_COORDS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [
    [0.28, 0.28],
    [0.72, 0.72],
  ],
  3: [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
  4: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  5: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.5, 0.5],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  6: [
    [0.28, 0.24],
    [0.72, 0.24],
    [0.28, 0.5],
    [0.72, 0.5],
    [0.28, 0.76],
    [0.72, 0.76],
  ],
};

function createDieFaceMaterial(value: number): {
  material: THREE.MeshStandardMaterial;
  texture: THREE.CanvasTexture;
} {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#e2d9c0';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);

  ctx.fillStyle = value === 1 ? '#dc2626' : '#1e293b';
  const radius = value === 1 ? 14 : 11;
  for (const [nx, ny] of PIP_COORDS[value] ?? []) {
    ctx.beginPath();
    ctx.arc(nx * size, ny * size, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.35,
    metalness: 0.05,
  });

  return { material, texture };
}

const REST_YAW: readonly [number, number] = [0.25, -0.3];
const ROLL_X_SWAY: readonly [number, number] = [-0.35, 0.35];

function getIdleLiftY(
  index: 0 | 1,
  canRoll: boolean,
  isHovered: boolean,
  reducedMotion: boolean,
): number {
  if (!canRoll) return 0;
  const breath = reducedMotion
    ? 0.04
    : Math.sin(performance.now() * 0.004 + index * 0.8) * 0.045 + 0.055;
  return breath + (isHovered ? 0.08 : 0);
}

function applyDieTransform(
  mesh: THREE.Mesh,
  basePos: THREE.Vector3,
  index: 0 | 1,
  dice: ReturnType<typeof useAnimationDirector.getState>['dice'],
  idleLiftY: number,
): void {
  const targetRot = FACE_ROTATIONS[dice.values[index]] ?? [0, 0, 0];
  const restYaw = REST_YAW[index];

  if (!dice.rolling) {
    mesh.position.set(basePos.x, basePos.y + idleLiftY, basePos.z);
    mesh.rotation.set(targetRot[0], restYaw, targetRot[2]);
    return;
  }

  const t = dice.progress;
  const remaining = 1 - t;
  const bounce = Math.abs(Math.sin(t * Math.PI * 2.5)) * remaining * 0.85;
  mesh.position.set(
    basePos.x + Math.sin(t * Math.PI) * ROLL_X_SWAY[index],
    basePos.y + bounce,
    basePos.z - remaining * 1.1,
  );
  mesh.rotation.set(
    targetRot[0] + remaining * Math.PI * 4,
    restYaw + remaining * Math.PI * 3,
    targetRot[2] + remaining * Math.PI * 2,
  );
}

function DieMesh({
  index,
  materials,
  canRoll,
  hoveredDieRef,
  reducedMotionRef,
  onRollDice,
}: {
  index: 0 | 1;
  materials: THREE.MeshStandardMaterial[];
  canRoll: boolean;
  hoveredDieRef: MutableRefObject<0 | 1 | null>;
  reducedMotionRef: MutableRefObject<boolean>;
  onRollDice?: () => void;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const { invalidate } = useThree();
  const basePos = useMemo(
    () =>
      index === 0
        ? new THREE.Vector3(-0.55, TILE_SURFACE_Y + 0.2, 2.35)
        : new THREE.Vector3(0.2, TILE_SURFACE_Y + 0.2, 2.55),
    [index],
  );

  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const idleLiftY = getIdleLiftY(
      index,
      canRoll,
      hoveredDieRef.current !== null,
      reducedMotionRef.current,
    );
    applyDieTransform(m, basePos, index, useAnimationDirector.getState().dice, idleLiftY);
  });

  return (
    <mesh
      ref={ref}
      material={materials}
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        if (canRoll && !useAnimationDirector.getState().dice.rolling) {
          onRollDice?.();
        }
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!canRoll) return;
        hoveredDieRef.current = index;
        document.body.style.cursor = 'pointer';
        invalidate();
      }}
      onPointerOut={() => {
        if (hoveredDieRef.current === index) {
          hoveredDieRef.current = null;
          document.body.style.cursor = 'auto';
          invalidate();
        }
      }}
    >
      <boxGeometry args={[0.4, 0.4, 0.4]} />
    </mesh>
  );
}

/** Interactive pair of 3D dice that animate rolls and invite click-to-roll when active. */
export function DiceRig({
  canRoll = false,
  onRollDice,
}: {
  canRoll?: boolean;
  onRollDice?: () => void;
}) {
  const hoveredDieRef = useRef<0 | 1 | null>(null);
  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );
  const { materials, textures } = useMemo(() => {
    // BoxGeometry material order: [+X: 3, -X: 4, +Y: 1, -Y: 6, +Z: 2, -Z: 5]
    const order = [3, 4, 1, 6, 2, 5];
    const created = order.map((v) => createDieFaceMaterial(v));
    return {
      materials: created.map((c) => c.material),
      textures: created.map((c) => c.texture),
    };
  }, []);

  useEffect(() => {
    if (!canRoll && hoveredDieRef.current !== null) {
      hoveredDieRef.current = null;
      document.body.style.cursor = 'auto';
    }
  }, [canRoll]);

  useEffect(() => {
    return () => {
      if (hoveredDieRef.current !== null) {
        hoveredDieRef.current = null;
        document.body.style.cursor = 'auto';
      }
      for (const m of materials) {
        m.dispose();
      }
      for (const t of textures) {
        t.dispose();
      }
    };
  }, [materials, textures]);

  return (
    <group>
      <DieMesh
        index={0}
        materials={materials}
        canRoll={canRoll}
        hoveredDieRef={hoveredDieRef}
        reducedMotionRef={reducedMotionRef}
        onRollDice={onRollDice}
      />
      <DieMesh
        index={1}
        materials={materials}
        canRoll={canRoll}
        hoveredDieRef={hoveredDieRef}
        reducedMotionRef={reducedMotionRef}
        onRollDice={onRollDice}
      />
    </group>
  );
}
