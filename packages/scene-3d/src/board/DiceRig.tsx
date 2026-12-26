import { useFrame, useThree } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import { TILE_SURFACE_Y } from './boardLayout';
import { createBeveledBoxGeometry } from './geometryUtils';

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
    [0.27, 0.27],
    [0.73, 0.73],
  ],
  3: [
    [0.27, 0.27],
    [0.5, 0.5],
    [0.73, 0.73],
  ],
  4: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  5: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.5, 0.5],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  6: [
    [0.27, 0.23],
    [0.73, 0.23],
    [0.27, 0.5],
    [0.73, 0.5],
    [0.27, 0.77],
    [0.73, 0.77],
  ],
};

function drawRecessedPip(
  aCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  isCrimson: boolean,
): void {
  // Subtle warm ivory rim highlight on bottom-right edge of cavity
  aCtx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  aCtx.beginPath();
  aCtx.arc(cx + 2, cy + 2, radius + 2.5, 0, Math.PI * 2);
  aCtx.fill();

  // Soft recessed cavity shadow gradient
  const grad = aCtx.createRadialGradient(
    cx + radius * 0.25,
    cy + radius * 0.25,
    radius * 0.1,
    cx,
    cy,
    radius,
  );
  if (isCrimson) {
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.65, '#b91c1c');
    grad.addColorStop(1, '#7f1d1d');
  } else {
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.65, '#1e293b');
    grad.addColorStop(1, '#090d16');
  }
  aCtx.fillStyle = grad;
  aCtx.beginPath();
  aCtx.arc(cx, cy, radius, 0, Math.PI * 2);
  aCtx.fill();

  // Concave bump indentation for studio specular response
  const bGrad = bCtx.createRadialGradient(cx, cy, 1, cx, cy, radius + 3);
  bGrad.addColorStop(0, '#202020');
  bGrad.addColorStop(0.75, '#484848');
  bGrad.addColorStop(1, '#808080');
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
  bCtx.fill();
}

function createDiceAtlasMaterial(): {
  material: THREE.MeshStandardMaterial;
  textures: THREE.CanvasTexture[];
} {
  const cell = 256;
  const cols = 3;
  const rows = 2;
  const width = cell * cols;
  const height = cell * rows;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = width;
  aCanvas.height = height;
  const aCtx = aCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = width;
  bCanvas.height = height;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  // BoxGeometry material order: [+X: 3, -X: 4, +Y: 1, -Y: 6, +Z: 2, -Z: 5]
  const order = [3, 4, 1, 6, 2, 5];
  order.forEach((value, idx) => {
    const ox = (idx % cols) * cell;
    const oy = Math.floor(idx / cols) * cell;

    aCtx.save();
    aCtx.translate(ox, oy);
    const bg = aCtx.createRadialGradient(
      cell * 0.45,
      cell * 0.42,
      16,
      cell * 0.5,
      cell * 0.5,
      cell * 0.72,
    );
    bg.addColorStop(0, '#fffdf5');
    bg.addColorStop(0.75, '#f8f0dc');
    bg.addColorStop(1, '#e8dcc0');
    aCtx.fillStyle = bg;
    aCtx.fillRect(0, 0, cell, cell);
    aCtx.restore();

    bCtx.save();
    bCtx.translate(ox, oy);
    aCtx.save();
    aCtx.translate(ox, oy);
    const isCrimson = value === 1 || value === 4;
    const radius = value === 1 ? 30 : 21;
    for (const [nx, ny] of PIP_COORDS[value] ?? []) {
      drawRecessedPip(aCtx, bCtx, nx * cell, ny * cell, radius, isCrimson);
    }
    aCtx.restore();
    bCtx.restore();
  });

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.018,
    roughness: 0.24,
    metalness: 0.04,
  });

  return { material, textures: [map, bumpMap] };
}

function createAtlasBeveledDieGeometry(): THREE.BufferGeometry {
  const geo = createBeveledBoxGeometry(0.4, 0.4, 0.4, 0.068, 4);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const index = geo.getIndex();
  const cols = 3;
  const rows = 2;
  const pad = 0.008;

  for (const group of geo.groups) {
    const faceIdx = group.materialIndex ?? 0;
    const col = faceIdx % cols;
    const row = Math.floor(faceIdx / cols);
    const visited = new Set<number>();

    for (let i = group.start; i < group.start + group.count; i++) {
      const vIdx = index ? index.getX(i) : i;
      if (visited.has(vIdx)) continue;
      visited.add(vIdx);

      const u = uv.getX(vIdx);
      const v = uv.getY(vIdx);
      const atlasU = (col + pad + u * (1 - pad * 2)) / cols;
      const atlasV = (rows - 1 - row + pad + v * (1 - pad * 2)) / rows;
      uv.setXY(vIdx, atlasU, atlasV);
    }
  }

  uv.needsUpdate = true;
  geo.clearGroups();
  return geo;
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
  geometry,
  material,
  canRoll,
  hoveredDieRef,
  reducedMotionRef,
  onRollDice,
}: {
  index: 0 | 1;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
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
      geometry={geometry}
      material={material}
      castShadow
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
    />
  );
}

/** Interactive pair of beveled ivory 3D dice with recessed pips and roll animation. */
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
  const dieGeo = useMemo(() => createAtlasBeveledDieGeometry(), []);
  const { material, textures } = useMemo(() => createDiceAtlasMaterial(), []);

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
      dieGeo.dispose();
      material.dispose();
      for (const t of textures) {
        t.dispose();
      }
    };
  }, [dieGeo, material, textures]);

  return (
    <group>
      <DieMesh
        index={0}
        geometry={dieGeo}
        material={material}
        canRoll={canRoll}
        hoveredDieRef={hoveredDieRef}
        reducedMotionRef={reducedMotionRef}
        onRollDice={onRollDice}
      />
      <DieMesh
        index={1}
        geometry={dieGeo}
        material={material}
        canRoll={canRoll}
        hoveredDieRef={hoveredDieRef}
        reducedMotionRef={reducedMotionRef}
        onRollDice={onRollDice}
      />
    </group>
  );
}
