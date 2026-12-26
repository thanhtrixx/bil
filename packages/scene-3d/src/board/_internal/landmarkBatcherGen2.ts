import * as THREE from 'three';
import type { HaloInstanceData, LandmarkAnimRig, LandmarkMaterials } from './landmarkMaterialsGen2';

interface ExtractedMesh {
  pos: Float32Array;
  norm: Float32Array;
  uv?: Float32Array;
  indices: number[];
  color?: THREE.Color;
  vertCount: number;
}

interface LegacyBucketGeos {
  matte: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
  emissive: THREE.BufferGeometry;
}

const HALO_COLORS = {
  gold: 0xffc346,
  red: 0xff5f37,
  cyan: 0x38bdf8,
} as const;

function getMeshColor(mat: THREE.Material): THREE.Color {
  if ('color' in mat && mat.color instanceof THREE.Color) {
    return mat.color;
  }
  return new THREE.Color(0xffffff);
}

function copyUvs(src: THREE.BufferGeometry, vertCount: number): Float32Array {
  const uvArr = new Float32Array(vertCount * 2);
  const uvAttr = src.getAttribute('uv');
  if (!uvAttr) return uvArr;
  for (let i = 0; i < vertCount; i++) {
    uvArr[i * 2] = uvAttr.getX(i);
    uvArr[i * 2 + 1] = uvAttr.getY(i);
  }
  return uvArr;
}

function readGeometryIndices(src: THREE.BufferGeometry, vertCount: number): number[] {
  const idx = src.getIndex();
  if (idx) {
    const arr = new Array<number>(idx.count);
    for (let i = 0; i < idx.count; i++) arr[i] = idx.getX(i);
    return arr;
  }
  const arr = new Array<number>(vertCount);
  for (let i = 0; i < vertCount; i++) arr[i] = i;
  return arr;
}

function doubleSidedGeometry(
  pos: Float32Array,
  norm: Float32Array,
  indices: number[],
  vertCount: number,
): { pos: Float32Array; norm: Float32Array; indices: number[]; vertCount: number } {
  const outPos = new Float32Array(vertCount * 6);
  const outNorm = new Float32Array(vertCount * 6);
  outPos.set(pos, 0);
  outPos.set(pos, vertCount * 3);
  outNorm.set(norm, 0);
  for (let i = 0; i < vertCount * 3; i++) {
    outNorm[vertCount * 3 + i] = -norm[i]!;
  }
  const outIdx = indices.slice();
  for (let i = 0; i < indices.length; i += 3) {
    outIdx.push(indices[i]! + vertCount, indices[i + 2]! + vertCount, indices[i + 1]! + vertCount);
  }
  return { pos: outPos, norm: outNorm, indices: outIdx, vertCount: vertCount * 2 };
}

function extractMeshData(
  mesh: THREE.Mesh,
  needUv: boolean,
  needColor: boolean,
  matBuf: THREE.Matrix4,
  rawGeos: Set<THREE.BufferGeometry>,
  invParent?: THREE.Matrix4,
): ExtractedMesh {
  const raw = mesh.geometry;
  rawGeos.add(raw);
  const src = raw.clone();
  if (!src.getAttribute('normal')) src.computeVertexNormals();

  if (invParent) {
    matBuf.multiplyMatrices(invParent, mesh.matrixWorld);
  } else {
    matBuf.copy(mesh.matrixWorld);
  }
  src.applyMatrix4(matBuf);

  const posAttr = src.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = src.getAttribute('normal') as THREE.BufferAttribute;
  let vertCount = posAttr.count;
  let pos: Float32Array = new Float32Array(posAttr.array as Float32Array);
  let norm: Float32Array = new Float32Array(normAttr.array as Float32Array);
  let indices = readGeometryIndices(src, vertCount);

  const uv = needUv ? copyUvs(src, vertCount) : undefined;
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const color = needColor && mat ? getMeshColor(mat) : undefined;

  if (!needUv && mat && mat.side === THREE.DoubleSide) {
    const doubled = doubleSidedGeometry(pos, norm, indices, vertCount);
    pos = doubled.pos;
    norm = doubled.norm;
    indices = doubled.indices;
    vertCount = doubled.vertCount;
  }

  src.dispose();
  return { pos, norm, uv, indices, color, vertCount };
}

