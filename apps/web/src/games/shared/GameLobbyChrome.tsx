import type { GenericRoomSnapshot } from '@bil/game-core';
import type { BotPersonality, RoomConnectionStatus } from '@bil/shared';
import { GameButton, UI_COPY } from '@bil/ui';
import type { ReactNode } from 'react';
import type { UseGameRoomSessionResult } from './useGameRoomSession';

/** Check whether the given player ID currently occupies the host seat in a room snapshot. */
export function isRoomSeatHost(room: GenericRoomSnapshot | null, playerId: string | null): boolean {
  if (!room || !playerId) return false;
  return room.seats.some((seat) => seat.playerId === playerId && seat.isHost);
}

/** Shared online room props passed from a game app shell to its lobby panel. */
interface SharedLobbyRoomProps<TConfig> {
  onlineRoom: GenericRoomSnapshot | null;
  onlinePlayerId: string | null;
  connectionStatus: RoomConnectionStatus;
  onlineError: string | null;
  onCreateOnlineRoom: (config: TConfig) => void;
  onJoinOnlineRoom: (roomCode: string) => void;
  onLeaveOnlineRoom: () => void;
  onAddBot: (personality?: BotPersonality) => void;
  onRemoveSeat: (playerId: string) => void;
  onUpdateConfig: (config: TConfig) => void;
  onStartOnlineMatch: () => void;
  onBackToPortal?: () => void;
  onUiSound?: () => void;
}

/** Map a useGameRoomSession return object into shared lobby panel callback props. */
export function mapSessionToLobbyProps<TView, TConfig>(
  session: UseGameRoomSessionResult<TView>,
  onBackToPortal?: () => void,
  onUiSound?: () => void,
): SharedLobbyRoomProps<TConfig> {
  return {
    onlineRoom: session.room,
    onlinePlayerId: session.playerId,
    connectionStatus: session.status,
    onlineError: session.errorMessage,
    onCreateOnlineRoom: (config: TConfig) => session.createRoom(config),
    onJoinOnlineRoom: session.joinRoom,
    onLeaveOnlineRoom: session.leaveRoom,
    onAddBot: session.addBot,
    onRemoveSeat: session.removeSeat,
    onUpdateConfig: session.updateConfig,
    onStartOnlineMatch: session.startMatch,
    onBackToPortal,
    onUiSound,
  };
}

/** Standardized lobby header with emoji/title, subtitle, and optional Back to Portal button. */
export function GameLobbyHeader({
  emoji,
  crest,
  title,
  subtitle,
  backPortalLabel,
  onBackToPortal,
  onUiSound,
}: {
  emoji?: string;
  crest?: ReactNode;
  title: string;
  subtitle: string;
  backPortalLabel: string;
  onBackToPortal?: () => void;
  onUiSound?: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/40 bg-stone-900/75 text-2xl shadow"
          aria-hidden="true"
        >
          {crest ?? emoji}
        </span>
        <div>
          <h1 className="font-display text-2xl font-black tracking-tight text-amber-300 sm:text-3xl">
            {title}
          </h1>
          <p className="text-xs font-medium text-amber-100/80 sm:text-sm">{subtitle}</p>
        </div>
      </div>
      {onBackToPortal && (
        <GameButton
          variant="wood"
          size="sm"
          data-testid="back-portal-btn"
          onClick={() => {
            onUiSound?.();
            onBackToPortal();
          }}
        >
          ← {backPortalLabel}
        </GameButton>
      )}
    </header>
  );
}

/** Reusable Create Room + 6-character Join Room bar for 2D game online lobby tabs. */
function OnlineCreateJoinRow({
  language,
  roomCode,
  isBusy,
  createTestId,
  onRoomCodeChange,
  onCreate,
  onJoin,
}: {
  language: 'vi' | 'en';
  roomCode: string;
  isBusy: boolean;
  createTestId: string;
  onRoomCodeChange: (nextCode: string) => void;
  onCreate: () => void;
  onJoin: (cleanCode: string) => void;
}) {
  const t = UI_COPY[language];
  const cleanCode = roomCode.trim().toUpperCase();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <GameButton
        variant="gold"
        size="lg"
        disabled={isBusy}
        data-testid={createTestId}
        onClick={onCreate}
      >
        {t.onlineCreateRoom}
      </GameButton>
      <div className="flex gap-2">
        <input
          type="text"
          maxLength={6}
          value={roomCode}
          onChange={(ev) => onRoomCodeChange(ev.target.value.toUpperCase())}
          placeholder={t.onlineRoomCodePlaceholder}
          className="min-w-0 flex-1 rounded-xl border border-amber-300/35 bg-stone-950/75 px-3 py-2 text-center font-mono text-sm font-black tracking-[0.18em] text-amber-200 uppercase focus:border-amber-200 focus:outline-none"
        />
        <GameButton
          variant="emerald"
          size="md"
          disabled={isBusy || cleanCode.length < 6}
          onClick={() => onJoin(cleanCode)}
        >
          {t.onlineJoinRoom}
        </GameButton>
      </div>
    </div>
  );
}

/** Shared online lobby tab section displaying error banner, config slot, and create/join controls. */
export function OnlineLobbyTabBody({
  language,
  errorMessage,
  roomCode,
  isBusy,
  createTestId,
  onRoomCodeChange,
  onCreate,
  onJoin,
  children,
}: {
  language: 'vi' | 'en';
  errorMessage: string | null;
  roomCode: string;
  isBusy: boolean;
  createTestId: string;
  onRoomCodeChange: (nextCode: string) => void;
  onCreate: () => void;
  onJoin: (cleanCode: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300/50 bg-rose-950/75 px-3 py-2 text-xs font-semibold text-rose-100"
        >
          {errorMessage}
        </div>
      )}
      {children}
      <OnlineCreateJoinRow
        language={language}
        roomCode={roomCode}
        isBusy={isBusy}
        createTestId={createTestId}
        onRoomCodeChange={onRoomCodeChange}
        onCreate={onCreate}
        onJoin={onJoin}
      />
    </div>
  );
}
