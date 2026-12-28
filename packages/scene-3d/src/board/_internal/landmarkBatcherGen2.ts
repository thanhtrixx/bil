import * as THREE from 'three';
import { mergeMeshList } from './landmarkBatcherHelpers';
import type { HaloInstanceData, LandmarkAnimRig, LandmarkMaterials } from './landmarkMaterialsGen2';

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
