import type { GameState, PlayerState } from '@bil/engine';
import * as THREE from 'three';
import { getBuildingPositions, getOwnershipMarkerTransform } from '../boardLayout';

export const MAX_HOUSES = 32;
export const MAX_HOTELS = 12;
export const MAX_OWNERS = 28;

const POP_DURATION_MS = 450;

export interface BuildingMeshRefs {
  houseBody: THREE.InstancedMesh | null;
  houseRoof: THREE.InstancedMesh | null;
  houseWin: THREE.InstancedMesh | null;
  hotelBody: THREE.InstancedMesh | null;
  hotelRoof: THREE.InstancedMesh | null;
  hotelWin: THREE.InstancedMesh | null;
  ownerMarker: THREE.InstancedMesh | null;
}

interface PopScale {
  scaleXZ: number;
  scaleY: number;
  active: boolean;
}

interface BuildingCounters {
  houseIdx: number;
  hotelIdx: number;
  ownerIdx: number;
  anyPop: boolean;
}

function computePopScale(popStart: number | undefined, now: number): PopScale {
  if (!popStart) return { scaleXZ: 1, scaleY: 1, active: false };
  const age = now - popStart;
  if (age >= POP_DURATION_MS) return { scaleXZ: 1, scaleY: 1, active: false };

  const t = Math.max(0, age / POP_DURATION_MS);
  const bounce = Math.sin(t * Math.PI * 1.5) * (1 - t) * 0.3;
  const scaleY = Math.min(1.3, 0.25 + t * 0.75 + bounce);
  const scaleXZ = Math.max(0.5, 1 + (1 - scaleY) * 0.35);
  return { scaleXZ, scaleY, active: true };
}

function writeOwnerMarker(
  mesh: THREE.InstancedMesh | null,
  ownerIdx: number,
  tileIndex: number,
  owner: PlayerState | undefined,
  mortgaged: boolean,
  dummy: THREE.Object3D,
  color: THREE.Color,
): number {
  if (!owner || ownerIdx >= MAX_OWNERS) return ownerIdx;
  const m = getOwnershipMarkerTransform(tileIndex);
  dummy.position.set(m.position[0], m.position[1], m.position[2]);
  dummy.rotation.set(0, m.rotationY, 0);
  dummy.scale.setScalar(1);
  dummy.updateMatrix();
  mesh?.setMatrixAt(ownerIdx, dummy.matrix);
  color.set(mortgaged ? '#64748b' : owner.color);
  mesh?.setColorAt(ownerIdx, color);
  return ownerIdx + 1;
}

interface StructurePartWriteOptions {
  bodyMesh: THREE.InstancedMesh | null;
  winMesh: THREE.InstancedMesh | null;
  roofMesh: THREE.InstancedMesh | null;
  idx: number;
  pos: [number, number, number];
  rotationY: number;
  bodyOffsetY: number;
  roofOffsetY: number;
  pop: PopScale;
  dummy: THREE.Object3D;
}

function writeStructurePart(options: StructurePartWriteOptions): void {
  const { bodyMesh, winMesh, roofMesh, idx, pos, rotationY, bodyOffsetY, roofOffsetY, pop, dummy } =
    options;
  dummy.position.set(pos[0], pos[1] + bodyOffsetY * pop.scaleY, pos[2]);
  dummy.rotation.set(0, rotationY, 0);
  dummy.scale.set(pop.scaleXZ, pop.scaleY, pop.scaleXZ);
  dummy.updateMatrix();
  bodyMesh?.setMatrixAt(idx, dummy.matrix);
  winMesh?.setMatrixAt(idx, dummy.matrix);

  dummy.position.set(pos[0], pos[1] + roofOffsetY * pop.scaleY, pos[2]);
  dummy.rotation.set(0, rotationY + Math.PI / 4, 0);
  dummy.updateMatrix();
  roofMesh?.setMatrixAt(idx, dummy.matrix);
}

function writePropertyBuildings(
  refs: BuildingMeshRefs,
  tileIndex: number,
  houses: number,
  popTimes: Record<number, number>,
  now: number,
  counters: BuildingCounters,
  dummy: THREE.Object3D,
): void {
  if (houses <= 0) return;

  const b = getBuildingPositions(tileIndex, houses);
  const pop = computePopScale(popTimes[tileIndex], now);
  if (pop.active) counters.anyPop = true;

  if (b.isHotel) {
    if (counters.hotelIdx >= MAX_HOTELS || !b.positions[0]) return;
    writeStructurePart({
      bodyMesh: refs.hotelBody,
      winMesh: refs.hotelWin,
      roofMesh: refs.hotelRoof,
      idx: counters.hotelIdx,
      pos: b.positions[0],
      rotationY: b.rotationY,
      bodyOffsetY: 0.14,
      roofOffsetY: 0.34,
      pop,
      dummy,
    });
    counters.hotelIdx++;
    return;
  }

  for (const pos of b.positions) {
    if (counters.houseIdx >= MAX_HOUSES) break;
    writeStructurePart({
      bodyMesh: refs.houseBody,
      winMesh: refs.houseWin,
      roofMesh: refs.houseRoof,
      idx: counters.houseIdx,
      pos,
      rotationY: b.rotationY,
      bodyOffsetY: 0.07,
      roofOffsetY: 0.19,
      pop,
      dummy,
    });
    counters.houseIdx++;
  }
}

function commitInstancedMesh(
  mesh: THREE.InstancedMesh | null,
  count: number,
  updateColor = false,
): void {
  if (!mesh) return;
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (updateColor && mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
}

export function syncBuildingMatrices(
  refs: BuildingMeshRefs,
  gameState: GameState,
  popTimes: Record<number, number>,
): boolean {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const now = performance.now();
  const counters: BuildingCounters = { houseIdx: 0, hotelIdx: 0, ownerIdx: 0, anyPop: false };

  for (const [key, own] of Object.entries(gameState.properties)) {
    const tileIndex = Number(key);
    const owner = gameState.players.find((p) => p.id === own.ownerId);
    counters.ownerIdx = writeOwnerMarker(
      refs.ownerMarker,
      counters.ownerIdx,
      tileIndex,
      owner,
      own.mortgaged,
      dummy,
      color,
    );
    writePropertyBuildings(refs, tileIndex, own.houses, popTimes, now, counters, dummy);
  }

  commitInstancedMesh(refs.houseBody, counters.houseIdx);
  commitInstancedMesh(refs.houseRoof, counters.houseIdx);
  commitInstancedMesh(refs.houseWin, counters.houseIdx);
  commitInstancedMesh(refs.hotelBody, counters.hotelIdx);
  commitInstancedMesh(refs.hotelRoof, counters.hotelIdx);
  commitInstancedMesh(refs.hotelWin, counters.hotelIdx);
  commitInstancedMesh(refs.ownerMarker, counters.ownerIdx, true);

  return counters.anyPop;
}
