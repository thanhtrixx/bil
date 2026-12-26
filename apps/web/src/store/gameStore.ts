import { soundEngine } from '@bil/audio';
import {
  type BotPersonality,
  type DomainEvent,
  type GameCommand,
  type GameSetupConfig,
  type GameState,
  type HouseRulesConfig,
  type Language,
  LocalGameSession,
  type MapId,
  type RoomSnapshot,
  resolveBotOnlyAuction,
  type TokenKind,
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
  type OnlineEmoteId,
  type QualityTier,
  type RoomConnectionStatus,
  type UserPreferences,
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
import { RemoteGameSession } from '../net/remoteSession';
import { type BotChatterMood, deriveEventFeedback } from './_internal/eventFeedback';
import { loadUserPreferences, saveUserPreferences } from './preferencesManager';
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

const CAMERA_ORDER: CameraPreset[] = ['overview', 'isometric', 'topDown'];
let activeSession: LocalGameSession | null = null;
let remoteSession: RemoteGameSession | null = null;
let bannerIdSeq = 1;
let bannerTimer: number | null = null;
let chatterTimer: number | null = null;
let emoteTimer: number | null = null;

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

function applyAudioToSoundEngine(audio: AudioSettings): AudioSettings {
  soundEngine.setSfxVolume(audio.sfxVolume);
  soundEngine.setBgmVolume(audio.bgmVolume);
  soundEngine.setSfxMuted(audio.sfxMuted);
  soundEngine.setBgmMuted(audio.bgmMuted);
  return soundEngine.getAudioSettings();
}

function resolveInitialPrefs(): UserPreferences {
  const saved = loadUserPreferences();
  const defaults: UserPreferences = {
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
    passAndPlayGate: false,
  };
  const merged: UserPreferences = {
    ...defaults,
    ...saved,
    audio: applyAudioToSoundEngine(saved.audio ?? defaults.audio),
  };
  useAnimationDirector.getState().setSpeed(merged.userSpeed);
  return merged;
}

function persistPrefsFromState(s: GameStoreState): void {
  saveUserPreferences({
    language: s.language,
    quality: s.quality,
    audio: s.audio,
    autoCamera: s.autoCamera,
    botChatterEnabled: s.botChatterEnabled,
    fastForwardBots: s.fastForwardBots,
    autoEndTurn: s.autoEndTurn,
    nonBlockingTrades: s.nonBlockingTrades,
    showDiceRangePreview: s.showDiceRangePreview,
    userSpeed: s.userSpeed,
    passAndPlayGate: s.passAndPlayGate,
  });
}

function clearFeedbackTimers(): void {
  if (bannerTimer) window.clearTimeout(bannerTimer);
  if (chatterTimer) window.clearTimeout(chatterTimer);
}

/** Root Zustand store wiring LocalGameSession, RemoteGameSession, AnimationDirector, SoundEngine, and saves. */
export const useGameStore = create<GameStoreState>((set, get) => {
  const initialSlots = listSaveSlots();
  const initialPrefs = resolveInitialPrefs();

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

  const processEventsAndFeedback = (events: readonly DomainEvent[], nextState: GameState) => {
    useAnimationDirector.getState().enqueueEvents(events, nextState);
    soundEngine.playForEvents(events);
    const nextEvents = [...get().recentEvents, ...events].slice(-300);
    const lang = get().language;
    const localOnlineId = get().onlineMode ? get().onlinePlayerId : null;
    const feedback = deriveEventFeedback(events, nextState, lang, get().activeCard, localOnlineId);
    if (feedback.banner) {
      triggerBanner(feedback.banner.kind, feedback.banner.text, feedback.banner.tone);
    }
    if (feedback.chatter) {
      triggerChatter(feedback.chatter.playerId, feedback.chatter.mood, lang);
    }
    return { nextEvents, nextCard: feedback.nextCard };
  };

  const syncOnlineRoomState = (room: RoomSnapshot, extra?: Partial<GameStoreState>) => {
    if (room.status === 'playing' && room.gameState) {
      if (get().screen !== 'playing') {
        useAnimationDirector.getState().syncImmediate(room.gameState);
        soundEngine.startBgm();
        set({
          ...createPlayingTransitionState(),
          gameState: room.gameState,
          recentEvents: [],
          undoStack: [],
          onlineRoom: room,
          ...extra,
        });
        return;
      }
      set({ onlineRoom: room, gameState: room.gameState, ...extra });
      return;
    }
    if (room.status === 'lobby' && get().screen === 'playing') {
      set({
        screen: 'lobby',
        gameState: null,
        selectedTileIndex: null,
        activeCard: null,
        activeBanner: null,
        botChatter: null,
        onlineRoom: room,
        ...extra,
      });
      return;
    }
    set({ onlineRoom: room, ...extra });
  };

  const ensureRemoteSession = (): RemoteGameSession => {
    if (remoteSession) return remoteSession;
    remoteSession = new RemoteGameSession({
      onStatusChange: (status) => set({ onlineConnectionStatus: status }),
      onWelcome: (msg) => {
        syncOnlineRoomState(msg.room, {
          onlineMode: true,
          onlinePlayerId: msg.playerId,
          onlineError: null,
        });
      },
      onRoomSync: (room) => syncOnlineRoomState(room),
      onEventsBroadcast: (msg) => {
        const events = msg.events as DomainEvent[];
        const { nextEvents, nextCard } = processEventsAndFeedback(events, msg.gameState);
        const curRoom = get().onlineRoom;
        const nextRoom: RoomSnapshot | null = curRoom
          ? {
              ...curRoom,
              gameState: msg.gameState,
              turnDeadlineMs: msg.turnDeadlineMs,
              timerExtendedThisTurn: msg.timerExtendedThisTurn,
              version: msg.version,
              status: msg.gameState.phase === 'GAME_OVER' ? 'finished' : curRoom.status,
            }
          : null;
        set({
          gameState: msg.gameState,
          recentEvents: nextEvents,
          activeCard: nextCard,
          onlineRoom: nextRoom,
        });
      },
      onEmote: (msg) => {
        if (emoteTimer) window.clearTimeout(emoteTimer);
        set({ onlineEmote: { playerId: msg.playerId, emoteId: msg.emoteId } });
        emoteTimer = window.setTimeout(() => {
          set({ onlineEmote: null });
        }, 2600);
      },
      onCommandRejected: (msg) => {
        set({ onlineError: msg.error });
        if (get().screen === 'playing') {
          triggerBanner('jail', msg.error, 'rose');
        }
      },
      onError: (message, code) => {
        if (code === 'REMOVED_FROM_ROOM') {
          get().leaveOnlineRoom();
          set({ onlineError: message });
          return;
        }
        set({ onlineError: message });
        if (get().screen === 'playing') {
          triggerBanner('jail', message, 'rose');
        }
      },
    });
    return remoteSession;
  };

  const updatePref = (patch: Partial<GameStoreState>) => {
    set(patch);
    persistPrefsFromState(get());
  };

  return {
    screen: 'lobby',
    gameState: null,
    lastGameConfig: null,
    saveSlots: initialSlots,
    hasSavedGame: hasAnySave(initialSlots),
    ...initialPrefs,
    undoStack: [],
    selectedTileIndex: null,
    recentEvents: [],
    cameraPreset: 'overview',
    cameraOverride: CAMERA_PRESETS.overview,
    activeCard: null,
    activeBanner: null,
    botChatter: null,

    onlineMode: false,
    onlineRoom: null,
    onlinePlayerId: null,
    onlineConnectionStatus: 'disconnected',
    onlineError: null,
    onlineEmote: null,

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
        lastGameConfig: config,
        saveSlots: slots,
        hasSavedGame: hasAnySave(slots),
        recentEvents: nextEvents,
        undoStack: [],
      });
    },

    rematch: () => {
      const cfg = get().lastGameConfig;
      if (!cfg) return;
      get().startGame({ ...cfg, seed: Date.now() & 0x7fffffff });
    },

    resumeSavedGame: () => {
      get().loadGameFromSlot('autosave');
    },

    backToLobby: () => {
      if (get().onlineMode) {
        get().leaveOnlineRoom();
        return;
      }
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
      if (get().onlineMode) {
        ensureRemoteSession().send({ type: 'DISPATCH_COMMAND', command: cmd });
        return { ok: true };
      }

      const cur = get().gameState;
      if (!cur) return { ok: false, error: 'No active game' };
      const session = activeSession?.getState() === cur ? activeSession : new LocalGameSession(cur);
      activeSession = session;

      const res = session.dispatch(cmd);
      if (!res.ok) return { ok: false, error: res.error };

      const { nextEvents, nextCard } = processEventsAndFeedback(res.events, res.state);
      const slots = saveToSlot('autosave', res.state, undefined, nextEvents);
      const nextUndoStack = computeNextUndoStack(cur, cmd, get().undoStack);

      set({
        gameState: res.state,
        saveSlots: slots,
        hasSavedGame: hasAnySave(slots),
        recentEvents: nextEvents,
        activeCard: nextCard,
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

    fastResolveBotAuction: () => {
      const cur = get().gameState;
      if (!cur) return;
      const res = resolveBotOnlyAuction(cur);
      if (res.commands.length > 0) {
        get().dispatchBatch(res.commands);
      }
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
      clearFeedbackTimers();
      activeSession = new LocalGameSession(state);
      useAnimationDirector.getState().syncImmediate(state);
      set({
        ...createPlayingTransitionState(),
        gameState: state,
        undoStack: [],
      });
    },

    setLanguage: (language) => updatePref({ language }),
    setQuality: (quality) => updatePref({ quality }),

    setAudio: (next) => {
      const audio = applyAudioToSoundEngine(next);
      if (!audio.bgmMuted && get().screen === 'playing') {
        soundEngine.startBgm();
      }
      updatePref({ audio });
    },

    toggleMute: () => {
      soundEngine.setMuted(!soundEngine.isMuted());
      updatePref({ audio: soundEngine.getAudioSettings() });
    },

    setAutoCamera: (autoCamera) => updatePref({ autoCamera }),
    setBotChatterEnabled: (botChatterEnabled) => updatePref({ botChatterEnabled }),
    setFastForwardBots: (fastForwardBots) => updatePref({ fastForwardBots }),
    setAutoEndTurn: (autoEndTurn) => updatePref({ autoEndTurn }),
    setNonBlockingTrades: (nonBlockingTrades) => updatePref({ nonBlockingTrades }),
    setShowDiceRangePreview: (showDiceRangePreview) => updatePref({ showDiceRangePreview }),
    setPassAndPlayGate: (passAndPlayGate) => updatePref({ passAndPlayGate }),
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
      updatePref({ userSpeed: next });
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

    createOnlineRoom: async (opts) => {
      const session = ensureRemoteSession();
      set({ onlineError: null, onlineConnectionStatus: 'connecting' });
      try {
        const created = await session.createRoom(opts);
        session.connect(created.roomCode, {
          name: opts.name,
          token: opts.token,
          color: opts.color,
          seatToken: created.seatToken,
        });
      } catch (err) {
        set({
          onlineError: err instanceof Error ? err.message : 'Failed to create room',
          onlineConnectionStatus: 'disconnected',
        });
      }
    },

    joinOnlineRoom: (opts) => {
      const session = ensureRemoteSession();
      set({ onlineError: null, onlineConnectionStatus: 'connecting' });
      session.connect(opts.roomCode.trim().toUpperCase(), {
        name: opts.name,
        token: opts.token,
        color: opts.color,
      });
    },

    leaveOnlineRoom: () => {
      remoteSession?.disconnect();
      if (emoteTimer) window.clearTimeout(emoteTimer);
      set({
        screen: 'lobby',
        gameState: null,
        onlineMode: false,
        onlineRoom: null,
        onlinePlayerId: null,
        onlineConnectionStatus: 'disconnected',
        onlineError: null,
        onlineEmote: null,
        activeCard: null,
        activeBanner: null,
        botChatter: null,
      });
    },

    updateOnlineSeat: (patch) => {
      ensureRemoteSession().send({ type: 'UPDATE_SEAT', ...patch });
    },

    updateOnlineConfig: (patch) => {
      ensureRemoteSession().send({ type: 'UPDATE_ROOM_CONFIG', ...patch });
    },

    addOnlineBot: (personality) => {
      ensureRemoteSession().send({ type: 'ADD_BOT', personality });
    },

    removeOnlineSeat: (playerId) => {
      ensureRemoteSession().send({ type: 'REMOVE_SEAT', playerId });
    },

    startOnlineGame: () => {
      ensureRemoteSession().send({ type: 'START_GAME' });
    },

    sendOnlineEmote: (emoteId) => {
      ensureRemoteSession().send({ type: 'SEND_EMOTE', emoteId });
    },

    extendOnlineTimer: () => {
      ensureRemoteSession().send({ type: 'EXTEND_TURN_TIMER' });
    },

    resumeOnlineControl: () => {
      ensureRemoteSession().send({ type: 'RESUME_CONTROL' });
    },

    rematchOnline: () => {
      ensureRemoteSession().send({ type: 'REMATCH' });
    },
  };
});
