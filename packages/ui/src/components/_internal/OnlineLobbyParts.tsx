import type { Language, RoomSeat, TokenKind } from '@bil/engine';
import * as shared from '@bil/shared';
import { useEffect, useState } from 'react';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, TokenIcon } from '../../primitives';
import type { OnlineLobbyProps } from '../../types';

/** Wrap an online-lobby click handler so it plays an optional click sound first. */
export const runOnlineClick = (fn: () => void, sfx?: () => void) => () => {
  sfx?.();
  fn();
};

/** Entry form for creating a new online room or joining an existing one by code. */
export function OnlineEntryForm({
  language,
  online,
  onClickSound,
}: {
  language: Language;
  online: OnlineLobbyProps;
  onClickSound?: () => void;
}) {
  const t = useT(language);
  const [playerName, setPlayerName] = useState(online.defaultProfile?.name ?? 'Minh');
  const [roomCodeInput, setRoomCodeInput] = useState(online.initialRoomCode ?? '');
  const [token, setToken] = useState<TokenKind>(online.defaultProfile?.avatar ?? 'tophat');
  const [color, setColor] = useState<string>(
    online.defaultProfile?.color ?? shared.PLAYER_COLORS[0],
  );

  const cleanName = playerName.trim() || 'Player';
  const cleanCode = roomCodeInput.trim().toUpperCase();
  const isBusy = online.connectionStatus === 'connecting';

  return (
    <div className="mt-4 space-y-4">
      <div className="game-panel-inset flex flex-wrap items-center gap-2.5 rounded-2xl p-3">
        <button
          type="button"
          onClick={runOnlineClick(
            () => setToken((cur) => shared.cycleNext(shared.TOKEN_KINDS, cur)),
            onClickSound,
          )}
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
          {shared.PLAYER_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={hex}
              onClick={runOnlineClick(() => setColor(hex), onClickSound)}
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
            onClick={runOnlineClick(
              () => online.onCreateRoom({ name: cleanName, token, color }),
              onClickSound,
            )}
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
            onClick={runOnlineClick(
              () => online.onJoinRoom({ roomCode: cleanCode, name: cleanName, token, color }),
              onClickSound,
            )}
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

/** Single player/bot seat card inside the online waiting room grid. */
export function OnlineSeatCard({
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
        onClick={runOnlineClick(
          () => onUpdateSeat({ token: shared.cycleNext(shared.TOKEN_KINDS, seat.token) }),
          onClickSound,
        )}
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
              if (e.key === 'Enter') e.currentTarget.blur();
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
          onClick={runOnlineClick(
            () => onUpdateSeat({ color: shared.cycleNext(shared.PLAYER_COLORS, seat.color) }),
            onClickSound,
          )}
          className="h-5 w-5 shrink-0 cursor-pointer rounded-full border border-white/50"
          style={{ backgroundColor: seat.color }}
          title={t.lobbyChooseColor}
        />
      )}

      {canRemove && (
        <button
          type="button"
          onClick={runOnlineClick(() => onRemoveSeat(seat.playerId), onClickSound)}
          className="cursor-pointer rounded-lg p-1 text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
        >
          <GameIcon name="close" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
