import type {
  DomainEvent,
  GameCommand,
  GameSetupConfig,
  GameState,
  RoomSnapshot,
} from '@bil/engine';
import { CAMERA_PRESETS, type CameraPreset, type CameraTargetSpec } from '@bil/scene-3d';
import type { OnlineEmoteId, RoomConnectionStatus, UserPreferences } from '@bil/shared';
import type {
  ActiveBanner,
  ActiveCardOverlay,
  BotChatterBubble,
  SaveSlotId,
  SaveSlotMeta,
} from '@bil/ui';

/** Non-action data fields stored in the root Zustand game store. */
export interface GameStoreData extends UserPreferences {
  screen: 'lobby' | 'playing';
  gameState: GameState | null;
  lastGameConfig: GameSetupConfig | null;
  saveSlots: Partial<Record<SaveSlotId, SaveSlotMeta | null>>;
  hasSavedGame: boolean;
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
}

/** Zustand store setter function type for GameStoreData slices. */
export type StoreSet = (partial: Partial<GameStoreData>) => void;

/** Zustand store getter function type for GameStoreData slices. */
export type StoreGet = () => GameStoreData;

/** Default UI overlay reset fields shared across lobby and playing transitions. */
export const CLEAR_OVERLAYS = { activeCard: null, activeBanner: null, botChatter: null } as const;

const UNDOABLE_HUMAN_COMMANDS = new Set<GameCommand['type']>([
  'BUILD_HOUSE',
  'SELL_HOUSE',
  'MORTGAGE_PROPERTY',
  'UNMORTGAGE_PROPERTY',
]);

/** Return true if cmd is a human property-management action eligible for single-step undo. */
export function isUndoableHumanCommand(state: GameState, cmd: GameCommand): boolean {
  const actor = state.players.find((p) => p.id === cmd.playerId);
  return Boolean(actor && !actor.isBot && UNDOABLE_HUMAN_COMMANDS.has(cmd.type));
}

/** Build the saveSlots and hasSavedGame store patch from a slot metadata map. */
export function saveSlotsPatch(slots: GameStoreData['saveSlots']) {
  return {
    saveSlots: slots,
    hasSavedGame: Object.values(slots).some((s) => s !== null && s !== undefined),
  };
}

/** Build the default UI/camera reset patch when entering the playing screen. */
export function createPlayingTransitionState() {
  return {
    screen: 'playing' as const,
    selectedTileIndex: null,
    cameraPreset: 'overview' as const,
    cameraOverride: { ...CAMERA_PRESETS.overview },
    ...CLEAR_OVERLAYS,
  };
}
