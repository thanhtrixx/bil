import type { GenericClientWsMessage, GenericRoomSnapshot, MatchPlayerSeat } from '@bil/game-core';
import {
  type BotPersonality,
  type GuestProfile,
  PLAYER_COLORS,
  type RoomConnectionStatus,
  TOKEN_KINDS,
  toTokenKind,
} from '@bil/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RemoteGameSession } from '../../net/remoteSession';

/** Default Vietnamese bot display names for offline 2D matches. */
export const BOT_NAMES = ['Mai', 'Phúc', 'Lộc', 'Thọ', 'Lan', 'Tùng'] as const;

interface RoomSessionSnapshot<TView> {
  room: GenericRoomSnapshot | null;
  view: TView | null;
  playerId: string | null;
  isSpectator: boolean;
  status: RoomConnectionStatus;
}

/** Configuration options for the shared useGameRoomSession hook. */
export interface UseGameRoomSessionOptions<TEvent> {
  gameId: string;
  guestProfile?: GuestProfile;
  initialRoomCode?: string;
  localSeatId?: string;
  defaultTurnTimerSeconds?: number;
  onEvents?: (events: readonly TEvent[]) => void;
}

type DispatchableCommand = Extract<GenericClientWsMessage, { type: 'DISPATCH_COMMAND' }>['command'];

/** State and room actions exposed by useGameRoomSession. */
export interface UseGameRoomSessionResult<TView> {
  room: GenericRoomSnapshot | null;
  view: TView | null;
  playerId: string | null;
  actorId: string | null;
  isSpectator: boolean;
  isHost: boolean;
  status: RoomConnectionStatus;
  roomLive: boolean;
  errorMessage: string | null;
  setErrorMessage: (message: string | null) => void;
  clearError: () => void;
  createRoom: (gameConfig?: unknown, turnTimerSeconds?: number) => void;
  joinRoom: (roomCode: string, seatToken?: string) => void;
  leaveRoom: () => void;
  addBot: (personality?: BotPersonality) => void;
  removeSeat: (playerId: string) => void;
  updateConfig: (gameConfig: unknown) => void;
  startMatch: () => void;
  sendCommand: (command: DispatchableCommand) => void;
  rematch: () => void;
}

function makeEmptySnapshot<TView>(): RoomSessionSnapshot<TView> {
  return {
    room: null,
    view: null,
    playerId: null,
    isSpectator: false,
    status: 'disconnected',
  };
}

function resolveGuestIdentity(profile?: GuestProfile) {
  return {
    name: profile?.name ?? 'Player',
    avatar: toTokenKind(profile?.avatar),
    color: profile?.color ?? PLAYER_COLORS[0],
  };
}

/** Check whether the given player ID currently occupies the host seat in a room snapshot. */
export function isRoomSeatHost(room: GenericRoomSnapshot | null, playerId: string | null): boolean {
  if (!room || !playerId) return false;
  return room.seats.some((seat) => seat.playerId === playerId && seat.isHost);
}

/** Resolve the active view from a live online room or projected offline match state. */
export function resolveActiveGameView<TState, TView>(
  roomLive: boolean,
  roomView: TView | null,
  offlineState: TState | null,
  projectState: (state: TState, localSeatId: string) => TView,
  localSeatId: string,
): TView | null {
  if (roomLive) return roomView;
  return offlineState ? projectState(offlineState, localSeatId) : null;
}

/** Apply a pure domain command to an offline state ref, syncing errors, state, and domain events. */
export function applyOfflineCommandWithRef<TState, TCommand, TEvent>(
  stateRef: { current: TState | null },
  applyFn: (
    state: TState,
    cmd: TCommand,
    ctx: { nowMs: number },
  ) => { ok: true; state: TState; events: readonly TEvent[] } | { ok: false; error: string },
  cmd: TCommand,
  callbacks: {
    setState: (next: TState) => void;
    setError: (msg: string) => void;
    clearError: () => void;
    onEvents?: (events: readonly TEvent[]) => void;
  },
): void {
  const cur = stateRef.current;
  if (!cur) return;
  const res = applyFn(cur, cmd, { nowMs: Date.now() });
  if (!res.ok) {
    callbacks.setError(res.error);
    return;
  }
  stateRef.current = res.state;
  callbacks.clearError();
  callbacks.setState(res.state);
  callbacks.onEvents?.(res.events);
}

/** Leave an active online room or clear local offline match state and stale errors. */
export function leaveActiveMatchToLobby<TState, TView>(
  session: Pick<UseGameRoomSessionResult<TView>, 'roomLive' | 'leaveRoom' | 'clearError'>,
  offlineStateRef: { current: TState | null },
  setOfflineState: (next: TState | null) => void,
): void {
  if (session.roomLive) {
    session.leaveRoom();
    return;
  }
  offlineStateRef.current = null;
  setOfflineState(null);
  session.clearError();
}

/** Build deterministic offline match seats with one local human seat followed by AI bots. */
export function buildOfflineMatchSeats(
  count: number,
  profile?: GuestProfile,
  humanId = 'local-seat',
  botPrefix = 'bot-',
): MatchPlayerSeat[] {
  const seats: MatchPlayerSeat[] = [
    {
      id: humanId,
      name: profile?.name ?? 'Minh',
      isBot: false,
      avatar: toTokenKind(profile?.avatar),
      color: profile?.color ?? PLAYER_COLORS[0],
    },
  ];
  for (let idx = 1; idx < count; idx += 1) {
    seats.push({
      id: `${botPrefix}${idx}`,
      name: `${BOT_NAMES[(idx - 1) % BOT_NAMES.length]} (Bot)`,
      isBot: true,
      personality: 'balanced',
      avatar: TOKEN_KINDS[idx % TOKEN_KINDS.length]!,
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length]!,
    });
  }
  return seats;
}

