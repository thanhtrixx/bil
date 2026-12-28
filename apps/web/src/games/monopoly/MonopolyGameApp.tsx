import { soundEngine } from '@bil/audio';
import {
  createInitialState,
  DEFAULT_HOUSE_RULES,
  type GameSetupConfig,
  type GameState,
  getLegalCommandTypes,
  type MapId,
} from '@bil/engine';
import {
  BoardCanvas,
  type PerfStats,
  registerBilDebugHarness,
  useAnimationDirector,
} from '@bil/scene-3d';
import { type AudioSettings, type GuestProfile, PLAYER_COLORS } from '@bil/shared';
import { LobbyScreen } from '@bil/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBotController } from '../../hooks/useBotController';
import { useGameStore } from '../../store/gameStore';
import { loadUserPreferences } from '../../store/preferencesManager';
import { AppHudLayer } from './_internal/AppHudLayer';
import { SaveLoadModalHost, SettingsModalHost } from './_internal/AppModals';
import { useOnlineHudContext, useOnlineLobbyProps } from './_internal/onlineAdapters';

const LOBBY_PREVIEW_PLAYERS: GameSetupConfig['players'] = [
  { id: 'preview-1', name: 'Minh', isBot: false, token: 'tophat', color: PLAYER_COLORS[0] },
  {
    id: 'preview-2',
    name: 'Linh',
    isBot: true,
    personality: 'balanced',
    token: 'car',
    color: PLAYER_COLORS[1],
  },
  {
    id: 'preview-3',
    name: 'Khang',
    isBot: true,
    personality: 'aggressive',
    token: 'ship',
    color: PLAYER_COLORS[2],
  },
  {
    id: 'preview-4',
    name: 'Vy',
    isBot: true,
    personality: 'conservative',
    token: 'crown',
    color: PLAYER_COLORS[3],
  },
];

const EMPTY_HIGHLIGHTS: number[] = [];

const playMonopolyUiSound = (id: 'uiClick' | 'panelOpen' | 'turnChime') => {
  soundEngine.play(id);
};

function computeCanHumanRollDice(
  gameState: GameState | null,
  isAnimating: boolean,
  activePlayer: GameState['players'][number] | undefined,
  onlineMode: boolean,
  onlinePlayerId: string | null,
  isBotTakeover: boolean,
): boolean {
  if (!gameState || !activePlayer || activePlayer.isBot || isAnimating) return false;
  if (onlineMode && (activePlayer.id !== onlinePlayerId || isBotTakeover)) return false;
  return getLegalCommandTypes(gameState, activePlayer.id).includes('ROLL_DICE');
}

function isBoardPaused(
  isPlaying: boolean,
  gameState: GameState | null,
  showSaveLoad: boolean,
  showSettings: boolean,
  hudModalOpen: boolean,
): boolean {
  if (showSaveLoad || showSettings) return true;
  if (!isPlaying || !gameState) return false;
  return hudModalOpen || gameState.phase === 'AUCTION' || gameState.phase === 'GAME_OVER';
}

function hasAudioChanged(current: AudioSettings, next: AudioSettings): boolean {
  return (
    current.sfxVolume !== next.sfxVolume ||
    current.bgmVolume !== next.bgmVolume ||
    current.sfxMuted !== next.sfxMuted ||
    current.bgmMuted !== next.bgmMuted
  );
}

