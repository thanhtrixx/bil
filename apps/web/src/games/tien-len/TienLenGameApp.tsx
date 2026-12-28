import { soundEngine } from '@bil/audio';
import {
  type TienLenCommand,
  type TienLenEvent,
  type TienLenGameConfig,
  type TienLenPlayerView,
  type TienLenState,
  tienLenGameDefinition,
} from '@bil/game-tien-len';
import type { GuestProfile } from '@bil/shared';
import { GameButton, GameCrestArt, UI_COPY } from '@bil/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadUserPreferences } from '../../store/preferencesManager';
import {
  applyOfflineCommandWithRef,
  buildOfflineMatchSeats,
  type GameJuiceMap,
  OnlineWaitingRoom,
  useGameJuice,
  useGameRoomSession,
} from '../shared';
import { TienLenLobbyForm } from './_internal/TienLenLobbyForm';
import { TienLenTableView } from './_internal/TienLenTableView';

const TL_LOCAL_SEAT_ID = 'tl-local-seat';
const TL_BOT_PREFIX = 'tl-bot-';
const TL_DEFAULT_CONFIG: TienLenGameConfig = { requireLowestOpening: true };

const TIEN_LEN_JUICE_MAP: GameJuiceMap<TienLenEvent> = {
  TIEN_LEN_STARTED: { sfx: 'roundStart' },
  TIEN_LEN_PLAYED: {
    sfx: (ev) => (ev.isBombCut ? ['cardDeal', 'buzzer'] : 'cardDeal'),
    callout: (ev) => (ev.isBombCut ? 'CHẶT HEO!' : null),
    tone: 'rose',
    shake: (ev) => ev.isBombCut,
    confetti: (ev) => ev.isBombCut,
  },
  TIEN_LEN_PASSED: { sfx: 'uiClick' },
  TIEN_LEN_TRICK_RESET: { sfx: 'uiClick' },
  TIEN_LEN_GAME_WON: { sfx: 'victory', confetti: true },
};

