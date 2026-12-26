import { type GameState, getBoardConfig, type Language } from '@bil/engine';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BOARD_SIZE,
  getTileIndexFromWorldPoint,
  getTileTransform,
  TILE_SURFACE_Y,
} from './boardLayout';
import { createMonopolyGlowMaterial, createTileGlowMaterial } from './glowShaders';
import {
  disposeProceduralTextures,
  getBaizeFeltTextures,
  getContactShadowTexture,
  getWalnutWoodTextures,
} from './proceduralTextureFactory';
import {
  disposeUnusedTileTextures,
  getTileAtlasTexture,
  getTileAtlasUV,
} from './tileTextureFactory';

interface BoardMeshProps {
  gameState: GameState;
  language: Language;
  selectedTileIndex: number | null;
  highlightedTileIndices?: readonly number[];
  dangerTileIndices?: readonly number[];
  opportunityTileIndices?: readonly number[];
  onSelectTile: (tileIndex: number) => void;
}

const MAX_MORTGAGED = 28;
const MAX_HIGHLIGHTED = 40;
const MAX_MONOPOLY_TILES = 28;

function createMergedTilesGeometry(): THREE.BufferGeometry {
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
    const cos = Math.cos(t.rotationY);
    const sin = Math.sin(t.rotationY);
    const y = TILE_SURFACE_Y + 0.005;

    // 4 corners in local tile space: TL, TR, BL, BR
    const corners: [number, number, number, number][] = [
      [-hw, -hd, u0, v1],
      [hw, -hd, u1, v1],
      [-hw, hd, u0, v0],
      [hw, hd, u1, v0],
    ];

    const vBase = i * 4;
    for (let c = 0; c < 4; c++) {
      const [lx, lz, u, v] = corners[c]!;
      const wx = t.position[0] + lx * cos + lz * sin;
      const wz = t.position[2] - lx * sin + lz * cos;

      const pIdx = (vBase + c) * 3;
      positions[pIdx] = wx;
      positions[pIdx + 1] = y;
      positions[pIdx + 2] = wz;

      normals[pIdx] = 0;
      normals[pIdx + 1] = 1;
      normals[pIdx + 2] = 0;

      const uvIdx = (vBase + c) * 2;
      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
    }

    // Two triangles facing +Y (CCW)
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

function groupStreetTileIndices(mapId: GameState['mapId']): Map<string, number[]> {
  const byGroup = new Map<string, number[]>();
  for (const tile of getBoardConfig(mapId).tiles) {
    if (tile.kind !== 'street') continue;
    const list = byGroup.get(tile.group) ?? [];
    list.push(tile.index);
    byGroup.set(tile.group, list);
  }
  return byGroup;
}

function getCompletedMonopolyTileIndices(gameState: GameState): number[] {
  const result: number[] = [];
  for (const indices of groupStreetTileIndices(gameState.mapId).values()) {
    const ownerId = gameState.properties[indices[0]!]?.ownerId;
    if (!ownerId) continue;
    const activeSet = indices.every(
      (idx) =>
        gameState.properties[idx]?.ownerId === ownerId && !gameState.properties[idx]?.mortgaged,
    );
    if (activeSet) result.push(...indices);
  }
  return result;
}

function TileGlowHighlight({
  tileIndex,
  color,
  geometry,
}: {
  tileIndex: number;
  color: string;
  geometry: THREE.BufferGeometry;
}) {
  const t = getTileTransform(tileIndex);
  const material = useMemo(() => createTileGlowMaterial(color, 1.0), [color]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = clock.elapsedTime;
  });

  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[t.position[0], TILE_SURFACE_Y + 0.016, t.position[2]]}
      rotation={[-Math.PI / 2, 0, t.rotationY]}
      scale={[t.width, t.depth, 1]}
    />
  );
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

