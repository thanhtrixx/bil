import type { GameState, Language } from '@bil/engine';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BOARD_SIZE,
  getTileIndexFromWorldPoint,
  getTileTransform,
  TILE_SURFACE_Y,
} from './boardLayout';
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

function createTileBorderGeometry(): THREE.BufferGeometry {
  const o = 0.5;
  const b = 0.045;
  const i = o - b;

  // 8 vertices on the XZ plane (y = 0): 4 outer corners + 4 inner corners
  const positions = new Float32Array([
    -o,
    0,
    -o, // 0: outer TL
    o,
    0,
    -o, // 1: outer TR
    o,
    0,
    o, // 2: outer BR
    -o,
    0,
    o, // 3: outer BL
    -i,
    0,
    -i, // 4: inner TL
    i,
    0,
    -i, // 5: inner TR
    i,
    0,
    i, // 6: inner BR
    -i,
    0,
    i, // 7: inner BL
  ]);

  const normals = new Float32Array(8 * 3);
  for (let v = 0; v < 8; v++) {
    normals[v * 3 + 1] = 1;
  }

  // 4 non-overlapping edge quads (8 CCW triangles facing +Y)
  const indices = [
    0,
    4,
    1,
    1,
    4,
    5, // top
    1,
    5,
    2,
    2,
    5,
    6, // right
    2,
    6,
    3,
    3,
    6,
    7, // bottom
    3,
    7,
    0,
    0,
    7,
    4, // left
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function TileHighlightRing({
  tileIndex,
  color,
  geometry,
}: {
  tileIndex: number;
  color: string;
  geometry: THREE.BufferGeometry;
}) {
  const t = getTileTransform(tileIndex);

  return (
    <mesh
      geometry={geometry}
      position={[t.position[0], TILE_SURFACE_Y + 0.015, t.position[2]]}
      rotation={[0, t.rotationY, 0]}
      scale={[t.width, 1, t.depth]}
    >
      <meshBasicMaterial color={color} transparent opacity={0.9} depthWrite={false} />
    </mesh>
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

  const atlasTexture = useMemo(
    () => getTileAtlasTexture(gameState.mapId, language),
    [gameState.mapId, language],
  );

  const mergedTilesGeo = useMemo(() => createMergedTilesGeometry(), []);
  const mortgageOverlayGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const tileBorderGeo = useMemo(() => createTileBorderGeometry(), []);

  useEffect(() => {
    return () => {
      mergedTilesGeo.dispose();
      mortgageOverlayGeo.dispose();
      tileBorderGeo.dispose();
      disposeUnusedTileTextures();
      document.body.style.cursor = 'auto';
    };
  }, [mergedTilesGeo, mortgageOverlayGeo, tileBorderGeo]);

  useEffect(() => {
    const mortgagedIndices = Object.entries(gameState.properties)
      .filter(([, own]) => own.mortgaged)
      .map(([key]) => Number(key));
    writeOverlayMatrices(mortgageMeshRef.current, mortgagedIndices, 0.008, MAX_MORTGAGED);
  }, [gameState.properties]);

  useEffect(() => {
    writeColoredHighlights(
      highlightMeshRef.current,
      highlightedTileIndices ?? [],
      dangerTileIndices ?? [],
      opportunityTileIndices ?? [],
    );
  }, [highlightedTileIndices, dangerTileIndices, opportunityTileIndices]);

  return (
    <group>
      {/* Tabletop parlor emerald baize felt */}
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <cylinderGeometry args={[18, 18, 0.2, 48]} />
        <meshStandardMaterial color="#16352a" roughness={0.92} metalness={0.02} />
      </mesh>

      {/* Beveled dark walnut table border ring */}
      <mesh position={[0, -0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[18.1, 0.35, 8, 48]} />
        <meshStandardMaterial color="#3b2416" roughness={0.55} metalness={0.08} />
      </mesh>

      {/* Outer beveled walnut wood frame */}
      <mesh position={[0, -0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_SIZE + 1.15, 0.36, BOARD_SIZE + 1.15]} />
        <meshStandardMaterial color="#5a361d" roughness={0.52} metalness={0.08} />
      </mesh>

      {/* Inner ivory-stone board slab */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SIZE + 0.16, 0.16, BOARD_SIZE + 0.16]} />
        <meshStandardMaterial color="#efe9d8" roughness={0.75} metalness={0.02} />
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
        <meshStandardMaterial map={atlasTexture} roughness={0.55} metalness={0.02} />
      </mesh>

      {/* Instanced darkened overlays for mortgaged tiles */}
      <instancedMesh
        ref={mortgageMeshRef}
        args={[mortgageOverlayGeo, undefined, MAX_MORTGAGED]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#0f172a" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>

      {/* Instanced translucent highlights for portfolio, danger, and opportunity tiles */}
      <instancedMesh
        ref={highlightMeshRef}
        args={[mortgageOverlayGeo, undefined, MAX_HIGHLIGHTED]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffffff" transparent opacity={0.28} depthWrite={false} />
      </instancedMesh>

      {/* Selection & Hover highlight rings */}
      {selectedTileIndex !== null && (
        <TileHighlightRing tileIndex={selectedTileIndex} color="#f59e0b" geometry={tileBorderGeo} />
      )}
      {hoveredTile !== null && hoveredTile !== selectedTileIndex && (
        <TileHighlightRing tileIndex={hoveredTile} color="#38bdf8" geometry={tileBorderGeo} />
      )}

      {/* Subtle gold trim around inner square */}
      <mesh position={[0, TILE_SURFACE_Y + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.46, 4.52, 4]} />
        <meshStandardMaterial color="#c9a24b" roughness={0.35} metalness={0.65} />
      </mesh>
    </group>
  );
}
