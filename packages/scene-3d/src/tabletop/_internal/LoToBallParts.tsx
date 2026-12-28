import { useFrame } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { computeLoToHeroBallPose, computeLoToRailSlotPosition } from '../loToMotion';
import { createLoToBallTexture, type LoToBallTextureBundle } from '../loToTextures';
import type { TabletopBurstRingSpec, TabletopConfettiSpec } from '../TabletopVfx';

/** World origin where revealed Lô Tô hero balls emerge from the chute. */
export const LO_TO_CHUTE_ORIGIN: readonly [number, number, number] = [-0.25, 0.92, -0.15];
/** Resting pedestal coordinates for the latest revealed Lô Tô hero ball. */
export const LO_TO_HERO_REST_POS: readonly [number, number, number] = [1.45, 0.96, -0.2];
/** Reveal transition duration in seconds for a newly drawn Lô Tô hero ball. */
export const LO_TO_HERO_REVEAL_SEC = 0.65;

const MAX_RAIL_BALLS = 8;
const RAIL_BALL_RADIUS = 0.24;
const HERO_BALL_RADIUS = 0.56;

/** Mutable animation state shared across Lô Tô drum, hero ball, and VFX components. */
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

/** Animated hero sphere displaying the most recently drawn Lô Tô number. */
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

/** Wooden and brass display rail showing up to eight recently drawn Lô Tô balls. */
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
