import { soundEngine } from '@bil/audio';
import {
  type DomainEvent,
  type GameCommand,
  type GameSetupConfig,
  type GameState,
  type Language,
  LocalGameSession,
} from '@bil/engine';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraTargetSpec,
  detectRecommendedQuality,
  getTileCameraTarget,
  useAnimationDirector,
} from '@bil/scene-3d';
import {
  ANIMATION_SPEEDS,
  type AnimationSpeed,
  type AudioSettings,
  downloadJsonFile,
  type QualityTier,
} from '@bil/shared';
import {
  type ActiveBanner,
  type ActiveCardOverlay,
  type BotChatterBubble,
  type SaveSlotId,
  type SaveSlotMeta,
  UI_COPY,
} from '@bil/ui';
import { create } from 'zustand';
import { type BotChatterMood, deriveEventFeedback } from './_internal/eventFeedback';
import {
  deleteSlot,
  exportSlotJson,
  importSaveJson,
  listSaveSlots,
  loadSlotWithEvents,
  saveToSlot,
} from './saveManager';

interface GameStoreState {
  screen: 'lobby' | 'playing';
  gameState: GameState | null;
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
  undoStack: GameState[];
  selectedTileIndex: number | null;
  recentEvents: DomainEvent[];
  cameraPreset: CameraPreset;
  cameraOverride: CameraTargetSpec | null;
  activeCard: ActiveCardOverlay;
  activeBanner: ActiveBanner;
  botChatter: BotChatterBubble;

  startGame: (config: GameSetupConfig) => void;
  resumeSavedGame: () => void;
  backToLobby: () => void;
  dispatchCommand: (cmd: GameCommand) => { ok: boolean; error?: string };
  dispatchBatch: (cmds: readonly GameCommand[]) => { ok: boolean; error?: string };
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
}

const CAMERA_ORDER: CameraPreset[] = ['overview', 'isometric', 'topDown'];
let activeSession: LocalGameSession | null = null;
let bannerIdSeq = 1;
let bannerTimer: number | null = null;
let chatterTimer: number | null = null;

const UNDOABLE_HUMAN_COMMANDS = new Set<GameCommand['type']>([
  'BUILD_HOUSE',
  'SELL_HOUSE',
  'MORTGAGE_PROPERTY',
  'UNMORTGAGE_PROPERTY',
]);

