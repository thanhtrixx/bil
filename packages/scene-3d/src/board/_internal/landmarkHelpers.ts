import * as THREE from 'three';
import { getTileTransform, TILE_SURFACE_Y } from '../boardLayout';
import type { ColoredPart } from '../geometryUtils';

export const BRASS = '#d4af37';

export interface LandmarkBuckets {
  matte: ColoredPart[];
  accent: ColoredPart[];
  emissive: ColoredPart[];
}

export function addTileParts(
  tileIndex: number,
  ox: number,
  oy: number,
  oz: number,
  parts: ColoredPart[],
  out: ColoredPart[],
  localYaw = 0,
): void {
  const t = getTileTransform(tileIndex);
  const cos = Math.cos(t.rotationY);
  const sin = Math.sin(t.rotationY);

  const tileQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    t.rotationY + localYaw,
  );
  const partQuat = new THREE.Quaternion();
  const partEuler = new THREE.Euler();
  const offsetVec = new THREE.Vector3();

  for (const p of parts) {
    offsetVec.set(p.pos?.[0] ?? 0, p.pos?.[1] ?? 0, p.pos?.[2] ?? 0);
    offsetVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), localYaw);
    const lx = ox + offsetVec.x;
    const ly = oy + offsetVec.y;
    const lz = oz + offsetVec.z;

    const wx = t.position[0] + lx * cos + lz * sin;
    const wy = TILE_SURFACE_Y + ly;
    const wz = t.position[2] - lx * sin + lz * cos;

    partEuler.set(p.rot?.[0] ?? 0, p.rot?.[1] ?? 0, p.rot?.[2] ?? 0);
    partQuat.setFromEuler(partEuler).premultiply(tileQuat);
    partEuler.setFromQuaternion(partQuat);

    out.push({
      ...p,
      pos: [wx, wy, wz],
      rot: [partEuler.x, partEuler.y, partEuler.z],
    });
  }
}

export function addPlinth(tileIndex: number, b: LandmarkBuckets): void {
  addTileParts(
    tileIndex,
    0,
    -0.02,
    0.96,
    [
      { kind: 'box', args: [0.72, 0.032, 0.38], pos: [0, 0.016, 0], color: '#57534e' },
      { kind: 'box', args: [0.66, 0.028, 0.32], pos: [0, 0.044, 0], color: '#e5dfd1' },
    ],
    b.matte,
  );
  addTileParts(
    tileIndex,
    0,
    -0.02,
    0.96,
    [{ kind: 'box', args: [0.68, 0.008, 0.34], pos: [0, 0.032, 0], color: BRASS }],
    b.accent,
  );
}

export function addLandmark(
  tileIdx: number,
  matteParts: ColoredPart[],
  accentParts: ColoredPart[],
  b: LandmarkBuckets,
  emissiveParts: ColoredPart[] = [],
): void {
  addPlinth(tileIdx, b);
  if (matteParts.length > 0) addTileParts(tileIdx, 0, 0.038, 0.96, matteParts, b.matte);
  if (accentParts.length > 0) addTileParts(tileIdx, 0, 0.038, 0.96, accentParts, b.accent);
  if (emissiveParts.length > 0) addTileParts(tileIdx, 0, 0.038, 0.96, emissiveParts, b.emissive);
}

export function addTrainLandmark(tileIdx: number, bodyColor: string, b: LandmarkBuckets): void {
  addLandmark(
    tileIdx,
    [
      { kind: 'box', args: [0.56, 0.03, 0.2], pos: [0, 0.03, 0], color: '#334155' },
      { kind: 'box', args: [0.52, 0.13, 0.17], pos: [0, 0.12, 0], color: bodyColor },
      { kind: 'box', args: [0.18, 0.11, 0.16], pos: [0.15, 0.22, 0], color: bodyColor },
      { kind: 'cylinder', args: [0.032, 0.045, 0.13, 8], pos: [-0.15, 0.24, 0], color: '#1e293b' },
    ],
    [{ kind: 'box', args: [0.54, 0.026, 0.18], pos: [0, 0.13, 0], color: BRASS }],
    b,
    [{ kind: 'sphere', args: [0.032, 8, 6], pos: [-0.26, 0.14, 0], color: '#fef08a' }],
  );
}

export function addPortShipLandmark(tileIdx: number, hullColor: string, b: LandmarkBuckets): void {
  addLandmark(
    tileIdx,
    [
      { kind: 'box', args: [0.56, 0.11, 0.22], pos: [0, 0.08, 0], color: hullColor },
      { kind: 'box', args: [0.16, 0.12, 0.14], pos: [-0.16, 0.19, 0], color: '#dc2626' },
      { kind: 'box', args: [0.16, 0.12, 0.14], pos: [0.02, 0.19, 0], color: '#eab308' },
      { kind: 'box', args: [0.14, 0.22, 0.16], pos: [0.18, 0.24, 0], color: '#f8fafc' },
    ],
    [{ kind: 'box', args: [0.16, 0.03, 0.17], pos: [0.18, 0.34, 0], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.12, 0.028, 0.17], pos: [0.18, 0.29, 0], color: '#fef08a' }],
  );
}