/** Manage RemoteGameSession lifecycle, room actions, and synced view state for online 2D games. */
export function useGameRoomSession<TView, TEvent = unknown>({
  gameId,
  guestProfile,
  initialRoomCode,
  localSeatId = 'local-seat',
  defaultTurnTimerSeconds = 25,
  onEvents,
}: UseGameRoomSessionOptions<TEvent>): UseGameRoomSessionResult<TView> {
  const [snap, setSnap] = useState<RoomSessionSnapshot<TView>>(makeEmptySnapshot);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const sessionRef = useRef<RemoteGameSession | null>(null);
  const onEventsRef = useRef(onEvents);
  onEventsRef.current = onEvents;

  const acquireSession = useCallback((): RemoteGameSession => {
    if (sessionRef.current) return sessionRef.current;
    const client = new RemoteGameSession({
      onStatusChange: (status) => setSnap((prev) => ({ ...prev, status })),
      onWelcome: (msg) => {
        setSnap((prev) => ({
          ...prev,
          room: msg.room,
          playerId: msg.playerId,
          isSpectator: msg.isSpectator,
          view: (msg.room.gameState as TView | null) ?? null,
        }));
        setErrorMessage(null);
      },
      onRoomSync: (room) => {
        setSnap((prev) => ({
          ...prev,
          room,
          view: (room.gameState as TView | null) ?? null,
        }));
        setErrorMessage(null);
      },
      onEventsBroadcast: (msg) => {
        onEventsRef.current?.(msg.events as unknown as readonly TEvent[]);
        setSnap((prev) => ({
          ...prev,
          view: (msg.gameState as TView | null) ?? null,
        }));
        setErrorMessage(null);
      },
      onCommandRejected: (msg) => setErrorMessage(msg.error),
      onError: (msg) => setErrorMessage(msg),
    });
    sessionRef.current = client;
    return client;
  }, []);

  useEffect(
    () => () => {
      sessionRef.current?.disconnect();
      sessionRef.current = null;
    },
    [],
  );

  const joinRoom = useCallback(
    (roomCode: string, seatToken?: string) => {
      setErrorMessage(null);
      setSnap((prev) => ({ ...prev, status: 'connecting' }));
      acquireSession().connect(roomCode, { ...resolveGuestIdentity(guestProfile), seatToken });
    },
    [acquireSession, guestProfile],
  );

  useEffect(() => {
    if (initialRoomCode) joinRoom(initialRoomCode);
  }, [initialRoomCode, joinRoom]);

  const createRoom = useCallback(
    (gameConfig?: unknown, turnTimerSeconds = defaultTurnTimerSeconds) => {
      setErrorMessage(null);
      setSnap((prev) => ({ ...prev, status: 'connecting' }));
      void acquireSession()
        .createRoom({
          gameId,
          turnTimerSeconds,
          gameConfig,
          ...resolveGuestIdentity(guestProfile),
        })
        .then((res) => joinRoom(res.roomCode, res.seatToken))
        .catch((err) => {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to create room');
          setSnap((prev) => ({ ...prev, status: 'disconnected' }));
        });
    },
    [acquireSession, defaultTurnTimerSeconds, gameId, guestProfile, joinRoom],
  );

  const leaveRoom = useCallback(() => {
    sessionRef.current?.disconnect();
    setSnap(makeEmptySnapshot());
    setErrorMessage(null);
  }, []);

  const roomLive = snap.room?.status === 'playing' || snap.room?.status === 'finished';

  const clearError = useCallback(() => setErrorMessage(null), []);
  const addBot = useCallback(
    (personality?: BotPersonality) => acquireSession().send({ type: 'ADD_BOT', personality }),
    [acquireSession],
  );
  const removeSeat = useCallback(
    (playerId: string) => acquireSession().send({ type: 'REMOVE_SEAT', playerId }),
    [acquireSession],
  );
  const updateConfig = useCallback(
    (gameConfig: unknown) => acquireSession().send({ type: 'UPDATE_ROOM_CONFIG', gameConfig }),
    [acquireSession],
  );
  const startMatch = useCallback(
    () => acquireSession().send({ type: 'START_GAME' }),
    [acquireSession],
  );
  const sendCommand = useCallback(
    (command: DispatchableCommand) => acquireSession().send({ type: 'DISPATCH_COMMAND', command }),
    [acquireSession],
  );
  const rematch = useCallback(() => acquireSession().send({ type: 'REMATCH' }), [acquireSession]);

  return {
    room: snap.room,
    view: snap.view,
    playerId: snap.playerId,
    actorId: roomLive ? snap.playerId : localSeatId,
    isSpectator: snap.isSpectator,
    isHost: isRoomSeatHost(snap.room, snap.playerId),
    status: snap.status,
    roomLive,
    errorMessage,
    setErrorMessage,
    clearError,
    createRoom,
    joinRoom,
    leaveRoom,
    addBot,
    removeSeat,
    updateConfig,
    startMatch,
    sendCommand,
    rematch,
  };
}
