import * as THREE from 'three';

/** Supported primitive shapes for procedural multi-part geometry assembly. */
export type PrimitiveKind = 'box' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'octahedron';

/** Single transformed and colored primitive part for merging into one draw call. */
export interface ColoredPart {
  kind: PrimitiveKind;
  args?: number[];
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  color: string;
}

const ZERO_TRIPLE: readonly [number, number, number] = [0, 0, 0];
const ONE_TRIPLE: readonly [number, number, number] = [1, 1, 1];

const PRIMITIVE_FACTORIES: Record<PrimitiveKind, (args: number[]) => THREE.BufferGeometry> = {
  box: ([w = 1, h = 1, d = 1]) => new THREE.BoxGeometry(w, h, d),
  cylinder: ([rt = 0.5, rb = 0.5, h = 1, seg = 12]) => new THREE.CylinderGeometry(rt, rb, h, seg),
  cone: ([r = 0.5, h = 1, seg = 10]) => new THREE.ConeGeometry(r, h, seg),
  sphere: ([r = 0.5, wSeg = 10, hSeg = 8]) => new THREE.SphereGeometry(r, wSeg, hSeg),
  torus: ([r = 0.5, tube = 0.12, rSeg = 8, tSeg = 18]) =>
    new THREE.TorusGeometry(r, tube, rSeg, tSeg),
  octahedron: ([r = 0.5, detail = 0]) => new THREE.OctahedronGeometry(r, detail),
};

interface PreparedPart {
  pos: Float32Array;
  norm: Float32Array;
  color: THREE.Color;
  vertCount: number;
}

interface MergeScratch {
  mat: THREE.Matrix4;
  quat: THREE.Quaternion;
  euler: THREE.Euler;
  posVec: THREE.Vector3;
  scaleVec: THREE.Vector3;
  normMat: THREE.Matrix3;
  v: THREE.Vector3;
  n: THREE.Vector3;
}

function createMergeScratch(): MergeScratch {
  return {
    mat: new THREE.Matrix4(),
    quat: new THREE.Quaternion(),
    euler: new THREE.Euler(),
    posVec: new THREE.Vector3(),
    scaleVec: new THREE.Vector3(),
    normMat: new THREE.Matrix3(),
    v: new THREE.Vector3(),
    n: new THREE.Vector3(),
  };
}

function createEmptyColoredGeometry(): THREE.BufferGeometry {
  const empty = new THREE.BufferGeometry();
  empty.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  empty.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(0), 3));
  empty.setAttribute('color', new THREE.BufferAttribute(new Float32Array(0), 3));
  return empty;
}

function toNonIndexedWithNormals(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = raw.index ? raw.toNonIndexed() : raw;
  if (raw.index) raw.dispose();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  return nonIndexed;
}

function preparePartGeometry(part: ColoredPart, scratch: MergeScratch): PreparedPart {
  const raw = PRIMITIVE_FACTORIES[part.kind](part.args ?? []);
  const nonIndexed = toNonIndexedWithNormals(raw);
  const posAttr = nonIndexed.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = nonIndexed.getAttribute('normal') as THREE.BufferAttribute;
  const vertCount = posAttr.count;
  const posArr = new Float32Array(vertCount * 3);
  const normArr = new Float32Array(vertCount * 3);

  const pos = part.pos ?? ZERO_TRIPLE;
  const rot = part.rot ?? ZERO_TRIPLE;
  const scale = part.scale ?? ONE_TRIPLE;
  scratch.posVec.set(pos[0], pos[1], pos[2]);
  scratch.euler.set(rot[0], rot[1], rot[2]);
  scratch.quat.setFromEuler(scratch.euler);
  scratch.scaleVec.set(scale[0], scale[1], scale[2]);
  scratch.mat.compose(scratch.posVec, scratch.quat, scratch.scaleVec);
  scratch.normMat.getNormalMatrix(scratch.mat);

  for (let i = 0; i < vertCount; i++) {
    scratch.v.fromBufferAttribute(posAttr, i).applyMatrix4(scratch.mat);
    scratch.n.fromBufferAttribute(normAttr, i).applyMatrix3(scratch.normMat).normalize();
    const idx = i * 3;
    posArr[idx] = scratch.v.x;
    posArr[idx + 1] = scratch.v.y;
    posArr[idx + 2] = scratch.v.z;
    normArr[idx] = scratch.n.x;
    normArr[idx + 1] = scratch.n.y;
    normArr[idx + 2] = scratch.n.z;
  }

  nonIndexed.dispose();
  return { pos: posArr, norm: normArr, color: new THREE.Color(part.color), vertCount };
}

function fillVertexColors(
  outCol: Float32Array,
  offset: number,
  color: THREE.Color,
  vertCount: number,
): void {
  for (let i = 0; i < vertCount; i++) {
    const idx = offset + i * 3;
    outCol[idx] = color.r;
    outCol[idx + 1] = color.g;
    outCol[idx + 2] = color.b;
  }
}

/** Merges multiple colored procedural primitives into a single vertex-colored BufferGeometry. */
export function mergeColoredParts(parts: ColoredPart[]): THREE.BufferGeometry {
  if (parts.length === 0) return createEmptyColoredGeometry();

  const scratch = createMergeScratch();
  const prepared: PreparedPart[] = [];
  let totalVerts = 0;

  for (const part of parts) {
    const item = preparePartGeometry(part, scratch);
    prepared.push(item);
    totalVerts += item.vertCount;
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  const outCol = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const item of prepared) {
    outPos.set(item.pos, offset);
    outNorm.set(item.norm, offset);
    fillVertexColors(outCol, offset, item.color, item.vertCount);
    offset += item.vertCount * 3;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  merged.computeBoundingSphere();
  return merged;
}

/** Creates a smoothly beveled box preserving the 6 BoxGeometry face material groups and UVs. */
export function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segments = 4,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, segments, segments, segments);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const hw = width / 2 - radius;
  const hh = height / 2 - radius;
  const hd = depth / 2 - radius;
  const v = new THREE.Vector3();
  const clamped = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    clamped.set(
      THREE.MathUtils.clamp(v.x, -hw, hw),
      THREE.MathUtils.clamp(v.y, -hh, hh),
      THREE.MathUtils.clamp(v.z, -hd, hd),
    );
    dir.subVectors(v, clamped);
    if (dir.lengthSq() > 1e-8) {
      dir.normalize().multiplyScalar(radius);
      v.copy(clamped).add(dir);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
