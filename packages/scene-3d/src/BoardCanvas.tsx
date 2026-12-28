import type { GameState, Language } from '@bil/engine';
import { useMemo } from 'react';
import { AnimatedEffects } from './board/AnimatedEffects';
import { BoardMesh } from './board/BoardMesh';
import { CAMERA_PRESETS, CameraRig, type CameraTargetSpec } from './board/CameraRig';
import { CenterDiorama } from './board/CenterDiorama';
import { DiceRig } from './board/DiceRig';
import { InstancedBuildings } from './board/InstancedBuildings';
import { LandmarksLayer } from './board/LandmarksLayer';
import { LightingRig } from './board/LightingRig';
import { PlayerTokens } from './board/PlayerTokens';
import { useAnimationDirector } from './director/animationDirector';
import type { PerfStats } from './harness/debugHarness';
import { QUALITY_PRESETS, type QualityTier } from './quality/qualityConfig';
import { TabletopStage } from './tabletop/TabletopStage';

function hasActive3dMotion(): boolean {
  const dir = useAnimationDirector.getState();
  if (
    dir.isAnimating ||
    dir.dice.rolling ||
    dir.activeHop !== null ||
    dir.vfxBursts.length > 0 ||
    dir.coinArcs.length > 0 ||
    dir.cardFlip !== null ||
    dir.jailAnim !== null ||
    dir.monopolyFlash !== null ||
    dir.celebrationConfetti.length > 0
  ) {
    return true;
  }
  const now = performance.now();
  for (const t of Object.values(dir.buildingPopTimes)) {
    if (now - t < 500) return true;
  }
  return false;
}

/** Props for the root R3F 3D Monopoly board viewport component. */
export interface BoardCanvasProps {
  gameState: GameState;
  language: Language;
  quality: QualityTier;
  selectedTileIndex: number | null;
  highlightedTileIndices?: readonly number[];
  dangerTileIndices?: readonly number[];
  opportunityTileIndices?: readonly number[];
  cameraOverride: CameraTargetSpec | null;
  autoFollowCamera?: boolean;
  paused?: boolean;
  attractMode?: boolean;
  canRollDice?: boolean;
  onRollDice?: () => void;
  onSelectTile: (tileIndex: number) => void;
  statsGetterRef: React.MutableRefObject<() => PerfStats>;
  requestRenderRef?: React.MutableRefObject<() => void>;
}

/** Root React Three Fiber 3D Monopoly board canvas built on TabletopStage with adaptive quality and WebGL recovery. */
export function BoardCanvas({
  gameState,
  language,
  quality,
  selectedTileIndex,
  highlightedTileIndices,
  dangerTileIndices,
  opportunityTileIndices,
  cameraOverride,
  autoFollowCamera = true,
  paused = false,
  attractMode = false,
  canRollDice = false,
  onRollDice,
  onSelectTile,
  statsGetterRef,
  requestRenderRef,
}: BoardCanvasProps) {
  const preset = QUALITY_PRESETS[quality];
  const invalidateDeps = useMemo(
    () => [
      gameState,
      language,
      quality,
      selectedTileIndex,
      highlightedTileIndices,
      dangerTileIndices,
      opportunityTileIndices,
      cameraOverride,
      attractMode,
      canRollDice,
    ],
    [
      gameState,
      language,
      quality,
      selectedTileIndex,
      highlightedTileIndices,
      dangerTileIndices,
      opportunityTileIndices,
      cameraOverride,
      attractMode,
      canRollDice,
    ],
  );

  return (
    <TabletopStage
      quality={quality}
      camera={{ position: CAMERA_PRESETS.overview.pos, fov: 42, near: 0.5, far: 80 }}
      paused={paused}
      attractMode={attractMode}
      toneMappingExposure={0.96}
      hasActiveMotion={hasActive3dMotion}
      onTick={(delta) => useAnimationDirector.getState().tick(delta, gameState)}
      invalidateDeps={invalidateDeps}
      statsGetterRef={statsGetterRef}
      requestRenderRef={requestRenderRef}
    >
      <LightingRig
        shadows={preset.shadows}
        shadowMapSize={preset.shadowMapSize}
        mapId={gameState.mapId}
        enableIbl={preset.enableIbl}
        enableAtmosphere={preset.enableAtmosphere}
      />
      <BoardMesh
        gameState={gameState}
        language={language}
        selectedTileIndex={selectedTileIndex}
        highlightedTileIndices={highlightedTileIndices}
        dangerTileIndices={dangerTileIndices}
        opportunityTileIndices={opportunityTileIndices}
        onSelectTile={onSelectTile}
      />
      <CenterDiorama mapId={gameState.mapId} enableDecorProps={preset.enableDecorProps} />
      <LandmarksLayer mapId={gameState.mapId} />
      <InstancedBuildings gameState={gameState} />
      <PlayerTokens gameState={gameState} />
      <DiceRig canRoll={canRollDice} onRollDice={onRollDice} />
      <AnimatedEffects enabled={preset.enableParticles} gameState={gameState} />
      <CameraRig
        cameraOverride={cameraOverride}
        autoFollowCamera={autoFollowCamera}
        attractMode={attractMode}
      />
    </TabletopStage>
  );
}