function fillColorRange(
  out: Float32Array,
  offset: number,
  color: THREE.Color,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const o = offset + i * 3;
    out[o] = color.r;
    out[o + 1] = color.g;
    out[o + 2] = color.b;
  }
}

function appendUvAttribute(
  geo: THREE.BufferGeometry,
  parts: ExtractedMesh[],
  totalVerts: number,
): void {
  const outUv = new Float32Array(totalVerts * 2);
  let offset = 0;
  for (const item of parts) {
    if (item.uv) outUv.set(item.uv, offset * 2);
    offset += item.vertCount;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
}

function appendColorAttribute(
  geo: THREE.BufferGeometry,
  parts: ExtractedMesh[],
  totalVerts: number,
  extraGeo?: THREE.BufferGeometry,
): void {
  const outCol = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const item of parts) {
    if (item.color) fillColorRange(outCol, offset * 3, item.color, item.vertCount);
    offset += item.vertCount;
  }
  if (extraGeo) {
    const extraCol = extraGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (extraCol) outCol.set(extraCol.array as Float32Array, offset * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
}

function buildIndexBuffer(
  parts: ExtractedMesh[],
  totalVerts: number,
  totalIndices: number,
  extraStartVert: number,
  extraCount: number,
): THREE.BufferAttribute {
  const idxArr = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
  let vOffset = 0;
  let iOffset = 0;
  for (const item of parts) {
    for (let k = 0; k < item.indices.length; k++) {
      idxArr[iOffset++] = item.indices[k]! + vOffset;
    }
    vOffset += item.vertCount;
  }
  for (let k = 0; k < extraCount; k++) {
    idxArr[iOffset++] = extraStartVert + k;
  }
  return new THREE.BufferAttribute(idxArr, 1);
}

function mergeMeshList(
  meshes: THREE.Mesh[],
  needUv: boolean,
  needColor: boolean,
  rawGeos: Set<THREE.BufferGeometry>,
  invParent?: THREE.Matrix4,
  extraGeo?: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const matBuf = new THREE.Matrix4();
  const parts: ExtractedMesh[] = [];
  let totalVerts = 0;
  let totalIndices = 0;

  for (const mesh of meshes) {
    const item = extractMeshData(mesh, needUv, needColor, matBuf, rawGeos, invParent);
    parts.push(item);
    totalVerts += item.vertCount;
    totalIndices += item.indices.length;
  }

  const extraPos = extraGeo?.getAttribute('position') as THREE.BufferAttribute | undefined;
  const extraNorm = extraGeo?.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const extraCount = extraPos ? extraPos.count : 0;
  const extraStartVert = totalVerts;
  totalVerts += extraCount;
  totalIndices += extraCount;

  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  let vOffset = 0;
  for (const item of parts) {
    outPos.set(item.pos, vOffset * 3);
    outNorm.set(item.norm, vOffset * 3);
    vOffset += item.vertCount;
  }
  if (extraPos && extraNorm && extraCount > 0) {
    outPos.set(extraPos.array as Float32Array, vOffset * 3);
    outNorm.set(extraNorm.array as Float32Array, vOffset * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  geo.setIndex(buildIndexBuffer(parts, totalVerts, totalIndices, extraStartVert, extraCount));
  if (needUv) appendUvAttribute(geo, parts, totalVerts);
  if (needColor) appendColorAttribute(geo, parts, totalVerts, extraGeo);
  geo.computeBoundingSphere();
  extraGeo?.dispose();
  return geo;
}

function buildInstancedHalos(
  root: THREE.Group,
  mats: LandmarkMaterials,
  anim: LandmarkAnimRig,
): void {
  const anchors = anim.halos;
  if (anchors.length === 0) return;

  const inst = new THREE.InstancedMesh(mats.haloGeo, mats.batchHalo, anchors.length);
  inst.frustumCulled = false;

  const items: HaloInstanceData[] = [];
  const wScale = new THREE.Vector3();
  const color = new THREE.Color();

  anchors.forEach((anchor, i) => {
    const pos = new THREE.Vector3();
    anchor.getWorldPosition(pos);
    anchor.getWorldScale(wScale);
    const kind = anchor.userData.haloKind as keyof typeof HALO_COLORS | undefined;
    color.setHex(kind ? (HALO_COLORS[kind] ?? HALO_COLORS.gold) : HALO_COLORS.gold);
    inst.setColorAt(i, color);
    items.push({ pos, baseScale: wScale.x, phase: i * 0.9 });
  });

  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  root.add(inst);
  anim.halos = [];
  anim.haloMesh = inst;
  anim.haloItems = items;
}

function attachDynamicWithPivot(target: THREE.Group, obj: THREE.Object3D): void {
  const parent = obj.parent;
  if (!parent) {
    target.add(obj);
    return;
  }
  const pivot = new THREE.Group();
  parent.matrixWorld.decompose(pivot.position, pivot.quaternion, pivot.scale);
  pivot.add(obj);
  target.add(pivot);
}

function batchSpinner(
  target: THREE.Group,
  spinner: THREE.Object3D,
  mat: THREE.Material,
  rawGeos: Set<THREE.BufferGeometry>,
): void {
  const children: THREE.Mesh[] = [];
  spinner.traverse((o) => {
    if (o instanceof THREE.Mesh) children.push(o);
  });
  if (children.length === 0) return;

  const invSpinner = spinner.matrixWorld.clone().invert();
  const geo = mergeMeshList(children, false, true, rawGeos, invSpinner);
  spinner.clear();
  spinner.add(new THREE.Mesh(geo, mat));
  attachDynamicWithPivot(target, spinner);
}

interface StaticBuckets {
  texturedByMap: Map<THREE.Texture, { sampleMat: THREE.Material; meshes: THREE.Mesh[] }>;
  stdMatte: THREE.Mesh[];
  stdMetal: THREE.Mesh[];
  basicGlow: THREE.Mesh[];
}

function addToTexturedBucket(
  buckets: StaticBuckets,
  tex: THREE.Texture,
  mat: THREE.Material,
  mesh: THREE.Mesh,
): void {
  const existing = buckets.texturedByMap.get(tex);
  if (existing) {
    existing.meshes.push(mesh);
    return;
  }
  buckets.texturedByMap.set(tex, { sampleMat: mat, meshes: [mesh] });
}

function classifyStaticMesh(mesh: THREE.Mesh, buckets: StaticBuckets): void {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!mat) return;
  if ('map' in mat && mat.map instanceof THREE.Texture) {
    addToTexturedBucket(buckets, mat.map, mat, mesh);
    return;
  }
  if (mat instanceof THREE.MeshBasicMaterial) {
    buckets.basicGlow.push(mesh);
    return;
  }
  if (mat instanceof THREE.MeshStandardMaterial && mat.metalness >= 0.25) {
    buckets.stdMetal.push(mesh);
    return;
  }
  buckets.stdMatte.push(mesh);
}

function collectStaticMeshes(
  obj: THREE.Object3D,
  dynamicSet: Set<THREE.Object3D>,
  buckets: StaticBuckets,
): void {
  if (dynamicSet.has(obj)) return;
  if (obj instanceof THREE.Mesh) {
    classifyStaticMesh(obj, buckets);
    return;
  }
  for (const child of obj.children) {
    collectStaticMeshes(child, dynamicSet, buckets);
  }
}

function resolveSharedTexturedMat(
  tex: THREE.Texture,
  sampleMat: THREE.Material,
  mats: LandmarkMaterials,
): { mat: THREE.Material; needColor: boolean; castShadow: boolean } {
  if (tex === mats.citadelStone.map) {
    return { mat: mats.batchBrick, needColor: true, castShadow: true };
  }
  if (tex === mats.redRoof.map) {
    return { mat: mats.batchRoof, needColor: true, castShadow: false };
  }
  if (tex === mats.blueGlass.map) {
    return { mat: mats.batchGlass, needColor: true, castShadow: true };
  }
  if (tex === mats.weatheredStone.map) {
    return { mat: mats.batchWeathered, needColor: true, castShadow: false };
  }
  return { mat: sampleMat, needColor: false, castShadow: false };
}

function addColoredBucketMesh(
  root: THREE.Group,
  meshes: THREE.Mesh[],
  material: THREE.Material,
  castShadow: boolean,
  rawGeos: Set<THREE.BufferGeometry>,
  extraGeo?: THREE.BufferGeometry,
): void {
  const hasExtra = (extraGeo?.getAttribute('position')?.count ?? 0) > 0;
  if (meshes.length === 0 && !hasExtra) {
    extraGeo?.dispose();
    return;
  }
  const geo = mergeMeshList(meshes, false, true, rawGeos, undefined, extraGeo);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  root.add(mesh);
}

/**
 * Merges static Gen-2 + corner/transit landmark meshes into indexed geometries on shared PBR
 * materials and batches halos into 1 InstancedMesh for low draw calls and fast vertex shading.
 */
export function optimizeLandmarkGroup(
  rawRoot: THREE.Group,
  mats: LandmarkMaterials,
  anim: LandmarkAnimRig,
  legacyGeos: LegacyBucketGeos,
): THREE.Group {
  rawRoot.updateMatrixWorld(true);

  const dynamicSet = new Set<THREE.Object3D>([...anim.spinners, ...anim.flames]);
  const buckets: StaticBuckets = {
    texturedByMap: new Map(),
    stdMatte: [],
    stdMetal: [],
    basicGlow: [],
  };
  collectStaticMeshes(rawRoot, dynamicSet, buckets);

  const rawGeos = new Set<THREE.BufferGeometry>();
  const batchedRoot = new THREE.Group();

  for (const [tex, bucket] of buckets.texturedByMap.entries()) {
    const resolved = resolveSharedTexturedMat(tex, bucket.sampleMat, mats);
    const geo = mergeMeshList(bucket.meshes, true, resolved.needColor, rawGeos);
    const mesh = new THREE.Mesh(geo, resolved.mat);
    mesh.castShadow = resolved.castShadow;
    mesh.receiveShadow = !(resolved.mat instanceof THREE.MeshBasicMaterial);
    batchedRoot.add(mesh);
  }

  addColoredBucketMesh(
    batchedRoot,
    buckets.stdMatte,
    mats.batchMatte,
    true,
    rawGeos,
    legacyGeos.matte,
  );
  addColoredBucketMesh(
    batchedRoot,
    buckets.stdMetal,
    mats.batchMetal,
    true,
    rawGeos,
    legacyGeos.accent,
  );
  addColoredBucketMesh(
    batchedRoot,
    buckets.basicGlow,
    mats.batchGlow,
    false,
    rawGeos,
    legacyGeos.emissive,
  );

  for (const spinner of anim.spinners) {
    batchSpinner(batchedRoot, spinner, mats.batchSpinner, rawGeos);
  }
  for (const flame of anim.flames) {
    attachDynamicWithPivot(batchedRoot, flame);
  }
  buildInstancedHalos(batchedRoot, mats, anim);

  for (const g of rawGeos) g.dispose();
  return batchedRoot;
}
