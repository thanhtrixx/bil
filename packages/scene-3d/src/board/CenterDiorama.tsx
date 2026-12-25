import type { MapId } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TILE_SURFACE_Y } from './boardLayout';

interface CenterDioramaProps {
  mapId: MapId;
  enableDecorProps: boolean;
}

const TREE_POSITIONS: [number, number, number][] = [
  [-3.2, TILE_SURFACE_Y, -3.1],
  [-3.5, TILE_SURFACE_Y, 2.8],
  [3.3, TILE_SURFACE_Y, -3.2],
  [3.4, TILE_SURFACE_Y, 3.1],
  [-2.1, TILE_SURFACE_Y, 3.3],
  [2.2, TILE_SURFACE_Y, -3.4],
];

const LOTUS_OFFSETS: [number, number, number][] = [
  [-1.05, 0.04, 0.85],
  [-1.35, 0.04, -0.55],
  [0.7, 0.04, -1.25],
  [1.15, 0.04, 1.05],
];

const CLOUD_PUFF_OFFSETS: readonly [number, number, number, number][] = [
  [0, 0, 0, 1.0],
  [-0.32, -0.05, 0.08, 0.72],
  [0.34, -0.04, -0.06, 0.78],
];

const CLOUD_CLUSTERS = [
  { radius: 8.8, height: 3.4, speed: 0.045, phase: 0.2, scale: 1.0 },
  { radius: 9.6, height: 3.9, speed: 0.035, phase: 1.9, scale: 0.85 },
  { radius: 9.1, height: 3.6, speed: 0.04, phase: 3.6, scale: 1.1 },
  { radius: 9.9, height: 4.1, speed: 0.03, phase: 5.1, scale: 0.9 },
];

function InstancedTrees({ mapId }: { mapId: MapId }) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.05, 0.07, 0.28, 8), []);
  const crownGeo = useMemo(
    () =>
      mapId === 'vietnam'
        ? new THREE.ConeGeometry(0.24, 0.52, 8)
        : new THREE.SphereGeometry(0.22, 10, 8),
    [mapId],
  );

  useEffect(() => {
    return () => {
      trunkGeo.dispose();
      crownGeo.dispose();
    };
  }, [trunkGeo, crownGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    TREE_POSITIONS.forEach((pos, idx) => {
      dummy.position.set(pos[0], pos[1] + 0.14, pos[2]);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pos[0], pos[1] + (mapId === 'vietnam' ? 0.44 : 0.38), pos[2]);
      dummy.updateMatrix();
      crownRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current) crownRef.current.instanceMatrix.needsUpdate = true;
  }, [mapId]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, TREE_POSITIONS.length]}>
        <meshStandardMaterial color="#6b4423" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[crownGeo, undefined, TREE_POSITIONS.length]} castShadow>
        <meshStandardMaterial
          color={mapId === 'vietnam' ? '#15803d' : '#166534'}
          roughness={0.75}
        />
      </instancedMesh>
    </group>
  );
}

function DriftingClouds() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const puffGeo = useMemo(() => new THREE.SphereGeometry(0.32, 8, 6), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    return () => {
      puffGeo.dispose();
    };
  }, [puffGeo]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    let idx = 0;

    for (const c of CLOUD_CLUSTERS) {
      const ang = c.phase + t * c.speed;
      const cx = Math.cos(ang) * c.radius;
      const cz = Math.sin(ang) * c.radius;
      const cy = c.height + Math.sin(t * 0.6 + c.phase) * 0.12;

      for (const [ox, oy, oz, s] of CLOUD_PUFF_OFFSETS) {
        dummy.position.set(cx + ox * c.scale, cy + oy * c.scale, cz + oz * c.scale);
        dummy.scale.set(1.25 * s * c.scale, 0.65 * s * c.scale, 0.85 * s * c.scale);
        dummy.rotation.set(0, -ang, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[puffGeo, undefined, CLOUD_CLUSTERS.length * 3]}>
      <meshStandardMaterial color="#f8fafc" roughness={0.9} transparent opacity={0.78} />
    </instancedMesh>
  );
}

