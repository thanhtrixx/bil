import type { MapId } from '@bil/engine';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TILE_SURFACE_Y } from '../boardLayout';
import { type ColoredPart, mergeColoredParts } from '../geometryUtils';
import { getCardDeckTextures } from '../proceduralTextureFactory';
import {
  createCardDeckBasesGeometry,
  createTreeCrownGeometry,
  TREE_CROWN_Y_OFFSET,
} from './centerDioramaGeometries';

const TREE_POSITIONS: [number, number, number][] = [
  [-3.2, TILE_SURFACE_Y, -3.1],
  [-3.5, TILE_SURFACE_Y, 2.8],
  [3.3, TILE_SURFACE_Y, -3.2],
  [3.4, TILE_SURFACE_Y, 3.1],
  [-2.1, TILE_SURFACE_Y, 3.3],
  [2.2, TILE_SURFACE_Y, -3.4],
];

const LAMP_POSITIONS: readonly [number, number][] = [
  [-2.45, -0.35],
  [0.0, -2.45],
  [2.45, -1.95],
  [-2.35, 1.95],
];

/** Renders instanced courtyard trees styled for the active map. */
export function InstancedTrees({ mapId }: { mapId: MapId }) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.045, 0.07, 0.3, 8), []);
  const crownGeo = useMemo(() => createTreeCrownGeometry(mapId), [mapId]);

  useEffect(() => {
    return () => {
      trunkGeo.dispose();
      crownGeo.dispose();
    };
  }, [trunkGeo, crownGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    TREE_POSITIONS.forEach((pos, idx) => {
      dummy.position.set(pos[0], pos[1] + 0.15, pos[2]);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pos[0], pos[1] + TREE_CROWN_Y_OFFSET[mapId], pos[2]);
      dummy.updateMatrix();
      crownRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current) crownRef.current.instanceMatrix.needsUpdate = true;
  }, [mapId]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, TREE_POSITIONS.length]}>
        <meshStandardMaterial color="#5c3a21" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[crownGeo, undefined, TREE_POSITIONS.length]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.72} />
      </instancedMesh>
    </group>
  );
}

