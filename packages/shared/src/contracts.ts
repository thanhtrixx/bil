/** Rendering quality tier shared across 3D scene presets, UI selectors, and web store. */
export type QualityTier = 'low' | 'medium' | 'high';

/** Ordered list of supported rendering quality tiers. */
export const QUALITY_TIERS: readonly QualityTier[] = ['low', 'medium', 'high'];

/** Audio volume and mute preferences shared between @bil/audio, @bil/ui, and @bil/web. */
export interface AudioSettings {
  sfxVolume: number;
  bgmVolume: number;
  sfxMuted: boolean;
  bgmMuted: boolean;
}

/** Animation playback speed shared between @bil/scene-3d director and @bil/ui HUD controls. */
export type AnimationSpeed = 'normal' | 'fast' | 'instant';

/** Ordered cycle of animation playback speeds. */
export const ANIMATION_SPEEDS: readonly AnimationSpeed[] = ['normal', 'fast', 'instant'];
