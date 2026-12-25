import type { QualityTier } from '@bil/shared';

export type { QualityTier };

/** Renderer quality settings (DPR, shadows, props, particles, idle FPS) for a QualityTier. */
export interface QualityPreset {
  tier: QualityTier;
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  enableDecorProps: boolean;
  enableParticles: boolean;
  /** Target FPS while idle for ambient effects; 0 = pure on-demand (0 FPS when idle) */
  idleFps: number;
}

/** Preset lookup mapping each QualityTier to concrete WebGL/R3F rendering parameters. */
export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    dpr: [1, 1],
    shadows: false,
    shadowMapSize: 512,
    antialias: false,
    enableDecorProps: false,
    enableParticles: false,
    idleFps: 0,
  },
  medium: {
    tier: 'medium',
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 1024,
    antialias: true,
    enableDecorProps: true,
    enableParticles: true,
    idleFps: 15,
  },
  high: {
    tier: 'high',
    dpr: [1, 1.75],
    shadows: true,
    shadowMapSize: 1536,
    antialias: true,
    enableDecorProps: true,
    enableParticles: true,
    idleFps: 24,
  },
};

/** Detect a conservative default QualityTier based on device pointer type and CPU cores. */
export function detectRecommendedQuality(): QualityTier {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency ?? 4;
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (isTouch && cores <= 4) return 'low';
  // Default to medium even on 8-core laptops to avoid excessive Retina DPR & thermal load
  return 'medium';
}
