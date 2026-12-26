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

/** Persisted user-facing preferences shared across Lobby, HUD, Settings, and Web store. */
export interface UserPreferences {
  language: 'vi' | 'en';
  quality: QualityTier;
  audio: AudioSettings;
  autoCamera: boolean;
  botChatterEnabled: boolean;
  fastForwardBots: boolean;
  autoEndTurn: boolean;
  nonBlockingTrades: boolean;
  showDiceRangePreview: boolean;
  userSpeed: AnimationSpeed;
  passAndPlayGate: boolean;
}

/** Connection lifecycle state for online multiplayer rooms. */
export type RoomConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

/** Supported quick-reaction emote identifiers for online multiplayer rooms. */
export type OnlineEmoteId = 'gg' | 'luck' | 'ouch' | 'deal' | 'hurry' | 'clap' | 'sweat' | 'crown';

/** Ordered list of supported quick-reaction emotes in online rooms. */
export const ONLINE_EMOTES: readonly OnlineEmoteId[] = [
  'gg',
  'luck',
  'ouch',
  'deal',
  'hurry',
  'clap',
  'sweat',
  'crown',
];
