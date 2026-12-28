import type { GenericRoomSnapshot } from '@bil/game-core';
import type { LoToGameConfig } from '@bil/game-lo-to';
import type { BotPersonality, RoomConnectionStatus } from '@bil/shared';
import { GameButton, GameCrestArt, GameIcon, GameSwitch, TableBackdrop, UI_COPY } from '@bil/ui';
import { useState } from 'react';
import {
  isRoomSeatHost,
  LobbyModeSwitch,
  OnlineLobbyTabBody,
  OnlineWaitingRoom,
} from '../../shared';
import { parseLoToConfig } from './loToView';

type LobbyLang = 'vi' | 'en';
type LobbyMode = 'offline' | 'online';

const LO_TO_PLAYER_COUNTS = [2, 4, 6, 8] as const;

/** Props for the Lô Tô Hội Xuân lobby supporting offline bots and online waiting rooms. */
export interface LoToLobbyPanelProps {
  language: LobbyLang;
  initialRoomCode?: string;
  onlineRoom: GenericRoomSnapshot | null;
  onlinePlayerId: string | null;
  connectionStatus: RoomConnectionStatus;
  onlineError: string | null;
  onStartOffline: (playerCount: number, config: LoToGameConfig) => void;
  onCreateOnlineRoom: (config: LoToGameConfig) => void;
  onJoinOnlineRoom: (roomCode: string) => void;
  onLeaveOnlineRoom: () => void;
  onAddBot: (personality?: BotPersonality) => void;
  onRemoveSeat: (playerId: string) => void;
  onUpdateConfig: (config: LoToGameConfig) => void;
  onStartOnlineMatch: () => void;
  onBackToPortal?: () => void;
  onUiSound?: () => void;
}

function SpringLanternBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-gradient-to-r from-red-700 via-rose-600 to-amber-600 px-3 py-1 text-[11px] font-black tracking-widest text-amber-50 uppercase shadow-[0_0_20px_rgba(245,158,11,0.35)]">
      <GameIcon name="sparkle" className="h-3.5 w-3.5 text-yellow-200" />
      {label}
    </span>
  );
}

function LoToOfflineSetup({
  language,
  playerCount,
  config,
  onSelectCount,
  onChangeConfig,
  onStart,
}: {
  language: LobbyLang;
  playerCount: number;
  config: LoToGameConfig;
  onSelectCount: (count: number) => void;
  onChangeConfig: (next: LoToGameConfig) => void;
  onStart: () => void;
}) {
  const t = UI_COPY[language];
  return (
    <div className="space-y-5">
      <div className="space-y-2.5 rounded-2xl border border-amber-300/25 bg-red-950/55 p-4">
        <div className="text-xs font-extrabold tracking-wider text-amber-200 uppercase">
          {t.loToPlayerCount}
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {LO_TO_PLAYER_COUNTS.map((count) => {
            const selected = count === playerCount;
            return (
              <button
                key={count}
                type="button"
                onClick={() => onSelectCount(count)}
                className={`cursor-pointer rounded-xl border py-2.5 text-center text-sm font-black transition ${
                  selected
                    ? 'border-yellow-200 bg-gradient-to-b from-amber-300 to-amber-500 text-red-950 shadow-[0_4px_14px_rgba(251,191,36,0.4)]'
                    : 'border-amber-200/25 bg-stone-950/55 text-amber-100 hover:border-amber-300/60'
                }`}
              >
                {count}
              </button>
            );
          })}
        </div>
      </div>

      <GameSwitch
        label={t.loToAutoMark}
        checked={config.autoMark}
        onChange={(autoMark) => onChangeConfig({ autoMark })}
        className="border-amber-300/30 bg-red-950/60"
      />

      <p className="rounded-xl border border-emerald-300/25 bg-emerald-950/45 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-100/90">
        {config.autoMark
          ? language === 'vi'
            ? 'Số trúng trên vé sẽ tự động đóng dấu đỏ. Khi đủ 5 số hàng ngang, hãy bấm Hô KINH! thật nhanh.'
            : 'Called numbers on your ticket are stamped automatically. Hit Claim KINH! as soon as a row hits 5/5.'
          : language === 'vi'
            ? 'Chế độ dò tay cổ điển: tự bấm từng ô số vừa gọi trên vé để đóng dấu trước khi hô KINH!'
            : 'Classic manual mode: tap each called number on your ticket to dab it before shouting KINH!'}
      </p>

      <GameButton
        variant="gold"
        size="lg"
        pulse
        data-testid="lo-to-start-offline-btn"
        onClick={onStart}
        className="w-full"
      >
        <span className="inline-flex items-center justify-center gap-2">
          <GameIcon name="ticket" className="h-5 w-5" />
          {t.loToStartOffline}
        </span>
      </GameButton>
    </div>
  );
}

function LoToOnlineEntry({
  language,
  initialRoomCode,
  config,
  connectionStatus,
  onlineError,
  onChangeConfig,
  onCreate,
  onJoin,
}: {
  language: LobbyLang;
  initialRoomCode?: string;
  config: LoToGameConfig;
  connectionStatus: RoomConnectionStatus;
  onlineError: string | null;
  onChangeConfig: (next: LoToGameConfig) => void;
  onCreate: () => void;
  onJoin: (code: string) => void;
}) {
  const t = UI_COPY[language];
  const [joinCode, setJoinCode] = useState(initialRoomCode ?? '');
  const busy = connectionStatus === 'connecting';

  return (
    <OnlineLobbyTabBody
      language={language}
      errorMessage={onlineError}
      roomCode={joinCode}
      isBusy={busy}
      createTestId="lo-to-create-room-btn"
      onRoomCodeChange={setJoinCode}
      onCreate={onCreate}
      onJoin={onJoin}
    >
      <GameSwitch
        label={t.loToAutoMark}
        checked={config.autoMark}
        onChange={(autoMark) => onChangeConfig({ autoMark })}
        className="border-amber-300/25 bg-red-950/60"
      />
    </OnlineLobbyTabBody>
  );
}

