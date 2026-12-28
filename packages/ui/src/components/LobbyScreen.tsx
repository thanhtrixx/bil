import {
  DEFAULT_HOUSE_RULES,
  type GameSetupConfig,
  type HouseRulesConfig,
  type Language,
  type MapId,
} from '@bil/engine';
import type { QualityTier } from '@bil/shared';
import { useEffect, useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import type { OnlineLobbyProps } from '../types';
import {
  DEFAULT_PLAYERS,
  LobbyHeader,
  LobbyHouseRulesSection,
  LobbyMapSection,
  LobbyPlayerSlot,
  type LobbyPlayerSlotData,
  runLobbyClick,
  segmentPillClass,
} from './_internal/LobbyScreenParts';
import { OnlineLobbyPanel } from './OnlineLobbyPanel';

interface LobbyScreenProps {
  language: Language;
  quality: QualityTier;
  hasSavedGame: boolean;
  initialMapId?: MapId;
  online?: OnlineLobbyProps;
  onPreviewMapChange?: (mapId: MapId) => void;
  onUiSound?: (id: 'uiClick' | 'panelOpen') => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeQuality: (q: QualityTier) => void;
  onStartGame: (config: GameSetupConfig) => void;
  onResumeGame: () => void;
  onOpenSaveLoad?: () => void;
  onBackToPortal?: () => void;
}

const PLAYER_COUNTS: readonly number[] = [2, 3, 4, 5, 6];

/** Pre-game live 3D title & match setup overlay floating over the orbiting Monopoly board. */
export function LobbyScreen({
  language,
  quality,
  hasSavedGame,
  initialMapId,
  online,
  onPreviewMapChange,
  onUiSound,
  onChangeLanguage,
  onChangeQuality,
  onStartGame,
  onResumeGame,
  onOpenSaveLoad,
  onBackToPortal,
}: LobbyScreenProps) {
  const t = useT(language);
  const [mode, setMode] = useState<'offline' | 'online'>(() =>
    online && (online.initialRoomCode || online.room) ? 'online' : 'offline',
  );
  const [mapId, setMapId] = useState<MapId>(initialMapId ?? 'vietnam');
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [slots, setSlots] = useState<LobbyPlayerSlotData[]>(DEFAULT_PLAYERS);
  const [houseRules, setHouseRules] = useState<HouseRulesConfig>(DEFAULT_HOUSE_RULES);

  const onlineRoomMapId = online?.room?.mapId;
  useEffect(() => {
    if (mode === 'online' && onlineRoomMapId) {
      onPreviewMapChange?.(onlineRoomMapId);
    }
  }, [mode, onlineRoomMapId, onPreviewMapChange]);

  const playClick = () => onUiSound?.('uiClick');

  const patchSlot = (idx: number, patch: Partial<LobbyPlayerSlotData>) => {
    setSlots((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const handleSelectMap = (id: MapId) => {
    setMapId(id);
    onPreviewMapChange?.(id);
    playClick();
  };

  const handleStart = () => {
    playClick();
    onStartGame({
      mapId,
      seed: Date.now() & 0x7fffffff,
      players: slots.slice(0, playerCount).map((s, idx) => ({
        id: `p${idx + 1}`,
        name: s.name.trim() || `Player ${idx + 1}`,
        isBot: s.isBot,
        personality: s.isBot ? s.personality : undefined,
        token: s.token,
        color: s.color,
      })),
      houseRules,
    });
  };

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[radial-gradient(circle_at_center,rgba(22,17,14,0.28),rgba(22,17,14,0.72))] p-3 text-amber-50 sm:p-5">
      <div className="game-panel pointer-events-auto my-auto w-full max-w-[780px] rounded-3xl bg-[linear-gradient(180deg,rgba(39,30,24,0.84)_0%,rgba(24,18,14,0.88)_100%)] p-4 sm:p-5">
        <LobbyHeader
          language={language}
          quality={quality}
          mode={mode}
          hasOnline={Boolean(online)}
          t={t}
          onChangeMode={setMode}
          onChangeLanguage={onChangeLanguage}
          onChangeQuality={onChangeQuality}
          onClickSound={playClick}
          onBackToPortal={onBackToPortal}
        />

        {mode === 'online' && online ? (
          <OnlineLobbyPanel language={language} online={online} onClickSound={playClick} />
        ) : (
          <>
            <LobbyMapSection
              language={language}
              mapId={mapId}
              t={t}
              onSelectMap={handleSelectMap}
            />

            <section className="mt-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-300/90 uppercase">
                  <GameIcon name="users" className="h-3.5 w-3.5" />
                  <span>{t.players}</span>
                </span>
                <div className="game-panel-inset inline-flex items-center gap-0.5 rounded-xl p-0.5">
                  {PLAYER_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      aria-pressed={playerCount === cnt}
                      onClick={runLobbyClick(() => setPlayerCount(cnt), playClick)}
                      className={`game-font-display cursor-pointer rounded-lg px-2.5 py-0.5 text-xs font-bold transition ${segmentPillClass(playerCount === cnt)}`}
                    >
                      {cnt}P
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {slots.slice(0, playerCount).map((slot, idx) => (
                  <LobbyPlayerSlot
                    key={slot.slotId}
                    slot={slot}
                    idx={idx}
                    t={t}
                    onPatch={(patch) => patchSlot(idx, patch)}
                    onClickSound={playClick}
                  />
                ))}
              </div>
            </section>

            <LobbyHouseRulesSection
              houseRules={houseRules}
              language={language}
              t={t}
              onChangeRules={setHouseRules}
              onClickSound={playClick}
            />

            <footer className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-amber-400/15 pt-3.5">
              <div className="flex flex-wrap items-center gap-2">
                {onOpenSaveLoad && (
                  <GameButton
                    data-testid="lobby-saveload-btn"
                    variant="wood"
                    size="md"
                    onClick={runLobbyClick(onOpenSaveLoad, () => onUiSound?.('panelOpen'))}
                  >
                    <GameIcon name="folder" className="h-4 w-4 text-amber-300" />
                    <span>{t.saveLoadBtn}</span>
                  </GameButton>
                )}
                {hasSavedGame && (
                  <GameButton
                    variant="emerald"
                    size="md"
                    onClick={runLobbyClick(onResumeGame, playClick)}
                  >
                    <GameIcon name="check" className="h-4 w-4" />
                    <span>{t.resumeGame}</span>
                  </GameButton>
                )}
              </div>

              <GameButton
                data-testid="start-game-btn"
                variant="gold"
                size="lg"
                pulse
                onClick={handleStart}
              >
                <GameIcon name="dice" className="h-5 w-5" />
                <span>{t.startGame}</span>
              </GameButton>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
