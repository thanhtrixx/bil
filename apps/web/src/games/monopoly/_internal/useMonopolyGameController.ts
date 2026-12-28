import { soundEngine } from '@bil/audio';
import {
  createInitialState,
  DEFAULT_HOUSE_RULES,
  type GameSetupConfig,
  type GameState,
  getLegalCommandTypes,
  type MapId,
} from '@bil/engine';
import { type PerfStats, registerBilDebugHarness, useAnimationDirector } from '@bil/scene-3d';
import { type AudioSettings, type GuestProfile, PLAYER_COLORS } from '@bil/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBotController } from '../../../hooks/useBotController';
import { useGameStore } from '../../../store/gameStore';
import { loadUserPreferences } from '../../../store/preferencesManager';
import { useOnlineHudContext, useOnlineLobbyProps } from './onlineAdapters';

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

/** Input options for the Monopoly game shell controller hook. */
interface MonopolyGameControllerInput {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Orchestrate Monopoly store selectors, local modal/highlight state, preferences, and debug harness. */
export function useMonopolyGameController({
  initialRoomCode,
  guestProfile,
  onBackToPortal,
}: MonopolyGameControllerInput) {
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

  return {
    gameState,
    isPlaying,
    canvasState,
    language,
    quality,
    autoCamera,
    hasSavedGame,
    lobbyMapId,
    selectedTileIndex: isPlaying ? selectedTileIndex : null,
    highlightedTileIndices: isPlaying ? highlightedTileIndices : EMPTY_HIGHLIGHTS,
    diceRangeHighlights,
    cameraOverride: isPlaying ? cameraOverride : null,
    canHumanRollDice,
    boardPaused: isBoardPaused(isPlaying, gameState, showSaveLoad, showSettings, hudModalOpen),
    showSaveLoad,
    showSettings,
    onlineLobbyProps,
    onlineHudContext,
    statsGetterRef,
    requestRenderRef,
    setLobbyMapId,
    setShowSaveLoad,
    setShowSettings,
    setHudModalOpen,
    setHighlightedTileIndices,
    setDiceRangeHighlights,
    setLanguage,
    setQuality,
    startGame,
    resumeSavedGame,
    handleBackToPortal,
    onUiSound: playMonopolyUiSound,
    onRollDice: () => {
      if (activePlayer) {
        dispatchCommand({ type: 'ROLL_DICE', playerId: activePlayer.id });
      }
    },
    onSelectTile: (idx: number) => {
      if (isPlaying) selectTile(idx === selectedTileIndex ? null : idx);
    },
  };
}
