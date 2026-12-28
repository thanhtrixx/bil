import type { XiDachEvent, XiDachGameConfig, XiDachPlayerView } from '@bil/game-xi-dach';
import { GameButton, GameCrestArt, TableBackdrop } from '@bil/ui';
import { useState } from 'react';
import {
  GameLobbyHeader,
  LobbyModeSwitch,
  LobbyPillGroup,
  OnlineLobbyTabBody,
  OnlineWaitingRoom,
  type useGameRoomSession,
} from '../../shared';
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
    <div className="space-y-2.5">
      <LobbyPillGroup
        label={t.xiDachStartingChips}
        options={XI_DACH_STARTING_CHIPS}
        selected={config.startingChips}
        disabled={disabled}
        onSelect={(startingChips) => onChange({ ...config, startingChips })}
      />
      <LobbyPillGroup
        label={t.xiDachMaxRounds}
        options={XI_DACH_MAX_ROUNDS}
        selected={config.maxRounds}
        disabled={disabled}
        onSelect={(maxRounds) => onChange({ ...config, maxRounds })}
      />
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
        <GameLobbyHeader
          crest={<GameCrestArt kind="xi-dach" className="h-8 w-8" />}
          title={t.xiDachTitle}
          subtitle={t.xiDachSubtitle}
          backPortalLabel={t.backToPortal}
          onBackToPortal={onBackToPortal}
        />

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
            <LobbyModeSwitch
              activeMode={tab}
              offlineLabel={t.unoModeOffline}
              onlineLabel={t.unoModeOnline}
              onSelect={setTab}
            />

            {tab === 'offline' ? (
              <div className="space-y-4">
                {roomSession.errorMessage && (
                  <p className="rounded-xl border border-rose-300/50 bg-rose-950/70 px-3 py-2 text-xs font-bold text-rose-100">
                    {roomSession.errorMessage}
                  </p>
                )}
                <LobbyPillGroup
                  label={t.xiDachPlayerCount}
                  options={XI_DACH_PLAYER_COUNTS}
                  selected={playerCount}
                  onSelect={setPlayerCount}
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
              <OnlineLobbyTabBody
                language={language}
                errorMessage={roomSession.errorMessage}
                roomCode={roomCodeInput}
                isBusy={roomSession.status === 'connecting'}
                createTestId="xi-dach-create-room-btn"
                onRoomCodeChange={setRoomCodeInput}
                onCreate={() => roomSession.createRoom(config, 25)}
                onJoin={(code) => roomSession.joinRoom(code)}
              >
                <XiDachConfigControls t={t} config={config} onChange={setConfig} />
              </OnlineLobbyTabBody>
            )}
          </div>
        )}
      </div>
    </TableBackdrop>
  );
}
