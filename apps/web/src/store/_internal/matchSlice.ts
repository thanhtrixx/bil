import { soundEngine } from '@bil/audio';
import {
  type GameCommand,
  type GameSetupConfig,
  type GameState,
  LocalGameSession,
  resolveBotOnlyAuction,
} from '@bil/engine';
import { getTileCameraTarget, useAnimationDirector } from '@bil/scene-3d';
import type { SaveSlotId } from '@bil/ui';
import { listSaveSlots, saveToSlot } from '../saveManager';
import type { FeedbackHelpers } from './feedbackSlice';
import {
  CLEAR_OVERLAYS,
  createPlayingTransitionState,
  isUndoableHumanCommand,
  type StoreGet,
  type StoreSet,
  saveSlotsPatch,
} from './storeTypes';

/** Dependencies required by the match lifecycle and command dispatch slice. */
export interface MatchSliceDeps {
  clearFeedbackTimers: FeedbackHelpers['clearFeedbackTimers'];
  processEventsAndFeedback: FeedbackHelpers['processEventsAndFeedback'];
  sendOnlineCommand: (command: GameCommand) => void;
  loadGameFromSlot: (slotId: SaveSlotId) => void;
  leaveOnlineRoom: () => void;
}

/** Create store actions for local match lifecycle, command dispatch, undo, and debug state injection. */
export function createMatchActions(set: StoreSet, get: StoreGet, deps: MatchSliceDeps) {
  let activeSession: LocalGameSession | null = null;

  const startGame = (config: GameSetupConfig) => {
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
      ...saveSlotsPatch(slots),
      recentEvents: nextEvents,
      undoStack: [],
    });
  };

  const dispatchCommand = (cmd: GameCommand): { ok: boolean; error?: string } => {
    if (get().onlineMode) {
      deps.sendOnlineCommand(cmd);
      return { ok: true };
    }
    const cur = get().gameState;
    if (!cur) return { ok: false, error: 'No active game' };
    const session = activeSession?.getState() === cur ? activeSession : new LocalGameSession(cur);
    activeSession = session;

    const res = session.dispatch(cmd);
    if (!res.ok) return { ok: false, error: res.error };

    const { nextEvents, nextCard } = deps.processEventsAndFeedback(res.events, res.state);
    const slots = saveToSlot('autosave', res.state, undefined, nextEvents);
    const undoStack = isUndoableHumanCommand(cur, cmd) ? [...get().undoStack, cur].slice(-10) : [];
    set({
      gameState: res.state,
      ...saveSlotsPatch(slots),
      recentEvents: nextEvents,
      activeCard: nextCard,
      undoStack,
    });
    return { ok: true };
  };

  const dispatchBatch = (cmds: readonly GameCommand[]): { ok: boolean; error?: string } => {
    const beforeBatch = get().gameState;
    const prevUndoStack = get().undoStack;
    const allUndoable =
      beforeBatch !== null &&
      cmds.length > 0 &&
      cmds.every((c) => isUndoableHumanCommand(beforeBatch, c));

    for (const cmd of cmds) {
      const res = dispatchCommand(cmd);
      if (!res.ok) return res;
    }
    if (allUndoable && beforeBatch) {
      set({ undoStack: [...prevUndoStack, beforeBatch].slice(-10) });
    }
    return { ok: true };
  };

  return {
    startGame,
    rematch: () => {
      const cfg = get().lastGameConfig;
      if (cfg) startGame({ ...cfg, seed: Date.now() & 0x7fffffff });
    },
    resumeSavedGame: () => deps.loadGameFromSlot('autosave'),
    backToLobby: () => {
      if (get().onlineMode) {
        deps.leaveOnlineRoom();
        return;
      }
      set({
        screen: 'lobby',
        selectedTileIndex: null,
        ...saveSlotsPatch(listSaveSlots()),
        ...CLEAR_OVERLAYS,
      });
    },
    dispatchCommand,
    dispatchBatch,
    fastResolveBotAuction: () => {
      const cur = get().gameState;
      if (!cur) return;
      const res = resolveBotOnlyAuction(cur);
      if (res.commands.length > 0) dispatchBatch(res.commands);
    },
    undoLastAction: () => {
      const stack = get().undoStack;
      if (stack.length === 0) return;
      const prev = stack[stack.length - 1]!;
      activeSession = new LocalGameSession(prev);
      useAnimationDirector.getState().syncImmediate(prev);
      soundEngine.play('uiClick');
      const slots = saveToSlot('autosave', prev, undefined, get().recentEvents);
      set({ gameState: prev, undoStack: stack.slice(0, -1), ...saveSlotsPatch(slots) });
    },
    focusTile: (tileIndex: number) =>
      set({ selectedTileIndex: tileIndex, cameraOverride: getTileCameraTarget(tileIndex) }),
    setExternalState: (state: GameState) => {
      deps.clearFeedbackTimers();
      activeSession = new LocalGameSession(state);
      useAnimationDirector.getState().syncImmediate(state);
      set({ ...createPlayingTransitionState(), gameState: state, undoStack: [] });
    },
  };
}
