import { type Language, MAPS, type RoomSnapshot } from '@bil/engine';
import * as shared from '@bil/shared';
import { useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import type { OnlineLobbyProps } from '../types';
import { HouseRulesFields } from './_internal/HouseRulesFields';
import { OnlineGameSwitcher } from './_internal/OnlineGameSwitcher';
import { ConnectionStatusBadge } from './_internal/OnlineHudParts';
import { OnlineEntryForm, OnlineSeatCard, runOnlineClick } from './_internal/OnlineLobbyParts';

const TURN_TIMER_OPTIONS: readonly number[] = [30, 45, 60, 90];

function OnlineHostSettings({
  room,
  isHost,
  language,
  online,
  onClickSound,
}: {
  room: RoomSnapshot;
  isHost: boolean;
  language: Language;
  online: OnlineLobbyProps;
  onClickSound?: () => void;
}) {
  const t = useT(language);
  const { availableGames, onSwitchGame, onUpdateRoomConfig } = online;
  return (
    <div className="game-panel-inset space-y-2.5 rounded-2xl p-3 text-xs">
      <OnlineGameSwitcher
        language={language}
        isHost={isHost}
        availableGames={availableGames}
        onSwitchGame={onSwitchGame}
        onClickSound={onClickSound}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-amber-200/85">{t.selectMap}</span>
        <div className="flex gap-1.5">
          {shared.MAP_IDS.map((id) => (
            <GameButton
              key={id}
              variant={room.mapId === id ? 'gold' : 'wood'}
              size="sm"
              disabled={!isHost}
              onClick={runOnlineClick(() => onUpdateRoomConfig({ mapId: id }), onClickSound)}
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
              onClick={runOnlineClick(
                () => onUpdateRoomConfig({ turnTimerSeconds: sec }),
                onClickSound,
              )}
            >
              {sec}s
            </GameButton>
          ))}
        </div>
      </div>

      <HouseRulesFields
        houseRules={room.houseRules}
        language={language}
        disabled={!isHost}
        onChangeRule={(patch) => onUpdateRoomConfig({ houseRules: patch })}
        onClickSound={onClickSound}
      />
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
        online={online}
        onClickSound={onClickSound}
      />

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/15 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <GameButton
            variant="rose"
            size="md"
            data-testid="online-leave-room-btn"
            onClick={runOnlineClick(online.onLeaveRoom, onClickSound)}
          >
            {t.onlineLeaveRoom}
          </GameButton>
          {isHost && room.seats.length < 6 && (
            <GameButton
              variant="wood"
              size="md"
              data-testid="online-add-bot-btn"
              onClick={runOnlineClick(() => online.onAddBot('balanced'), onClickSound)}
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
            onClick={runOnlineClick(online.onStartMatch, onClickSound)}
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