function computeNextUndoStack(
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

function hasAnySave(slots: Partial<Record<SaveSlotId, SaveSlotMeta | null>>): boolean {
  return Object.values(slots).some((s) => s !== null && s !== undefined);
}

function createPlayingTransitionState(): Pick<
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

/** Root Zustand store wiring LocalGameSession, AnimationDirector, SoundEngine, and localStorage saves. */
export const useGameStore = create<GameStoreState>((set, get) => {
  const initialSlots = listSaveSlots();

  const triggerBanner = (
    kind: NonNullable<ActiveBanner>['kind'],
    text: string,
    tone: NonNullable<ActiveBanner>['tone'],
  ) => {
    if (bannerTimer) window.clearTimeout(bannerTimer);
    const banner: ActiveBanner = { id: bannerIdSeq++, kind, text, tone };
    set({ activeBanner: banner });
    bannerTimer = window.setTimeout(() => {
      if (get().activeBanner?.id === banner.id) {
        set({ activeBanner: null });
      }
    }, 2400);
  };

  const triggerChatter = (playerId: string, mood: BotChatterMood, lang: Language) => {
    if (!get().botChatterEnabled) return;
    const lines = UI_COPY[lang].botChatter[mood];
    const idx = (bannerIdSeq + playerId.length) % lines.length;
    const text = lines[idx] ?? lines[0]!;
    if (chatterTimer) window.clearTimeout(chatterTimer);
    set({ botChatter: { playerId, text } });
    chatterTimer = window.setTimeout(() => {
      set({ botChatter: null });
    }, 2600);
  };

  return {
    screen: 'lobby',
    gameState: null,
    saveSlots: initialSlots,
    hasSavedGame: hasAnySave(initialSlots),
    language: 'vi',
    quality: detectRecommendedQuality(),
    audio: soundEngine.getAudioSettings(),
    autoCamera: true,
    botChatterEnabled: true,
    fastForwardBots: false,
    autoEndTurn: false,
    nonBlockingTrades: false,
    showDiceRangePreview: false,
    userSpeed: 'normal',
    undoStack: [],
    selectedTileIndex: null,
    recentEvents: [],
    cameraPreset: 'overview',
    cameraOverride: CAMERA_PRESETS.overview,
    activeCard: null,
    activeBanner: null,
    botChatter: null,

    startGame: (config) => {
      activeSession = new LocalGameSession(config);
      const state = activeSession.getState();
      const nextEvents = [...activeSession.getInitialEvents()].slice(-300);
      useAnimationDirector.getState().syncImmediate(state);
      soundEngine.startBgm();
      const slots = saveToSlot('autosave', state, undefined, nextEvents);
      set({
        ...createPlayingTransitionState(),
        gameState: state,
        saveSlots: slots,
        hasSavedGame: hasAnySave(slots),
        recentEvents: nextEvents,
        undoStack: [],
      });
    },

    resumeSavedGame: () => {
      get().loadGameFromSlot('autosave');
    },

    backToLobby: () => {
      const slots = listSaveSlots();
      set({
        screen: 'lobby',
        selectedTileIndex: null,
        saveSlots: slots,
        hasSavedGame: hasAnySave(slots),
        activeCard: null,
        activeBanner: null,
        botChatter: null,
      });
    },

    dispatchCommand: (cmd) => {
      const cur = get().gameState;
      if (!cur) return { ok: false, error: 'No active game' };
      const session = activeSession?.getState() === cur ? activeSession : new LocalGameSession(cur);
      activeSession = session;

      const res = session.dispatch(cmd);
      if (!res.ok) return { ok: false, error: res.error };

      useAnimationDirector.getState().enqueueEvents(res.events, res.state);
      soundEngine.playForEvents(res.events);
      const nextEvents = [...get().recentEvents, ...res.events].slice(-300);
      const slots = saveToSlot('autosave', res.state, undefined, nextEvents);

      const lang = get().language;
      const feedback = deriveEventFeedback(res.events, res.state, lang, get().activeCard);
      if (feedback.banner) {
        triggerBanner(feedback.banner.kind, feedback.banner.text, feedback.banner.tone);
      }
      if (feedback.chatter) {
        triggerChatter(feedback.chatter.playerId, feedback.chatter.mood, lang);
      }

      const nextUndoStack = computeNextUndoStack(cur, cmd, get().undoStack);

      set({
        gameState: res.state,
        saveSlots: slots,
        hasSavedGame: hasAnySave(slots),
        recentEvents: nextEvents,
        activeCard: feedback.nextCard,
        undoStack: nextUndoStack,
      });
      return { ok: true };
    },

    dispatchBatch: (cmds) => {
      const beforeBatch = get().gameState;
      const prevUndoStack = get().undoStack;
      const allUndoable =
        beforeBatch !== null &&
        cmds.length > 0 &&
        cmds.every((c) => {
          const actor = beforeBatch.players.find((p) => p.id === c.playerId);
          return Boolean(actor && !actor.isBot && UNDOABLE_HUMAN_COMMANDS.has(c.type));
        });

      for (const cmd of cmds) {
        const res = get().dispatchCommand(cmd);
        if (!res.ok) return res;
      }

      if (allUndoable && beforeBatch) {
        set({ undoStack: [...prevUndoStack, beforeBatch].slice(-10) });
      }
      return { ok: true };
    },

    undoLastAction: () => {
      const stack = get().undoStack;
      if (stack.length === 0) return;
      const prev = stack[stack.length - 1]!;
      const nextStack = stack.slice(0, -1);
      activeSession = new LocalGameSession(prev);
      useAnimationDirector.getState().syncImmediate(prev);
      soundEngine.play('uiClick');
      const slots = saveToSlot('autosave', prev, undefined, get().recentEvents);
      set({
        gameState: prev,
        undoStack: nextStack,
        saveSlots: slots,
        hasSavedGame: hasAnySave(slots),
      });
    },

    focusTile: (tileIndex) => {
      set({
        selectedTileIndex: tileIndex,
        cameraOverride: getTileCameraTarget(tileIndex),
      });
    },

    setExternalState: (state) => {
      if (bannerTimer) window.clearTimeout(bannerTimer);
      if (chatterTimer) window.clearTimeout(chatterTimer);
      activeSession = new LocalGameSession(state);
      useAnimationDirector.getState().syncImmediate(state);
      set({
        ...createPlayingTransitionState(),
        gameState: state,
        undoStack: [],
      });
    },

    setLanguage: (lang) => set({ language: lang }),
    setQuality: (quality) => set({ quality }),

    setAudio: (next) => {
      soundEngine.setSfxVolume(next.sfxVolume);
      soundEngine.setBgmVolume(next.bgmVolume);
      soundEngine.setSfxMuted(next.sfxMuted);
      soundEngine.setBgmMuted(next.bgmMuted);
      if (!next.bgmMuted && get().screen === 'playing') {
        soundEngine.startBgm();
      }
      set({ audio: soundEngine.getAudioSettings() });
    },

    toggleMute: () => {
      const nextMuted = !soundEngine.isMuted();
      soundEngine.setMuted(nextMuted);
      set({ audio: soundEngine.getAudioSettings() });
    },

    setAutoCamera: (autoCamera) => set({ autoCamera }),
    setBotChatterEnabled: (botChatterEnabled) => set({ botChatterEnabled }),
    setFastForwardBots: (fastForwardBots) => set({ fastForwardBots }),
    setAutoEndTurn: (autoEndTurn) => set({ autoEndTurn }),
    setNonBlockingTrades: (nonBlockingTrades) => set({ nonBlockingTrades }),
    setShowDiceRangePreview: (showDiceRangePreview) => set({ showDiceRangePreview }),
    selectTile: (selectedTileIndex) => set({ selectedTileIndex }),

    cycleCamera: () => {
      const cur = get().cameraPreset;
      const next = CAMERA_ORDER[(CAMERA_ORDER.indexOf(cur) + 1) % CAMERA_ORDER.length]!;
      set({ cameraPreset: next, cameraOverride: { ...CAMERA_PRESETS[next] } });
    },

    setCamera: (presetOrSpec) => {
      if (typeof presetOrSpec === 'string') {
        set({ cameraPreset: presetOrSpec, cameraOverride: { ...CAMERA_PRESETS[presetOrSpec] } });
      } else {
        set({ cameraOverride: presetOrSpec });
      }
    },

    cycleSpeed: () => {
      const cur = get().userSpeed;
      const next = ANIMATION_SPEEDS[(ANIMATION_SPEEDS.indexOf(cur) + 1) % ANIMATION_SPEEDS.length]!;
      useAnimationDirector.getState().setSpeed(next);
      set({ userSpeed: next });
    },

    dismissCard: () => set({ activeCard: null }),

    quickSave: () => {
      get().saveGameToSlot('slot-1');
    },

    saveGameToSlot: (slotId) => {
      const cur = get().gameState;
      if (!cur) return;
      const slots = saveToSlot(slotId, cur, undefined, get().recentEvents);
      soundEngine.play('saveClick');
      triggerBanner('saved', UI_COPY[get().language].savedSuccess, 'emerald');
      set({ saveSlots: slots, hasSavedGame: hasAnySave(slots) });
    },

    loadGameFromSlot: (slotId) => {
      const loaded = loadSlotWithEvents(slotId);
      if (!loaded) return;
      activeSession = new LocalGameSession(loaded.state);
      useAnimationDirector.getState().syncImmediate(loaded.state);
      soundEngine.startBgm();
      set({
        ...createPlayingTransitionState(),
        gameState: loaded.state,
        recentEvents: loaded.events,
        undoStack: [],
      });
    },

    deleteSaveSlot: (slotId) => {
      const slots = deleteSlot(slotId);
      set({ saveSlots: slots, hasSavedGame: hasAnySave(slots) });
    },

    exportSaveSlot: (slotId) => {
      const json = exportSlotJson(slotId);
      if (!json) return;
      downloadJsonFile(`bil-monopoly-${slotId}.json`, json);
    },

    importGameJson: (jsonText) => {
      const res = importSaveJson(jsonText);
      if (!res.ok) return { ok: false, error: res.error };
      const slots = saveToSlot('slot-1', res.state, 'Imported');
      activeSession = new LocalGameSession(res.state);
      useAnimationDirector.getState().syncImmediate(res.state);
      soundEngine.startBgm();
      set({
        ...createPlayingTransitionState(),
        gameState: res.state,
        saveSlots: slots,
        hasSavedGame: true,
        recentEvents: [],
      });
      return { ok: true };
    },
  };
});
