import type { QualityTier } from '@bil/shared';

export type { QualityTier };

/** Renderer quality settings (DPR, pixel budget, IBL, shadows, atmosphere, idle FPS) for a QualityTier. */
export interface QualityPreset {
  tier: QualityTier;
  dpr: [number, number];
  /** Maximum pixel count (width * height * dpr^2) to cap fill-rate on 4K/Retina displays. */
  maxPixels: number;
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  enableIbl: boolean;
  enableAtmosphere: boolean;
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
    maxPixels: 921_600,
    shadows: false,
    shadowMapSize: 512,
    antialias: false,
    enableIbl: false,
    enableAtmosphere: false,
    enableDecorProps: false,
    enableParticles: false,
    idleFps: 0,
  },
  medium: {
    tier: 'medium',
    dpr: [1, 1.5],
    maxPixels: 2_073_600,
    shadows: true,
    shadowMapSize: 1024,
    antialias: true,
    enableIbl: true,
    enableAtmosphere: false,
    enableDecorProps: true,
    enableParticles: true,
    idleFps: 15,
  },
  high: {
    tier: 'high',
    dpr: [1, 1.75],
    maxPixels: 3_686_400,
    shadows: true,
    shadowMapSize: 1536,
    antialias: true,
    enableIbl: true,
    enableAtmosphere: true,
    enableDecorProps: true,
    enableParticles: true,
    idleFps: 24,
  },
};

/** Computes the effective DPR upper bound clamped by the tier's dynamic pixel budget. */
export function computeBudgetedMaxDpr(
  preset: QualityPreset,
  cssWidth: number,
  cssHeight: number,
): number {
  const area = Math.max(1, cssWidth * cssHeight);
  const budgetDpr = Math.sqrt(preset.maxPixels / area);
  return Math.max(preset.dpr[0], Math.min(preset.dpr[1], budgetDpr));
}

/** Detect a conservative default QualityTier based on device pointer type and CPU cores. */
export function detectRecommendedQuality(): QualityTier {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency ?? 4;
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (isTouch && cores <= 4) return 'low';
  // Default to medium even on 8-core laptops to avoid excessive Retina DPR & thermal load
  return 'medium';
}
