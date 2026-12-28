import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { writePoseInstanceMatrix } from './tabletopInstanceUtils';
import {
  computeBurstRingTransform,
  computeCoinArcInstance,
  computeConfettiInstance,
  TABLETOP_CONFETTI_PALETTE,
} from './tabletopVfxMath';

/** Active parabolic coin arc between two world-space anchors. */
export interface TabletopCoinArcSpec {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  count: number;
  age: number;
  duration: number;
  arcHeight?: number;
}

/** Active expanding burst ring at a world-space anchor. */
export interface TabletopBurstRingSpec {
  position: readonly [number, number, number];
  color: string;
  age: number;
  duration: number;
}

/** Active ballistic confetti burst originating from a world-space anchor. */
export interface TabletopConfettiSpec {
  origin: readonly [number, number, number];
  seed: number;
  age: number;
  duration: number;
  count?: number;
}

/** Frame-sampled VFX snapshot consumed by TabletopVfx without React re-renders. */
export interface TabletopVfxSnapshot {
  coinArcs: readonly TabletopCoinArcSpec[];
  burstRings: readonly TabletopBurstRingSpec[];
  confetti: readonly TabletopConfettiSpec[];
}

/** Props for the reusable instanced tabletop VFX renderer. */
export interface TabletopVfxProps {
  enabled: boolean;
  surfaceY?: number;
  maxCoins?: number;
  maxConfetti?: number;
  getVfxState: () => TabletopVfxSnapshot;
}

const MAX_VFX_DEFAULT_COINS = 36;

function clearTabletopVfx(
  ring: THREE.Mesh | null,
  coins: THREE.InstancedMesh | null,
  confetti: THREE.InstancedMesh | null,
): void {
  if (ring) ring.visible = false;
  if (coins) coins.count = 0;
  if (confetti) confetti.count = 0;
}

function writeTabletopCoinArcs(
  mesh: THREE.InstancedMesh | null,
  arcs: readonly TabletopCoinArcSpec[],
  maxCoins: number,
  elapsedTime: number,
  dummy: THREE.Object3D,
): void {
  if (!mesh) return;
  let coinIdx = 0;
  for (const arc of arcs) {
    for (let i = 0; i < arc.count && coinIdx < maxCoins; i++) {
      const pose = computeCoinArcInstance({
        from: arc.from,
        to: arc.to,
        age: arc.age,
        duration: arc.duration,
        index: i,
        elapsedTime,
        arcHeight: arc.arcHeight,
      });
      if (!pose) continue;
      writePoseInstanceMatrix(mesh, coinIdx++, pose.position, pose.rotation, pose.scale, dummy);
    }
  }
  mesh.count = coinIdx;
  if (coinIdx > 0) mesh.instanceMatrix.needsUpdate = true;
}

function writeTabletopConfetti(
  mesh: THREE.InstancedMesh | null,
  bursts: readonly TabletopConfettiSpec[],
  surfaceY: number,
  maxConfetti: number,
  dummy: THREE.Object3D,
  colorObj: THREE.Color,
): void {
  if (!mesh) return;
  let cIdx = 0;
  for (const burst of bursts) {
    const perBurst = burst.count ?? 24;
    for (let i = 0; i < perBurst && cIdx < maxConfetti; i++) {
      const pose = computeConfettiInstance({
        origin: burst.origin,
        age: burst.age,
        duration: burst.duration,
        index: i,
        seed: burst.seed,
        surfaceY,
        paletteSize: TABLETOP_CONFETTI_PALETTE.length,
      });
      writePoseInstanceMatrix(mesh, cIdx, pose.position, pose.rotation, pose.scale, dummy);
      colorObj.set(TABLETOP_CONFETTI_PALETTE[pose.paletteIndex]!);
      mesh.setColorAt(cIdx, colorObj);
      cIdx++;
    }
  }
  mesh.count = cIdx;
  if (cIdx <= 0) return;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function writeTabletopBurstRing(
  ring: THREE.Mesh | null,
  ringMat: THREE.MeshBasicMaterial | null,
  bursts: readonly TabletopBurstRingSpec[],
  surfaceY: number,
): void {
  if (!ring || !ringMat) return;
  const latest = bursts[bursts.length - 1];
  if (!latest) {
    ring.visible = false;
    return;
  }
  const xf = computeBurstRingTransform(latest.age, latest.duration);
  ring.visible = true;
  ring.position.set(latest.position[0], surfaceY + xf.yOffset, latest.position[2]);
  ring.scale.setScalar(xf.scale);
  ringMat.color.set(latest.color);
  ringMat.opacity = xf.opacity;
}

/** Reusable instanced gold coin arcs, burst rings, and celebration confetti VFX layer for 3D tabletop games. */
export function TabletopVfx({
  enabled,
  surfaceY = 0,
  maxCoins = MAX_VFX_DEFAULT_COINS,
  maxConfetti = 96,
  getVfxState,
}: TabletopVfxProps) {
  const burstRingRef = useRef<THREE.Mesh>(null);
  const burstRingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const coinInstRef = useRef<THREE.InstancedMesh>(null);
  const confettiInstRef = useRef<THREE.InstancedMesh>(null);

  const geos = useMemo(
    () => ({
      coin: new THREE.CylinderGeometry(0.11, 0.11, 0.032, 12),
      confetti: new THREE.BoxGeometry(0.08, 0.015, 0.05),
      ring: new THREE.RingGeometry(0.35, 0.48, 28),
    }),
    [],
  );
  const coinMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.88, roughness: 0.16 }),
    [],
  );
  const confettiMat = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }),
    [],
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    return () => {
      geos.coin.dispose();
      geos.confetti.dispose();
      geos.ring.dispose();
      coinMat.dispose();
      confettiMat.dispose();
    };
  }, [geos, coinMat, confettiMat]);

  useFrame(({ clock }) => {
    if (!enabled) {
      clearTabletopVfx(burstRingRef.current, coinInstRef.current, confettiInstRef.current);
      return;
    }
    const snap = getVfxState();
    writeTabletopBurstRing(
      burstRingRef.current,
      burstRingMatRef.current,
      snap.burstRings,
      surfaceY,
    );
    writeTabletopCoinArcs(coinInstRef.current, snap.coinArcs, maxCoins, clock.elapsedTime, dummy);
    writeTabletopConfetti(
      confettiInstRef.current,
      snap.confetti,
      surfaceY,
      maxConfetti,
      dummy,
      colorObj,
    );
  });

  if (!enabled) return null;

  return (
    <group>
      <mesh ref={burstRingRef} geometry={geos.ring} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial
          ref={burstRingMatRef}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <instancedMesh
        ref={coinInstRef}
        args={[geos.coin, coinMat, maxCoins]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={confettiInstRef}
        args={[geos.confetti, confettiMat, maxConfetti]}
        frustumCulled={false}
      />
    </group>
  );
}
