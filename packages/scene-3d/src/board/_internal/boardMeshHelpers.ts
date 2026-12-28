import {
  COLOR_GROUPS,
  type GameState,
  getBoardConfig,
  getGroupTiles,
  getOwnership,
  groupHasAnyMortgaged,
  hasMonopoly,
} from '@bil/engine';
import * as THREE from 'three';
import { getTileTransform, TILE_SURFACE_Y, tileLocalToWorld } from '../boardLayout';
import { getTileAtlasUV } from '../tileTextureFactory';

/** Max instanced tile highlight overlays supported simultaneously. */
export const MAX_HIGHLIGHTED = 40;

/** Builds a single merged BufferGeometry for all 40 board tiles mapped to the tile atlas. */
export function createMergedTilesGeometry(): THREE.BufferGeometry {
  const tileCount = 40;
  const positions = new Float32Array(tileCount * 4 * 3);
  const normals = new Float32Array(tileCount * 4 * 3);
  const uvs = new Float32Array(tileCount * 4 * 2);
  const indices: number[] = [];

  for (let i = 0; i < tileCount; i++) {
    const t = getTileTransform(i);
    const { u0, v0, u1, v1 } = getTileAtlasUV(i);
    const hw = (t.width - 0.03) / 2;
    const hd = (t.depth - 0.03) / 2;

    const corners: [number, number, number, number][] = [
      [-hw, -hd, u0, v1],
      [hw, -hd, u1, v1],
      [-hw, hd, u0, v0],
      [hw, hd, u1, v0],
    ];

    const vBase = i * 4;
    for (let c = 0; c < 4; c++) {
      const [lx, lz, u, v] = corners[c]!;
      const [wx, wy, wz] = tileLocalToWorld(t, lx, lz, 0.005);

      const pIdx = (vBase + c) * 3;
      positions[pIdx] = wx;
      positions[pIdx + 1] = wy;
      positions[pIdx + 2] = wz;

      normals[pIdx] = 0;
      normals[pIdx + 1] = 1;
      normals[pIdx + 2] = 0;

      const uvIdx = (vBase + c) * 2;
      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
    }

    indices.push(vBase, vBase + 2, vBase + 1);
    indices.push(vBase + 1, vBase + 2, vBase + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/** Collects tile indices belonging to completed, unmortgaged monopolies. */
export function getCompletedMonopolyTileIndices(gameState: GameState): number[] {
  const board = getBoardConfig(gameState.mapId);
  const result: number[] = [];
  for (const group of COLOR_GROUPS) {
    const groupTiles = getGroupTiles(board, group);
    const firstTile = groupTiles[0];
    if (!firstTile) continue;
    const ownerId = getOwnership(gameState, firstTile.index)?.ownerId;
    if (!ownerId) continue;
    if (
      hasMonopoly(gameState, board, ownerId, group) &&
      !groupHasAnyMortgaged(gameState, board, group)
    ) {
      result.push(...groupTiles.map((t) => t.index));
    }
  }
  return result;
}

function setTileOverlayMatrix(
  mesh: THREE.InstancedMesh,
  slot: number,
  tileIndex: number,
  yOffset: number,
  dummy: THREE.Object3D,
): void {
  const t = getTileTransform(tileIndex);
  dummy.position.set(t.position[0], TILE_SURFACE_Y + yOffset, t.position[2]);
  dummy.rotation.set(-Math.PI / 2, 0, t.rotationY);
  dummy.scale.set(t.width - 0.04, t.depth - 0.04, 1);
  dummy.updateMatrix();
  mesh.setMatrixAt(slot, dummy.matrix);
}

/** Writes instance matrices for a list of tile overlay indices onto an InstancedMesh. */
export function writeOverlayMatrices(
  mesh: THREE.InstancedMesh | null,
  tileIndices: readonly number[],
  yOffset: number,
  maxCount: number,
): void {
  if (!mesh) return;
  if (tileIndices.length === 0) {
    mesh.count = 0;
    return;
  }
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let i = 0; i < tileIndices.length && count < maxCount; i++) {
    setTileOverlayMatrix(mesh, count, tileIndices[i]!, yOffset, dummy);
    count++;
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

/** Populates per-instance colored highlight overlays for opportunity, danger, and highlighted tiles. */
export function writeColoredHighlights(
  mesh: THREE.InstancedMesh | null,
  highlighted: readonly number[],
  danger: readonly number[],
  opportunity: readonly number[],
): void {
  if (!mesh) return;
  const colorByTile = new Map<number, string>();
  for (const idx of opportunity) colorByTile.set(idx, '#34d399');
  for (const idx of danger) colorByTile.set(idx, '#fb7185');
  for (const idx of highlighted) colorByTile.set(idx, '#38bdf8');

  if (colorByTile.size === 0) {
    mesh.count = 0;
    return;
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let count = 0;
  for (const [tileIdx, hex] of colorByTile.entries()) {
    if (count >= MAX_HIGHLIGHTED) break;
    setTileOverlayMatrix(mesh, count, tileIdx, 0.01, dummy);
    mesh.setColorAt(count, tmpColor.set(hex));
    count++;
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
