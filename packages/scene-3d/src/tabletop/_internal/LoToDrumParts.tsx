import { clamp } from '@bil/shared';
import { useFrame } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  computeLoToHeroBallPose,
  computeLoToInnerBallPose,
  computeLoToRailSlotPosition,
  getLoToBallPalette,
  LO_TO_DRUM_LENGTH,
  LO_TO_DRUM_RADIUS,
  LO_TO_INNER_BALL_RADIUS,
} from '../loToMotion';
import { createLoToBallTexture, type LoToBallTextureBundle } from '../loToTextures';
import type { TabletopBurstRingSpec, TabletopConfettiSpec } from '../TabletopVfx';
import { writePoseInstanceMatrix } from '../tabletopInstanceUtils';

export const LO_TO_DRUM_POS: readonly [number, number, number] = [-1.15, 1.38, -0.45];
export const LO_TO_CHUTE_ORIGIN: readonly [number, number, number] = [-0.25, 0.92, -0.15];
export const LO_TO_HERO_REST_POS: readonly [number, number, number] = [1.45, 0.96, -0.2];
export const LO_TO_SPIN_DURATION_SEC = 1.05;
export const LO_TO_HERO_REVEAL_SEC = 0.65;

const CAGE_BAR_COUNT = 16;
const MAX_INNER_BALLS = 36;
const MAX_RAIL_BALLS = 8;
const RAIL_BALL_RADIUS = 0.24;
const HERO_BALL_RADIUS = 0.56;

export interface LoToAnimState {
  drumBaseAngle: number;
  drumAngle: number;
  spinAge: number;
  spinning: boolean;
  heroAge: number;
  heroRevealing: boolean;
  idleTime: number;
  burstRings: TabletopBurstRingSpec[];
  confetti: TabletopConfettiSpec[];
}

export function LottoStandAndChute() {
  return (
    <group position={[LO_TO_DRUM_POS[0], 0, LO_TO_DRUM_POS[2]]}>
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.35, 0.16, 1.48]} />
        <meshStandardMaterial color="#5c1712" roughness={0.42} metalness={0.12} />
      </mesh>
      {([-0.92, 0.92] as const).map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.72, -0.32]} rotation={[0.32, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.14, 1.45, 0.16]} />
            <meshStandardMaterial color="#7f1d1d" roughness={0.36} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0.72, 0.32]} rotation={[-0.32, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.14, 1.45, 0.16]} />
            <meshStandardMaterial color="#7f1d1d" roughness={0.36} metalness={0.1} />
          </mesh>
          <mesh position={[0, LO_TO_DRUM_POS[1], 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.13, 0.13, 0.2, 16]} />
            <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.82} />
          </mesh>
        </group>
      ))}
      <mesh position={[1.48, 0.62, 0.22]} rotation={[0, 0, -0.34]} castShadow receiveShadow>
        <boxGeometry args={[1.65, 0.07, 0.44]} />
        <meshStandardMaterial color="#b45309" roughness={0.32} metalness={0.72} />
      </mesh>
    </group>
  );
}

export function LottoDrumCage({
  remainingCount,
  canDraw,
  animRef,
  onClickDrum,
}: {
  remainingCount: number;
  canDraw: boolean;
  animRef: MutableRefObject<LoToAnimState>;
  onClickDrum?: () => void;
}) {
  const cageGroupRef = useRef<THREE.Group>(null);
  const barsRef = useRef<THREE.InstancedMesh>(null);
  const ballsRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);
  const hoveredRef = useRef(false);

  const visibleInnerCount = clamp(
    Math.ceil((remainingCount / 90) * MAX_INNER_BALLS),
    0,
    MAX_INNER_BALLS,
  );

  useEffect(
    () => () => {
      if (hoveredRef.current) {
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
      }
    },
    [],
  );

  useEffect(() => {
    const mesh = barsRef.current;
    if (!mesh) return;
    for (let i = 0; i < CAGE_BAR_COUNT; i++) {
      const theta = (i / CAGE_BAR_COUNT) * Math.PI * 2;
      const y = Math.cos(theta) * LO_TO_DRUM_RADIUS;
      const z = Math.sin(theta) * LO_TO_DRUM_RADIUS;
      writePoseInstanceMatrix(mesh, i, [0, y, z], [0, 0, Math.PI / 2], 1, dummy);
    }
    mesh.count = CAGE_BAR_COUNT;
    mesh.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useEffect(() => {
    const mesh = ballsRef.current;
    if (!mesh) return;
    for (let i = 0; i < visibleInnerCount; i++) {
      colorObj.set(getLoToBallPalette(i * 15 + 1).baseHex);
      mesh.setColorAt(i, colorObj);
    }
    mesh.count = visibleInnerCount;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [visibleInnerCount, colorObj]);

  useFrame(() => {
    const anim = animRef.current;
    if (cageGroupRef.current) {
      cageGroupRef.current.rotation.x = anim.drumAngle;
    }
    const mesh = ballsRef.current;
    if (!mesh || visibleInnerCount === 0) return;
    for (let i = 0; i < visibleInnerCount; i++) {
      const pose = computeLoToInnerBallPose(i, visibleInnerCount, anim.drumAngle);
      writePoseInstanceMatrix(mesh, i, pose.position, pose.rotation, pose.scale, dummy);
    }
    mesh.count = visibleInnerCount;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group
      position={LO_TO_DRUM_POS}
      onClick={(e) => {
        if (!canDraw || !onClickDrum) return;
        e.stopPropagation();
        onClickDrum();
      }}
      onPointerOver={(e) => {
        if (!canDraw) return;
        e.stopPropagation();
        hoveredRef.current = true;
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        if (!hoveredRef.current) return;
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
      }}
    >
      <group ref={cageGroupRef}>
        {([-LO_TO_DRUM_LENGTH * 0.5, LO_TO_DRUM_LENGTH * 0.5] as const).map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[LO_TO_DRUM_RADIUS, 0.045, 10, 32]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.22} metalness={0.88} />
          </mesh>
        ))}
        <instancedMesh ref={barsRef} args={[undefined, undefined, CAGE_BAR_COUNT]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, LO_TO_DRUM_LENGTH, 6]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.26} metalness={0.85} />
        </instancedMesh>
        <mesh position={[LO_TO_DRUM_LENGTH * 0.5 + 0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.036, 0.036, 0.44, 10]} />
          <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.85} />
        </mesh>
        <mesh position={[LO_TO_DRUM_LENGTH * 0.5 + 0.36, 0.24, 0]}>
          <boxGeometry args={[0.05, 0.48, 0.07]} />
          <meshStandardMaterial color="#b45309" roughness={0.3} metalness={0.82} />
        </mesh>
        <mesh position={[LO_TO_DRUM_LENGTH * 0.5 + 0.48, 0.46, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.22, 10]} />
          <meshStandardMaterial color="#5c1712" roughness={0.42} metalness={0.12} />
        </mesh>
      </group>
      <instancedMesh ref={ballsRef} args={[undefined, undefined, MAX_INNER_BALLS]}>
        <sphereGeometry args={[LO_TO_INNER_BALL_RADIUS, 12, 10]} />
        <meshStandardMaterial roughness={0.18} metalness={0.08} />
      </instancedMesh>
    </group>
  );
}

