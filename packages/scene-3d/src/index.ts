export { BoardCanvas, type BoardCanvasProps } from './BoardCanvas';
export {
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraTargetSpec,
  getTileCameraTarget,
} from './board/CameraRig';
export { type AnimationSpeed, useAnimationDirector } from './director/animationDirector';
export {
  type BilDebugApi,
  type DebugHostCallbacks,
  type PerfStats,
  registerBilDebugHarness,
} from './harness/debugHarness';
export { buildDebugScenario, type DebugScenarioId } from './harness/scenarios';
export {
  detectRecommendedQuality,
  QUALITY_PRESETS,
  type QualityPreset,
  type QualityTier,
} from './quality/qualityConfig';
