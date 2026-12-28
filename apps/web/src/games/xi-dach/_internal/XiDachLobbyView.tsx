import type { XiDachEvent, XiDachGameConfig, XiDachPlayerView } from '@bil/game-xi-dach';
import { GameButton, GameCrestArt, TableBackdrop } from '@bil/ui';
import { useState } from 'react';
import { OnlineWaitingRoom, type useGameRoomSession } from '../../shared';
import {
  readXiDachConfig,
  XI_DACH_DEFAULT_CONFIG,
  XI_DACH_MAX_ROUNDS,
  XI_DACH_PLAYER_COUNTS,
  XI_DACH_STARTING_CHIPS,
  type XiDachCopy,
  type XiDachLanguage,
} from './xiDachView';

/** Props for the Xì Dách Tết offline/online lobby and waiting room shell. */
export interface XiDachLobbyViewProps {
  language: XiDachLanguage;
  t: XiDachCopy;
  initialRoomCode?: string;
  roomSession: ReturnType<typeof useGameRoomSession<XiDachPlayerView, XiDachEvent>>;
  onStartOffline: (playerCount: number, config: XiDachGameConfig) => void;
  onBackToPortal?: () => void;
}

function XiDachPillGroup({
  label,
  options,
  selected,
  disabled = false,
  onPick,
}: {
  label: string;
  options: readonly number[];
  selected: number;
  disabled?: boolean;
  onPick: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-bold tracking-wider text-amber-200/80 uppercase">
        {label}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((value) => (
          <button
            key={value}
            type="button"
            disabled={disabled}
            onClick={() => onPick(value)}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-black tabular-nums transition disabled:cursor-not-allowed disabled:opacity-45 ${
              value === selected
                ? 'border-amber-200 bg-amber-400 text-stone-950 shadow-sm'
                : 'border-amber-300/30 bg-stone-950/60 text-amber-100 hover:border-amber-300/70'
            }`}
          >
            {value}
          </button>
        ))}
      </div>
    </div>
  );
}

function XiDachConfigControls({
  t,
  config,
  disabled = false,
  onChange,
}: {
  t: XiDachCopy;
  config: XiDachGameConfig;
  disabled?: boolean;
  onChange: (next: XiDachGameConfig) => void;
}) {
  return (
    <div className="space-y-3">
      <XiDachPillGroup
        label={t.xiDachStartingChips}
        options={XI_DACH_STARTING_CHIPS}
        selected={config.startingChips}
        disabled={disabled}
        onPick={(startingChips) => onChange({ ...config, startingChips })}
      />
      <XiDachPillGroup
        label={t.xiDachMaxRounds}
        options={XI_DACH_MAX_ROUNDS}
        selected={config.maxRounds}
        disabled={disabled}
        onPick={(maxRounds) => onChange({ ...config, maxRounds })}
      />
    </div>
  );
}

function XiDachOnlineTab({
  t,
  config,
  roomCodeInput,
  onConfigChange,
  onCodeChange,
  onCreate,
  onJoin,
}: {
  t: XiDachCopy;
  config: XiDachGameConfig;
  roomCodeInput: string;
  onConfigChange: (next: XiDachGameConfig) => void;
  onCodeChange: (code: string) => void;
  onCreate: () => void;
  onJoin: (cleanCode: string) => void;
}) {
  const cleanCode = roomCodeInput.trim().toUpperCase();
  return (
    <div className="space-y-4">
      <XiDachConfigControls t={t} config={config} onChange={onConfigChange} />
      <GameButton
        variant="gold"
        size="lg"
        data-testid="xi-dach-create-room-btn"
        className="w-full"
        onClick={onCreate}
      >
        {t.onlineCreateRoom}
      </GameButton>
      <div className="flex gap-2">
        <input
          type="text"
          maxLength={6}
          value={roomCodeInput}
          onChange={(ev) => onCodeChange(ev.target.value.toUpperCase())}
          placeholder={t.onlineRoomCodePlaceholder}
          className="min-w-0 flex-1 rounded-xl border border-amber-300/30 bg-black/50 px-3 py-2 text-sm font-bold tracking-widest text-amber-50 uppercase outline-none focus:border-amber-300"
        />
        <GameButton
          variant="emerald"
          size="md"
          disabled={cleanCode.length !== 6}
          onClick={() => onJoin(cleanCode)}
        >
          {t.onlineJoinRoom}
        </GameButton>
      </div>
    </div>
  );
}

/** Lobby screen supporting offline bot matches, online room creation/join, and waiting room. */
export function XiDachLobbyView({
  language,
  t,
  initialRoomCode,
  roomSession,
  onStartOffline,
  onBackToPortal,
}: XiDachLobbyViewProps) {
  const [tab, setTab] = useState<'offline' | 'online'>(initialRoomCode ? 'online' : 'offline');
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [config, setConfig] = useState<XiDachGameConfig>(XI_DACH_DEFAULT_CONFIG);
  const [roomCodeInput, setRoomCodeInput] = useState<string>(initialRoomCode ?? '');
  const room = roomSession.room;

  return (
    <TableBackdrop theme="crimson" className="p-4 text-amber-50 sm:p-8">
      <div className="mx-auto w-full max-w-xl space-y-5 rounded-3xl border-2 border-amber-400/50 bg-stone-950/75 p-5 shadow-2xl backdrop-blur-sm sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <GameCrestArt kind="xi-dach" className="h-10 w-10 shrink-0" />
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-black text-amber-300 sm:text-3xl">
                {t.xiDachTitle}
              </h1>
              <p className="text-xs font-medium text-amber-100/75">{t.xiDachSubtitle}</p>
            </div>
          </div>
          {onBackToPortal && (
            <GameButton
              variant="wood"
              size="sm"
              data-testid="back-portal-btn"
              onClick={onBackToPortal}
            >
              ← {t.backToPortal}
            </GameButton>
          )}
        </header>

        {room && !roomSession.roomLive ? (
          <OnlineWaitingRoom
            gameId="xi-dach"
            language={language}
            room={room}
            localPlayerId={roomSession.playerId}
            connectionStatus={roomSession.status}
            minSeats={2}
            maxSeats={8}
            onAddBot={roomSession.addBot}
            onRemoveSeat={roomSession.removeSeat}
            onStartMatch={roomSession.startMatch}
            onLeaveRoom={roomSession.leaveRoom}
          >
            <XiDachConfigControls
              t={t}
              config={readXiDachConfig(room.gameConfig)}
              disabled={!roomSession.isHost}
              onChange={(next) => roomSession.updateConfig(next)}
            />
          </OnlineWaitingRoom>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-amber-300/25 bg-black/40 p-1">
              {(['offline', 'online'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTab(mode)}
                  className={`cursor-pointer rounded-xl py-2 text-xs font-black transition ${
                    tab === mode
                      ? 'bg-amber-400 text-stone-950'
                      : 'text-amber-100/80 hover:text-white'
                  }`}
                >
                  {mode === 'offline' ? t.unoModeOffline : t.unoModeOnline}
                </button>
              ))}
            </div>

            {roomSession.errorMessage && (
              <p className="rounded-xl border border-rose-300/50 bg-rose-950/70 px-3 py-2 text-xs font-bold text-rose-100">
                {roomSession.errorMessage}
              </p>
            )}

            {tab === 'offline' ? (
              <div className="space-y-4">
                <XiDachPillGroup
                  label={t.xiDachPlayerCount}
                  options={XI_DACH_PLAYER_COUNTS}
                  selected={playerCount}
                  onPick={setPlayerCount}
                />
                <XiDachConfigControls t={t} config={config} onChange={setConfig} />
                <GameButton
                  variant="gold"
                  size="lg"
                  data-testid="xi-dach-start-offline-btn"
                  className="w-full"
                  onClick={() => onStartOffline(playerCount, config)}
                >
                  {t.xiDachStartOffline}
                </GameButton>
              </div>
            ) : (
              <XiDachOnlineTab
                t={t}
                config={config}
                roomCodeInput={roomCodeInput}
                onConfigChange={setConfig}
                onCodeChange={setRoomCodeInput}
                onCreate={() => roomSession.createRoom(config, 25)}
                onJoin={(code) => roomSession.joinRoom(code)}
              />
            )}
          </div>
        )}
      </div>
    </TableBackdrop>
  );
}
