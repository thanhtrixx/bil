import type { MapId } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { type ComponentType, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  CardStacks,
  CourtyardLamps,
  InstancedTrees,
  ParlorBankerTray,
} from './_internal/CenterDioramaProps';
import {
  createArmillaryGlobeGeometry,
  createLanternsGeometry,
  createLotusGeometry,
  createTheHucBridgeGeometry,
  createTurtleTowerGeometry,
  createWaterShaderMaterial,
} from './_internal/centerDioramaGeometries';
import { TILE_SURFACE_Y } from './boardLayout';
import { getCourtyardStoneTextures } from './proceduralTextureFactory';

interface CenterDioramaProps {
  mapId: MapId;
  enableDecorProps: boolean;
}

const LOTUS_OFFSETS: [number, number, number][] = [
  [-1.08, 0.045, 0.88],
  [-1.35, 0.045, -0.58],
  [0.62, 0.045, -1.28],
  [1.12, 0.045, 1.05],
];

function VietnamLakeDiorama() {
  const lotusMeshRef = useRef<THREE.InstancedMesh>(null);
  const lanternMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const waterMat = useMemo(() => createWaterShaderMaterial('vietnam'), []);
  const towerGeo = useMemo(() => createTurtleTowerGeometry(), []);
  const bridgeGeo = useMemo(() => createTheHucBridgeGeometry(), []);
  const lanternsGeo = useMemo(() => createLanternsGeometry(), []);
  const lotusGeo = useMemo(() => createLotusGeometry(), []);

  useEffect(() => {
    return () => {
      waterMat.dispose();
      towerGeo.dispose();
      bridgeGeo.dispose();
      lanternsGeo.dispose();
      lotusGeo.dispose();
    };
  }, [waterMat, towerGeo, bridgeGeo, lanternsGeo, lotusGeo]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    waterMat.uniforms.uTime!.value = t;

    const lotusMesh = lotusMeshRef.current;
    if (lotusMesh) {
      LOTUS_OFFSETS.forEach((pos, idx) => {
        dummy.position.set(pos[0], 0.046 + Math.sin(t * 1.6 + idx * 1.4) * 0.012, pos[2]);
        dummy.rotation.set(0, idx * 0.8 + Math.sin(t * 0.7 + idx) * 0.08, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lotusMesh.setMatrixAt(idx, dummy.matrix);
      });
      lotusMesh.instanceMatrix.needsUpdate = true;
    }

    if (lanternMatRef.current) {
      lanternMatRef.current.emissiveIntensity = 1.15 + Math.sin(t * 2.8) * 0.25;
    }
  });

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      {/* Animated GLSL Turquoise Hoan Kiem Lake */}
      <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <circleGeometry args={[1.98, 40]} />
      </mesh>
      {/* Carved Stone Embankment Rim */}
      <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[2.0, 0.075, 8, 40]} />
        <meshStandardMaterial color="#d6cfc0" roughness={0.68} />
      </mesh>
      {/* 2-Tier Thap Rua (Turtle Tower) */}
      <mesh geometry={towerGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.5} metalness={0.14} />
      </mesh>
      {/* Glowing Hanging Lanterns (merged into 1 draw call) */}
      <mesh geometry={lanternsGeo}>
        <meshStandardMaterial
          ref={lanternMatRef}
          color="#fde047"
          emissive="#fb923c"
          emissiveIntensity={1.35}
          toneMapped={false}
        />
      </mesh>
      {/* Bobbing Lotus Pads (instanced in 1 draw call) */}
      <instancedMesh
        ref={lotusMeshRef}
        args={[lotusGeo, undefined, LOTUS_OFFSETS.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.48} />
      </instancedMesh>
      {/* Arched Vermilion Cau The Huc Bridge */}
      <mesh geometry={bridgeGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.42} metalness={0.08} />
      </mesh>
    </group>
  );
}

function InternationalFountainDiorama() {
  const globeRef = useRef<THREE.Mesh>(null);
  const waterMat = useMemo(() => createWaterShaderMaterial('international'), []);
  const globeGeo = useMemo(() => createArmillaryGlobeGeometry(), []);

  useEffect(() => {
    return () => {
      waterMat.dispose();
      globeGeo.dispose();
    };
  }, [waterMat, globeGeo]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    waterMat.uniforms.uTime!.value = t;
    if (globeRef.current) {
      globeRef.current.rotation.y = 0.4 + t * 0.25;
    }
  });

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      {/* Tiered Marble Plaza Fountain Basin */}
      <mesh position={[0, 0.035, 0]} receiveShadow>
        <cylinderGeometry args={[1.88, 2.02, 0.07, 36]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.64, 0.065, 8, 36]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.36} />
      </mesh>
      {/* Animated GLSL Fountain Water */}
      <mesh position={[0, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <circleGeometry args={[1.6, 36]} />
      </mesh>
      {/* Fluted Pedestal + Spinning Gilded Armillary Globe */}
      <mesh position={[0, 0.27, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.46, 0.4, 16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.35} />
      </mesh>
      <mesh ref={globeRef} geometry={globeGeo} position={[0, 0.78, 0]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.2} metalness={0.86} />
      </mesh>
    </group>
  );
}

const CENTERPIECE_COMPONENTS: Record<MapId, ComponentType> = {
  vietnam: VietnamLakeDiorama,
  international: InternationalFountainDiorama,
};

/** Central board courtyard diorama with procedural stone/marble base, GLSL water, parlor lamps, and brass banker tray. */
export function CenterDiorama({ mapId, enableDecorProps }: CenterDioramaProps) {
  const courtyardTex = useMemo(() => getCourtyardStoneTextures(mapId), [mapId]);
  const Centerpiece = CENTERPIECE_COMPONENTS[mapId];

  return (
    <group>
      {/* Inner courtyard base with procedural travertine/marble stone */}
      <mesh position={[0, TILE_SURFACE_Y - 0.02, 0]} receiveShadow>
        <boxGeometry args={[8.9, 0.04, 8.9]} />
        <meshStandardMaterial
          map={courtyardTex.map}
          bumpMap={courtyardTex.bumpMap}
          bumpScale={0.008}
          roughness={0.72}
          metalness={0.04}
        />
      </mesh>

      <CardStacks />

      <Centerpiece />

      {enableDecorProps && (
        <>
          <InstancedTrees mapId={mapId} />
          <CourtyardLamps />
          <ParlorBankerTray />
        </>
      )}
    </group>
  );
}
