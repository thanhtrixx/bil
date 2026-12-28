import type { GameState, Language } from '@bil/engine';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createMergedTilesGeometry,
  getCompletedMonopolyTileIndices,
  MAX_HIGHLIGHTED,
  writeColoredHighlights,
  writeOverlayMatrices,
} from './_internal/boardMeshHelpers';
import {
  BOARD_SIZE,
  getTileIndexFromWorldPoint,
  getTileTransform,
  TILE_SURFACE_Y,
} from './boardLayout';
import { createMonopolyGlowMaterial, createTileGlowMaterial } from './glowShaders';
import {
  acquireProceduralTextures,
  getBaizeFeltTextures,
  getContactShadowTexture,
  getWalnutWoodTextures,
  releaseProceduralTextures,
} from './proceduralTextureFactory';
import { disposeUnusedTileTextures, getTileAtlasTexture } from './tileTextureFactory';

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
const MAX_MONOPOLY_TILES = 28;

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
    acquireProceduralTextures();
    return () => {
      mergedTilesGeo.dispose();
      overlayPlaneGeo.dispose();
      monopolyGlowMat.dispose();
      disposeUnusedTileTextures();
      releaseProceduralTextures();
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

  const handleTileClick = (x: number, z: number) => {
    const idx = getTileIndexFromWorldPoint(x, z);
    if (idx !== null) onSelectTile(idx);
  };

  const handleTileHover = (idx: number | null) => {
    if (idx === lastHoveredRef.current) return;
    lastHoveredRef.current = idx;
    setHoveredTile(idx);
    document.body.style.cursor = idx !== null ? 'pointer' : 'auto';
    invalidate();
  };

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
          handleTileClick(e.point.x, e.point.z);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          handleTileHover(getTileIndexFromWorldPoint(e.point.x, e.point.z));
        }}
        onPointerOut={() => handleTileHover(null)}
      >
        <meshStandardMaterial map={atlasTexture} roughness={0.86} metalness={0.0} />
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
