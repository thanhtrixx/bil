import { soundEngine } from '@bil/audio';
import type { MatchPlayerSeat } from '@bil/game-core';
import {
  applyXiDachCommand,
  type XiDachCommand,
  type XiDachEvent,
  type XiDachGameConfig,
  type XiDachPlayerView,
  type XiDachState,
  xiDachGameDefinition,
} from '@bil/game-xi-dach';
import type { GuestProfile } from '@bil/shared';
import { UI_COPY } from '@bil/ui';
import { useEffect, useRef, useState } from 'react';
import { loadUserPreferences } from '../../store/preferencesManager';
import { buildOfflineMatchSeats, mapSimpleSfx, useGameRoomSession } from '../shared';
import { XiDachLobbyView } from './_internal/XiDachLobbyView';
import { XiDachTableView } from './_internal/XiDachTableView';
import { XI_DACH_SFX_TABLE, type XiDachLanguage } from './_internal/xiDachView';

const LOCAL_SEAT_ID = 'xd-local-seat';
const BOT_SEAT_PREFIX = 'xd-bot-';

/** Props for the lazily loaded 3D Xì Dách Tết game client. */
export interface XiDachGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

function playXiDachSfx(events: readonly XiDachEvent[]): void {
  for (const sfx of mapSimpleSfx(events, XI_DACH_SFX_TABLE)) soundEngine.play(sfx);
}

function buildOfflineXiDachSeats(count: number, profile?: GuestProfile): MatchPlayerSeat[] {
  const seats = buildOfflineMatchSeats(count, profile, LOCAL_SEAT_ID, BOT_SEAT_PREFIX);
  if (seats.length < 2) return seats;
  // Place bot at seat 0 (Nhà Cái) and local human at seat 1 (Nhà Con) for instant Betting -> Hit/Stand.
  return [seats[1]!, seats[0]!, ...seats.slice(2)];
}

function findNextXiDachBotCommand(state: XiDachState): XiDachCommand | null {
  const botId = xiDachGameDefinition
    .getActingPlayerIds(state)
    .find((id) => id.startsWith(BOT_SEAT_PREFIX));
  return botId ? (xiDachGameDefinition.chooseBotCommand?.(state, botId) ?? null) : null;
}

/** Lazily loaded Xì Dách Tết client supporting offline bots and online Cloudflare DO rooms. */
export default function XiDachGameApp({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: XiDachGameAppProps) {
  const language: XiDachLanguage = loadUserPreferences().language ?? 'vi';
  const t = UI_COPY[language];
  const [offlineState, setOfflineState] = useState<XiDachState | null>(null);
  const [lastSetup, setLastSetup] = useState<{ count: number; cfg: XiDachGameConfig } | null>(null);
  const roomSession = useGameRoomSession<XiDachPlayerView, XiDachEvent>({
    gameId: 'xi-dach',
    guestProfile,
    initialRoomCode,
    localSeatId: LOCAL_SEAT_ID,
    defaultTurnTimerSeconds: 25,
    onEvents: playXiDachSfx,
  });

  const offlineStateRef = useRef<XiDachState | null>(null);
  offlineStateRef.current = offlineState;

  useEffect(() => {
    if (!offlineState) return;
    const botCmd = findNextXiDachBotCommand(offlineState);
    if (!botCmd) return;
    const delay = offlineState.phase === 'BETTING' ? 320 : 520;
    const timer = window.setTimeout(() => {
      const prev = offlineStateRef.current;
      if (!prev) return;
      const result = applyXiDachCommand(prev, botCmd);
      if (!result.ok) return;
      offlineStateRef.current = result.state;
      setOfflineState(result.state);
      playXiDachSfx(result.events);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [offlineState]);

  const startOffline = (count: number, cfg: XiDachGameConfig) => {
    roomSession.clearError();
    const seed = (Date.now() ^ Math.imul(count, 2654435761)) >>> 0;
    const init = xiDachGameDefinition.createInitialState({
      seed,
      config: cfg,
      players: buildOfflineXiDachSeats(count, guestProfile),
    });
    setLastSetup({ count, cfg });
    offlineStateRef.current = init.state;
    setOfflineState(init.state);
    playXiDachSfx(init.events);
  };

  const dispatchCommand = (command: XiDachCommand) => {
    if (roomSession.roomLive) {
      roomSession.sendCommand(command);
      return;
    }
    const prev = offlineStateRef.current;
    if (!prev) return;
    const result = applyXiDachCommand(prev, command);
    if (!result.ok) {
      roomSession.setErrorMessage(result.error);
      return;
    }
    offlineStateRef.current = result.state;
    roomSession.clearError();
    setOfflineState(result.state);
    playXiDachSfx(result.events);
  };

  const activeView = roomSession.roomLive
    ? roomSession.view
    : offlineState
      ? xiDachGameDefinition.projectStateForPlayer(offlineState, LOCAL_SEAT_ID)
      : null;

  if (!activeView) {
    return (
      <XiDachLobbyView
        language={language}
        t={t}
        initialRoomCode={initialRoomCode}
        roomSession={roomSession}
        onStartOffline={startOffline}
        onBackToPortal={onBackToPortal}
      />
    );
  }

  const actor = roomSession.actorId ?? LOCAL_SEAT_ID;
  const runUnit = (type: Exclude<XiDachCommand['type'], 'PLACE_BET'>) =>
    dispatchCommand({ type, playerId: actor });

  return (
    <XiDachTableView
      language={language}
      view={activeView}
      localPlayerId={actor}
      isSpectator={roomSession.roomLive && roomSession.isSpectator}
      isOnline={roomSession.roomLive}
      isHost={roomSession.isHost}
      errorMessage={roomSession.errorMessage}
      onPlaceBet={(amount) => dispatchCommand({ type: 'PLACE_BET', playerId: actor, amount })}
      onClearBets={() => runUnit('CLEAR_BETS')}
      onLockBet={() => runUnit('LOCK_BET')}
      onHit={() => runUnit('HIT')}
      onStand={() => runUnit('STAND')}
      onRevealAll={() => runUnit('REVEAL_ALL')}
      onNextRound={() => runUnit('NEXT_ROUND')}
      onPlayAgain={() => {
        if (roomSession.roomLive) roomSession.rematch();
        else if (lastSetup) startOffline(lastSetup.count, lastSetup.cfg);
      }}
      onBackToLobby={() => {
        if (roomSession.roomLive) roomSession.leaveRoom();
        else {
          offlineStateRef.current = null;
          setOfflineState(null);
          roomSession.clearError();
        }
      }}
      onBackToPortal={onBackToPortal}
    />
  );
}
