import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  type MutableRefObject,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { computeBudgetedMaxDpr, QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';

/** Explicit initial camera specification for a TabletopStage viewport. */
export interface TabletopCameraSpec {
  position: [number, number, number];
  fov?: number;
  near?: number;
  far?: number;
}

/** Snapshot of WebGL renderer draw-call, triangle, geometry, and texture counts. */
export interface TabletopPerfStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

/** Props for the reusable demand-driven R3F tabletop Canvas wrapper. */
export interface TabletopStageProps {
  quality: QualityTier;
  camera: TabletopCameraSpec;
  children: ReactNode;
  paused?: boolean;
  attractMode?: boolean;
  toneMappingExposure?: number;
  hasActiveMotion?: () => boolean;
  onTick?: (deltaSec: number) => void;
  invalidateDeps?: readonly unknown[];
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
  requestRenderRef?: MutableRefObject<() => void>;
  vignetteBackground?: string;
  /** CSS touch-action on the canvas wrapper (defaults to `'none'` so 3D drags never trigger page scroll). */
  touchAction?: 'none' | 'auto';
}

const EMPTY_PERF_STATS: TabletopPerfStats = {
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
};

function isStageDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function shouldAdvanceStageFrame(
  elapsedMs: number,
  active: boolean,
  paused: boolean,
  idleFps: number,
): boolean {
  if (active) return elapsedMs >= 15.5;
  if (paused || idleFps <= 0) return false;
  return elapsedMs >= 1000 / idleFps;
}

function readRendererStats(
  gl: THREE.WebGLRenderer,
  hasRendered: boolean,
  fallback: TabletopPerfStats,
): TabletopPerfStats {
  if (!hasRendered) return EMPTY_PERF_STATS;
  if (gl.info.render.calls > 0) {
    return {
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
    };
  }
  return fallback;
}

function runDemandTick(params: {
  now: number;
  lastRenderTimeRef: MutableRefObject<number>;
  hasActiveMotion?: () => boolean;
  paused: boolean;
  effectiveIdleFps: number;
  shadows: boolean;
  gl: THREE.WebGLRenderer;
  invalidate: () => void;
}): void {
  if (isStageDocumentHidden()) return;
  const active = params.hasActiveMotion?.() ?? false;
  if (
    !shouldAdvanceStageFrame(
      params.now - params.lastRenderTimeRef.current,
      active,
      params.paused,
      params.effectiveIdleFps,
    )
  ) {
    return;
  }
  params.lastRenderTimeRef.current = params.now;
  if (active && params.shadows) params.gl.shadowMap.needsUpdate = true;
  params.invalidate();
}

function TabletopStageTicker({
  idleFps,
  shadows,
  paused,
  attractMode,
  hasActiveMotion,
  onTick,
  invalidateDeps,
  onContextLost,
  statsGetterRef,
  requestRenderRef,
}: {
  idleFps: number;
  shadows: boolean;
  paused: boolean;
  attractMode: boolean;
  hasActiveMotion?: () => boolean;
  onTick?: (deltaSec: number) => void;
  invalidateDeps?: readonly unknown[];
  onContextLost: () => void;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
  requestRenderRef?: MutableRefObject<() => void>;
}) {
  const { gl, invalidate } = useThree();
  const hasRenderedRef = useRef(false);
  const lastStatsRef = useRef<TabletopPerfStats>(EMPTY_PERF_STATS);
  const hasActiveMotionRef = useRef(hasActiveMotion);
  const onTickRef = useRef(onTick);
  hasActiveMotionRef.current = hasActiveMotion;
  onTickRef.current = onTick;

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

    if (statsGetterRef) {
      statsGetterRef.current = () =>
        readRendererStats(gl, hasRenderedRef.current, lastStatsRef.current);
    }
    if (requestRenderRef) {
      requestRenderRef.current = () => {
        if (shadows) gl.shadowMap.needsUpdate = true;
        invalidate();
      };
    }
    invalidate();

    return () => {
      hasRenderedRef.current = false;
      if (statsGetterRef) statsGetterRef.current = () => EMPTY_PERF_STATS;
    };
  }, [gl, shadows, invalidate, statsGetterRef, requestRenderRef]);

  useEffect(() => {
    void invalidateDeps;
    if (shadows) gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, shadows, invalidate, invalidateDeps]);

  useEffect(() => {
    let rafId = 0;
    const lastRenderTimeRef = { current: performance.now() };
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const effectiveIdleFps = attractMode && !reducedMotion ? Math.max(idleFps, 24) : idleFps;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      runDemandTick({
        now,
        lastRenderTimeRef,
        hasActiveMotion: hasActiveMotionRef.current,
        paused,
        effectiveIdleFps,
        shadows,
        gl,
        invalidate,
      });
    };

    rafId = requestAnimationFrame(loop);
    const onVisibility = () => {
      if (!isStageDocumentHidden()) {
        lastRenderTimeRef.current = 0;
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
    lastStatsRef.current = readRendererStats(gl, true, lastStatsRef.current);
    onTickRef.current?.(delta);
  });

  return null;
}

const DEFAULT_VIGNETTE =
  'radial-gradient(ellipse at 50% 48%, rgba(255, 240, 200, 0.04) 0%, rgba(12, 10, 8, 0) 56%, rgba(8, 6, 4, 0.36) 100%)';

/** Reusable demand-driven R3F Canvas shell with adaptive DPR, shadow budget, and WebGL context-lost recovery. */
export function TabletopStage({
  quality,
  camera,
  children,
  paused = false,
  attractMode = false,
  toneMappingExposure = 0.96,
  hasActiveMotion,
  onTick,
  invalidateDeps,
  statsGetterRef,
  requestRenderRef,
  vignetteBackground = DEFAULT_VIGNETTE,
  touchAction = 'none',
}: TabletopStageProps) {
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
    if (statsGetterRef) statsGetterRef.current = () => EMPTY_PERF_STATS;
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
    <div style={{ width: '100%', height: '100%', position: 'relative', touchAction }}>
      <Canvas
        key={canvasKey}
        frameloop="demand"
        style={{ width: '100%', height: '100%', display: 'block', touchAction }}
        dpr={budgetedDpr}
        shadows={preset.shadows}
        camera={{
          position: camera.position,
          fov: camera.fov ?? 42,
          near: camera.near ?? 0.5,
          far: camera.far ?? 80,
        }}
        gl={{
          antialias: preset.antialias,
          powerPreference: 'default',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure,
        }}
      >
        <TabletopStageTicker
          idleFps={preset.idleFps}
          shadows={preset.shadows}
          paused={paused}
          attractMode={attractMode}
          hasActiveMotion={hasActiveMotion}
          onTick={onTick}
          invalidateDeps={invalidateDeps}
          onContextLost={() => setContextLost(true)}
          statsGetterRef={statsGetterRef}
          requestRenderRef={requestRenderRef}
        />
        {children}
      </Canvas>
      {preset.enableAtmosphere && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: vignetteBackground,
          }}
        />
      )}
    </div>
  );
}
