import { clamp } from '@bil/shared';
import { OrbitControls } from '@react-three/drei';
import { type MutableRefObject, useEffect, useRef, useState } from 'react';
import { QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';
import {
  HeroRevealBall,
  LO_TO_HERO_REST_POS,
  LO_TO_HERO_REVEAL_SEC,
  LO_TO_SPIN_DURATION_SEC,
  type LoToAnimState,
  LottoDrumCage,
  LottoStandAndChute,
  RecentBallRail,
} from './_internal/LoToDrumParts';
import { DirectionRing3D } from './DirectionRing3D';
import { computeLoToDrumSpinAngle } from './loToMotion';
import { ResponsiveTableCameraRig, type TableCameraShakeState } from './ResponsiveTableCameraRig';
import { type TabletopPerfStats, TabletopStage } from './TabletopStage';
import { TabletopSurface } from './TabletopSurface';
import { TabletopVfx } from './TabletopVfx';
import { advanceTimedList } from './tabletopInstanceUtils';
import { TabletopLightingRig } from './tabletopLighting';

const CAM_POS: [number, number, number] = [0, 7.4, 11.8];
const CAM_TARGET: [number, number, number] = [0, 0.4, 1.1];
const PORTRAIT_TARGET: [number, number, number] = [0, 0.35, 0.55];

/** Props for the festive 3D Lô Tô Hội Xuân rotary drum, reveal ball, and called-ball rail stage. */
export interface LoToStage3DProps {
  quality: QualityTier;
  lastNumber: number | null;
  calledNumbers: readonly number[];
  remainingCount: number;
  isHot?: boolean;
  winnerId?: string | null;
  winningRow?: readonly number[];
  drawNonce?: number;
  falseKinhNonce?: number;
  wonNonce?: number;
  canDraw?: boolean;
  paused?: boolean;
  onClickDrum?: () => void;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
}

function createInitialLoToAnim(): LoToAnimState {
  return {
    drumBaseAngle: 0,
    drumAngle: 0,
    spinAge: LO_TO_SPIN_DURATION_SEC,
    spinning: false,
    heroAge: LO_TO_HERO_REVEAL_SEC,
    heroRevealing: false,
    idleTime: 0,
    burstRings: [],
    confetti: [],
  };
}

function advanceLoToAnim(anim: LoToAnimState, deltaSec: number): void {
  const dt = clamp(deltaSec, 0, 0.08);
  anim.idleTime += dt;
  if (anim.spinning) {
    anim.spinAge += dt;
    anim.drumAngle = computeLoToDrumSpinAngle(
      anim.spinAge,
      LO_TO_SPIN_DURATION_SEC,
      anim.drumBaseAngle,
    );
    if (anim.spinAge >= LO_TO_SPIN_DURATION_SEC) {
      anim.spinning = false;
      anim.drumBaseAngle = anim.drumAngle;
    }
  }
  if (anim.heroRevealing) {
    anim.heroAge += dt;
    if (anim.heroAge >= LO_TO_HERO_REVEAL_SEC) {
      anim.heroRevealing = false;
    }
  }
  advanceTimedList(anim.burstRings, dt);
  advanceTimedList(anim.confetti, dt);
}

function hasLoToMotion(anim: LoToAnimState, shake: TableCameraShakeState): boolean {
  return (
    anim.spinning ||
    anim.heroRevealing ||
    anim.burstRings.length > 0 ||
    anim.confetti.length > 0 ||
    shake.age < shake.duration
  );
}

function LoToSceneContent({
  stage,
  animRef,
  shakeRef,
}: {
  stage: LoToStage3DProps;
  animRef: MutableRefObject<LoToAnimState>;
  shakeRef: MutableRefObject<TableCameraShakeState>;
}) {
  const preset = QUALITY_PRESETS[stage.quality];
  const [maxDist, setMaxDist] = useState(16);
  const ringColor = stage.winnerId ? '#fde047' : stage.isHot ? '#f59e0b' : '#fbbf24';
  const vfx = () => ({
    coinArcs: [],
    burstRings: animRef.current.burstRings,
    confetti: animRef.current.confetti,
  });

  return (
    <>
      <TabletopLightingRig {...preset} shadowExtent={7.2} theme="crimson" />
      <TabletopSurface width={9.0} depth={6.2} feltColor="#7a1b17" brassTrim />
      <LottoStandAndChute />
      <LottoDrumCage
        remainingCount={stage.remainingCount}
        canDraw={Boolean(stage.canDraw)}
        animRef={animRef}
        onClickDrum={stage.onClickDrum}
      />
      <mesh
        position={[LO_TO_HERO_REST_POS[0], 0.1, LO_TO_HERO_REST_POS[2]]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.72, 0.86, 0.2, 24]} />
        <meshStandardMaterial color="#5c1712" roughness={0.34} metalness={0.22} />
      </mesh>
      <group position={[LO_TO_HERO_REST_POS[0], 0.19, LO_TO_HERO_REST_POS[2]]}>
        <DirectionRing3D
          radius={0.86}
          color={ringColor}
          direction={1}
          pulseIntensity={stage.isHot || stage.winnerId ? 1.45 : 0.85}
        />
      </group>
      <HeroRevealBall lastNumber={stage.lastNumber} animRef={animRef} />
      <RecentBallRail calledNumbers={stage.calledNumbers} winningRow={stage.winningRow ?? []} />
      <TabletopVfx enabled={preset.enableParticles} surfaceY={0.22} getVfxState={vfx} />
      <ResponsiveTableCameraRig
        basePosition={CAM_POS}
        baseTarget={CAM_TARGET}
        portraitTarget={PORTRAIT_TARGET}
        fov={38}
        fitHalfWidth={4.2}
        minMaxDistance={18}
        shakeRef={shakeRef}
        onMaxDistanceChange={setMaxDist}
      />
      <OrbitControls
        makeDefault
        target={CAM_TARGET}
        enableDamping
        minDistance={5.2}
        maxDistance={maxDist}
        minPolarAngle={0.38}
        maxPolarAngle={Math.PI / 2.15}
      />
    </>
  );
}

