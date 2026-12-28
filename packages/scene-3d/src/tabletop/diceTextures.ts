import * as THREE from 'three';
import { createBeveledBoxGeometry } from '../board/geometryUtils';
import { makeCanvas } from '../board/proceduralTextureFactory';
import { DIE_ATLAS_FACE_ORDER } from './diceMotion';

/** Owned bundle containing a 3x2 dice atlas material, its backing textures, and explicit GPU disposer. */
export interface DiceMaterialBundle {
  material: THREE.MeshStandardMaterial;
  textures: THREE.CanvasTexture[];
  dispose: () => void;
}

/** Callback drawing one face cell (value 1..6) onto albedo and bump 2D canvas contexts. */
export type DiceFaceDrawer = (
  aCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  value: number,
  cellSize: number,
) => void;

const PIP_COORDS: Record<number, readonly [number, number][]> = {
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

function drawIvoryDieBackground(ctx: CanvasRenderingContext2D, cell: number): void {
  const bg = ctx.createRadialGradient(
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
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cell, cell);
}

function drawRecessedPip(
  aCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  isCrimson: boolean,
): void {
  aCtx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  aCtx.beginPath();
  aCtx.arc(cx + 2, cy + 2, radius + 2.5, 0, Math.PI * 2);
  aCtx.fill();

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

  const bGrad = bCtx.createRadialGradient(cx, cy, 1, cx, cy, radius + 3);
  bGrad.addColorStop(0, '#202020');
  bGrad.addColorStop(0.75, '#484848');
  bGrad.addColorStop(1, '#808080');
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
  bCtx.fill();
}

/** Creates a smoothly beveled cube geometry whose 6 face groups map cleanly onto a 3x2 UV atlas. */
export function createAtlasBeveledDieGeometry(
  size = 0.4,
  radius = 0.068,
  segments = 4,
): THREE.BufferGeometry {
  const geo = createBeveledBoxGeometry(size, size, size, radius, segments);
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

/** Builds a component-owned 3x2 dice atlas MeshStandardMaterial from a custom face drawer callback. */
export function createDiceAtlasMaterialFromDrawer(
  drawFace: DiceFaceDrawer,
  options?: {
    cellSize?: number;
    bumpScale?: number;
    roughness?: number;
    metalness?: number;
    anisotropy?: number;
  },
): DiceMaterialBundle {
  const cell = options?.cellSize ?? 256;
  const cols = 3;
  const rows = 2;
  const width = cell * cols;
  const height = cell * rows;

  const [aCanvas, aCtx] = makeCanvas(width, height);
  const [bCanvas, bCtx] = makeCanvas(width, height);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  DIE_ATLAS_FACE_ORDER.forEach((value, idx) => {
    const ox = (idx % cols) * cell;
    const oy = Math.floor(idx / cols) * cell;
    aCtx.save();
    bCtx.save();
    aCtx.translate(ox, oy);
    bCtx.translate(ox, oy);
    drawFace(aCtx, bCtx, value, cell);
    aCtx.restore();
    bCtx.restore();
  });

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = options?.anisotropy ?? 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: options?.bumpScale ?? 0.018,
    roughness: options?.roughness ?? 0.24,
    metalness: options?.metalness ?? 0.04,
  });

  const textures = [map, bumpMap];
  return {
    material,
    textures,
    dispose: () => {
      material.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}

/** Creates the classic ivory recessed-pip 3x2 dice atlas material (crimson 1 & 4, dark slate 2/3/5/6). */
export function createPipDiceAtlasMaterial(options?: {
  cellSize?: number;
  roughness?: number;
  metalness?: number;
}): DiceMaterialBundle {
  return createDiceAtlasMaterialFromDrawer((aCtx, bCtx, value, cell) => {
    drawIvoryDieBackground(aCtx, cell);
    const isCrimson = value === 1 || value === 4;
    const radius = (value === 1 ? 30 : 21) * (cell / 256);
    for (const [nx, ny] of PIP_COORDS[value] ?? []) {
      drawRecessedPip(aCtx, bCtx, nx * cell, ny * cell, radius, isCrimson);
    }
  }, options);
}
