import type {
  BotPersonality,
  DomainEvent,
  GameCommand,
  GameSetupConfig,
  GameState,
  HouseRulesConfig,
  Language,
  MapId,
  RoomSnapshot,
  TokenKind,
} from '@bil/engine';
import { CAMERA_PRESETS, type CameraPreset, type CameraTargetSpec } from '@bil/scene-3d';
import type {
  AnimationSpeed,
  AudioSettings,
  OnlineEmoteId,
  QualityTier,
  RoomConnectionStatus,
} from '@bil/shared';
import type {
  ActiveBanner,
  ActiveCardOverlay,
  BotChatterBubble,
  SaveSlotId,
  SaveSlotMeta,
} from '@bil/ui';
import type { StoreApi } from 'zustand';

/** Complete Zustand store state and action surface for the web app. */
export interface GameStoreState {
  screen: 'lobby' | 'playing';
  gameState: GameState | null;
  lastGameConfig: GameSetupConfig | null;
  saveSlots: Partial<Record<SaveSlotId, SaveSlotMeta | null>>;
  hasSavedGame: boolean;
  language: Language;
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
  undoStack: GameState[];
  selectedTileIndex: number | null;
  recentEvents: DomainEvent[];
  cameraPreset: CameraPreset;
  cameraOverride: CameraTargetSpec | null;
  activeCard: ActiveCardOverlay;
  activeBanner: ActiveBanner;
  botChatter: BotChatterBubble;

  onlineMode: boolean;
  onlineRoom: RoomSnapshot | null;
  onlinePlayerId: string | null;
  onlineConnectionStatus: RoomConnectionStatus;
  onlineError: string | null;
  onlineEmote: { playerId: string; emoteId: OnlineEmoteId } | null;

  startGame: (config: GameSetupConfig) => void;
  rematch: () => void;
  resumeSavedGame: () => void;
  backToLobby: () => void;
  dispatchCommand: (cmd: GameCommand) => { ok: boolean; error?: string };
  dispatchBatch: (cmds: readonly GameCommand[]) => { ok: boolean; error?: string };
  fastResolveBotAuction: () => void;
  undoLastAction: () => void;
  focusTile: (tileIndex: number) => void;
  setExternalState: (state: GameState) => void;
  setLanguage: (lang: Language) => void;
  setQuality: (q: QualityTier) => void;
  setAudio: (next: AudioSettings) => void;
  toggleMute: () => void;
  setAutoCamera: (enabled: boolean) => void;
  setBotChatterEnabled: (enabled: boolean) => void;
  setFastForwardBots: (enabled: boolean) => void;
  setAutoEndTurn: (enabled: boolean) => void;
  setNonBlockingTrades: (enabled: boolean) => void;
  setShowDiceRangePreview: (enabled: boolean) => void;
  setPassAndPlayGate: (enabled: boolean) => void;
  selectTile: (tileIndex: number | null) => void;
  cycleCamera: () => void;
  setCamera: (presetOrSpec: CameraPreset | CameraTargetSpec) => void;
  cycleSpeed: () => void;
  dismissCard: () => void;
  quickSave: () => void;
  saveGameToSlot: (slotId: SaveSlotId) => void;
  loadGameFromSlot: (slotId: SaveSlotId) => void;
  deleteSaveSlot: (slotId: SaveSlotId) => void;
  exportSaveSlot: (slotId: SaveSlotId) => void;
  importGameJson: (jsonText: string) => { ok: boolean; error?: string };

  createOnlineRoom: (opts: { name: string; token?: TokenKind; color?: string }) => Promise<void>;
  joinOnlineRoom: (opts: {
    roomCode: string;
    name: string;
    token?: TokenKind;
    color?: string;
  }) => void;
  leaveOnlineRoom: () => void;
  updateOnlineSeat: (patch: { name?: string; token?: TokenKind; color?: string }) => void;
  updateOnlineConfig: (patch: {
    mapId?: MapId;
    houseRules?: Partial<HouseRulesConfig>;
    turnTimerSeconds?: number;
  }) => void;
  addOnlineBot: (personality?: BotPersonality) => void;
  removeOnlineSeat: (playerId: string) => void;
  startOnlineGame: () => void;
  sendOnlineEmote: (emoteId: OnlineEmoteId) => void;
  extendOnlineTimer: () => void;
  resumeOnlineControl: () => void;
  rematchOnline: () => void;
}

/** Zustand store setter function type for GameStoreState slices. */
export type StoreSet = StoreApi<GameStoreState>['setState'];

/** Zustand store getter function type for GameStoreState slices. */
export type StoreGet = StoreApi<GameStoreState>['getState'];

/** Human-only property management commands eligible for single-step undo. */
export const UNDOABLE_HUMAN_COMMANDS = new Set<GameCommand['type']>([
  'BUILD_HOUSE',
  'SELL_HOUSE',
  'MORTGAGE_PROPERTY',
  'UNMORTGAGE_PROPERTY',
]);

/** Compute the next bounded undo stack after applying cmd on cur. */
export function computeNextUndoStack(
  cur: GameState,
  cmd: GameCommand,
  prevStack: GameState[],
): GameState[] {
  const actor = cur.players.find((p) => p.id === cmd.playerId);
  if (actor && !actor.isBot && UNDOABLE_HUMAN_COMMANDS.has(cmd.type)) {
    return [...prevStack, cur].slice(-10);
  }
  return [];
}

/** Return true if any local save slot currently holds a saved game. */
export function hasAnySave(slots: Partial<Record<SaveSlotId, SaveSlotMeta | null>>): boolean {
  return Object.values(slots).some((s) => s !== null && s !== undefined);
}

/** Build the default UI/camera reset patch when entering the playing screen. */
export function createPlayingTransitionState(): Pick<
  GameStoreState,
  | 'screen'
  | 'selectedTileIndex'
  | 'cameraPreset'
  | 'cameraOverride'
  | 'activeCard'
  | 'activeBanner'
  | 'botChatter'
> {
  return {
    screen: 'playing',
    selectedTileIndex: null,
    cameraPreset: 'overview',
    cameraOverride: { ...CAMERA_PRESETS.overview },
    activeCard: null,
    activeBanner: null,
    botChatter: null,
  };
}