function applyLoToStageEvents(
  anim: LoToAnimState,
  shake: TableCameraShakeState,
  drawChanged: boolean,
  falseChanged: boolean,
  wonChanged: boolean,
  wonSeed: number,
): void {
  if (drawChanged) {
    anim.drumBaseAngle = anim.drumAngle;
    anim.spinAge = 0;
    anim.spinning = true;
    anim.heroAge = 0;
    anim.heroRevealing = true;
    anim.burstRings.push({
      position: [LO_TO_HERO_REST_POS[0], 0.25, LO_TO_HERO_REST_POS[2]],
      color: '#fde047',
      age: 0,
      duration: 0.72,
    });
  }
  if (falseChanged) {
    shake.age = 0;
    shake.duration = 0.44;
    shake.intensity = 0.22;
    anim.burstRings.push({
      position: [LO_TO_HERO_REST_POS[0], 0.25, LO_TO_HERO_REST_POS[2]],
      color: '#f43f5e',
      age: 0,
      duration: 0.75,
    });
  }
  if (wonChanged) {
    anim.confetti.push({
      origin: [LO_TO_HERO_REST_POS[0], 0.9, LO_TO_HERO_REST_POS[2]],
      seed: wonSeed * 97 + 13,
      age: 0,
      duration: 2.0,
      count: 48,
    });
  }
}

/** Festive Tết 3D Lô Tô stage featuring a rotating brass drum cage, hero reveal ball, and called-ball rail. */
export function LoToStage3D(props: LoToStage3DProps) {
  const animRef = useRef<LoToAnimState>(createInitialLoToAnim());
  const shakeRef = useRef<TableCameraShakeState>({ age: 1, duration: 0.4, intensity: 0 });
  const requestRenderRef = useRef<() => void>(() => {});
  const prevRef = useRef({
    drawNonce: props.drawNonce ?? 0,
    lastNumber: props.lastNumber,
    falseKinhNonce: props.falseKinhNonce ?? 0,
    wonNonce: props.wonNonce ?? 0,
  });

  useEffect(() => {
    const prev = prevRef.current;
    const nextDraw = props.drawNonce ?? 0;
    const nextFalse = props.falseKinhNonce ?? 0;
    const nextWon = props.wonNonce ?? 0;
    const drawChanged =
      nextDraw !== prev.drawNonce ||
      (props.lastNumber !== null && props.lastNumber !== prev.lastNumber);
    applyLoToStageEvents(
      animRef.current,
      shakeRef.current,
      drawChanged,
      nextFalse !== prev.falseKinhNonce,
      nextWon !== prev.wonNonce,
      nextWon,
    );
    prevRef.current = {
      drawNonce: nextDraw,
      lastNumber: props.lastNumber,
      falseKinhNonce: nextFalse,
      wonNonce: nextWon,
    };
    requestRenderRef.current();
  }, [props.drawNonce, props.lastNumber, props.falseKinhNonce, props.wonNonce]);

  return (
    <TabletopStage
      quality={props.quality}
      camera={{ position: [...CAM_POS], fov: 38, near: 0.4, far: 60 }}
      paused={props.paused}
      hasActiveMotion={() => hasLoToMotion(animRef.current, shakeRef.current)}
      onTick={(dt) => advanceLoToAnim(animRef.current, dt)}
      invalidateDeps={[
        props.lastNumber,
        props.calledNumbers.length,
        props.remainingCount,
        props.isHot,
        props.winnerId,
        props.canDraw,
      ]}
      statsGetterRef={props.statsGetterRef}
      requestRenderRef={requestRenderRef}
    >
      <LoToSceneContent stage={props} animRef={animRef} shakeRef={shakeRef} />
    </TabletopStage>
  );
}
