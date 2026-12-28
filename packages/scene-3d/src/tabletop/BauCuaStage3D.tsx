import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import { QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';
import { type BauCuaAnimRefState, BauCuaPlateAndBowl } from './_internal/BauCuaPlateAndBowl';
import {
  BAU_CUA_DICE_REST_POSITIONS,
  BAU_CUA_DICE_REST_YAWS,
  BAU_CUA_DIE_SIZE,
  BAU_CUA_MASCOT_ORDER,
  BAU_CUA_PLATE_POS,
  BAU_CUA_SURFACE_Y,
  BAU_CUA_ZONE_DEPTH,
  BAU_CUA_ZONE_POSITIONS,
  BAU_CUA_ZONE_WIDTH,
} from './_internal/bauCuaMotion';
import { createBauCuaDiceAtlasMaterial, createBauCuaZoneTexture } from './_internal/bauCuaTextures';
import { ChipStack3D, type ChipStackEntry } from './ChipStack3D';
import { Dice3D } from './Dice3D';
import { createTileGlowMaterial } from './glowShaders';
import { ResponsiveTableCameraRig } from './ResponsiveTableCameraRig';
import { type TabletopPerfStats, TabletopStage } from './TabletopStage';
import { TabletopSurface } from './TabletopSurface';
import { TabletopVfx, type TabletopVfxSnapshot } from './TabletopVfx';
import { advanceTimedList } from './tabletopInstanceUtils';
import { TabletopLightingRig } from './tabletopLighting';

const BAU_CUA_CAMERA_POS: [number, number, number] = [0, 9.6, 8.2];
const BAU_CUA_CAMERA_TARGET: [number, number, number] = [0, 0.05, 0.85];
const BAU_CUA_PORTRAIT_TARGET: [number, number, number] = [0, 0.05, 0.7];
const BAU_CUA_CAMERA_FOV = 39;

/** Mascot union key for the Bầu Cua Tôm Cá 3D parlor stage. */
export type BauCuaMascotKey = 'bau' | 'cua' | 'tom' | 'ca' | 'ga' | 'nai';

/** Props for the festive 3D Bầu Cua Tôm Cá parlor stage with ceramic plate, shaker bowl, mascot dice, chip stacks, and VFX. */
export interface BauCuaStage3DProps {
  quality: QualityTier;
  phase: 'BETTING' | 'SHAKING' | 'REVEALED';
  dice: readonly [BauCuaMascotKey, BauCuaMascotKey, BauCuaMascotKey];
  betsByMascot: Partial<Record<BauCuaMascotKey, number>>;
  winningMascots?: readonly BauCuaMascotKey[];
  labels?: Partial<Record<BauCuaMascotKey, string>>;
  canBet?: boolean;
  shakeNonce?: number;
  paused?: boolean;
  onSelectMascot?: (mascot: BauCuaMascotKey) => void;
  onRequestShake?: () => void;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
}

function advanceBauCuaTimers(anim: BauCuaAnimRefState, deltaSec: number): void {
  const dt = Math.min(deltaSec, 0.08);
  anim.shakeAge = Math.min(anim.shakeDuration, anim.shakeAge + dt);
  anim.diceRollAge = Math.min(anim.diceRollDuration, anim.diceRollAge + dt);
  if (anim.coinArcs.length > 0) advanceTimedList(anim.coinArcs, dt);
  if (anim.confetti.length > 0) advanceTimedList(anim.confetti, dt);
}

function hasActiveBauCuaMotion(
  anim: BauCuaAnimRefState,
  phase: BauCuaStage3DProps['phase'],
): boolean {
  const targetOpen = phase === 'REVEALED' ? 1 : 0;
  return (
    Math.abs(anim.openProgress - targetOpen) > 0.003 ||
    anim.shakeAge < anim.shakeDuration ||
    anim.diceRollAge < anim.diceRollDuration ||
    anim.coinArcs.length > 0 ||
    anim.confetti.length > 0 ||
    anim.dragPeek > 0.002
  );
}

function BauCuaBettingMat({
  winningSet,
  labels,
  canBet,
  onSelectMascot,
}: {
  winningSet: ReadonlySet<BauCuaMascotKey>;
  labels?: Partial<Record<BauCuaMascotKey, string>>;
  canBet: boolean;
  onSelectMascot?: (mascot: BauCuaMascotKey) => void;
}) {
  const { invalidate } = useThree();
  const labelKey = BAU_CUA_MASCOT_ORDER.map((m) => labels?.[m] ?? '').join('|');
  const zoneBundles = useMemo(() => {
    const parsed = labelKey.split('|');
    return BAU_CUA_MASCOT_ORDER.map((m, idx) => ({
      mascot: m,
      bundle: createBauCuaZoneTexture(m, parsed[idx] || undefined),
    }));
  }, [labelKey]);

  const glowMat = useMemo(() => createTileGlowMaterial('#fde047', 1.1), []);

  useEffect(() => {
    return () => {
      for (const entry of zoneBundles) entry.bundle.dispose();
      glowMat.dispose();
    };
  }, [zoneBundles, glowMat]);

  useFrame(({ clock }) => {
    glowMat.uniforms.uTime!.value = clock.elapsedTime;
  });

  return (
    <group>
      {zoneBundles.map(({ mascot, bundle }) => {
        const pos = BAU_CUA_ZONE_POSITIONS[mascot];
        const isWinner = winningSet.has(mascot);
        return (
          <group key={mascot} position={[pos[0], pos[1], pos[2]]}>
            <mesh
              receiveShadow
              castShadow
              onClick={(e) => {
                e.stopPropagation();
                if (canBet) onSelectMascot?.(mascot);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                if (!canBet) return;
                document.body.style.cursor = 'pointer';
                invalidate();
              }}
              onPointerOut={() => {
                if (!canBet) return;
                document.body.style.cursor = 'auto';
                invalidate();
              }}
            >
              <boxGeometry args={[BAU_CUA_ZONE_WIDTH, 0.036, BAU_CUA_ZONE_DEPTH]} />
              <meshStandardMaterial map={bundle.texture} roughness={0.68} metalness={0.04} />
            </mesh>
            {isWinner && (
              <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} material={glowMat}>
                <planeGeometry args={[BAU_CUA_ZONE_WIDTH + 0.14, BAU_CUA_ZONE_DEPTH + 0.14]} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function BauCuaSceneContent({
  quality,
  phase,
  dice,
  betsByMascot,
  winningMascots,
  labels,
  canBet,
  animRef,
  onSelectMascot,
  onRequestShake,
}: {
  quality: QualityTier;
  phase: BauCuaStage3DProps['phase'];
  dice: BauCuaStage3DProps['dice'];
  betsByMascot: BauCuaStage3DProps['betsByMascot'];
  winningMascots: readonly BauCuaMascotKey[];
  labels?: Partial<Record<BauCuaMascotKey, string>>;
  canBet: boolean;
  animRef: MutableRefObject<BauCuaAnimRefState>;
  onSelectMascot?: (mascot: BauCuaMascotKey) => void;
  onRequestShake?: () => void;
}) {
  const preset = QUALITY_PRESETS[quality];
  const diceBundle = useMemo(() => createBauCuaDiceAtlasMaterial(), []);
  const [draggingBowl, setDraggingBowl] = useState(false);
  const [maxDistance, setMaxDistance] = useState(18);

  useEffect(() => {
    return () => {
      diceBundle.dispose();
    };
  }, [diceBundle]);

  const chipStacks = useMemo<ChipStackEntry[]>(() => {
    return BAU_CUA_MASCOT_ORDER.map((mascot) => {
      const zone = BAU_CUA_ZONE_POSITIONS[mascot];
      return {
        id: mascot,
        position: [zone[0] + 0.62, zone[1] + 0.02, zone[2] - 0.36] as const,
        amount: betsByMascot[mascot] ?? 0,
      };
    });
  }, [betsByMascot]);

  const winningSet = useMemo(() => new Set(winningMascots), [winningMascots]);
  const diceValues = useMemo(
    () => dice.map((m) => Math.max(1, BAU_CUA_MASCOT_ORDER.indexOf(m) + 1)),
    [dice],
  );

  return (
    <>
      <TabletopLightingRig
        shadows={preset.shadows}
        shadowMapSize={preset.shadowMapSize}
        theme="crimson"
        enableIbl={preset.enableIbl}
        enableAtmosphere={preset.enableAtmosphere}
        shadowExtent={6.5}
      />

      <TabletopSurface
        width={7.4}
        depth={7.8}
        surfaceY={BAU_CUA_SURFACE_Y}
        feltColor="#7a1b17"
        frameWidth={0.44}
        frameHeight={0.28}
        brassTrim
      />

      <Dice3D
        count={3}
        dieSize={BAU_CUA_DIE_SIZE}
        restPositions={BAU_CUA_DICE_REST_POSITIONS}
        restYaws={BAU_CUA_DICE_REST_YAWS}
        material={diceBundle.material}
        surfaceY={BAU_CUA_SURFACE_Y + 0.08}
        maxBounceHeight={0.22}
        swayAmplitude={0.05}
        rollSlideZ={-0.08}
        shadowEnabled={preset.shadows}
        getMotion={() => {
          const anim = animRef.current;
          return {
            values: diceValues,
            rolling: anim.diceRollAge < anim.diceRollDuration,
            progress: anim.diceRollDuration > 0 ? anim.diceRollAge / anim.diceRollDuration : 1,
          };
        }}
      />

      <BauCuaPlateAndBowl
        phase={phase}
        animRef={animRef}
        onRequestShake={onRequestShake}
        onDraggingChange={setDraggingBowl}
      />

      <BauCuaBettingMat
        winningSet={winningSet}
        labels={labels}
        canBet={canBet}
        onSelectMascot={onSelectMascot}
      />

      <ChipStack3D
        stacks={chipStacks}
        surfaceY={BAU_CUA_SURFACE_Y + 0.038}
        chipRadius={0.18}
        chipHeight={0.044}
      />

      <TabletopVfx
        enabled={preset.enableParticles}
        surfaceY={BAU_CUA_SURFACE_Y + 0.04}
        getVfxState={(): TabletopVfxSnapshot => ({
          coinArcs: animRef.current.coinArcs,
          burstRings: [],
          confetti: animRef.current.confetti,
        })}
      />

      <ResponsiveTableCameraRig
        basePosition={BAU_CUA_CAMERA_POS}
        baseTarget={BAU_CUA_CAMERA_TARGET}
        portraitTarget={BAU_CUA_PORTRAIT_TARGET}
        fov={BAU_CUA_CAMERA_FOV}
        fitHalfWidth={3.9}
        minMaxDistance={16}
        onMaxDistanceChange={setMaxDistance}
      />

      <OrbitControls
        makeDefault
        enabled={!draggingBowl}
        target={BAU_CUA_CAMERA_TARGET}
        enableDamping
        dampingFactor={0.08}
        minDistance={5.2}
        maxDistance={maxDistance}
        minPolarAngle={0.32}
        maxPolarAngle={Math.PI / 2.25}
      />
    </>
  );
}

/** Festive 3D Bầu Cua Tôm Cá parlor stage with ceramic plate, drag-to-peek lacquered bowl, 3 mascot dice, chip stacks, and coin VFX. */
export function BauCuaStage3D({
  quality,
  phase,
  dice,
  betsByMascot,
  winningMascots = [],
  labels,
  canBet = true,
  shakeNonce = 0,
  paused = false,
  onSelectMascot,
  onRequestShake,
  statsGetterRef,
}: BauCuaStage3DProps) {
  const animRef = useRef<BauCuaAnimRefState>({
    openProgress: phase === 'REVEALED' ? 1 : 0,
    shakeAge: 1,
    shakeDuration: 0,
    dragPeek: 0,
    diceRollAge: 1,
    diceRollDuration: 0,
    coinArcs: [],
    confetti: [],
  });
  const requestRenderRef = useRef<() => void>(() => undefined);
  const prevPhaseRef = useRef(phase);
  const prevShakeNonceRef = useRef(shakeNonce);
  const betsByMascotRef = useRef(betsByMascot);
  betsByMascotRef.current = betsByMascot;

  useEffect(() => {
    const anim = animRef.current;
    const enteredShake = phase === 'SHAKING' && prevPhaseRef.current !== 'SHAKING';
    const shakeTriggered = shakeNonce !== prevShakeNonceRef.current;
    if (shakeTriggered || enteredShake) {
      prevShakeNonceRef.current = shakeNonce;
      anim.shakeAge = 0;
      anim.shakeDuration = 0.72;
      anim.diceRollAge = 0;
      anim.diceRollDuration = 0.78;
      requestRenderRef.current();
    }
    if (phase === 'REVEALED' && prevPhaseRef.current !== 'REVEALED' && winningMascots.length > 0) {
      const origin: [number, number, number] = [
        BAU_CUA_PLATE_POS[0],
        BAU_CUA_SURFACE_Y + 0.35,
        BAU_CUA_PLATE_POS[2],
      ];
      const activeBets = betsByMascotRef.current;
      const betWinners = winningMascots.filter((m) => (activeBets[m] ?? 0) > 0);
      const targets = betWinners.length > 0 ? betWinners : winningMascots;
      anim.coinArcs = targets.map((mascot) => ({
        from: origin,
        to: BAU_CUA_ZONE_POSITIONS[mascot],
        count: 6,
        age: 0,
        duration: 0.95,
        arcHeight: 1.5,
      }));
      anim.confetti = [{ origin, seed: shakeNonce * 37 + 11, age: 0, duration: 1.5, count: 28 }];
      requestRenderRef.current();
    }
    prevPhaseRef.current = phase;
  }, [phase, shakeNonce, winningMascots]);

  const invalidateDeps = useMemo(
    () => [quality, phase, dice.join('-'), JSON.stringify(betsByMascot), winningMascots.join('-')],
    [quality, phase, dice, betsByMascot, winningMascots],
  );

  return (
    <TabletopStage
      quality={quality}
      camera={{ position: BAU_CUA_CAMERA_POS, fov: BAU_CUA_CAMERA_FOV, near: 0.5, far: 80 }}
      paused={paused}
      touchAction="none"
      toneMappingExposure={1.0}
      hasActiveMotion={() => hasActiveBauCuaMotion(animRef.current, phase)}
      onTick={(delta) => advanceBauCuaTimers(animRef.current, delta)}
      invalidateDeps={invalidateDeps}
      statsGetterRef={statsGetterRef}
      requestRenderRef={requestRenderRef}
      vignetteBackground="radial-gradient(ellipse at 50% 45%, rgba(254, 215, 130, 0.06) 0%, rgba(25, 8, 7, 0) 58%, rgba(18, 4, 4, 0.42) 100%)"
    >
      <BauCuaSceneContent
        quality={quality}
        phase={phase}
        dice={dice}
        betsByMascot={betsByMascot}
        winningMascots={winningMascots}
        labels={labels}
        canBet={canBet}
        animRef={animRef}
        onSelectMascot={onSelectMascot}
        onRequestShake={onRequestShake}
      />
    </TabletopStage>
  );
}