function writeOverlayMatrices(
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

function writeColoredHighlights(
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

/** 3D Monopoly board base, walnut wood frame, emerald baize tabletop, and interactive merged tiles. */
export function BoardMesh({
  gameState,
  language,
  selectedTileIndex,
  highlightedTileIndices,
  dangerTileIndices,
  opportunityTileIndices,
  onSelectTile,
}: BoardMeshProps) {
  const [hoveredTile, setHoveredTile] = useState<number | null>(null);
  const lastHoveredRef = useRef<number | null>(null);
  const { invalidate } = useThree();
  const mortgageMeshRef = useRef<THREE.InstancedMesh>(null);
  const highlightMeshRef = useRef<THREE.InstancedMesh>(null);
  const monopolyMeshRef = useRef<THREE.InstancedMesh>(null);

  const atlasTexture = useMemo(
    () => getTileAtlasTexture(gameState.mapId, language),
    [gameState.mapId, language],
  );
  const walnutTex = useMemo(() => getWalnutWoodTextures(), []);
  const baizeTex = useMemo(() => getBaizeFeltTextures(), []);
  const contactShadowTex = useMemo(() => getContactShadowTexture(), []);

  const mergedTilesGeo = useMemo(() => createMergedTilesGeometry(), []);
  const overlayPlaneGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const monopolyGlowMat = useMemo(() => createMonopolyGlowMaterial('#fbbf24'), []);

  useEffect(() => {
    return () => {
      mergedTilesGeo.dispose();
      overlayPlaneGeo.dispose();
      monopolyGlowMat.dispose();
      disposeUnusedTileTextures();
      disposeProceduralTextures();
      document.body.style.cursor = 'auto';
    };
  }, [mergedTilesGeo, overlayPlaneGeo, monopolyGlowMat]);

  useEffect(() => {
    const mortgagedIndices = Object.entries(gameState.properties)
      .filter(([, own]) => own.mortgaged)
      .map(([key]) => Number(key));
    writeOverlayMatrices(mortgageMeshRef.current, mortgagedIndices, 0.008, MAX_MORTGAGED);

    const monopolyIndices = getCompletedMonopolyTileIndices(gameState);
    writeOverlayMatrices(monopolyMeshRef.current, monopolyIndices, 0.012, MAX_MONOPOLY_TILES);
  }, [gameState]);

  useEffect(() => {
    writeColoredHighlights(
      highlightMeshRef.current,
      highlightedTileIndices ?? [],
      dangerTileIndices ?? [],
      opportunityTileIndices ?? [],
    );
  }, [highlightedTileIndices, dangerTileIndices, opportunityTileIndices]);

  useFrame(({ clock }) => {
    monopolyGlowMat.uniforms.uTime!.value = clock.elapsedTime;
  });

  return (
    <group>
      {/* Tabletop parlor emerald baize felt */}
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <cylinderGeometry args={[18, 18, 0.2, 48]} />
        <meshStandardMaterial
          map={baizeTex.map}
          bumpMap={baizeTex.bumpMap}
          bumpScale={0.015}
          roughness={0.9}
          metalness={0.02}
        />
      </mesh>

      {/* Soft contact AO shadow grounding the walnut board onto the baize tabletop */}
      <mesh position={[0, -0.244, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[BOARD_SIZE + 2.5, BOARD_SIZE + 2.5]} />
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={0.78}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Beveled dark walnut table border ring */}
      <mesh position={[0, -0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[18.1, 0.35, 8, 48]} />
        <meshStandardMaterial
          color="#b8987e"
          map={walnutTex.map}
          bumpMap={walnutTex.bumpMap}
          bumpScale={0.014}
          roughnessMap={walnutTex.roughnessMap}
          roughness={0.58}
          metalness={0.08}
        />
      </mesh>

      {/* Outer beveled walnut wood frame */}
      <mesh position={[0, -0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_SIZE + 1.15, 0.36, BOARD_SIZE + 1.15]} />
        <meshStandardMaterial
          map={walnutTex.map}
          bumpMap={walnutTex.bumpMap}
          bumpScale={0.018}
          roughnessMap={walnutTex.roughnessMap}
          roughness={0.55}
          metalness={0.06}
        />
      </mesh>

      {/* Fine gilded brass inlay rim hugging the outer walnut lip & parlor table */}
      <mesh position={[0, 0.058, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SIZE + 1.22, 0.032, BOARD_SIZE + 1.22]} />
        <meshStandardMaterial color="#d4af37" roughness={0.26} metalness={0.82} />
      </mesh>
      <mesh position={[0, -0.242, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[17.35, 0.045, 6, 48]} />
        <meshStandardMaterial color="#c9a653" roughness={0.3} metalness={0.78} />
      </mesh>

      {/* Inner ivory-stone board slab (top at 0.112, cleanly below courtyard 0.120 & tiles 0.125 to avoid z-fighting) */}
      <mesh position={[0, 0.032, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SIZE + 0.16, 0.16, BOARD_SIZE + 0.16]} />
        <meshStandardMaterial color="#f1ebda" roughness={0.68} metalness={0.03} />
      </mesh>

      {/* 40 Interactive Board Tiles merged into 1 Draw Call */}
      <mesh
        geometry={mergedTilesGeo}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          const idx = getTileIndexFromWorldPoint(e.point.x, e.point.z);
          if (idx !== null) onSelectTile(idx);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          const idx = getTileIndexFromWorldPoint(e.point.x, e.point.z);
          if (idx !== lastHoveredRef.current) {
            lastHoveredRef.current = idx;
            setHoveredTile(idx);
            document.body.style.cursor = idx !== null ? 'pointer' : 'auto';
            invalidate();
          }
        }}
        onPointerOut={() => {
          if (lastHoveredRef.current !== null) {
            lastHoveredRef.current = null;
            setHoveredTile(null);
            document.body.style.cursor = 'auto';
            invalidate();
          }
        }}
      >
        <meshStandardMaterial map={atlasTexture} roughness={0.52} metalness={0.02} />
      </mesh>

      {/* Instanced darkened overlays for mortgaged tiles */}
      <instancedMesh
        ref={mortgageMeshRef}
        args={[overlayPlaneGeo, undefined, MAX_MORTGAGED]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#0f172a" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>

      {/* Instanced translucent highlights for portfolio, danger, and opportunity tiles */}
      <instancedMesh
        ref={highlightMeshRef}
        args={[overlayPlaneGeo, undefined, MAX_HIGHLIGHTED]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffffff" transparent opacity={0.26} depthWrite={false} />
      </instancedMesh>

      {/* Instanced shimmering golden shader border for completed Monopoly color groups */}
      <instancedMesh
        ref={monopolyMeshRef}
        args={[overlayPlaneGeo, monopolyGlowMat, MAX_MONOPOLY_TILES]}
        frustumCulled={false}
      />

      {/* Soft-glow GLSL Selection & Hover highlight borders */}
      {selectedTileIndex !== null && (
        <TileGlowHighlight
          tileIndex={selectedTileIndex}
          color="#f59e0b"
          geometry={overlayPlaneGeo}
        />
      )}
      {hoveredTile !== null && hoveredTile !== selectedTileIndex && (
        <TileGlowHighlight tileIndex={hoveredTile} color="#38bdf8" geometry={overlayPlaneGeo} />
      )}

      {/* Brushed brass inlay trim around inner courtyard */}
      <mesh position={[0, TILE_SURFACE_Y + 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.46, 4.53, 4]} />
        <meshStandardMaterial
          color="#d4af37"
          roughness={0.22}
          metalness={0.86}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
    </group>
  );
}
