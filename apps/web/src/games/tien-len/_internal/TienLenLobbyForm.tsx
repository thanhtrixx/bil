import { soundEngine } from '@bil/audio';
import { GameButton, UI_COPY } from '@bil/ui';
import { LobbyModeSwitch, LobbyPillGroup, OnlineLobbyTabBody } from '../../shared';
import type { TienLenLanguage } from './tienLenViewHelpers';

const TL_PLAYER_COUNTS = [2, 3, 4] as const;

/** Props for the Tiến Lên Miền Nam lobby mode switcher and setup form. */
export interface TienLenLobbyFormProps {
  language: TienLenLanguage;
  mode: 'offline' | 'online';
  playerCount: number;
  roomCodeInput: string;
  isBusy: boolean;
  errorMessage: string | null;
  onModeChange: (next: 'offline' | 'online') => void;
  onPlayerCountChange: (count: number) => void;
  onRoomCodeChange: (value: string) => void;
  onStartOffline: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (roomCode: string) => void;
}

/** Render the offline bot setup or online room create/join controls for Tiến Lên Miền Nam. */
export function TienLenLobbyForm({
  language,
  mode,
  playerCount,
  roomCodeInput,
  isBusy,
  errorMessage,
  onModeChange,
  onPlayerCountChange,
  onRoomCodeChange,
  onStartOffline,
  onCreateRoom,
  onJoinRoom,
}: TienLenLobbyFormProps) {
  const t = UI_COPY[language];

  return (
    <>
      <LobbyModeSwitch
        activeMode={mode}
        offlineLabel={t.tienLenModeOffline}
        onlineLabel={t.tienLenModeOnline}
        onUiSound={() => soundEngine.play('uiClick')}
        onSelect={onModeChange}
      />

      {mode === 'offline' ? (
        <div className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/50 bg-rose-950/75 px-3 py-2 text-xs font-semibold text-rose-200"
            >
              {errorMessage}
            </div>
          )}
          <LobbyPillGroup
            label={t.tienLenPlayerCount}
            options={TL_PLAYER_COUNTS}
            selected={playerCount}
            onSelect={onPlayerCountChange}
          />

          <GameButton
            variant="gold"
            size="lg"
            data-testid="tien-len-start-offline-btn"
            onClick={onStartOffline}
            className="w-full"
          >
            {t.tienLenStartOffline}
          </GameButton>
        </div>
      ) : (
        <OnlineLobbyTabBody
          language={language}
          errorMessage={errorMessage}
          roomCode={roomCodeInput}
          isBusy={isBusy}
          createTestId="tien-len-create-room-btn"
          onRoomCodeChange={onRoomCodeChange}
          onCreate={onCreateRoom}
          onJoin={onJoinRoom}
        />
      )}
    </>
  );
}
