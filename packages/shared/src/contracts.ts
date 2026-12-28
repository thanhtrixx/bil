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

/** Ordered list of supported quick-reaction emotes in online rooms. */
export const ONLINE_EMOTES = [
  'gg',
  'luck',
  'ouch',
  'deal',
  'hurry',
  'clap',
  'sweat',
  'crown',
] as const;

/** Supported quick-reaction emote identifiers for online multiplayer rooms. */
export type OnlineEmoteId = (typeof ONLINE_EMOTES)[number];

/** Ordered tuple of playable Monopoly board edition identifiers. */
export const MAP_IDS = ['vietnam', 'international'] as const;

/** Identifier for playable Monopoly board editions. */
export type MapId = (typeof MAP_IDS)[number];

/** Ordered tuple of 3D player token mesh identifiers. */
export const TOKEN_KINDS = ['tophat', 'car', 'ship', 'crown', 'rocket', 'gem'] as const;

/** 3D player token mesh identifier. */
export type TokenKind = (typeof TOKEN_KINDS)[number];

/** Ordered tuple of AI bot risk/spending personality profiles. */
export const BOT_PERSONALITIES = ['conservative', 'balanced', 'aggressive'] as const;

/** AI bot risk/spending personality profile. */
export type BotPersonality = (typeof BOT_PERSONALITIES)[number];

/** Canonical ordered palette of player colors for up to 6 seats. */
export const PLAYER_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
] as const;

/** Lightweight guest identity persisted locally across all platform games. */
export interface GuestProfile {
  id: string;
  name: string;
  avatar: TokenKind;
  color: string;
}

/** Safely coerce an untrusted avatar/token string into a valid TokenKind, defaulting to 'tophat'. */
export function toTokenKind(raw?: string): TokenKind {
  return raw && (TOKEN_KINDS as readonly string[]).includes(raw) ? (raw as TokenKind) : 'tophat';
}