/** Renders merged ornamental brass courtyard lamps around the centerpiece. */
export function CourtyardLamps() {
  const { postGeo, globeGeo } = useMemo(() => {
    const posts: ColoredPart[] = [];
    const globes: ColoredPart[] = [];
    for (const [x, z] of LAMP_POSITIONS) {
      posts.push(
        { kind: 'cylinder', args: [0.055, 0.072, 0.04, 10], pos: [x, 0.02, z], color: '#3b332b' },
        { kind: 'cylinder', args: [0.016, 0.024, 0.44, 8], pos: [x, 0.24, z], color: '#292524' },
        { kind: 'cone', args: [0.07, 0.05, 8], pos: [x, 0.54, z], color: '#d4af37' },
      );
      globes.push({ kind: 'sphere', args: [0.048, 10, 8], pos: [x, 0.48, z], color: '#fef08a' });
    }
    return { postGeo: mergeColoredParts(posts), globeGeo: mergeColoredParts(globes) };
  }, []);

  useEffect(() => {
    return () => {
      postGeo.dispose();
      globeGeo.dispose();
    };
  }, [postGeo, globeGeo]);

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      <mesh geometry={postGeo} castShadow>
        <meshStandardMaterial vertexColors roughness={0.32} metalness={0.65} />
      </mesh>
      <mesh geometry={globeGeo}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Renders the side-table brass banker tray with stacked coins and bills. */
export function ParlorBankerTray() {
  const { brassGeo, billsGeo } = useMemo(() => {
    const brass: ColoredPart[] = [
      { kind: 'box', args: [1.35, 0.04, 2.75], pos: [0, 0.02, 0], color: '#9c7c38' },
      { kind: 'box', args: [1.38, 0.14, 0.07], pos: [0, 0.08, -1.36], color: '#c9a653' },
      { kind: 'box', args: [1.38, 0.14, 0.07], pos: [0, 0.08, 1.36], color: '#c9a653' },
      { kind: 'box', args: [0.07, 0.14, 2.78], pos: [-0.66, 0.08, 0], color: '#c9a653' },
      { kind: 'box', args: [0.07, 0.14, 2.78], pos: [0.66, 0.08, 0], color: '#c9a653' },
      { kind: 'box', args: [1.26, 0.1, 0.04], pos: [0, 0.06, -0.42], color: '#b59242' },
      { kind: 'box', args: [1.26, 0.1, 0.04], pos: [0, 0.06, 0.45], color: '#b59242' },
      { kind: 'box', args: [0.44, 0.03, 0.04], pos: [0, 0.16, -1.42], color: '#d4af37' },
      { kind: 'box', args: [0.44, 0.03, 0.04], pos: [0, 0.16, 1.42], color: '#d4af37' },
      {
        kind: 'cylinder',
        args: [0.16, 0.16, 0.12, 16],
        pos: [-0.32, 0.1, -0.05],
        color: '#eab308',
      },
      {
        kind: 'cylinder',
        args: [0.16, 0.16, 0.09, 16],
        pos: [0.04, 0.085, 0.08],
        color: '#d4af37',
      },
      {
        kind: 'cylinder',
        args: [0.15, 0.15, 0.14, 16],
        pos: [0.36, 0.11, -0.08],
        color: '#cbd5e1',
      },
      {
        kind: 'cylinder',
        args: [0.14, 0.14, 0.06, 16],
        pos: [-0.24, 0.07, 0.24],
        color: '#ca8a04',
      },
    ];
    const bills: ColoredPart[] = [
      { kind: 'box', args: [1.22, 0.015, 2.6], pos: [0, 0.042, 0], color: '#1b382a' },
      { kind: 'box', args: [0.98, 0.09, 0.64], pos: [0, 0.095, -0.88], color: '#f3d5d8' },
      { kind: 'box', args: [0.22, 0.095, 0.66], pos: [0, 0.095, -0.88], color: '#b91c1c' },
      { kind: 'box', args: [0.98, 0.1, 0.64], pos: [0, 0.1, 0.9], color: '#d1fae5' },
      { kind: 'box', args: [0.22, 0.105, 0.66], pos: [0, 0.1, 0.9], color: '#047857' },
    ];
    return { brassGeo: mergeColoredParts(brass), billsGeo: mergeColoredParts(bills) };
  }, []);

  useEffect(() => {
    return () => {
      brassGeo.dispose();
      billsGeo.dispose();
    };
  }, [brassGeo, billsGeo]);

  return (
    <group position={[-8.35, -0.1, 2.4]} rotation={[0, 0.18, 0]}>
      <mesh geometry={brassGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh geometry={billsGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.68} metalness={0.04} />
      </mesh>
    </group>
  );
}

/** Renders the Chance and Community Chest card decks on opposite courtyard corners. */
export function CardStacks() {
  const deckTextures = useMemo(() => getCardDeckTextures(), []);
  const basesGeo = useMemo(() => createCardDeckBasesGeometry(), []);

  useEffect(() => {
    return () => {
      basesGeo.dispose();
    };
  }, [basesGeo]);

  return (
    <group>
      <mesh geometry={basesGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.58} />
      </mesh>
      <group position={[2.25, TILE_SURFACE_Y + 0.075, 2.25]} rotation={[0, -Math.PI / 4, 0]}>
        <mesh position={[0.015, 0.079, -0.01]} rotation={[-Math.PI / 2, 0, 0.04]}>
          <planeGeometry args={[1.28, 0.86]} />
          <meshStandardMaterial
            map={deckTextures.chance}
            roughness={0.38}
            metalness={0.08}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      </group>
      <group position={[-2.25, TILE_SURFACE_Y + 0.075, -2.25]} rotation={[0, -Math.PI / 4, 0]}>
        <mesh position={[0.015, 0.079, -0.01]} rotation={[-Math.PI / 2, 0, 0.04]}>
          <planeGeometry args={[1.28, 0.86]} />
          <meshStandardMaterial
            map={deckTextures.chest}
            roughness={0.38}
            metalness={0.08}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      </group>
    </group>
  );
}
