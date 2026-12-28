import type { BauCuaGameConfig } from '@bil/game-bau-cua';
import type { GenericRoomSnapshot } from '@bil/game-core';
import type { BotPersonality, RoomConnectionStatus } from '@bil/shared';
import { GameButton, GameCrestArt, TableBackdrop, UI_COPY } from '@bil/ui';
import { useState } from 'react';
import {
  GameLobbyHeader,
  isRoomSeatHost,
  LobbyModeSwitch,
  LobbyPillGroup,
  OnlineLobbyTabBody,
  OnlineWaitingRoom,
} from '../../shared';
import {
  BAU_CUA_MAX_ROUNDS,
  BAU_CUA_PLAYER_COUNTS,
  BAU_CUA_STARTING_CHIPS,
  type BauCuaLanguage,
} from './bauCuaView';

/** Props for the Bầu Cua lobby panel covering offline bots and online room hosting/joining. */
export interface BauCuaLobbyPanelProps {
  language: BauCuaLanguage;
  initialRoomCode?: string;
  onlineRoom: GenericRoomSnapshot | null;
  onlinePlayerId: string | null;
  connectionStatus: RoomConnectionStatus;
  onlineError: string | null;
  onStartOffline: (playerCount: number, config: BauCuaGameConfig) => void;
  onCreateOnlineRoom: (config: BauCuaGameConfig) => void;
  onJoinOnlineRoom: (roomCode: string) => void;
  onLeaveOnlineRoom: () => void;
  onAddBot: (personality?: BotPersonality) => void;
  onRemoveSeat: (playerId: string) => void;
  onUpdateConfig: (config: BauCuaGameConfig) => void;
  onStartOnlineMatch: () => void;
  onBackToPortal?: () => void;
  onUiSound?: () => void;
}

function readBauCuaConfig(raw: unknown): BauCuaGameConfig {
  const src = raw && typeof raw === 'object' ? (raw as Partial<BauCuaGameConfig>) : {};
  return {
    startingChips: typeof src.startingChips === 'number' ? src.startingChips : 1000,
    maxRounds: typeof src.maxRounds === 'number' ? src.maxRounds : 10,
  };
}

function BauCuaConfigFields({
  language,
  config,
  disabled,
  onChange,
}: {
  language: BauCuaLanguage;
  config: BauCuaGameConfig;
  disabled?: boolean;
  onChange: (next: BauCuaGameConfig) => void;
}) {
  const t = UI_COPY[language];
  return (
    <div className="space-y-2.5">
      <LobbyPillGroup
        label={t.bauCuaStartingChips}
        options={BAU_CUA_STARTING_CHIPS}
        selected={config.startingChips}
        disabled={disabled}
        formatOption={(chips) => `${chips} ${t.bauCuaChipsUnit}`}
        onSelect={(startingChips) => onChange({ ...config, startingChips })}
      />
      <LobbyPillGroup
        label={t.bauCuaMaxRounds}
        options={BAU_CUA_MAX_ROUNDS}
        selected={config.maxRounds}
        disabled={disabled}
        onSelect={(maxRounds) => onChange({ ...config, maxRounds })}
      />
    </div>
  );
}

/** Festive Tết lobby panel for starting an offline Bầu Cua match or managing an online room. */
export function BauCuaLobbyPanel(props: BauCuaLobbyPanelProps) {
  const t = UI_COPY[props.language];
  const [activeTab, setActiveTab] = useState<'offline' | 'online'>(
    props.initialRoomCode || props.onlineRoom ? 'online' : 'offline',
  );
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [config, setConfig] = useState<BauCuaGameConfig>({ startingChips: 1000, maxRounds: 10 });
  const [roomCodeInput, setRoomCodeInput] = useState(props.initialRoomCode ?? '');
  const isBusy = props.connectionStatus === 'connecting';
  const isHost = isRoomSeatHost(props.onlineRoom, props.onlinePlayerId);

  return (
    <TableBackdrop theme="crimson" className="items-center justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-3xl space-y-5 rounded-3xl border-2 border-amber-300/45 bg-gradient-to-b from-[#4f100e]/95 to-[#240706]/95 p-5 shadow-[0_26px_70px_rgba(0,0,0,0.68)] backdrop-blur-md sm:p-7">
        <GameLobbyHeader
          crest={<GameCrestArt kind="bau-cua" className="h-8 w-8" />}
          title={t.bauCuaTitle}
          subtitle={t.bauCuaSubtitle}
          backPortalLabel={t.backToPortal}
          onBackToPortal={props.onBackToPortal}
          onUiSound={props.onUiSound}
        />

        {props.onlineRoom ? (
          <OnlineWaitingRoom
            gameId="bau-cua"
            language={props.language}
            room={props.onlineRoom}
            localPlayerId={props.onlinePlayerId}
            connectionStatus={props.connectionStatus}
            minSeats={2}
            maxSeats={12}
            onAddBot={props.onAddBot}
            onRemoveSeat={props.onRemoveSeat}
            onStartMatch={props.onStartOnlineMatch}
            onLeaveRoom={props.onLeaveOnlineRoom}
          >
            <BauCuaConfigFields
              language={props.language}
              config={readBauCuaConfig(props.onlineRoom.gameConfig)}
              disabled={!isHost}
              onChange={props.onUpdateConfig}
            />
          </OnlineWaitingRoom>
        ) : (
          <>
            <LobbyModeSwitch
              activeMode={activeTab}
              offlineLabel={t.unoModeOffline}
              onlineLabel={t.unoModeOnline}
              onUiSound={props.onUiSound}
              onSelect={setActiveTab}
            />

            {activeTab === 'offline' ? (
              <div className="space-y-4">
                <LobbyPillGroup
                  label={t.unoPlayerCountLabel}
                  options={BAU_CUA_PLAYER_COUNTS}
                  selected={playerCount}
                  onSelect={setPlayerCount}
                />
                <BauCuaConfigFields
                  language={props.language}
                  config={config}
                  onChange={setConfig}
                />
                <GameButton
                  variant="gold"
                  size="lg"
                  data-testid="bau-cua-start-offline-btn"
                  onClick={() => {
                    props.onUiSound?.();
                    props.onStartOffline(playerCount, config);
                  }}
                  className="w-full"
                >
                  {t.bauCuaStartOffline}
                </GameButton>
              </div>
            ) : (
              <OnlineLobbyTabBody
                language={props.language}
                errorMessage={props.onlineError}
                roomCode={roomCodeInput}
                isBusy={isBusy}
                createTestId="bau-cua-create-room-btn"
                onRoomCodeChange={setRoomCodeInput}
                onCreate={() => props.onCreateOnlineRoom(config)}
                onJoin={props.onJoinOnlineRoom}
              >
                <BauCuaConfigFields
                  language={props.language}
                  config={config}
                  onChange={setConfig}
                />
              </OnlineLobbyTabBody>
            )}
          </>
        )}
      </div>
    </TableBackdrop>
  );
}
