import { soundEngine } from '@bil/audio';
import { type GameCommand, LocalGameSession, resolveBotOnlyAuction } from '@bil/engine';
import { getTileCameraTarget, useAnimationDirector } from '@bil/scene-3d';
import { listSaveSlots, saveToSlot } from '../saveManager';
import type { FeedbackHelpers } from './feedbackSlice';
import {
  computeNextUndoStack,
  createPlayingTransitionState,
  type GameStoreState,
  hasAnySave,
  type StoreGet,
  type StoreSet,
  UNDOABLE_HUMAN_COMMANDS,
} from './storeTypes';

type MatchActions = Pick<
  GameStoreState,
  | 'startGame'
  | 'rematch'
  | 'resumeSavedGame'
  | 'backToLobby'
  | 'dispatchCommand'
  | 'dispatchBatch'
  | 'fastResolveBotAuction'
  | 'undoLastAction'
  | 'focusTile'
  | 'setExternalState'
>;

/** Dependencies required by the match lifecycle and command dispatch slice. */
export interface MatchSliceDeps {
  clearFeedbackTimers: FeedbackHelpers['clearFeedbackTimers'];
  processEventsAndFeedback: FeedbackHelpers['processEventsAndFeedback'];
  sendOnlineCommand: (command: GameCommand) => void;
}

/** Create store actions for local match lifecycle, command dispatch, undo, and debug state injection. */
export function createMatchActions(
  set: StoreSet,
  get: StoreGet,
  deps: MatchSliceDeps,
): MatchActions {
  let activeSession: LocalGameSession | null = null;

  return {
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
      deps.clearFeedbackTimers();
      activeSession = new LocalGameSession(state);
      useAnimationDirector.getState().syncImmediate(state);
      set({
        ...createPlayingTransitionState(),
        gameState: state,
        undoStack: [],
      });
    },
  };
}