/** Props for the lazily loaded Monopoly 3D application shell. */
export interface MonopolyGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Lazily loaded 3D Monopoly experience mounting one persistent BoardCanvas under LobbyScreen or HudOverlay. */
export default function MonopolyGameApp({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: MonopolyGameAppProps) {
  useBotController();

  const [lobbyMapId, setLobbyMapId] = useState<MapId>('vietnam');
  const [showSaveLoad, setShowSaveLoad] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hudModalOpen, setHudModalOpen] = useState(false);
  const [highlightedTileIndices, setHighlightedTileIndices] = useState<number[]>([]);
  const [diceRangeHighlights, setDiceRangeHighlights] = useState<{
    danger: number[];
    opportunity: number[];
  }>({ danger: [], opportunity: [] });

  const screen = useGameStore((s) => s.screen);
  const gameState = useGameStore((s) => s.gameState);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const language = useGameStore((s) => s.language);
  const quality = useGameStore((s) => s.quality);
  const autoCamera = useGameStore((s) => s.autoCamera);
  const selectedTileIndex = useGameStore((s) => s.selectedTileIndex);
  const cameraOverride = useGameStore((s) => s.cameraOverride);

  const onlineMode = useGameStore((s) => s.onlineMode);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);

  const startGame = useGameStore((s) => s.startGame);
  const resumeSavedGame = useGameStore((s) => s.resumeSavedGame);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const setExternalState = useGameStore((s) => s.setExternalState);
  const setLanguage = useGameStore((s) => s.setLanguage);
  const setAudio = useGameStore((s) => s.setAudio);
  const setQuality = useGameStore((s) => s.setQuality);
  const selectTile = useGameStore((s) => s.selectTile);
  const setCamera = useGameStore((s) => s.setCamera);
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom);

  const isAnimating = useAnimationDirector((s) => s.isAnimating);

  const defaultProfile = useMemo(
    () =>
      guestProfile
        ? { name: guestProfile.name, avatar: guestProfile.avatar, color: guestProfile.color }
        : undefined,
    [guestProfile],
  );

  const onlineLobbyProps = useOnlineLobbyProps(initialRoomCode, defaultProfile);
  const onlineHudContext = useOnlineHudContext();

  useEffect(() => {
    const saved = loadUserPreferences();
    const current = useGameStore.getState();
    if (saved.language && saved.language !== current.language) {
      setLanguage(saved.language);
    }
    if (saved.audio && hasAudioChanged(current.audio, saved.audio)) {
      setAudio(saved.audio);
    }
  }, [setLanguage, setAudio]);

  const lobbyPreviewState = useMemo(
    () =>
      createInitialState({
        mapId: lobbyMapId,
        seed: 2026,
        players: LOBBY_PREVIEW_PLAYERS,
        houseRules: DEFAULT_HOUSE_RULES,
      }).state,
    [lobbyMapId],
  );

  const isPlaying = screen === 'playing' && gameState !== null;
  const canvasState = isPlaying ? gameState : lobbyPreviewState;
  const activePlayer = isPlaying ? gameState.players[gameState.activePlayerIndex] : undefined;
  const canHumanRollDice = computeCanHumanRollDice(
    isPlaying ? gameState : null,
    isAnimating,
    activePlayer,
    onlineMode,
    onlinePlayerId,
    Boolean(onlineHudContext?.isBotTakeover),
  );

  const statsGetterRef = useRef<() => PerfStats>(() => ({
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
  }));
  const requestRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    return registerBilDebugHarness({
      onSetState: setExternalState,
      onSetCamera: setCamera,
      onSetQuality: setQuality,
      onSetLanguage: setLanguage,
      getPerfStats: () => statsGetterRef.current(),
      requestRender: () => requestRenderRef.current(),
    });
  }, [setExternalState, setCamera, setQuality, setLanguage]);

  const handleBackToPortal = onBackToPortal
    ? () => {
        if (onlineMode) leaveOnlineRoom();
        onBackToPortal();
      }
    : undefined;

  return (
    <>
      <main className="relative h-dvh w-dvw overflow-hidden bg-[#16110e]">
        <div className="fixed inset-0 z-0 h-dvh w-dvw">
          <BoardCanvas
            gameState={canvasState}
            language={language}
            quality={quality}
            selectedTileIndex={isPlaying ? selectedTileIndex : null}
            highlightedTileIndices={isPlaying ? highlightedTileIndices : EMPTY_HIGHLIGHTS}
            dangerTileIndices={diceRangeHighlights.danger}
            opportunityTileIndices={diceRangeHighlights.opportunity}
            cameraOverride={isPlaying ? cameraOverride : null}
            autoFollowCamera={autoCamera}
            attractMode={!isPlaying}
            canRollDice={canHumanRollDice}
            onRollDice={() => {
              if (activePlayer) {
                dispatchCommand({ type: 'ROLL_DICE', playerId: activePlayer.id });
              }
            }}
            paused={isBoardPaused(isPlaying, gameState, showSaveLoad, showSettings, hudModalOpen)}
            onSelectTile={(idx) => {
              if (isPlaying) selectTile(idx === selectedTileIndex ? null : idx);
            }}
            statsGetterRef={statsGetterRef}
            requestRenderRef={requestRenderRef}
          />
        </div>

        {!isPlaying ? (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-y-auto">
            <LobbyScreen
              language={language}
              quality={quality}
              hasSavedGame={hasSavedGame}
              initialMapId={lobbyMapId}
              online={onlineLobbyProps}
              onPreviewMapChange={setLobbyMapId}
              onUiSound={playMonopolyUiSound}
              onChangeLanguage={setLanguage}
              onChangeQuality={setQuality}
              onStartGame={startGame}
              onResumeGame={resumeSavedGame}
              onOpenSaveLoad={() => setShowSaveLoad(true)}
              onBackToPortal={handleBackToPortal}
            />
          </div>
        ) : (
          <AppHudLayer
            gameState={gameState}
            onlineHudContext={onlineHudContext}
            onOpenSaveLoad={() => setShowSaveLoad(true)}
            onOpenSettings={() => setShowSettings(true)}
            onModalOpenChange={setHudModalOpen}
            onHighlightTiles={setHighlightedTileIndices}
            onDiceHighlightsChange={setDiceRangeHighlights}
            onUiSound={playMonopolyUiSound}
          />
        )}
      </main>

      <SaveLoadModalHost open={showSaveLoad} onClose={() => setShowSaveLoad(false)} />
      <SettingsModalHost open={showSettings} onClose={() => setShowSettings(false)} />
    </>
  );
}
