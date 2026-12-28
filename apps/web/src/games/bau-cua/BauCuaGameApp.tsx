import { soundEngine } from '@bil/audio';
import {
  type BauCuaCommand,
  type BauCuaEvent,
  type BauCuaGameConfig,
  type BauCuaMascot,
  type BauCuaPlayerView,
  type BauCuaState,
  bauCuaGameDefinition,
} from '@bil/game-bau-cua';
import type { GuestProfile } from '@bil/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadUserPreferences } from '../../store/preferencesManager';
import {
  applyOfflineCommandWithRef,
  buildOfflineMatchSeats,
  mapSessionToLobbyProps,
  useGameRoomSession,
} from '../shared';
import { BauCuaLobbyPanel } from './_internal/BauCuaLobbyPanel';
import { BauCuaTableView } from './_internal/BauCuaTableView';
import { mapBauCuaEventsToSfx } from './_internal/bauCuaView';

const LOCAL_SEAT_ID = 'bc-local-seat';
const BOT_SEAT_PREFIX = 'bc-bot-';

function nextBotAction(state: BauCuaState): BauCuaCommand | null {
  if (state.phase !== 'BETTING') return null;
  const botId = bauCuaGameDefinition
    .getActingPlayerIds(state)
    .find((id) => id.startsWith(BOT_SEAT_PREFIX));
  if (!botId) return null;
  return bauCuaGameDefinition.chooseBotCommand?.(state, botId) ?? null;
}

function triggerBauCuaAudio(events: readonly BauCuaEvent[]): void {
  for (const sfx of mapBauCuaEventsToSfx(events)) soundEngine.play(sfx);
}

/** Props for the lazily loaded Bầu Cua Tôm Cá game application. */
export interface BauCuaGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Lazily loaded Bầu Cua Tôm Cá client supporting offline bot play and online Cloudflare DO rooms. */
export default function BauCuaGameApp({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: BauCuaGameAppProps) {
  const language = loadUserPreferences().language ?? 'vi';
  const [offlineState, setOfflineState] = useState<BauCuaState | null>(null);
  const [lastSetup, setLastSetup] = useState<{ count: number; cfg: BauCuaGameConfig } | null>(null);
  const offlineStateRef = useRef<BauCuaState | null>(null);
  offlineStateRef.current = offlineState;

  const session = useGameRoomSession<BauCuaPlayerView, BauCuaEvent>({
    gameId: 'bau-cua',
    guestProfile,
    initialRoomCode,
    localSeatId: LOCAL_SEAT_ID,
    defaultTurnTimerSeconds: 25,
    onEvents: triggerBauCuaAudio,
  });

  const launchOffline = useCallback(
    (count: number, cfg: BauCuaGameConfig) => {
      setLastSetup({ count, cfg });
      session.clearError();
      const init = bauCuaGameDefinition.createInitialState({
        seed: Date.now() & 0x7fffffff,
        players: buildOfflineMatchSeats(count, guestProfile, LOCAL_SEAT_ID, BOT_SEAT_PREFIX),
        config: cfg,
      });
      offlineStateRef.current = init.state;
      triggerBauCuaAudio(init.events);
      setOfflineState(init.state);
    },
    [guestProfile, session.clearError],
  );

  const runOfflineCommand = useCallback(
    (cmd: BauCuaCommand) =>
      applyOfflineCommandWithRef(offlineStateRef, bauCuaGameDefinition.applyCommand, cmd, {
        setState: setOfflineState,
        setError: session.setErrorMessage,
        clearError: session.clearError,
        onEvents: triggerBauCuaAudio,
      }),
    [session.clearError, session.setErrorMessage],
  );

  useEffect(() => {
    const botCmd = offlineState ? nextBotAction(offlineState) : null;
    if (!botCmd) return;
    const ms = botCmd.type === 'PLACE_BET' ? 420 : 320;
    const handle = window.setTimeout(() => runOfflineCommand(botCmd), ms);
    return () => window.clearTimeout(handle);
  }, [offlineState, runOfflineCommand]);

  const currentView = session.roomLive
    ? session.view
    : offlineState
      ? bauCuaGameDefinition.projectStateForPlayer(offlineState, LOCAL_SEAT_ID)
      : null;

  const dispatchCommand = (command: BauCuaCommand) => {
    if (session.roomLive) session.sendCommand(command);
    else runOfflineCommand(command);
  };

  if (currentView) {
    const actorId = session.actorId;
    return (
      <BauCuaTableView
        language={language}
        view={currentView}
        localPlayerId={actorId}
        isSpectator={session.roomLive ? session.isSpectator : false}
        isOnline={session.roomLive}
        isHost={session.isHost}
        errorMessage={session.errorMessage}
        onPlaceBet={(mascot: BauCuaMascot, amount: number) =>
          actorId && dispatchCommand({ type: 'PLACE_BET', playerId: actorId, mascot, amount })
        }
        onClearBets={() => actorId && dispatchCommand({ type: 'CLEAR_BETS', playerId: actorId })}
        onLockBet={() => actorId && dispatchCommand({ type: 'LOCK_BET', playerId: actorId })}
        onNextRound={() => actorId && dispatchCommand({ type: 'NEXT_ROUND', playerId: actorId })}
        onPlayAgain={() => {
          if (session.roomLive) session.rematch();
          else if (lastSetup) launchOffline(lastSetup.count, lastSetup.cfg);
        }}
        onBackToLobby={() => {
          if (session.roomLive) session.leaveRoom();
          else {
            offlineStateRef.current = null;
            setOfflineState(null);
            session.clearError();
          }
        }}
        onBackToPortal={onBackToPortal}
      />
    );
  }

  return (
    <BauCuaLobbyPanel
      language={language}
      initialRoomCode={initialRoomCode}
      onStartOffline={launchOffline}
      {...mapSessionToLobbyProps<BauCuaPlayerView, BauCuaGameConfig>(session, onBackToPortal, () =>
        soundEngine.play('uiClick'),
      )}
    />
  );
}
