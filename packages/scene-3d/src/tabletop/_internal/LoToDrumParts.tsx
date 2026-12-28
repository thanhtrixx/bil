import { clamp } from '@bil/shared';
import { useFrame } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  computeLoToInnerBallPose,
  getLoToBallPalette,
  LO_TO_DRUM_LENGTH,
  LO_TO_DRUM_RADIUS,
  LO_TO_INNER_BALL_RADIUS,
} from '../loToMotion';
import { writePoseInstanceMatrix } from '../tabletopInstanceUtils';
import {
  HeroRevealBall,
  LO_TO_HERO_REST_POS,
  LO_TO_HERO_REVEAL_SEC,
  type LoToAnimState,
  RecentBallRail,
} from './LoToBallParts';

export {
  HeroRevealBall,
  LO_TO_HERO_REST_POS,
  LO_TO_HERO_REVEAL_SEC,
  type LoToAnimState,
  RecentBallRail,
};

/** World position of the Lô Tô brass drum assembly center. */
export const LO_TO_DRUM_POS: readonly [number, number, number] = [-1.15, 1.38, -0.45];
/** Spin animation duration in seconds when drawing a Lô Tô ball. */
export const LO_TO_SPIN_DURATION_SEC = 1.05;

const CAGE_BAR_COUNT = 16;
const MAX_INNER_BALLS = 36;

/** Decorative wooden A-frame stand and brass chute supporting the Lô Tô drum. */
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

/** Interactive rotating brass Lô Tô cage containing instanced tumbling balls. */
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
