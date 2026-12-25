import type { GameState } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import {
  MAX_HOTELS,
  MAX_HOUSES,
  MAX_OWNERS,
  syncBuildingMatrices,
} from './_internal/buildingMatrices';

interface InstancedBuildingsProps {
  gameState: GameState;
}

export function InstancedBuildings({ gameState }: InstancedBuildingsProps) {
  const houseBodyRef = useRef<THREE.InstancedMesh>(null);
  const houseRoofRef = useRef<THREE.InstancedMesh>(null);
  const houseWinRef = useRef<THREE.InstancedMesh>(null);
  const hotelBodyRef = useRef<THREE.InstancedMesh>(null);
  const hotelRoofRef = useRef<THREE.InstancedMesh>(null);
  const hotelWinRef = useRef<THREE.InstancedMesh>(null);
  const ownerMarkerRef = useRef<THREE.InstancedMesh>(null);
  const hasActivePopRef = useRef(false);

  const geos = useMemo(
    () => ({
      houseBody: new THREE.BoxGeometry(0.16, 0.14, 0.16),
      houseRoof: new THREE.ConeGeometry(0.135, 0.1, 4),
      houseWin: new THREE.BoxGeometry(0.08, 0.05, 0.168),
      hotelBody: new THREE.BoxGeometry(0.32, 0.28, 0.22),
      hotelRoof: new THREE.ConeGeometry(0.23, 0.13, 4),
      hotelWin: new THREE.BoxGeometry(0.22, 0.14, 0.228),
      ownerMarker: new THREE.BoxGeometry(0.68, 0.04, 0.1),
    }),
    [],
  );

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
        frustumCulled={false}
      >
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </instancedMesh>
      <instancedMesh
        ref={houseRoofRef}
        args={[geos.houseRoof, undefined, MAX_HOUSES]}
        castShadow
        frustumCulled={false}
      >
        <meshStandardMaterial color="#16a34a" roughness={0.45} />
      </instancedMesh>
      <instancedMesh
        ref={houseWinRef}
        args={[geos.houseWin, undefined, MAX_HOUSES]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fef08a"
          emissiveIntensity={0.85}
          roughness={0.3}
        />
      </instancedMesh>

      <instancedMesh
        ref={hotelBodyRef}
        args={[geos.hotelBody, undefined, MAX_HOTELS]}
        castShadow
        frustumCulled={false}
      >
        <meshStandardMaterial color="#dc2626" roughness={0.4} />
      </instancedMesh>
      <instancedMesh
        ref={hotelRoofRef}
        args={[geos.hotelRoof, undefined, MAX_HOTELS]}
        castShadow
        frustumCulled={false}
      >
        <meshStandardMaterial color="#facc15" roughness={0.3} metalness={0.5} />
      </instancedMesh>
      <instancedMesh
        ref={hotelWinRef}
        args={[geos.hotelWin, undefined, MAX_HOTELS]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fef08a"
          emissiveIntensity={0.95}
          roughness={0.25}
        />
      </instancedMesh>

      <instancedMesh
        ref={ownerMarkerRef}
        args={[geos.ownerMarker, undefined, MAX_OWNERS]}
        frustumCulled={false}
      >
        <meshStandardMaterial roughness={0.4} metalness={0.1} />
      </instancedMesh>
    </group>
  );
}
