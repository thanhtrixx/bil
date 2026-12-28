import { soundEngine } from '@bil/audio';
import { GameButton, UI_COPY } from '@bil/ui';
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
  const cleanCode = roomCodeInput.trim().toUpperCase();

  return (
    <>
      <div className="inline-flex rounded-xl border border-amber-200/20 bg-stone-900/90 p-1">
        {(['offline', 'online'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              soundEngine.play('uiClick');
              onModeChange(tab);
            }}
            className={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-extrabold transition ${
              mode === tab
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 shadow'
                : 'text-amber-100/75 hover:text-amber-50'
            }`}
          >
            {tab === 'offline' ? t.tienLenModeOffline : t.tienLenModeOnline}
          </button>
        ))}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/50 bg-rose-950/75 px-3 py-2 text-xs font-semibold text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      {mode === 'offline' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/18 bg-stone-950/55 p-4">
            <span className="text-xs font-extrabold tracking-wider text-amber-200/90 uppercase">
              {t.tienLenPlayerCount}
            </span>
            <div className="flex items-center gap-1.5">
              {TL_PLAYER_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onPlayerCountChange(count)}
                  className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-black transition ${
                    playerCount === count
                      ? 'border-amber-200 bg-amber-400 text-amber-950'
                      : 'border-amber-200/20 bg-stone-950/60 text-amber-100/80 hover:border-amber-300/60'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <GameButton
            variant="gold"
            size="lg"
            disabled={isBusy}
            data-testid="tien-len-create-room-btn"
            onClick={onCreateRoom}
          >
            {t.onlineCreateRoom}
          </GameButton>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={roomCodeInput}
              onChange={(ev) => onRoomCodeChange(ev.target.value.toUpperCase())}
              placeholder={t.onlineRoomCodePlaceholder}
              className="min-w-0 flex-1 rounded-xl border border-amber-200/25 bg-stone-900 px-3 py-2 text-center font-mono text-sm font-black tracking-[0.18em] text-amber-200 uppercase focus:border-amber-300 focus:outline-none"
            />
            <GameButton
              variant="emerald"
              size="md"
              disabled={isBusy || cleanCode.length < 6}
              onClick={() => onJoinRoom(cleanCode)}
            >
              {t.onlineJoinRoom}
            </GameButton>
          </div>
        </div>
      )}
    </>
  );
}
