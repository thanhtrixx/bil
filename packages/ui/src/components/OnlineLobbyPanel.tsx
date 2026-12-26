import { type Language, MAPS, type RoomSeat, type RoomSnapshot, type TokenKind } from '@bil/engine';
import { useEffect, useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon, GameSwitch, TokenIcon } from '../primitives';
import type { OnlineLobbyProps } from '../types';
import * as lobby from './_internal/lobbyConstants';
import { ConnectionStatusBadge } from './_internal/OnlineHudParts';

const TURN_TIMER_OPTIONS: readonly number[] = [30, 45, 60, 90];

function OnlineEntryForm({
  language,
  online,
  onClickSound,
}: {
  language: Language;
  online: OnlineLobbyProps;
  onClickSound?: () => void;
}) {
  const t = useT(language);
  const [playerName, setPlayerName] = useState('Minh');
  const [roomCodeInput, setRoomCodeInput] = useState(online.initialRoomCode ?? '');
  const [token, setToken] = useState<TokenKind>('tophat');
  const [color, setColor] = useState<string>('#ef4444');

  const cleanName = playerName.trim() || 'Player';
  const cleanCode = roomCodeInput.trim().toUpperCase();
  const isBusy = online.connectionStatus === 'connecting';

  return (
    <div className="mt-4 space-y-4">
      <div className="game-panel-inset flex flex-wrap items-center gap-2.5 rounded-2xl p-3">
        <button
          type="button"
          onClick={() => {
            onClickSound?.();
            setToken((cur) => lobby.cycleNext(lobby.TOKEN_KINDS, cur));
          }}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-amber-200/50 text-white shadow"
          style={{ backgroundColor: color }}
          title={t.lobbyChooseToken}
        >
          <TokenIcon token={token} className="h-5 w-5" />
        </button>
        <input
          type="text"
          maxLength={24}
          data-testid="online-name-input"
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder={t.players}
          className="game-panel-inset min-w-[140px] flex-1 rounded-xl px-3 py-2 text-sm font-bold text-amber-50 focus:border-amber-400/70 focus:outline-none"
        />
        <div className="flex items-center gap-1">
          {lobby.PLAYER_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={hex}
              onClick={() => {
                onClickSound?.();
                setColor(hex);
              }}
              className={`h-5 w-5 cursor-pointer rounded-full border transition ${
                color === hex ? 'scale-110 border-white ring-2 ring-amber-300' : 'border-white/30'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {online.error && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-950/70 px-3 py-2 text-xs font-semibold text-rose-200">
          {online.error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="game-panel-inset flex flex-col justify-between gap-3 rounded-2xl p-4">
          <p className="text-xs text-amber-100/75">{t.onlineCreateRoom}</p>
          <GameButton
            variant="gold"
            size="lg"
            data-testid="online-create-room-btn"
            disabled={isBusy}
            onClick={() => {
              onClickSound?.();
              online.onCreateRoom({ name: cleanName, token, color });
            }}
          >
            <GameIcon name="crown" className="h-4 w-4" />
            <span>{t.onlineCreateRoom}</span>
          </GameButton>
        </div>

        <div className="game-panel-inset flex flex-col justify-between gap-3 rounded-2xl p-4">
          <input
            type="text"
            maxLength={6}
            data-testid="online-room-code-input"
            value={roomCodeInput}
            onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            placeholder={t.onlineRoomCodePlaceholder}
            className="game-panel-inset w-full rounded-xl px-3 py-2 text-center text-sm font-extrabold tracking-[0.22em] text-amber-200 uppercase focus:border-amber-400/70 focus:outline-none"
          />
          <GameButton
            variant="emerald"
            size="lg"
            data-testid="online-join-room-btn"
            disabled={isBusy || cleanCode.length < 6}
            onClick={() => {
              onClickSound?.();
              online.onJoinRoom({ roomCode: cleanCode, name: cleanName, token, color });
            }}
          >
            <GameIcon name="users" className="h-4 w-4" />
            <span>{t.onlineJoinRoom}</span>
          </GameButton>
        </div>
      </div>
    </div>
  );
}

function getSeatStatusMeta(
  seat: RoomSeat,
  t: ReturnType<typeof useT>,
): { dot: string; label: string } {
  if (seat.isBot) return { dot: 'bg-sky-400', label: t.bot };
  return seat.connected
    ? { dot: 'bg-emerald-400', label: t.onlineConnected }
    : { dot: 'bg-stone-500', label: t.onlineDisconnected };
}

function OnlineSeatCard({
  seat,
  isSelf,
  canRemove,
  language,
  onUpdateSeat,
  onRemoveSeat,
  onClickSound,
}: {
  seat: RoomSeat;
  isSelf: boolean;
  canRemove: boolean;
  language: Language;
  onUpdateSeat: OnlineLobbyProps['onUpdateSeat'];
  onRemoveSeat: (playerId: string) => void;
  onClickSound?: () => void;
}) {
  const t = useT(language);
  const { dot, label } = getSeatStatusMeta(seat, t);
  const [nameDraft, setNameDraft] = useState(seat.name);

  useEffect(() => {
    setNameDraft(seat.name);
  }, [seat.name]);

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(seat.name);
      return;
    }
    if (trimmed !== seat.name) {
      onUpdateSeat({ name: trimmed });
    }
  };

  return (
    <div
      data-testid={`online-seat-${seat.playerId}`}
      className={`game-panel-inset flex items-center gap-2.5 rounded-xl border px-3 py-2 ${
        isSelf ? 'border-amber-400/65 bg-amber-500/10' : 'border-amber-400/15'
      }`}
    >
      <button
        type="button"
        disabled={!isSelf}
        onClick={() => {
          onClickSound?.();
          onUpdateSeat({ token: lobby.cycleNext(lobby.TOKEN_KINDS, seat.token) });
        }}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-100/50 text-white ${
          isSelf ? 'cursor-pointer hover:scale-105' : 'cursor-default'
        }`}
        style={{ backgroundColor: seat.color }}
      >
        <TokenIcon token={seat.token} className="h-4 w-4" />
      </button>

      <div className="min-w-0 flex-1">
        {isSelf ? (
          <input
            type="text"
            maxLength={24}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            className="w-full rounded bg-black/25 px-1.5 py-0.5 text-xs font-bold text-amber-50 focus:outline-none focus:ring-1 focus:ring-amber-400"
          />
        ) : (
          <div className="flex items-center gap-1.5 truncate text-xs font-bold text-amber-50">
            <span className="truncate">{seat.name}</span>
          </div>
        )}
        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-amber-200/70">
          <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
          <span>{label}</span>
          {seat.isHost && (
            <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1 text-amber-200">
              <GameIcon name="crown" className="h-2.5 w-2.5" />
              {t.onlineHostBadge}
            </span>
          )}
        </div>
      </div>

      {isSelf && (
        <button
          type="button"
          onClick={() => {
            onClickSound?.();
            onUpdateSeat({ color: lobby.cycleNext(lobby.PLAYER_COLORS, seat.color) });
          }}
          className="h-5 w-5 shrink-0 cursor-pointer rounded-full border border-white/50"
          style={{ backgroundColor: seat.color }}
          title={t.lobbyChooseColor}
        />
      )}

      {canRemove && (
        <button
          type="button"
          onClick={() => {
            onClickSound?.();
            onRemoveSeat(seat.playerId);
          }}
          className="cursor-pointer rounded-lg p-1 text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
        >
          <GameIcon name="close" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function OnlineHostSettings({
  room,
  isHost,
  language,
  onUpdateRoomConfig,
  onClickSound,
}: {
  room: RoomSnapshot;
  isHost: boolean;
  language: Language;
  onUpdateRoomConfig: OnlineLobbyProps['onUpdateRoomConfig'];
  onClickSound?: () => void;
}) {
  const t = useT(language);
  return (
    <div className="game-panel-inset space-y-2.5 rounded-2xl p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-amber-200/85">{t.selectMap}</span>
        <div className="flex gap-1.5">
          {lobby.MAP_IDS.map((id) => (
            <GameButton
              key={id}
              variant={room.mapId === id ? 'gold' : 'wood'}
              size="sm"
              disabled={!isHost}
              onClick={() => {
                onClickSound?.();
                onUpdateRoomConfig({ mapId: id });
              }}
            >
              {MAPS[id].name[language]}
            </GameButton>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-amber-200/85">{t.onlineTurnTimerLabel}</span>
        <div className="flex gap-1">
          {TURN_TIMER_OPTIONS.map((sec) => (
            <GameButton
              key={sec}
              variant={room.turnTimerSeconds === sec ? 'gold' : 'ghost'}
              size="sm"
              disabled={!isHost}
              onClick={() => {
                onClickSound?.();
                onUpdateRoomConfig({ turnTimerSeconds: sec });
              }}
            >
              {sec}s
            </GameButton>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <GameSwitch
          label={t.fastMode}
          checked={room.houseRules.fastMode}
          disabled={!isHost}
          onChange={(checked) => onUpdateRoomConfig({ houseRules: { fastMode: checked } })}
        />
        <GameSwitch
          label={t.freeParkingJackpot}
          checked={room.houseRules.freeParkingJackpot}
          disabled={!isHost}
          onChange={(checked) =>
            onUpdateRoomConfig({ houseRules: { freeParkingJackpot: checked } })
          }
        />
        <GameSwitch
          label={t.doubleGoOnExactLand}
          checked={room.houseRules.doubleGoOnExactLand}
          disabled={!isHost}
          onChange={(checked) =>
            onUpdateRoomConfig({ houseRules: { doubleGoOnExactLand: checked } })
          }
        />
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/15 bg-[#120d0a]/70 px-2.5 py-1.5 text-xs text-amber-50">
          <span className="truncate font-medium">{t.maxTurnsLabel}</span>
          <div className="flex shrink-0 items-center gap-1">
            {lobby.MAX_TURN_OPTIONS.map((opt) => (
              <GameButton
                key={opt.label}
                variant={room.houseRules.maxTurns === opt.value ? 'gold' : 'ghost'}
                size="sm"
                disabled={!isHost}
                onClick={() => {
                  onClickSound?.();
                  onUpdateRoomConfig({ houseRules: { maxTurns: opt.value } });
                }}
              >
                {opt.label}
              </GameButton>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function OnlineWaitingRoom({
  room,
  language,
  online,
  onClickSound,
}: {
  room: RoomSnapshot;
  language: Language;
  online: OnlineLobbyProps;
  onClickSound?: () => void;
}) {
  const t = useT(language);
  const [copied, setCopied] = useState(false);
  const isHost = Boolean(
    online.localPlayerId && room.seats.find((s) => s.playerId === online.localPlayerId)?.isHost,
  );
  const canStart = isHost && room.seats.length >= 2;

  const copyInvite = () => {
    onClickSound?.();
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mt-4 space-y-3.5">
      <div className="game-panel-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold text-amber-200/75 uppercase">
            {t.onlineWaitingRoom}
          </span>
          <span
            data-testid="online-room-code"
            className="game-font-display rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-sm font-extrabold tracking-[0.2em] text-amber-200"
          >
            {room.roomCode}
          </span>
          <ConnectionStatusBadge status={online.connectionStatus} language={language} />
        </div>
        <GameButton
          variant="sky"
          size="sm"
          data-testid="online-copy-invite-btn"
          onClick={copyInvite}
        >
          <GameIcon name="scroll" className="h-3.5 w-3.5" />
          <span>{copied ? t.onlineCopied : t.onlineCopyInvite}</span>
        </GameButton>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {room.seats.map((seat) => (
          <OnlineSeatCard
            key={seat.playerId}
            seat={seat}
            isSelf={seat.playerId === online.localPlayerId}
            canRemove={isHost && !seat.isHost && seat.playerId !== online.localPlayerId}
            language={language}
            onUpdateSeat={online.onUpdateSeat}
            onRemoveSeat={online.onRemoveSeat}
            onClickSound={onClickSound}
          />
        ))}
      </div>

      <OnlineHostSettings
        room={room}
        isHost={isHost}
        language={language}
        onUpdateRoomConfig={online.onUpdateRoomConfig}
        onClickSound={onClickSound}
      />

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/15 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <GameButton
            variant="rose"
            size="md"
            data-testid="online-leave-room-btn"
            onClick={() => {
              onClickSound?.();
              online.onLeaveRoom();
            }}
          >
            {t.onlineLeaveRoom}
          </GameButton>
          {isHost && room.seats.length < 6 && (
            <GameButton
              variant="wood"
              size="md"
              data-testid="online-add-bot-btn"
              onClick={() => {
                onClickSound?.();
                online.onAddBot('balanced');
              }}
            >
              <GameIcon name="users" className="h-4 w-4 text-sky-300" />
              <span>{t.onlineAddBot}</span>
            </GameButton>
          )}
        </div>

        {isHost ? (
          <GameButton
            variant="gold"
            size="lg"
            pulse={canStart}
            disabled={!canStart}
            data-testid="online-start-match-btn"
            onClick={() => {
              onClickSound?.();
              online.onStartMatch();
            }}
          >
            <GameIcon name="dice" className="h-5 w-5" />
            <span>{t.onlineStartMatch}</span>
          </GameButton>
        ) : (
          <span className="text-xs font-semibold text-amber-200/80">{t.onlineWaitingHost}</span>
        )}
      </footer>
    </div>
  );
}

/** Pre-game online multiplayer panel for creating, joining, and configuring live rooms. */
export function OnlineLobbyPanel({
  language,
  online,
  onClickSound,
}: {
  language: Language;
  online: OnlineLobbyProps;
  onClickSound?: () => void;
}) {
  if (online.room && online.room.status === 'lobby') {
    return (
      <OnlineWaitingRoom
        room={online.room}
        language={language}
        online={online}
        onClickSound={onClickSound}
      />
    );
  }
  return <OnlineEntryForm language={language} online={online} onClickSound={onClickSound} />;
}
