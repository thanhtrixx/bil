import { RoomCodeSchema } from '@bil/engine';
import type { OnlineHudContext, OnlineLobbyProps } from '@bil/ui';
import { useMemo, useRef } from 'react';
import { useGameStore } from '../store/gameStore';

/** Parse and validate an optional ?room=CODE query parameter from the current URL. */
export function getInitialRoomCodeFromUrl(): string | undefined {
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (!raw) return undefined;
    const upper = raw.trim().toUpperCase();
    return RoomCodeSchema.safeParse(upper).success ? upper : undefined;
  } catch {
    return undefined;
  }
}

function buildOnlineHudContext(params: {
  onlineMode: boolean;
  onlineRoom: ReturnType<typeof useGameStore.getState>['onlineRoom'];
  onlinePlayerId: string | null;
  onlineConnectionStatus: ReturnType<typeof useGameStore.getState>['onlineConnectionStatus'];
  onlineEmote: ReturnType<typeof useGameStore.getState>['onlineEmote'];
  emoteId: number;
  onExtendTimer: () => void;
  onResumeControl: () => void;
  onSendEmote: ReturnType<typeof useGameStore.getState>['sendOnlineEmote'];
}): OnlineHudContext | null {
  if (!params.onlineMode || !params.onlineRoom || !params.onlinePlayerId) return null;
  const localSeat = params.onlineRoom.seats.find((s) => s.playerId === params.onlinePlayerId);
  return {
    roomCode: params.onlineRoom.roomCode,
    localPlayerId: params.onlinePlayerId,
    connectionStatus: params.onlineConnectionStatus,
    turnDeadlineMs: params.onlineRoom.turnDeadlineMs,
    timerExtendedThisTurn: params.onlineRoom.timerExtendedThisTurn,
    isBotTakeover: Boolean(localSeat?.botTakeover),
    lastEmote: params.onlineEmote
      ? {
          playerId: params.onlineEmote.playerId,
          emote: params.onlineEmote.emoteId,
          id: params.emoteId,
        }
      : null,
    onExtendTimer: params.onExtendTimer,
    onResumeControl: params.onResumeControl,
    onSendEmote: params.onSendEmote,
  };
}

function useEmoteSequence(
  onlineEmote: ReturnType<typeof useGameStore.getState>['onlineEmote'],
): number {
  const seqRef = useRef(0);
  const lastRef = useRef<typeof onlineEmote>(null);
  if (onlineEmote !== lastRef.current) {
    lastRef.current = onlineEmote;
    if (onlineEmote) seqRef.current += 1;
  }
  return seqRef.current;
}

/** Build memoized OnlineLobbyProps wired to the Zustand store's online room state and actions. */
export function useOnlineLobbyProps(initialRoomCode: string | undefined): OnlineLobbyProps {
  const onlineRoom = useGameStore((s) => s.onlineRoom);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const onlineConnectionStatus = useGameStore((s) => s.onlineConnectionStatus);
  const onlineError = useGameStore((s) => s.onlineError);
  const createOnlineRoom = useGameStore((s) => s.createOnlineRoom);
  const joinOnlineRoom = useGameStore((s) => s.joinOnlineRoom);
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom);
  const updateOnlineSeat = useGameStore((s) => s.updateOnlineSeat);
  const updateOnlineConfig = useGameStore((s) => s.updateOnlineConfig);
  const addOnlineBot = useGameStore((s) => s.addOnlineBot);
  const removeOnlineSeat = useGameStore((s) => s.removeOnlineSeat);
  const startOnlineGame = useGameStore((s) => s.startOnlineGame);

  return useMemo(
    () => ({
      room: onlineRoom,
      localPlayerId: onlinePlayerId,
      connectionStatus: onlineConnectionStatus,
      error: onlineError,
      initialRoomCode,
      onCreateRoom: (opts) => {
        void createOnlineRoom(opts);
      },
      onJoinRoom: joinOnlineRoom,
      onLeaveRoom: leaveOnlineRoom,
      onUpdateSeat: updateOnlineSeat,
      onUpdateRoomConfig: updateOnlineConfig,
      onAddBot: addOnlineBot,
      onRemoveSeat: removeOnlineSeat,
      onStartMatch: startOnlineGame,
    }),
    [
      onlineRoom,
      onlinePlayerId,
      onlineConnectionStatus,
      onlineError,
      initialRoomCode,
      createOnlineRoom,
      joinOnlineRoom,
      leaveOnlineRoom,
      updateOnlineSeat,
      updateOnlineConfig,
      addOnlineBot,
      removeOnlineSeat,
      startOnlineGame,
    ],
  );
}

/** Build memoized OnlineHudContext for in-game multiplayer HUD controls and emotes. */
export function useOnlineHudContext(): OnlineHudContext | null {
  const onlineMode = useGameStore((s) => s.onlineMode);
  const onlineRoom = useGameStore((s) => s.onlineRoom);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const onlineConnectionStatus = useGameStore((s) => s.onlineConnectionStatus);
  const onlineEmote = useGameStore((s) => s.onlineEmote);
  const extendOnlineTimer = useGameStore((s) => s.extendOnlineTimer);
  const resumeOnlineControl = useGameStore((s) => s.resumeOnlineControl);
  const sendOnlineEmote = useGameStore((s) => s.sendOnlineEmote);
  const emoteId = useEmoteSequence(onlineEmote);

  return useMemo(
    () =>
      buildOnlineHudContext({
        onlineMode,
        onlineRoom,
        onlinePlayerId,
        onlineConnectionStatus,
        onlineEmote,
        emoteId,
        onExtendTimer: extendOnlineTimer,
        onResumeControl: resumeOnlineControl,
        onSendEmote: sendOnlineEmote,
      }),
    [
      onlineMode,
      onlineRoom,
      onlinePlayerId,
      onlineConnectionStatus,
      onlineEmote,
      emoteId,
      extendOnlineTimer,
      resumeOnlineControl,
      sendOnlineEmote,
    ],
  );
}

/** Resolve the rematch callback for either an online host or a local match. */
export function resolveRematchHandler(opts: {
  onlineMode: boolean;
  onlinePlayerId: string | null;
  onlineRoom: ReturnType<typeof useGameStore.getState>['onlineRoom'];
  lastGameConfig: ReturnType<typeof useGameStore.getState>['lastGameConfig'];
  rematchOnline: () => void;
  rematch: () => void;
}): (() => void) | undefined {
  if (opts.onlineMode) {
    const isHost = Boolean(
      opts.onlinePlayerId &&
        opts.onlineRoom?.seats.some((seat) => seat.playerId === opts.onlinePlayerId && seat.isHost),
    );
    return isHost ? opts.rematchOnline : undefined;
  }
  return opts.lastGameConfig ? opts.rematch : undefined;
}
