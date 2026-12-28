import type { GenericRoomSeat, GenericRoomSnapshot } from '@bil/game-core';
import { type BotPersonality, type RoomConnectionStatus, toTokenKind } from '@bil/shared';
import { GameButton, GameIcon, TokenIcon, UI_COPY } from '@bil/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { isRoomSeatHost } from './useGameRoomSession';

type WaitingRoomLanguage = 'vi' | 'en';

/** Props for the reusable online waiting room panel shared across 2D games. */
export interface OnlineWaitingRoomProps {
  gameId: string;
  language: WaitingRoomLanguage;
  room: GenericRoomSnapshot;
  localPlayerId: string | null;
  connectionStatus?: RoomConnectionStatus;
  minSeats?: number;
  maxSeats?: number;
  onAddBot: (personality?: BotPersonality) => void;
  onRemoveSeat: (playerId: string) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  children?: ReactNode;
}

const CONNECTION_LABEL_KEYS: Record<
  RoomConnectionStatus,
  'onlineConnected' | 'onlineReconnecting' | 'onlineConnecting' | 'onlineDisconnected'
> = {
  connected: 'onlineConnected',
  reconnecting: 'onlineReconnecting',
  connecting: 'onlineConnecting',
  disconnected: 'onlineDisconnected',
};

function SharedSeatTile({
  seat,
  isLocal,
  canKick,
  hostBadge,
  botBadge,
  humanBadge,
  onKick,
}: {
  seat: GenericRoomSeat;
  isLocal: boolean;
  canKick: boolean;
  hostBadge: string;
  botBadge: string;
  humanBadge: string;
  onKick: () => void;
}) {
  const tag = seat.isHost ? hostBadge : seat.isBot ? botBadge : humanBadge;
  const ringClass = isLocal ? 'ring-1 ring-emerald-400/70' : '';
  return (
    <li
      className={`flex items-center justify-between gap-2.5 rounded-xl border border-amber-200/20 bg-black/45 px-3 py-2.5 ${ringClass}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/30 text-white shadow-inner"
          style={{ backgroundColor: seat.color }}
        >
          <TokenIcon token={toTokenKind(seat.avatar)} className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-bold text-amber-50">{seat.name}</div>
          <span className="text-[10px] font-semibold tracking-wider text-amber-200/65 uppercase">
            {tag}
          </span>
        </div>
      </div>
      {canKick && (
        <button
          type="button"
          onClick={onKick}
          aria-label={`Kick ${seat.name}`}
          className="cursor-pointer rounded-lg p-1.5 text-rose-300 transition hover:bg-rose-900/55 hover:text-rose-100"
        >
          <GameIcon name="close" className="h-3.5 w-3.5" />
        </button>
      )}
    </li>
  );
}

function GameWaitingRoomPanel({
  gameId,
  language,
  room,
  localPlayerId,
  connectionStatus,
  minSeats = 2,
  maxSeats = 4,
  onAddBot,
  onRemoveSeat,
  onStartMatch,
  onLeaveRoom,
  children,
}: OnlineWaitingRoomProps) {
  const t = UI_COPY[language];
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );
  const isHost = isRoomSeatHost(room, localPlayerId);
  const inviteUrl = `/games/${gameId}?room=${room.roomCode}`;
  const statusLabel = connectionStatus ? t[CONNECTION_LABEL_KEYS[connectionStatus]] : null;
  const canAddBot = isHost && room.seats.length < maxSeats;

  const copyInvite = () => {
    const absolute =
      typeof window !== 'undefined' ? `${window.location.origin}${inviteUrl}` : inviteUrl;
    void navigator.clipboard?.writeText(absolute).catch(() => {});
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1800);
  };

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/35 bg-stone-950/75 px-4 py-3.5">
        <div className="space-y-0.5">
          <p className="text-[10px] font-bold tracking-widest text-amber-300/80 uppercase">
            {t.onlineWaitingRoom}
            {statusLabel ? ` · ${statusLabel}` : ''}
          </p>
          <div className="font-mono text-2xl font-black tracking-[0.2em] text-yellow-200">
            {room.roomCode}
          </div>
          <p className="text-[11px] text-amber-100/60">{inviteUrl}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <GameButton variant="sky" size="sm" onClick={copyInvite}>
            {copied ? t.onlineCopied : t.onlineCopyInvite}
          </GameButton>
          <GameButton variant="ghost" size="sm" onClick={onLeaveRoom}>
            {t.onlineLeaveRoom}
          </GameButton>
        </div>
      </header>

      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {room.seats.map((seat) => (
          <SharedSeatTile
            key={seat.playerId}
            seat={seat}
            isLocal={seat.playerId === localPlayerId}
            canKick={isHost && !seat.isHost}
            hostBadge={t.onlineHostBadge}
            botBadge={t.bot}
            humanBadge={t.human}
            onKick={() => onRemoveSeat(seat.playerId)}
          />
        ))}
      </ul>

      {children}

      <footer className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        {canAddBot ? (
          <GameButton variant="wood" size="sm" onClick={() => onAddBot('balanced')}>
            + {t.onlineAddBot}
          </GameButton>
        ) : (
          <span className="text-xs font-semibold text-amber-200/75">
            {isHost ? '' : t.onlineWaitingHost}
          </span>
        )}
        {isHost && (
          <GameButton
            variant="gold"
            size="md"
            disabled={room.seats.length < minSeats}
            onClick={onStartMatch}
          >
            {t.onlineStartMatch}
          </GameButton>
        )}
      </footer>
    </section>
  );
}

/** Reusable online waiting room panel displaying invite code, seated players, config slot, and host actions. */
export { GameWaitingRoomPanel as OnlineWaitingRoom };
