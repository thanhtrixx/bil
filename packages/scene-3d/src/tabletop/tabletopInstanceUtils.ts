import type * as THREE from 'three';

/** Applies a position, Euler rotation, and uniform scale pose to an InstancedMesh slot. */
export function writePoseInstanceMatrix(
  mesh: THREE.InstancedMesh,
  slot: number,
  position: readonly [number, number, number],
  rotation: readonly [number, number, number],
  scale: number,
  dummy: THREE.Object3D,
): void {
  dummy.position.set(position[0], position[1], position[2]);
  dummy.rotation.set(rotation[0], rotation[1], rotation[2]);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();
  mesh.setMatrixAt(slot, dummy.matrix);
}

/** Advances timed animation entries in place, removing expired items, and returns true if any remain active. */
export function advanceTimedList<T extends { age: number; duration: number }>(
  list: T[],
  deltaSec: number,
): boolean {
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item) continue;
    item.age += deltaSec;
    if (item.age < item.duration) {
      list[write] = item;
      write++;
    }
  }
  list.length = write;
  return write > 0;
}
