import { soundEngine } from '@bil/audio';
import type { GenericRoomSnapshot } from '@bil/game-core';
import {
  type LoToCommand,
  type LoToEvent,
  type LoToGameConfig,
  type LoToPlayerView,
  type LoToState,
  loToGameDefinition,
} from '@bil/game-lo-to';
import type { GuestProfile } from '@bil/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadUserPreferences } from '../../store/preferencesManager';
import {
  applyOfflineCommandWithRef,
  buildOfflineMatchSeats,
  leaveActiveMatchToLobby,
  mapSessionToLobbyProps,
  resolveActiveGameView,
  useGameRoomSession,
} from '../shared';
import { LoToLobbyPanel } from './_internal/LoToLobbyPanel';
import { LoToTableView } from './_internal/LoToTableView';
import { mapLoToEventsToSfx } from './_internal/loToView';

const LO_TO_LOCAL_ID = 'lo-to-local';
const LO_TO_BOT_PREFIX = 'bot-';

function findBotStepOfType(
  state: LoToState,
  botIds: readonly string[],
  cmdType: LoToCommand['type'],
  delayMs: number,
): { cmd: LoToCommand; delayMs: number } | null {
  for (const botId of botIds) {
    const cmd = loToGameDefinition.chooseBotCommand?.(state, botId);
    if (cmd?.type === cmdType) return { cmd, delayMs };
  }
  return null;
}

function findNextLoToBotStep(state: LoToState): { cmd: LoToCommand; delayMs: number } | null {
  if (state.winnerId !== null) return null;
  const botIds = state.players.filter((p) => p.isBot).map((p) => p.id);
  const claimStep = findBotStepOfType(state, botIds, 'CLAIM_KINH', 420);
  if (claimStep) return claimStep;

  const callerId = loToGameDefinition.getActingPlayerIds(state)[0];
  if (callerId && botIds.includes(callerId)) {
    const drawStep = findBotStepOfType(state, [callerId], 'DRAW_NUMBER', 700);
    if (drawStep) return drawStep;
  }

  return state.config.autoMark ? null : findBotStepOfType(state, botIds, 'MARK_NUMBER', 320);
}

function playLoToEventsSfx(events: readonly LoToEvent[]): void {
  for (const cue of mapLoToEventsToSfx(events)) {
    soundEngine.play(cue);
  }
}

function extractFalseKinhPlayerId(events: readonly LoToEvent[]): string | null {
  for (const event of events) {
    if (event.type === 'LO_TO_FALSE_KINH') return event.playerId;
  }
  return null;
}

function buildSeatConnectionMap(room: GenericRoomSnapshot | null): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  if (!room) return map;
  for (const seat of room.seats) {
    map[seat.playerId] = seat.connected;
  }
  return map;
}

function resolveFalseKinhName(
  view: LoToPlayerView | null,
  offenderId: string | null,
): string | null {
  if (!offenderId) return null;
  return view?.players.find((p) => p.id === offenderId)?.name ?? offenderId;
}