/** Props for the lazily loaded 3D Tiến Lên Miền Nam client. */
export interface TienLenGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Lazily loaded Tiến Lên Miền Nam client supporting offline bots and Cloudflare DO rooms. */
export default function TienLenGameApp({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: TienLenGameAppProps) {
  const language = loadUserPreferences().language ?? 'vi';
  const t = UI_COPY[language];

  const [mode, setMode] = useState<'offline' | 'online'>(initialRoomCode ? 'online' : 'offline');
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode ?? '');
  const [offlineState, setOfflineState] = useState<TienLenState | null>(null);
  const [lastCount, setLastCount] = useState<number>(4);
  const juice = useGameJuice(TIEN_LEN_JUICE_MAP);

  const session = useGameRoomSession<TienLenPlayerView, TienLenEvent>({
    gameId: 'tien-len',
    guestProfile,
    initialRoomCode,
    localSeatId: TL_LOCAL_SEAT_ID,
    defaultTurnTimerSeconds: 25,
    onEvents: juice.playEvents,
  });

  const offlineStateRef = useRef<TienLenState | null>(null);
  offlineStateRef.current = offlineState;

  const dispatchOffline = useCallback(
    (cmd: TienLenCommand) =>
      applyOfflineCommandWithRef(offlineStateRef, tienLenGameDefinition.applyCommand, cmd, {
        setState: setOfflineState,
        setError: session.setErrorMessage,
        clearError: session.clearError,
        onEvents: juice.playEvents,
      }),
    [juice.playEvents, session.clearError, session.setErrorMessage],
  );

  const startOffline = useCallback(
    (count: number) => {
      soundEngine.play('uiClick');
      setLastCount(count);
      juice.resetJuice();
      session.clearError();
      const { state, events } = tienLenGameDefinition.createInitialState({
        seed: Date.now() & 0x7fffffff,
        players: buildOfflineMatchSeats(count, guestProfile, TL_LOCAL_SEAT_ID, TL_BOT_PREFIX),
        config: TL_DEFAULT_CONFIG,
      });
      offlineStateRef.current = state;
      juice.playEvents(events);
      setOfflineState(state);
    },
    [guestProfile, juice.playEvents, juice.resetJuice, session.clearError],
  );

  useEffect(() => {
    if (!offlineState || offlineState.winnerId !== null) return;
    const actingId = tienLenGameDefinition.getActingPlayerIds(offlineState)[0];
    if (!actingId?.startsWith(TL_BOT_PREFIX)) return;
    const cmd = tienLenGameDefinition.chooseBotCommand?.(offlineState, actingId);
    if (!cmd) return;
    const timer = window.setTimeout(() => dispatchOffline(cmd), 650);
    return () => window.clearTimeout(timer);
  }, [offlineState, dispatchOffline]);

  const activeView = useMemo<TienLenPlayerView | null>(() => {
    if (session.roomLive && session.view) return session.view;
    if (offlineState) {
      return tienLenGameDefinition.projectStateForPlayer(offlineState, TL_LOCAL_SEAT_ID);
    }
    return null;
  }, [session.roomLive, session.view, offlineState]);

  const dispatchActive = (cmd: TienLenCommand) => {
    if (session.roomLive) session.sendCommand(cmd);
    else dispatchOffline(cmd);
  };

  if (activeView) {
    const actorId = session.actorId;
    return (
      <TienLenTableView
        language={language}
        view={activeView}
        localPlayerId={actorId}
        isSpectator={session.roomLive ? session.isSpectator : false}
        isOnline={session.roomLive}
        isHost={session.isHost}
        callout={juice.callout}
        bombFlash={juice.shaking}
        errorMessage={session.errorMessage}
        onPlayCards={(cardIds) =>
          actorId && dispatchActive({ type: 'PLAY_CARDS', playerId: actorId, cardIds })
        }
        onPass={() => actorId && dispatchActive({ type: 'PASS', playerId: actorId })}
        onPlayAgain={() => (session.roomLive ? session.rematch() : startOffline(lastCount))}
        onBackToLobby={() => {
          juice.resetJuice();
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
    <div className="flex min-h-dvh w-full items-center justify-center bg-[radial-gradient(circle_at_50%_25%,#123c2f_0%,#0a1e18_68%,#07110e_100%)] p-4 sm:p-6">
      <div className="w-full max-w-3xl space-y-5 rounded-3xl border border-amber-300/30 bg-stone-950/88 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <GameCrestArt kind="tien-len" className="h-9 w-9" />
              <h1 className="font-display text-3xl font-black tracking-tight text-amber-300">
                {t.tienLenTitle}
              </h1>
            </div>
            <p className="mt-1 text-sm font-medium text-amber-100/75">{t.tienLenSubtitle}</p>
          </div>
          {onBackToPortal && (
            <GameButton
              variant="wood"
              size="sm"
              data-testid="back-portal-btn"
              onClick={() => {
                soundEngine.play('uiClick');
                onBackToPortal();
              }}
            >
              ← {t.backToPortal}
            </GameButton>
          )}
        </div>

        {session.room ? (
          <OnlineWaitingRoom
            gameId="tien-len"
            language={language}
            room={session.room}
            localPlayerId={session.playerId}
            connectionStatus={session.status}
            minSeats={2}
            maxSeats={4}
            onAddBot={session.addBot}
            onRemoveSeat={session.removeSeat}
            onStartMatch={session.startMatch}
            onLeaveRoom={session.leaveRoom}
          />
        ) : (
          <TienLenLobbyForm
            language={language}
            mode={mode}
            playerCount={playerCount}
            roomCodeInput={roomCodeInput}
            isBusy={session.status === 'connecting'}
            errorMessage={session.errorMessage}
            onModeChange={setMode}
            onPlayerCountChange={setPlayerCount}
            onRoomCodeChange={setRoomCodeInput}
            onStartOffline={() => startOffline(playerCount)}
            onCreateRoom={() => session.createRoom(TL_DEFAULT_CONFIG)}
            onJoinRoom={session.joinRoom}
          />
        )}
      </div>
    </div>
  );
}
