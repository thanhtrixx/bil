import type { GenericRoomSnapshot } from '@bil/game-core';
import type { UnoGameConfig } from '@bil/game-uno';
import type { BotPersonality, RoomConnectionStatus } from '@bil/shared';
import { GameButton, GameCrestArt, GameSwitch, TableBackdrop, UI_COPY } from '@bil/ui';
import { useState } from 'react';
import {
  GameLobbyHeader,
  isRoomSeatHost,
  LobbyModeSwitch,
  LobbyPillGroup,
  OnlineLobbyTabBody,
  OnlineWaitingRoom,
} from '../../shared';

type Language = 'vi' | 'en';

const PLAYER_COUNTS = [2, 3, 4, 5, 6, 8] as const;
const HAND_SIZES = [5, 7, 10] as const;

/** Props for the UNO lobby supporting offline bot setup and online room management. */
export interface UnoLobbyPanelProps {
  language: Language;
  initialRoomCode?: string;
  onlineRoom: GenericRoomSnapshot | null;
  onlinePlayerId: string | null;
  connectionStatus: RoomConnectionStatus;
  onlineError: string | null;
  onStartOffline: (playerCount: number, config: UnoGameConfig) => void;
  onCreateOnlineRoom: (config: UnoGameConfig) => void;
  onJoinOnlineRoom: (roomCode: string) => void;
  onLeaveOnlineRoom: () => void;
  onAddBot: (personality?: BotPersonality) => void;
  onRemoveSeat: (playerId: string) => void;
  onUpdateConfig: (config: UnoGameConfig) => void;
  onStartOnlineMatch: () => void;
  onBackToPortal?: () => void;
  onUiSound?: () => void;
}

function parseUnoConfig(raw: unknown): UnoGameConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<UnoGameConfig>) : {};
  return {
    handSize: typeof obj.handSize === 'number' ? obj.handSize : 7,
    stackDrawTwo: typeof obj.stackDrawTwo === 'boolean' ? obj.stackDrawTwo : true,
    stackWildFour: typeof obj.stackWildFour === 'boolean' ? obj.stackWildFour : false,
    forcePlayAfterDraw:
      typeof obj.forcePlayAfterDraw === 'boolean' ? obj.forcePlayAfterDraw : false,
  };
}

function UnoRulesConfigFields({
  language,
  config,
  disabled,
  onChange,
}: {
  language: Language;
  config: UnoGameConfig;
  disabled?: boolean;
  onChange: (next: UnoGameConfig) => void;
}) {
  const t = UI_COPY[language];
  return (
    <div className="space-y-3">
      <LobbyPillGroup
        label={t.unoHandSizeLabel}
        options={HAND_SIZES}
        selected={config.handSize}
        disabled={disabled}
        onSelect={(handSize) => onChange({ ...config, handSize })}
      />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <GameSwitch
          checked={config.stackDrawTwo}
          disabled={disabled}
          label={t.unoStackDrawTwo}
          onChange={(checked) => onChange({ ...config, stackDrawTwo: checked })}
        />
        <GameSwitch
          checked={config.stackWildFour}
          disabled={disabled}
          label={t.unoStackWildFour}
          onChange={(checked) => onChange({ ...config, stackWildFour: checked })}
        />
      </div>
    </div>
  );
}

/** Lobby panel for starting an offline UNO bot match or hosting/joining an online UNO room. */
export function UnoLobbyPanel(props: UnoLobbyPanelProps) {
  const t = UI_COPY[props.language];
  const [mode, setMode] = useState<'offline' | 'online'>(
    props.initialRoomCode || props.onlineRoom ? 'online' : 'offline',
  );
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [config, setConfig] = useState<UnoGameConfig>({
    handSize: 7,
    stackDrawTwo: true,
    stackWildFour: false,
    forcePlayAfterDraw: false,
  });
  const [roomCodeInput, setRoomCodeInput] = useState(props.initialRoomCode ?? '');
  const isBusy = props.connectionStatus === 'connecting';
  const isHost = isRoomSeatHost(props.onlineRoom, props.onlinePlayerId);

  return (
    <TableBackdrop theme="mahogany" className="justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-3xl space-y-5 rounded-3xl border border-amber-300/30 bg-stone-950/90 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop-blur-md sm:p-7">
        <GameLobbyHeader
          crest={<GameCrestArt kind="uno" className="h-8 w-8" />}
          title={t.unoTitle}
          subtitle={t.unoSubtitle}
          backPortalLabel={t.backToPortal}
          onBackToPortal={props.onBackToPortal}
          onUiSound={props.onUiSound}
        />

        {props.onlineRoom ? (
          <OnlineWaitingRoom
            gameId="uno"
            language={props.language}
            room={props.onlineRoom}
            localPlayerId={props.onlinePlayerId}
            connectionStatus={props.connectionStatus}
            minSeats={2}
            maxSeats={8}
            onAddBot={props.onAddBot}
            onRemoveSeat={props.onRemoveSeat}
            onStartMatch={props.onStartOnlineMatch}
            onLeaveRoom={props.onLeaveOnlineRoom}
          >
            <UnoRulesConfigFields
              language={props.language}
              config={parseUnoConfig(props.onlineRoom.gameConfig)}
              disabled={!isHost}
              onChange={props.onUpdateConfig}
            />
          </OnlineWaitingRoom>
        ) : (
          <>
            <LobbyModeSwitch
              activeMode={mode}
              offlineLabel={t.unoModeOffline}
              onlineLabel={t.unoModeOnline}
              onUiSound={props.onUiSound}
              onSelect={setMode}
            />

            {mode === 'offline' ? (
              <div className="space-y-4">
                <LobbyPillGroup
                  label={t.unoPlayerCountLabel}
                  options={PLAYER_COUNTS}
                  selected={playerCount}
                  onSelect={setPlayerCount}
                />

                <UnoRulesConfigFields
                  language={props.language}
                  config={config}
                  onChange={setConfig}
                />

                <GameButton
                  variant="gold"
                  size="lg"
                  data-testid="uno-start-offline-btn"
                  onClick={() => {
                    props.onUiSound?.();
                    props.onStartOffline(playerCount, config);
                  }}
                  className="w-full"
                >
                  {t.unoStartOffline}
                </GameButton>
              </div>
            ) : (
              <OnlineLobbyTabBody
                language={props.language}
                errorMessage={props.onlineError}
                roomCode={roomCodeInput}
                isBusy={isBusy}
                createTestId="uno-create-room-btn"
                onRoomCodeChange={setRoomCodeInput}
                onCreate={() => props.onCreateOnlineRoom(config)}
                onJoin={props.onJoinOnlineRoom}
              >
                <UnoRulesConfigFields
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