/** Props for the lazily loaded Lô Tô Hội Xuân 3D application shell. */
export interface LoToGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Lazily loaded Lô Tô Hội Xuân experience supporting offline bots and online DO rooms. */
export default function LoToGameApp({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: LoToGameAppProps) {
  const language = loadUserPreferences().language ?? 'vi';
  const [offlineState, setOfflineState] = useState<LoToState | null>(null);
  const [offlineSetup, setOfflineSetup] = useState<{
    playerCount: number;
    config: LoToGameConfig;
  } | null>(null);
  const [falseKinhPlayerId, setFalseKinhPlayerId] = useState<string | null>(null);
  const falseKinhSeqRef = useRef(0);
  const falseKinhTimerRef = useRef<number | null>(null);
  const offlineStateRef = useRef<LoToState | null>(null);
  offlineStateRef.current = offlineState;

  const handleDomainEvents = useCallback((events: readonly LoToEvent[]) => {
    playLoToEventsSfx(events);
    const offenderId = extractFalseKinhPlayerId(events);
    if (!offenderId) return;
    falseKinhSeqRef.current += 1;
    if (falseKinhTimerRef.current !== null) window.clearTimeout(falseKinhTimerRef.current);
    setFalseKinhPlayerId(offenderId);
    falseKinhTimerRef.current = window.setTimeout(() => {
      setFalseKinhPlayerId(null);
      falseKinhTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(
    () => () => {
      if (falseKinhTimerRef.current !== null) window.clearTimeout(falseKinhTimerRef.current);
    },
    [],
  );

  const session = useGameRoomSession<LoToPlayerView, LoToEvent>({
    gameId: 'lo-to',
    guestProfile,
    initialRoomCode,
    localSeatId: LO_TO_LOCAL_ID,
    defaultTurnTimerSeconds: 15,
    onEvents: handleDomainEvents,
  });

  const startOffline = useCallback(
    (playerCount: number, config: LoToGameConfig) => {
      setOfflineSetup({ playerCount, config });
      setFalseKinhPlayerId(null);
      session.clearError();
      const { state, events } = loToGameDefinition.createInitialState({
        seed: Date.now() & 0x7fffffff,
        players: buildOfflineMatchSeats(
          playerCount,
          guestProfile,
          LO_TO_LOCAL_ID,
          LO_TO_BOT_PREFIX,
        ),
        config,
      });
      offlineStateRef.current = state;
      handleDomainEvents(events);
      setOfflineState(state);
    },
    [guestProfile, handleDomainEvents, session.clearError],
  );

  const dispatchOffline = useCallback(
    (cmd: LoToCommand) =>
      applyOfflineCommandWithRef(offlineStateRef, loToGameDefinition.applyCommand, cmd, {
        setState: setOfflineState,
        setError: session.setErrorMessage,
        clearError: session.clearError,
        onEvents: handleDomainEvents,
      }),
    [handleDomainEvents, session.clearError, session.setErrorMessage],
  );

  useEffect(() => {
    if (!offlineState) return;
    const step = findNextLoToBotStep(offlineState);
    if (!step) return;
    const timer = window.setTimeout(() => dispatchOffline(step.cmd), step.delayMs);
    return () => window.clearTimeout(timer);
  }, [offlineState, dispatchOffline]);

  const activeView = useMemo<LoToPlayerView | null>(
    () =>
      resolveActiveGameView(
        session.roomLive,
        session.view,
        offlineState,
        loToGameDefinition.projectStateForPlayer,
        LO_TO_LOCAL_ID,
      ),
    [session.roomLive, session.view, offlineState],
  );

  const dispatchActive = useCallback(
    (cmd: LoToCommand) => {
      if (session.roomLive) session.sendCommand(cmd);
      else dispatchOffline(cmd);
    },
    [session.roomLive, session.sendCommand, dispatchOffline],
  );

  const seatConnections = useMemo(() => buildSeatConnectionMap(session.room), [session.room]);
  const actorId = session.actorId;

  if (activeView) {
    return (
      <LoToTableView
        language={language}
        view={activeView}
        localPlayerId={actorId}
        isSpectator={session.roomLive && session.isSpectator}
        isOnline={session.roomLive}
        isHost={session.isHost}
        roomCode={session.roomLive ? session.room?.roomCode : null}
        seatConnections={session.roomLive ? seatConnections : undefined}
        falseKinhPlayerName={resolveFalseKinhName(activeView, falseKinhPlayerId)}
        falseKinhKey={falseKinhSeqRef.current}
        errorMessage={session.errorMessage}
        onDrawNumber={() => actorId && dispatchActive({ type: 'DRAW_NUMBER', playerId: actorId })}
        onMarkNumber={(value) =>
          actorId && dispatchActive({ type: 'MARK_NUMBER', playerId: actorId, value })
        }
        onClaimKinh={() => actorId && dispatchActive({ type: 'CLAIM_KINH', playerId: actorId })}
        onPlayAgain={() => {
          setFalseKinhPlayerId(null);
          if (session.roomLive) session.rematch();
          else if (offlineSetup) startOffline(offlineSetup.playerCount, offlineSetup.config);
        }}
        onBackToLobby={() => {
          setFalseKinhPlayerId(null);
          leaveActiveMatchToLobby(session, offlineStateRef, setOfflineState);
        }}
        onBackToPortal={onBackToPortal}
      />
    );
  }

  return (
    <LoToLobbyPanel
      language={language}
      initialRoomCode={initialRoomCode}
      onStartOffline={startOffline}
      {...mapSessionToLobbyProps<LoToPlayerView, LoToGameConfig>(session, onBackToPortal, () =>
        soundEngine.play('uiClick'),
      )}
    />
  );
}
