import type { GameState } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import {
  MAX_HOTELS,
  MAX_HOUSES,
  MAX_OWNERS,
  syncBuildingMatrices,
} from './_internal/buildingMatrices';
import { createBeveledBoxGeometry, mergeColoredParts } from './geometryUtils';

interface InstancedBuildingsProps {
  gameState: GameState;
}

function createBuildingGeometries() {
  const houseBody = mergeColoredParts([
    { kind: 'box', args: [0.185, 0.028, 0.185], pos: [0, -0.056, 0], color: '#cbd5e1' },
    { kind: 'box', args: [0.16, 0.118, 0.16], pos: [0, 0.011, 0], color: '#f8f5ec' },
    { kind: 'box', args: [0.042, 0.068, 0.016], pos: [0, -0.018, 0.08], color: '#78350f' },
    { kind: 'box', args: [0.056, 0.012, 0.026], pos: [0, 0.02, 0.084], color: '#15803d' },
  ]);

  const houseRoof = mergeColoredParts([
    { kind: 'cone', args: [0.148, 0.105, 4], pos: [0, 0, 0], color: '#15803d' },
    { kind: 'octahedron', args: [0.018, 0], pos: [0, 0.055, 0], color: '#d4af37' },
    { kind: 'box', args: [0.032, 0.068, 0.032], pos: [0.045, 0.018, -0.035], color: '#991b1b' },
  ]);

  const houseWin = mergeColoredParts([
    { kind: 'box', args: [0.034, 0.038, 0.168], pos: [-0.044, 0.008, 0], color: '#fef08a' },
    { kind: 'box', args: [0.034, 0.038, 0.168], pos: [0.044, 0.008, 0], color: '#fef08a' },
    { kind: 'box', args: [0.168, 0.038, 0.042], pos: [0, 0.008, 0], color: '#fef08a' },
  ]);

  const hotelBody = mergeColoredParts([
    { kind: 'box', args: [0.35, 0.034, 0.25], pos: [0, -0.123, 0], color: '#e2e8f0' },
    { kind: 'box', args: [0.32, 0.15, 0.22], pos: [0, -0.034, 0], color: '#b91c1c' },
    { kind: 'box', args: [0.336, 0.02, 0.236], pos: [0, 0.046, 0], color: '#f5efe0' },
    { kind: 'box', args: [0.255, 0.095, 0.175], pos: [0, 0.1, 0], color: '#dc2626' },
    { kind: 'box', args: [0.1, 0.018, 0.042], pos: [0, -0.065, 0.125], color: '#d4af37' },
    { kind: 'box', args: [0.065, 0.062, 0.014], pos: [0, -0.092, 0.112], color: '#fef08a' },
  ]);

  const hotelRoof = mergeColoredParts([
    { kind: 'box', args: [0.275, 0.024, 0.195], pos: [0, -0.052, 0], color: '#d4af37' },
    { kind: 'cone', args: [0.21, 0.105, 4], pos: [0, 0.006, 0], color: '#ca8a04' },
    { kind: 'cylinder', args: [0.006, 0.016, 0.075, 8], pos: [0, 0.085, 0], color: '#fde047' },
  ]);

  const hotelWin = mergeColoredParts([
    { kind: 'box', args: [0.26, 0.034, 0.228], pos: [0, -0.03, 0], color: '#fef08a' },
    { kind: 'box', args: [0.26, 0.034, 0.228], pos: [0, 0.02, 0], color: '#fef08a' },
    { kind: 'box', args: [0.2, 0.038, 0.184], pos: [0, 0.1, 0], color: '#fef08a' },
  ]);

  const ownerMarker = createBeveledBoxGeometry(0.68, 0.044, 0.105, 0.012, 2);

  return { houseBody, houseRoof, houseWin, hotelBody, hotelRoof, hotelWin, ownerMarker };
}

/** Instanced architectural houses, 2-tier Art-Deco hotels with warm lit windows, and beveled ownership plaques. */
export function InstancedBuildings({ gameState }: InstancedBuildingsProps) {
  const houseBodyRef = useRef<THREE.InstancedMesh>(null);
  const houseRoofRef = useRef<THREE.InstancedMesh>(null);
  const houseWinRef = useRef<THREE.InstancedMesh>(null);
  const hotelBodyRef = useRef<THREE.InstancedMesh>(null);
  const hotelRoofRef = useRef<THREE.InstancedMesh>(null);
  const hotelWinRef = useRef<THREE.InstancedMesh>(null);
  const ownerMarkerRef = useRef<THREE.InstancedMesh>(null);
  const hasActivePopRef = useRef(false);

  const geos = useMemo(() => createBuildingGeometries(), []);

  useEffect(() => {
    return () => {
      for (const g of Object.values(geos)) {
        g.dispose();
      }
    };
  }, [geos]);

  const updateMatrices = useCallback(() => {
    hasActivePopRef.current = syncBuildingMatrices(
      {
        houseBody: houseBodyRef.current,
        houseRoof: houseRoofRef.current,
        houseWin: houseWinRef.current,
        hotelBody: hotelBodyRef.current,
        hotelRoof: hotelRoofRef.current,
        hotelWin: hotelWinRef.current,
        ownerMarker: ownerMarkerRef.current,
      },
      gameState,
      useAnimationDirector.getState().buildingPopTimes,
    );
  }, [gameState]);

  useEffect(() => {
    updateMatrices();
  }, [updateMatrices]);

  useFrame(() => {
    if (hasActivePopRef.current) {
      updateMatrices();
    }
  });

  return (
    <group>
      <instancedMesh
        ref={houseBodyRef}
        args={[geos.houseBody, undefined, MAX_HOUSES]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.48} metalness={0.05} />
      </instancedMesh>
      <instancedMesh
        ref={houseRoofRef}
        args={[geos.houseRoof, undefined, MAX_HOUSES]}
        castShadow
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.42} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={houseWinRef}
        args={[geos.houseWin, undefined, MAX_HOUSES]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fbbf24"
          emissiveIntensity={1.45}
          toneMapped={false}
          roughness={0.22}
        />
      </instancedMesh>

      <instancedMesh
        ref={hotelBodyRef}
        args={[geos.hotelBody, undefined, MAX_HOTELS]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.38} metalness={0.12} />
      </instancedMesh>
      <instancedMesh
        ref={hotelRoofRef}
        args={[geos.hotelRoof, undefined, MAX_HOTELS]}
        castShadow
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.24} metalness={0.68} />
      </instancedMesh>
      <instancedMesh
        ref={hotelWinRef}
        args={[geos.hotelWin, undefined, MAX_HOTELS]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fbbf24"
          emissiveIntensity={1.55}
          toneMapped={false}
          roughness={0.2}
        />
      </instancedMesh>

      <instancedMesh
        ref={ownerMarkerRef}
        args={[geos.ownerMarker, undefined, MAX_OWNERS]}
        frustumCulled={false}
      >
        <meshStandardMaterial roughness={0.32} metalness={0.22} />
      </instancedMesh>
    </group>
  );
}
