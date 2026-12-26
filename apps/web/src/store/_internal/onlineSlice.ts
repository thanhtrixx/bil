import { soundEngine } from '@bil/audio';
import type {
  BotPersonality,
  ClientWsMessage,
  GameCommand,
  HouseRulesConfig,
  MapId,
  RoomSnapshot,
  TokenKind,
} from '@bil/engine';
import { useAnimationDirector } from '@bil/scene-3d';
import type { OnlineEmoteId } from '@bil/shared';
import { RemoteGameSession } from '../../net/remoteSession';
import type { FeedbackHelpers } from './feedbackSlice';
import {
  CLEAR_OVERLAYS,
  createPlayingTransitionState,
  type GameStoreData,
  type StoreGet,
  type StoreSet,
} from './storeTypes';

function syncOnlineRoomState(
  set: StoreSet,
  get: StoreGet,
  room: RoomSnapshot,
  extra?: Partial<GameStoreData>,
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
      ...CLEAR_OVERLAYS,
      onlineRoom: room,
      ...extra,
    });
    return;
  }
  set({ onlineRoom: room, ...extra });
}

/** Create store actions and command sender for Cloudflare DO online multiplayer rooms. */
export function createOnlineActions(set: StoreSet, get: StoreGet, feedback: FeedbackHelpers) {
  let remoteSession: RemoteGameSession | null = null;

  const leaveOnlineRoom = () => {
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
      ...CLEAR_OVERLAYS,
    });
  };

  const reportError = (message: string) => {
    set({ onlineError: message });
    if (get().screen === 'playing') feedback.triggerBanner('jail', message, 'rose');
  };

  const ensureRemoteSession = (): RemoteGameSession => {
    if (remoteSession) return remoteSession;
    remoteSession = new RemoteGameSession({
      onStatusChange: (onlineConnectionStatus) => set({ onlineConnectionStatus }),
      onWelcome: (msg) =>
        syncOnlineRoomState(set, get, msg.room, {
          onlineMode: true,
          onlinePlayerId: msg.playerId,
          onlineError: null,
        }),
      onRoomSync: (room) => syncOnlineRoomState(set, get, room),
      onEventsBroadcast: (msg) => {
        const { nextEvents, nextCard } = feedback.processEventsAndFeedback(
          msg.events,
          msg.gameState,
        );
        const curRoom = get().onlineRoom;
        set({
          gameState: msg.gameState,
          recentEvents: nextEvents,
          activeCard: nextCard,
          onlineRoom: curRoom
            ? {
                ...curRoom,
                gameState: msg.gameState,
                turnDeadlineMs: msg.turnDeadlineMs,
                timerExtendedThisTurn: msg.timerExtendedThisTurn,
                version: msg.version,
                status: msg.gameState.phase === 'GAME_OVER' ? 'finished' : curRoom.status,
              }
            : null,
        });
      },
      onEmote: (msg) => feedback.triggerEmote(msg.playerId, msg.emoteId),
      onCommandRejected: (msg) => reportError(msg.error),
      onError: (message, code) => {
        if (code === 'REMOVED_FROM_ROOM') {
          leaveOnlineRoom();
          set({ onlineError: message });
          return;
        }
        reportError(message);
      },
    });
    return remoteSession;
  };

  const send = (msg: ClientWsMessage): void => {
    ensureRemoteSession().send(msg);
  };

  return {
    actions: {
      createOnlineRoom: async (opts: { name: string; token?: TokenKind; color?: string }) => {
        const session = ensureRemoteSession();
        set({ onlineError: null, onlineConnectionStatus: 'connecting' });
        try {
          const created = await session.createRoom(opts);
          session.connect(created.roomCode, { ...opts, seatToken: created.seatToken });
        } catch (err) {
          set({
            onlineError: err instanceof Error ? err.message : 'Failed to create room',
            onlineConnectionStatus: 'disconnected',
          });
        }
      },
      joinOnlineRoom: (opts: {
        roomCode: string;
        name: string;
        token?: TokenKind;
        color?: string;
      }) => {
        const session = ensureRemoteSession();
        set({ onlineError: null, onlineConnectionStatus: 'connecting' });
        session.connect(opts.roomCode.trim().toUpperCase(), {
          name: opts.name,
          token: opts.token,
          color: opts.color,
        });
      },
      leaveOnlineRoom,
      updateOnlineSeat: (patch: { name?: string; token?: TokenKind; color?: string }) =>
        send({ type: 'UPDATE_SEAT', ...patch }),
      updateOnlineConfig: (patch: {
        mapId?: MapId;
        houseRules?: Partial<HouseRulesConfig>;
        turnTimerSeconds?: number;
      }) => send({ type: 'UPDATE_ROOM_CONFIG', ...patch }),
      addOnlineBot: (personality?: BotPersonality) => send({ type: 'ADD_BOT', personality }),
      removeOnlineSeat: (playerId: string) => send({ type: 'REMOVE_SEAT', playerId }),
      startOnlineGame: () => send({ type: 'START_GAME' }),
      sendOnlineEmote: (emoteId: OnlineEmoteId) => send({ type: 'SEND_EMOTE', emoteId }),
      extendOnlineTimer: () => send({ type: 'EXTEND_TURN_TIMER' }),
      resumeOnlineControl: () => send({ type: 'RESUME_CONTROL' }),
      rematchOnline: () => send({ type: 'REMATCH' }),
    },
    sendOnlineCommand: (command: GameCommand) => send({ type: 'DISPATCH_COMMAND', command }),
  };
}
