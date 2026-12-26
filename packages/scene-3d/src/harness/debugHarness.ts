import type { GameState, Language } from '@bil/engine';
import type { CameraPreset, CameraTargetSpec } from '../board/CameraRig';
import { useAnimationDirector } from '../director/animationDirector';
import type { QualityTier } from '../quality/qualityConfig';
import { buildDebugScenario, type DebugScenarioId } from './scenarios';

/** WebGL renderer frame budget snapshot reported by window.__BIL_DEBUG__.getPerfStats(). */
export interface PerfStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

/** Browser & Playwright debug harness API exposed on window.__BIL_DEBUG__. */
export interface BilDebugApi {
  loadScenario: (id: DebugScenarioId) => void;
  setState: (state: GameState) => void;
  setCamera: (presetOrSpec: CameraPreset | CameraTargetSpec) => void;
  setQuality: (tier: QualityTier) => void;
  setLanguage: (lang: Language) => void;
  getPerfStats: () => PerfStats;
  waitForIdle: () => Promise<void>;
}

/** Host store callbacks wired into registerBilDebugHarness from apps/web. */
export interface DebugHostCallbacks {
  onSetState: (state: GameState) => void;
  onSetCamera: (presetOrSpec: CameraPreset | CameraTargetSpec) => void;
  onSetQuality: (tier: QualityTier) => void;
  onSetLanguage: (lang: Language) => void;
  getPerfStats: () => PerfStats;
  requestRender?: () => void;
}

declare global {
  interface Window {
    __BIL_DEBUG__?: BilDebugApi;
  }
}

/** Mount window.__BIL_DEBUG__ for Playwright visual/perf tests and return cleanup unregister fn. */
export function registerBilDebugHarness(callbacks: DebugHostCallbacks): () => void {
  const api: BilDebugApi = {
    loadScenario: (id) => {
      const state = buildDebugScenario(id);
      useAnimationDirector.getState().syncImmediate(state);
      callbacks.onSetState(state);
    },
    setState: (state) => {
      useAnimationDirector.getState().syncImmediate(state);
      callbacks.onSetState(state);
    },
    setCamera: (presetOrSpec) => callbacks.onSetCamera(presetOrSpec),
    setQuality: (tier) => callbacks.onSetQuality(tier),
    setLanguage: (lang) => callbacks.onSetLanguage(lang),
    getPerfStats: () => callbacks.getPerfStats(),
    waitForIdle: async () => {
      callbacks.requestRender?.();
      const start = performance.now();
      while (
        (useAnimationDirector.getState().isAnimating || callbacks.getPerfStats().drawCalls === 0) &&
        performance.now() - start < 12_000
      ) {
        callbacks.requestRender?.();
        await new Promise((r) => setTimeout(r, 16));
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
  };

  window.__BIL_DEBUG__ = api;
  return () => {
    if (window.__BIL_DEBUG__ === api) {
      delete window.__BIL_DEBUG__;
    }
  };
}
