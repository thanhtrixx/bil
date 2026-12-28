import type {
  BotPersonality,
  HouseRulesConfig,
  Language,
  MapId,
  RoomSnapshot,
  TokenKind,
} from '@bil/engine';
import type { GuestProfile, OnlineEmoteId, RoomConnectionStatus } from '@bil/shared';

/** Identifier for the 5 localStorage save slots (autosave + 4 manual slots). */
export type SaveSlotId = 'autosave' | 'slot-1' | 'slot-2' | 'slot-3' | 'slot-4';

/** Summary metadata rendered in SaveLoadModal without deserializing full GameState. */
export interface SaveSlotMeta {
  id: SaveSlotId;
  name: string;
  savedAt: number;
  mapId: MapId;
  turnNumber: number;
  players: Array<{
    name: string;
    cash: number;
    color: string;
    bankrupt: boolean;
  }>;
}

/** Active Chance/Chest card modal payload, or null when hidden. */
export type ActiveCardOverlay = {
  deck: 'chance' | 'chest';
  text: { vi: string; en: string };
  playerName: string;
  isBot?: boolean;
} | null;

/** Transient HUD event toast payload, or null when hidden. */
export type ActiveBanner = {
  id: number;
  kind: 'doubles' | 'monopoly' | 'jail' | 'released' | 'freeParking' | 'saved';
  text: string;
  tone: 'amber' | 'emerald' | 'rose' | 'sky';
} | null;

/** Short bot speech bubble attached to a player card, or null when hidden. */
export type BotChatterBubble = {
  playerId: string;
  text: string;
} | null;

/** Optional pre-populated fields when opening TradeModal from a quick-trade button. */
export interface TradePrefill {
  partnerId?: string;
  offerCash?: number;
  requestCash?: number;
  offerTileIndices?: number[];
  requestTileIndices?: number[];
  offerJailCards?: number;
  requestJailCards?: number;
}

/** Category filter tab for ActivityLogDrawer entries. */
export type LogCategory = 'all' | 'trade' | 'rent' | 'build' | 'auction' | 'movement' | 'other';

/** Live online multiplayer room state and callbacks passed into HudOverlay. */
export interface OnlineHudContext {
  roomCode: string;
  localPlayerId: string;
  connectionStatus: RoomConnectionStatus;
  turnDeadlineMs: number | null;
  timerExtendedThisTurn: boolean;
  isBotTakeover: boolean;
  lastEmote?: { playerId: string; emote: OnlineEmoteId; id: number } | null;
  onExtendTimer?: () => void;
  onResumeControl?: () => void;
  onSendEmote?: (emote: OnlineEmoteId) => void;
}

/** Online multiplayer lobby state and room management callbacks passed into LobbyScreen. */
export interface OnlineLobbyProps {
  room: RoomSnapshot | null;
  localPlayerId: string | null;
  connectionStatus: RoomConnectionStatus;
  error?: string | null;
  initialRoomCode?: string;
  defaultProfile?: Pick<GuestProfile, 'name' | 'avatar' | 'color'>;
  availableGames?: ReadonlyArray<{ id: string; label: string }>;
  onSwitchGame?: (gameId: string) => void;
  onCreateRoom: (opts: { name: string; token?: TokenKind; color?: string }) => void;
  onJoinRoom: (opts: { roomCode: string; name: string; token?: TokenKind; color?: string }) => void;
  onLeaveRoom: () => void;
  onUpdateSeat: (patch: { name?: string; token?: TokenKind; color?: string }) => void;
  onUpdateRoomConfig: (patch: {
    mapId?: MapId;
    houseRules?: Partial<HouseRulesConfig>;
    turnTimerSeconds?: number;
  }) => void;
  onAddBot: (personality?: BotPersonality) => void;
  onRemoveSeat: (playerId: string) => void;
  onStartMatch: () => void;
}

/** Category filter identifiers for the multi-game portal catalog. */
export type PortalGameCategory = 'all' | 'featured' | 'tet' | 'card' | 'strategy';

/** Metadata card definition for a playable or upcoming game on the BIL portal. */
export interface PortalGameEntry {
  id: string;
  title: { vi: string; en: string };
  tagline: { vi: string; en: string };
  emoji: string;
  accent: string;
  categories: readonly Exclude<PortalGameCategory, 'all'>[];
  minPlayers: number;
  maxPlayers: number;
  status: 'playable' | 'coming-soon';
  badge?: { vi: string; en: string };
}

/** Props for the multi-game BIL portal screen. */
export interface PortalScreenProps {
  language: Language;
  guestProfile: GuestProfile;
  games: readonly PortalGameEntry[];
  sfxMuted: boolean;
  roomError?: string | null;
  joiningRoom?: boolean;
  onSelectGame: (gameId: string) => void;
  onJoinRoomCode: (code: string) => void;
  onUpdateGuestProfile: (patch: Partial<Pick<GuestProfile, 'name' | 'avatar' | 'color'>>) => void;
  onChangeLanguage: (lang: Language) => void;
  onToggleMute: () => void;
  onUiSound?: (id: 'uiClick' | 'panelOpen') => void;
}
