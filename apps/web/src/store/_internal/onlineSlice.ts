import { soundEngine } from '@bil/audio';
import {
  type BotPersonality,
  DEFAULT_HOUSE_RULES,
  type DomainEvent,
  type GameCommand,
  type GameState,
  type HouseRulesConfig,
  type MapId,
  MonopolyGameConfigSchema,
  type RoomSeat,
  type RoomSnapshot,
  type TokenKind,
} from '@bil/engine';
import type { GenericClientWsMessage, GenericRoomSeat, GenericRoomSnapshot } from '@bil/game-core';
import { useAnimationDirector } from '@bil/scene-3d';
import { type OnlineEmoteId, TOKEN_KINDS } from '@bil/shared';
import { RemoteGameSession } from '../../net/remoteSession';
import type { FeedbackHelpers } from './feedbackSlice';
import {
  CLEAR_OVERLAYS,
  createPlayingTransitionState,
  type GameStoreData,
  type StoreGet,
  type StoreSet,
} from './storeTypes';

const TOKEN_KIND_SET: ReadonlySet<string> = new Set(TOKEN_KINDS);

function resolveSeatToken(avatar: string): TokenKind {
  return TOKEN_KIND_SET.has(avatar) ? (avatar as TokenKind) : 'tophat';
}

function mapGenericRoomSeat(seat: GenericRoomSeat): RoomSeat {
  return {
    seatIndex: seat.seatIndex,
    playerId: seat.playerId,
    name: seat.name,
    token: resolveSeatToken(seat.avatar),
    color: seat.color,
    isBot: seat.isBot,
    personality: seat.personality,
    connected: seat.connected,
    isHost: seat.isHost,
    afkConsecutiveTurns: seat.afkConsecutiveTurns,
    botTakeover: seat.botTakeover,
  };
}

function buildMonopolyConfigPatch(
  curRoom: RoomSnapshot | null,
  patch: { mapId?: MapId; houseRules?: Partial<HouseRulesConfig> },
) {
  if (patch.mapId === undefined && patch.houseRules === undefined) return undefined;
  return {
    mapId: patch.mapId ?? curRoom?.mapId ?? 'vietnam',
    houseRules: {
      ...(curRoom?.houseRules ?? DEFAULT_HOUSE_RULES),
      ...patch.houseRules,
    },
  };
}

/** Adapt a generic room snapshot into a Monopoly RoomSnapshot with safe config and avatar fallbacks. */
export function toMonopolyRoomSnapshot(snapshot: GenericRoomSnapshot): RoomSnapshot {
  const parsedConfig = MonopolyGameConfigSchema.safeParse(snapshot.gameConfig);
  const config = parsedConfig.success
    ? parsedConfig.data
    : { mapId: 'vietnam' as const, houseRules: DEFAULT_HOUSE_RULES };

  return {
    roomCode: snapshot.roomCode,
    status: snapshot.status,
    mapId: config.mapId,
    houseRules: config.houseRules,
    turnTimerSeconds: snapshot.turnTimerSeconds,
    seats: snapshot.seats.map(mapGenericRoomSeat),
    gameState: snapshot.gameState as GameState | null,
    turnDeadlineMs: snapshot.turnDeadlineMs,
    timerExtendedThisTurn: snapshot.timerExtendedThisTurn,
    version: snapshot.version,
  };
}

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
        syncOnlineRoomState(set, get, toMonopolyRoomSnapshot(msg.room), {
          onlineMode: true,
          onlinePlayerId: msg.playerId,
          onlineError: null,
        }),
      onRoomSync: (room) => syncOnlineRoomState(set, get, toMonopolyRoomSnapshot(room)),
      onEventsBroadcast: (msg) => {
        const events = msg.events as DomainEvent[];
        const gameState = msg.gameState as GameState;
        const { nextEvents, nextCard } = feedback.processEventsAndFeedback(events, gameState);
        const curRoom = get().onlineRoom;
        set({
          gameState,
          recentEvents: nextEvents,
          activeCard: nextCard,
          onlineRoom: curRoom
            ? {
                ...curRoom,
                gameState,
                turnDeadlineMs: msg.turnDeadlineMs,
                timerExtendedThisTurn: msg.timerExtendedThisTurn,
                version: msg.version,
                status: gameState.phase === 'GAME_OVER' ? 'finished' : curRoom.status,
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

  const send = (msg: GenericClientWsMessage): void => {
    ensureRemoteSession().send(msg);
  };

  return {
    actions: {
      createOnlineRoom: async (opts: { name: string; token?: TokenKind; color?: string }) => {
        const session = ensureRemoteSession();
        set({ onlineError: null, onlineConnectionStatus: 'connecting' });
        try {
          const created = await session.createRoom({
            gameId: 'monopoly',
            name: opts.name,
            avatar: opts.token,
            color: opts.color,
          });
          session.connect(created.roomCode, {
            name: opts.name,
            avatar: opts.token,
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
          avatar: opts.token,
          color: opts.color,
        });
      },
      leaveOnlineRoom,
      updateOnlineSeat: (patch: { name?: string; token?: TokenKind; color?: string }) =>
        send({
          type: 'UPDATE_SEAT',
          name: patch.name,
          avatar: patch.token,
          color: patch.color,
        }),
      updateOnlineConfig: (patch: {
        mapId?: MapId;
        houseRules?: Partial<HouseRulesConfig>;
        turnTimerSeconds?: number;
      }) =>
        send({
          type: 'UPDATE_ROOM_CONFIG',
          turnTimerSeconds: patch.turnTimerSeconds,
          gameConfig: buildMonopolyConfigPatch(get().onlineRoom, patch),
        }),
      switchOnlineGame: (gameId: string) => send({ type: 'SWITCH_GAME', gameId }),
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