function LoToLobbyBody({
  props,
  mode,
  playerCount,
  config,
  onSelectCount,
  onChangeConfig,
}: {
  props: LoToLobbyPanelProps;
  mode: LobbyMode;
  playerCount: number;
  config: LoToGameConfig;
  onSelectCount: (count: number) => void;
  onChangeConfig: (next: LoToGameConfig) => void;
}) {
  const t = UI_COPY[props.language];
  if (props.onlineRoom) {
    const isHost = isRoomSeatHost(props.onlineRoom, props.onlinePlayerId);
    const roomConfig = parseLoToConfig(props.onlineRoom.gameConfig);
    return (
      <OnlineWaitingRoom
        gameId="lo-to"
        language={props.language}
        room={props.onlineRoom}
        localPlayerId={props.onlinePlayerId}
        connectionStatus={props.connectionStatus}
        minSeats={2}
        maxSeats={20}
        onAddBot={props.onAddBot}
        onRemoveSeat={props.onRemoveSeat}
        onStartMatch={props.onStartOnlineMatch}
        onLeaveRoom={props.onLeaveOnlineRoom}
      >
        <GameSwitch
          label={t.loToAutoMark}
          checked={roomConfig.autoMark}
          disabled={!isHost}
          onChange={(autoMark) => props.onUpdateConfig({ autoMark })}
          className="border-amber-300/25 bg-red-950/55"
        />
      </OnlineWaitingRoom>
    );
  }
  if (mode === 'offline') {
    return (
      <LoToOfflineSetup
        language={props.language}
        playerCount={playerCount}
        config={config}
        onSelectCount={onSelectCount}
        onChangeConfig={onChangeConfig}
        onStart={() => props.onStartOffline(playerCount, config)}
      />
    );
  }
  return (
    <LoToOnlineEntry
      language={props.language}
      initialRoomCode={props.initialRoomCode}
      config={config}
      connectionStatus={props.connectionStatus}
      onlineError={props.onlineError}
      onChangeConfig={onChangeConfig}
      onCreate={() => props.onCreateOnlineRoom(config)}
      onJoin={props.onJoinOnlineRoom}
    />
  );
}

/** Lobby panel for configuring offline Lô Tô vs Bots or creating/joining online rooms. */
export function LoToLobbyPanel(props: LoToLobbyPanelProps) {
  const { language, onlineRoom, onlineError, onUiSound } = props;
  const t = UI_COPY[language];
  const [mode, setMode] = useState<LobbyMode>(
    props.initialRoomCode || onlineRoom ? 'online' : 'offline',
  );
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [config, setConfig] = useState<LoToGameConfig>({ autoMark: true });

  return (
    <TableBackdrop theme="crimson" className="items-center justify-center p-4 text-amber-50 sm:p-6">
      <section className="mx-auto w-full max-w-lg rounded-3xl border-2 border-amber-300/45 bg-gradient-to-b from-red-950/95 via-stone-950/92 to-emerald-950/92 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-md">
        <div className="mb-4 flex items-center justify-between gap-2">
          <SpringLanternBadge label={language === 'vi' ? 'Hội Xuân' : 'Spring Fair'} />
          {props.onBackToPortal && (
            <GameButton
              variant="ghost"
              size="sm"
              data-testid="back-portal-btn"
              onClick={() => {
                onUiSound?.();
                props.onBackToPortal?.();
              }}
            >
              {t.backToPortal}
            </GameButton>
          )}
        </div>

        <header className="mb-5 flex items-start gap-3">
          <GameCrestArt kind="lo-to" className="mt-1 h-11 w-11 shrink-0" />
          <div className="space-y-1.5">
            <h1 className="bg-gradient-to-r from-yellow-200 via-amber-300 to-rose-200 bg-clip-text text-3xl font-black tracking-tight text-transparent">
              {t.loToTitle}
            </h1>
            <p className="text-sm leading-relaxed text-amber-100/80">{t.loToSubtitle}</p>
          </div>
        </header>

        {!onlineRoom && (
          <div className="mb-4">
            <LobbyModeSwitch
              activeMode={mode}
              offlineLabel={t.loToModeOffline}
              onlineLabel={t.loToModeOnline}
              onlineActiveClass="bg-gradient-to-r from-emerald-400 to-teal-500 text-emerald-950 shadow"
              onUiSound={onUiSound}
              onSelect={setMode}
            />
          </div>
        )}

        {onlineError && (onlineRoom || mode === 'offline') && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-300/50 bg-rose-950/80 px-3.5 py-2 text-xs font-bold text-rose-100"
          >
            {onlineError}
          </div>
        )}

        <LoToLobbyBody
          props={props}
          mode={mode}
          playerCount={playerCount}
          config={config}
          onSelectCount={setPlayerCount}
          onChangeConfig={setConfig}
        />
      </section>
    </TableBackdrop>
  );
}
