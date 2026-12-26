import { soundEngine } from '@bil/audio';
import type { GameCommand, RoomSnapshot } from '@bil/engine';
import { useAnimationDirector } from '@bil/scene-3d';
import { RemoteGameSession } from '../../net/remoteSession';
import type { FeedbackHelpers } from './feedbackSlice';
import {
  createPlayingTransitionState,
  type GameStoreState,
  type StoreGet,
  type StoreSet,
} from './storeTypes';

type OnlineActions = Pick<
  GameStoreState,
  | 'createOnlineRoom'
  | 'joinOnlineRoom'
  | 'leaveOnlineRoom'
  | 'updateOnlineSeat'
  | 'updateOnlineConfig'
  | 'addOnlineBot'
  | 'removeOnlineSeat'
  | 'startOnlineGame'
  | 'sendOnlineEmote'
  | 'extendOnlineTimer'
  | 'resumeOnlineControl'
  | 'rematchOnline'
>;

/** Result of creating the online multiplayer store slice. */
export interface OnlineSliceResult {
  actions: OnlineActions;
  sendOnlineCommand: (command: GameCommand) => void;
}

/** Reconcile local screen and gameState with an incoming authoritative RoomSnapshot. */
export function syncOnlineRoomState(
  set: StoreSet,
  get: StoreGet,
  room: RoomSnapshot,
  extra?: Partial<GameStoreState>,
): void {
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
}

/** Create store actions and command sender for Cloudflare DO online multiplayer rooms. */
export function createOnlineActions(
  set: StoreSet,
  get: StoreGet,
  feedback: FeedbackHelpers,
): OnlineSliceResult {
  let remoteSession: RemoteGameSession | null = null;

  const ensureRemoteSession = (): RemoteGameSession => {
    if (remoteSession) return remoteSession;
    remoteSession = new RemoteGameSession({
      onStatusChange: (status) => set({ onlineConnectionStatus: status }),
      onWelcome: (msg) => {
        syncOnlineRoomState(set, get, msg.room, {
          onlineMode: true,
          onlinePlayerId: msg.playerId,
          onlineError: null,
        });
      },
      onRoomSync: (room) => syncOnlineRoomState(set, get, room),
      onEventsBroadcast: (msg) => {
        const { nextEvents, nextCard } = feedback.processEventsAndFeedback(
          msg.events,
          msg.gameState,
        );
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
        feedback.triggerEmote(msg.playerId, msg.emoteId);
      },
      onCommandRejected: (msg) => {
        set({ onlineError: msg.error });
        if (get().screen === 'playing') {
          feedback.triggerBanner('jail', msg.error, 'rose');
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
          feedback.triggerBanner('jail', message, 'rose');
        }
      },
    });
    return remoteSession;
  };

  const actions: OnlineActions = {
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
      feedback.clearFeedbackTimers();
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

  return {
    actions,
    sendOnlineCommand: (command) => {
      ensureRemoteSession().send({ type: 'DISPATCH_COMMAND', command });
    },
  };
}
