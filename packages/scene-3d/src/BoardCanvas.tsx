import type { GameState, Language } from '@bil/engine';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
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
import { computeBudgetedMaxDpr, QUALITY_PRESETS, type QualityTier } from './quality/qualityConfig';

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

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function shouldRenderFrame(
  elapsedMs: number,
  active: boolean,
  paused: boolean,
  idleFps: number,
): boolean {
  if (active) return elapsedMs >= 15.5;
  if (paused || idleFps <= 0) return false;
  return elapsedMs >= 1000 / idleFps;
}

function SceneTicker({
  gameState,
  language,
  quality,
  selectedTileIndex,
  highlightedTileIndices,
  dangerTileIndices,
  opportunityTileIndices,
  cameraOverride,
  idleFps,
  shadows,
  paused,
  attractMode,
  canRollDice,
  onContextLost,
  onStatsRef,
  requestRenderRef,
}: {
  gameState: GameState;
  language: Language;
  quality: QualityTier;
  selectedTileIndex: number | null;
  highlightedTileIndices?: readonly number[];
  dangerTileIndices?: readonly number[];
  opportunityTileIndices?: readonly number[];
  cameraOverride: CameraTargetSpec | null;
  idleFps: number;
  shadows: boolean;
  paused: boolean;
  attractMode: boolean;
  canRollDice: boolean;
  onContextLost: () => void;
  onStatsRef: React.MutableRefObject<() => PerfStats>;
  requestRenderRef?: React.MutableRefObject<() => void>;
}) {
  const { gl, invalidate } = useThree();
  const hasRenderedRef = useRef(false);
  const lastStatsRef = useRef<PerfStats>({
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
  });

  useEffect(() => {
    const dom = gl.domElement;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onContextLost();
    };
    dom.addEventListener('webglcontextlost', handleContextLost);
    return () => {
      dom.removeEventListener('webglcontextlost', handleContextLost);
    };
  }, [gl, onContextLost]);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;

    onStatsRef.current = () => {
      if (!hasRenderedRef.current) {
        return { drawCalls: 0, triangles: 0, geometries: 0, textures: 0 };
      }
      if (gl.info.render.calls > 0) {
        return {
          drawCalls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
        };
      }
      return lastStatsRef.current;
    };

    if (requestRenderRef) {
      requestRenderRef.current = () => {
        if (shadows) gl.shadowMap.needsUpdate = true;
        invalidate();
      };
    }

    invalidate();

    return () => {
      hasRenderedRef.current = false;
      onStatsRef.current = () => ({ drawCalls: 0, triangles: 0, geometries: 0, textures: 0 });
    };
  }, [gl, shadows, invalidate, onStatsRef, requestRenderRef]);

  // Trigger immediate re-render + shadow refresh on discrete state/UI changes
  useEffect(() => {
    void [
      gameState,
      language,
      quality,
      selectedTileIndex,
      highlightedTileIndices,
      dangerTileIndices,
      opportunityTileIndices,
      cameraOverride,
    ];
    if (shadows) {
      gl.shadowMap.needsUpdate = true;
    }
    invalidate();
  }, [
    gl,
    shadows,
    invalidate,
    gameState,
    language,
    quality,
    selectedTileIndex,
    highlightedTileIndices,
    dangerTileIndices,
    opportunityTileIndices,
    cameraOverride,
  ]);

  // Re-render promptly when attract orbit or clickable dice state toggles
  useEffect(() => {
    void [attractMode, canRollDice];
    invalidate();
  }, [attractMode, canRollDice, invalidate]);

  // Demand-driven adaptive frame driver:
  // - Active animations: 60 FPS + shadow updates
  // - Attract mode (reduced motion off): smooth ~24 FPS without shadow re-renders
  // - Idle visible & !paused: throttled to idleFps (0/15/24 FPS) without shadow re-renders
  // - Paused (modal open) or hidden tab or idleFps=0: 0 FPS (0% GPU)
  useEffect(() => {
    let rafId = 0;
    let lastRenderTime = performance.now();
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const effectiveIdleFps = attractMode && !reducedMotion ? Math.max(idleFps, 24) : idleFps;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      if (isDocumentHidden()) return;

      const active = hasActive3dMotion();
      if (!shouldRenderFrame(now - lastRenderTime, active, paused, effectiveIdleFps)) return;

      lastRenderTime = now;
      if (active && shadows) gl.shadowMap.needsUpdate = true;
      invalidate();
    };

    rafId = requestAnimationFrame(loop);

    const onVisibility = () => {
      if (!isDocumentHidden()) {
        lastRenderTime = 0;
        invalidate();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [gl, shadows, idleFps, paused, attractMode, invalidate]);

  useFrame((_, delta) => {
    hasRenderedRef.current = true;
    if (gl.info.render.calls > 0) {
      lastStatsRef.current = {
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      };
    }
    useAnimationDirector.getState().tick(delta, gameState);
  });

  return null;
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

/** Root React Three Fiber 3D Monopoly board canvas with adaptive quality, demand rendering, and WebGL recovery. */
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
  const [contextLost, setContextLost] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const preset = QUALITY_PRESETS[quality];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const canvasKey = `canvas-${preset.antialias}-${preset.shadows}`;

  useLayoutEffect(() => {
    void canvasKey;
    statsGetterRef.current = () => ({ drawCalls: 0, triangles: 0, geometries: 0, textures: 0 });
  }, [canvasKey, statsGetterRef]);

  const budgetedDpr = useMemo<[number, number]>(
    () => [preset.dpr[0], computeBudgetedMaxDpr(preset, viewport.w, viewport.h)],
    [preset, viewport.w, viewport.h],
  );

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 p-6 text-center text-slate-200">
        <div>
          <p className="text-lg font-semibold">WebGL Context Lost</p>
          <button
            type="button"
            onClick={() => setContextLost(false)}
            className="mt-3 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
          >
            Reload 3D View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <Canvas
        key={canvasKey}
        frameloop="demand"
        style={{ width: '100%', height: '100%', display: 'block' }}
        dpr={budgetedDpr}
        shadows={preset.shadows}
        camera={{ position: CAMERA_PRESETS.overview.pos, fov: 42, near: 0.5, far: 80 }}
        gl={{
          antialias: preset.antialias,
          powerPreference: 'default',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.96,
        }}
      >
        <SceneTicker
          gameState={gameState}
          language={language}
          quality={quality}
          selectedTileIndex={selectedTileIndex}
          highlightedTileIndices={highlightedTileIndices}
          dangerTileIndices={dangerTileIndices}
          opportunityTileIndices={opportunityTileIndices}
          cameraOverride={cameraOverride}
          idleFps={preset.idleFps}
          shadows={preset.shadows}
          paused={paused}
          attractMode={attractMode}
          canRollDice={canRollDice}
          onContextLost={() => setContextLost(true)}
          onStatsRef={statsGetterRef}
          requestRenderRef={requestRenderRef}
        />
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
      </Canvas>
      {preset.enableAtmosphere && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(255, 240, 200, 0.04) 0%, rgba(12, 10, 8, 0) 56%, rgba(8, 6, 4, 0.36) 100%)',
          }}
        />
      )}
    </div>
  );
}
