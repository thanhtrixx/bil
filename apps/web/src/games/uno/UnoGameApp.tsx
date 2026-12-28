import { soundEngine } from '@bil/audio';
import {
  type UnoColor,
  type UnoCommand,
  type UnoEvent,
  type UnoGameConfig,
  type UnoPlayerView,
  type UnoState,
  unoGameDefinition,
} from '@bil/game-uno';
import type { GuestProfile } from '@bil/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadUserPreferences } from '../../store/preferencesManager';
import {
  applyOfflineCommandWithRef,
  buildOfflineMatchSeats,
  type GameJuiceMap,
  leaveActiveMatchToLobby,
  mapSessionToLobbyProps,
  resolveActiveGameView,
  useGameJuice,
  useGameRoomSession,
} from '../shared';
import { UnoLobbyPanel } from './_internal/UnoLobbyPanel';
import { UnoTableView } from './_internal/UnoTableView';

const LOCAL_HUMAN_ID = 'local-1';
const UNO_BOT_PREFIX = 'bot-';

const UNO_JUICE_MAP: GameJuiceMap<UnoEvent> = {
  UNO_MATCH_STARTED: { sfx: 'roundStart' },
  UNO_CARD_PLAYED: { sfx: 'cardDeal' },
  UNO_CARDS_DRAWN: {
    sfx: (ev) => (ev.count > 1 ? 'cardShuffle' : 'cardDeal'),
    callout: (ev) => (ev.count >= 2 ? `+${ev.count}!` : null),
    tone: 'rose',
  },
  UNO_CALLED: { sfx: 'buzzer', callout: 'UNO!', tone: 'gold' },
  UNO_CAUGHT: { sfx: 'buzzer', callout: 'CAUGHT! +2', tone: 'rose', shake: true },
  UNO_GAME_WON: { sfx: 'victory', confetti: true },
};

function pickNextOfflineBotStep(state: UnoState): { cmd: UnoCommand; delayMs: number } | null {
  if (state.winnerId !== null) return null;
  const vulnerableId = state.unoVulnerablePlayerId;
  if (vulnerableId?.startsWith(UNO_BOT_PREFIX)) {
    const cmd = unoGameDefinition.chooseBotCommand?.(state, vulnerableId);
    if (cmd) return { cmd, delayMs: 450 };
  }
  const actingId = unoGameDefinition.getActingPlayerIds(state)[0];
  if (!actingId?.startsWith(UNO_BOT_PREFIX)) return null;
  const cmd = unoGameDefinition.chooseBotCommand?.(state, actingId);
  return cmd ? { cmd, delayMs: 650 } : null;
}

/** Props for the lazily loaded UNO 3D application shell. */
export interface UnoGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Lazily loaded UNO 3D experience supporting offline bots and online Cloudflare DO rooms. */
export default function UnoGameApp({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: UnoGameAppProps) {
  const language = loadUserPreferences().language ?? 'vi';
  const [offlineState, setOfflineState] = useState<UnoState | null>(null);
  const [lastOfflineSetup, setLastOfflineSetup] = useState<{
    playerCount: number;
    config: UnoGameConfig;
  } | null>(null);
  const juice = useGameJuice(UNO_JUICE_MAP);
  const offlineStateRef = useRef<UnoState | null>(null);
  offlineStateRef.current = offlineState;

  const session = useGameRoomSession<UnoPlayerView, UnoEvent>({
    gameId: 'uno',
    guestProfile,
    initialRoomCode,
    localSeatId: LOCAL_HUMAN_ID,
    defaultTurnTimerSeconds: 30,
    onEvents: juice.playEvents,
  });

  const startOffline = useCallback(
    (playerCount: number, config: UnoGameConfig) => {
      setLastOfflineSetup({ playerCount, config });
      juice.resetJuice();
      session.clearError();
      const { state, events } = unoGameDefinition.createInitialState({
        seed: Date.now() & 0x7fffffff,
        players: buildOfflineMatchSeats(playerCount, guestProfile, LOCAL_HUMAN_ID, UNO_BOT_PREFIX),
        config,
      });
      offlineStateRef.current = state;
      juice.playEvents(events);
      setOfflineState(state);
    },
    [guestProfile, juice.playEvents, juice.resetJuice, session.clearError],
  );

  const dispatchOfflineCommand = useCallback(
    (cmd: UnoCommand) =>
      applyOfflineCommandWithRef(offlineStateRef, unoGameDefinition.applyCommand, cmd, {
        setState: setOfflineState,
        setError: session.setErrorMessage,
        clearError: session.clearError,
        onEvents: juice.playEvents,
      }),
    [juice.playEvents, session.clearError, session.setErrorMessage],
  );

  useEffect(() => {
    if (!offlineState) return;
    const nextStep = pickNextOfflineBotStep(offlineState);
    if (!nextStep) return;
    const timer = window.setTimeout(() => dispatchOfflineCommand(nextStep.cmd), nextStep.delayMs);
    return () => window.clearTimeout(timer);
  }, [offlineState, dispatchOfflineCommand]);

  const activeView: UnoPlayerView | null = useMemo(
    () =>
      resolveActiveGameView(
        session.roomLive,
        session.view,
        offlineState,
        unoGameDefinition.projectStateForPlayer,
        LOCAL_HUMAN_ID,
      ),
    [session.roomLive, session.view, offlineState],
  );

  const dispatchActive = useCallback(
    (cmd: UnoCommand) => {
      if (session.roomLive) session.sendCommand(cmd);
      else dispatchOfflineCommand(cmd);
    },
    [session.roomLive, session.sendCommand, dispatchOfflineCommand],
  );

  if (activeView) {
    const actorId = session.actorId;
    return (
      <UnoTableView
        language={language}
        view={activeView}
        localPlayerId={actorId}
        isSpectator={session.roomLive ? session.isSpectator : false}
        isOnline={session.roomLive}
        isHost={session.isHost}
        callout={juice.callout}
        shaking={juice.shaking}
        confetti={juice.confetti}
        errorMessage={session.errorMessage}
        onPlayCard={(cardId: string, chosenColor?: UnoColor) => {
          if (!actorId) return;
          dispatchActive({ type: 'PLAY_CARD', playerId: actorId, cardId, chosenColor });
        }}
        onDrawCard={() => actorId && dispatchActive({ type: 'DRAW_CARD', playerId: actorId })}
        onPassTurn={() => actorId && dispatchActive({ type: 'PASS_TURN', playerId: actorId })}
        onCallUno={() => actorId && dispatchActive({ type: 'CALL_UNO', playerId: actorId })}
        onCatchUno={(targetPlayerId) =>
          actorId && dispatchActive({ type: 'CATCH_UNO', playerId: actorId, targetPlayerId })
        }
        onPlayAgain={() => {
          juice.resetJuice();
          if (session.roomLive) session.rematch();
          else if (lastOfflineSetup) {
            startOffline(lastOfflineSetup.playerCount, lastOfflineSetup.config);
          }
        }}
        onBackToLobby={() => {
          juice.resetJuice();
          leaveActiveMatchToLobby(session, offlineStateRef, setOfflineState);
        }}
        onBackToPortal={onBackToPortal}
      />
    );
  }

  return (
    <UnoLobbyPanel
      language={language}
      initialRoomCode={initialRoomCode}
      onStartOffline={startOffline}
      {...mapSessionToLobbyProps<UnoPlayerView, UnoGameConfig>(session, onBackToPortal, () =>
        soundEngine.play('uiClick'),
      )}
    />
  );
}