export function HeroRevealBall({
  lastNumber,
  animRef,
}: {
  lastNumber: number | null;
  animRef: MutableRefObject<LoToAnimState>;
}) {
  const ballRef = useRef<THREE.Mesh>(null);
  const bundle = useMemo(
    () => (lastNumber !== null ? createLoToBallTexture(lastNumber, 512, 256) : null),
    [lastNumber],
  );

  useEffect(() => () => bundle?.dispose(), [bundle]);

  useFrame(() => {
    const mesh = ballRef.current;
    if (!mesh || lastNumber === null) return;
    const anim = animRef.current;
    const pose = computeLoToHeroBallPose(
      anim.heroAge,
      LO_TO_HERO_REVEAL_SEC,
      LO_TO_CHUTE_ORIGIN,
      LO_TO_HERO_REST_POS,
      anim.idleTime,
    );
    mesh.position.set(pose.position[0], pose.position[1], pose.position[2]);
    mesh.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]);
    mesh.scale.setScalar(pose.scale);
  });

  if (lastNumber === null || !bundle) return null;

  return (
    <mesh ref={ballRef} position={LO_TO_HERO_REST_POS} castShadow receiveShadow>
      <sphereGeometry args={[HERO_BALL_RADIUS, 28, 20]} />
      <meshStandardMaterial map={bundle.texture} roughness={0.16} metalness={0.08} />
    </mesh>
  );
}

function RecentBallItem({
  ballNumber,
  position,
  isNewest,
  isWinning,
  texture,
}: {
  ballNumber: number;
  position: readonly [number, number, number];
  isNewest: boolean;
  isWinning: boolean;
  texture: THREE.CanvasTexture;
}) {
  const scale = isWinning ? 1.18 : isNewest ? 1.1 : 1;
  return (
    <mesh
      key={ballNumber}
      position={[position[0], position[1], position[2]]}
      rotation={[-0.56, 0, 0]}
      scale={scale}
      castShadow
    >
      <sphereGeometry args={[RAIL_BALL_RADIUS, 20, 14]} />
      <meshStandardMaterial
        map={texture}
        roughness={0.2}
        metalness={0.06}
        emissive={isWinning ? '#fde047' : '#000000'}
        emissiveIntensity={isWinning ? 0.32 : 0}
      />
    </mesh>
  );
}

export function RecentBallRail({
  calledNumbers,
  winningRow,
}: {
  calledNumbers: readonly number[];
  winningRow: readonly number[];
}) {
  const recent = useMemo(
    () => [...calledNumbers].slice(-MAX_RAIL_BALLS).reverse(),
    [calledNumbers],
  );
  const winningSet = useMemo(() => new Set(winningRow), [winningRow]);
  const texCacheRef = useRef<Map<number, LoToBallTextureBundle>>(new Map());

  const bundles = useMemo(() => {
    const cache = texCacheRef.current;
    const keep = new Set(recent);
    for (const [num, b] of cache) {
      if (!keep.has(num)) {
        b.dispose();
        cache.delete(num);
      }
    }
    return recent.map((num) => {
      let existing = cache.get(num);
      if (!existing) {
        existing = createLoToBallTexture(num, 256, 128);
        cache.set(num, existing);
      }
      return { num, texture: existing.texture };
    });
  }, [recent]);

  useEffect(
    () => () => {
      for (const b of texCacheRef.current.values()) b.dispose();
      texCacheRef.current.clear();
    },
    [],
  );

  return (
    <group>
      <mesh position={[0, 0.08, 1.18]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 0.16, 0.66]} />
        <meshStandardMaterial color="#4a1410" roughness={0.4} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.16, 1.48]} castShadow>
        <boxGeometry args={[5.46, 0.06, 0.08]} />
        <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.82} />
      </mesh>
      {bundles.map((item, idx) => (
        <RecentBallItem
          key={item.num}
          ballNumber={item.num}
          position={computeLoToRailSlotPosition(idx, bundles.length)}
          isNewest={idx === 0}
          isWinning={winningSet.has(item.num)}
          texture={item.texture}
        />
      ))}
    </group>
  );
}