function CardStacks() {
  return (
    <group>
      {/* Chance Card Stack (Orange) */}
      <group position={[2.25, TILE_SURFACE_Y + 0.09, 2.25]} rotation={[0, -Math.PI / 4, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[1.3, 0.16, 0.88]} />
          <meshStandardMaterial color="#ea580c" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.085, 0]}>
          <boxGeometry args={[1.15, 0.015, 0.74]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.5} />
        </mesh>
      </group>

      {/* Community Chest Stack (Sky Blue) */}
      <group position={[-2.25, TILE_SURFACE_Y + 0.09, -2.25]} rotation={[0, -Math.PI / 4, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[1.3, 0.16, 0.88]} />
          <meshStandardMaterial color="#0284c7" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.085, 0]}>
          <boxGeometry args={[1.15, 0.015, 0.74]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

function VietnamLakeDiorama() {
  const shimmerRef = useRef<THREE.Mesh>(null);
  const shimmerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lotusRefs = useRef<(THREE.Group | null)[]>([]);
  const lanternMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (shimmerRef.current && shimmerMatRef.current) {
      const pulse = (t * 0.35) % 1;
      const scale = 0.55 + pulse * 0.45;
      shimmerRef.current.scale.setScalar(scale);
      shimmerMatRef.current.opacity = (1 - pulse) * 0.35;
    }

    lotusRefs.current.forEach((g, idx) => {
      if (!g) return;
      g.position.y = 0.045 + Math.sin(t * 1.6 + idx * 1.4) * 0.012;
      g.rotation.y = idx * 0.8 + Math.sin(t * 0.7 + idx) * 0.08;
    });

    if (lanternMatRef.current) {
      lanternMatRef.current.emissiveIntensity = 0.65 + Math.sin(t * 2.8) * 0.25;
    }
  });

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      {/* Serene Turquoise Lake */}
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <cylinderGeometry args={[1.95, 2.05, 0.04, 32]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.18} metalness={0.15} />
      </mesh>
      {/* Pulsing Water Shimmer Ring */}
      <mesh ref={shimmerRef} position={[0, 0.038, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.45, 1.62, 28]} />
        <meshBasicMaterial ref={shimmerMatRef} color="#bae6fd" transparent opacity={0.25} />
      </mesh>
      {/* Stone rim */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.92, 2.12, 32]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
      </mesh>
      {/* Island + Golden Pagoda */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.72, 0.88, 0.14, 16]} />
        <meshStandardMaterial color="#65a30d" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.42, 0.26, 8]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <coneGeometry args={[0.58, 0.24, 8]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.68, 0]} castShadow>
        <coneGeometry args={[0.38, 0.2, 8]} />
        <meshStandardMaterial color="#d97706" roughness={0.35} metalness={0.4} />
      </mesh>
      {/* Glowing Hanging Lanterns */}
      {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, i) => (
        <mesh key={ang} position={[Math.cos(ang) * 0.46, 0.36, Math.sin(ang) * 0.46]}>
          <sphereGeometry args={[0.045, 8, 6]} />
          <meshStandardMaterial
            ref={i === 0 ? lanternMatRef : undefined}
            color="#fb923c"
            emissive="#f97316"
            emissiveIntensity={0.75}
          />
        </mesh>
      ))}
      {/* Bobbing Lotus Pads */}
      {LOTUS_OFFSETS.map((pos, idx) => (
        <group
          key={`${pos[0]}_${pos[2]}`}
          ref={(el) => {
            lotusRefs.current[idx] = el;
          }}
          position={pos}
        >
          <mesh>
            <cylinderGeometry args={[0.14, 0.14, 0.015, 10]} />
            <meshStandardMaterial color="#22c55e" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <coneGeometry args={[0.055, 0.06, 6]} />
            <meshStandardMaterial color="#f472b6" roughness={0.4} />
          </mesh>
        </group>
      ))}
      {/* Curved Vermilion Bridge */}
      <mesh position={[1.25, 0.14, 0]} rotation={[0, 0, 0.12]} castShadow>
        <boxGeometry args={[1.3, 0.07, 0.34]} />
        <meshStandardMaterial color="#dc2626" roughness={0.45} />
      </mesh>
    </group>
  );
}

function InternationalFountainDiorama() {
  const globeRef = useRef<THREE.Mesh>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const rippleMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (globeRef.current) {
      globeRef.current.rotation.y = 0.4 + t * 0.25;
    }
    if (rippleRef.current && rippleMatRef.current) {
      const pulse = (t * 0.45) % 1;
      rippleRef.current.scale.setScalar(0.38 + pulse * 0.62);
      rippleMatRef.current.opacity = (1 - pulse) * 0.4;
    }
  });

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      {/* Marble Plaza Fountain */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[1.85, 1.95, 0.06, 32]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.065, 0]} receiveShadow>
        <cylinderGeometry args={[1.5, 1.5, 0.03, 32]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.15} metalness={0.2} />
      </mesh>
      {/* Rippling Fountain Ring */}
      <mesh ref={rippleRef} position={[0, 0.084, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.2, 28]} />
        <meshBasicMaterial ref={rippleMatRef} color="#e0f2fe" transparent opacity={0.3} />
      </mesh>
      {/* Pedestal + Rotating Golden Globe */}
      <mesh position={[0, 0.26, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.48, 0.38, 16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.4} />
      </mesh>
      <mesh ref={globeRef} position={[0, 0.72, 0]} rotation={[0.35, 0.4, 0]} castShadow>
        <icosahedronGeometry args={[0.36, 1]} />
        <meshStandardMaterial color="#eab308" roughness={0.25} metalness={0.75} />
      </mesh>
    </group>
  );
}

export function CenterDiorama({ mapId, enableDecorProps }: CenterDioramaProps) {
  return (
    <group>
      {/* Inner courtyard base */}
      <mesh position={[0, TILE_SURFACE_Y - 0.02, 0]} receiveShadow>
        <boxGeometry args={[8.9, 0.04, 8.9]} />
        <meshStandardMaterial
          color={mapId === 'vietnam' ? '#d9ead3' : '#e2e8f0'}
          roughness={0.85}
        />
      </mesh>

      <CardStacks />

      {mapId === 'vietnam' ? <VietnamLakeDiorama /> : <InternationalFountainDiorama />}

      {enableDecorProps && (
        <>
          <InstancedTrees mapId={mapId} />
          <DriftingClouds />
        </>
      )}
    </group>
  );
}
