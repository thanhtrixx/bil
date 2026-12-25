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
import { HudOverlay, LobbyScreen, SaveLoadModal, SettingsModal } from '@bil/ui';
import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useBotController } from './hooks/useBotController';
import { useGameStore } from './store/gameStore';

const LOBBY_PREVIEW_PLAYERS: GameSetupConfig['players'] = [
  { id: 'preview-1', name: 'Minh', isBot: false, token: 'tophat', color: '#ef4444' },
  {
    id: 'preview-2',
    name: 'Linh',
    isBot: true,
    personality: 'balanced',
    token: 'car',
    color: '#3b82f6',
  },
  {
    id: 'preview-3',
    name: 'Khang',
    isBot: true,
    personality: 'aggressive',
    token: 'ship',
    color: '#10b981',
  },
  {
    id: 'preview-4',
    name: 'Vy',
    isBot: true,
    personality: 'conservative',
    token: 'crown',
    color: '#f59e0b',
  },
];

const EMPTY_HIGHLIGHTS: number[] = [];

const playUiSound = (id: 'uiClick' | 'panelOpen' | 'turnChime') => {
  soundEngine.play(id);
};

function computeCanHumanRollDice(
  gameState: GameState | null,
  isAnimating: boolean,
  activePlayer: GameState['players'][number] | undefined,
): boolean {
  if (!gameState || !activePlayer || activePlayer.isBot || isAnimating) return false;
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
  return (
    hudModalOpen ||
    gameState.phase === 'AUCTION' ||
    gameState.pendingTrade !== null ||
    gameState.phase === 'GAME_OVER'
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-dvh w-dvw flex-col items-center justify-center bg-[#16110e] p-6 text-center text-amber-50">
          <div className="game-panel max-w-md rounded-3xl p-6">
            <h1 className="game-font-display text-xl font-extrabold text-amber-300">
              Something went wrong
            </h1>
            <p className="mt-2 text-xs text-amber-100/75">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="game-btn game-btn-gold mt-4 rounded-xl px-5 py-2 text-sm"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function isAutoDeclineBotTradesEnabled(gameState: GameState | null): boolean {
  const human = gameState?.players.find((p) => !p.isBot && !p.bankrupt) ?? null;
  return Boolean(human && gameState?.autoDeclineBotTrades?.[human.id]);
}

function dispatchAutoDeclineToggle(
  gameState: GameState | null,
  dispatchCommand: ReturnType<typeof useGameStore.getState>['dispatchCommand'],
  enabled: boolean,
): void {
  const human = gameState?.players.find((p) => !p.isBot && !p.bankrupt);
  if (human) {
    dispatchCommand({
      type: 'UPDATE_TRADE_PREFERENCES',
      playerId: human.id,
      autoDeclineBotTrades: enabled,
    });
  }
}

/** Root React composition shell mounting one persistent BoardCanvas under LobbyScreen or HudOverlay. */
export function App() {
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
  const saveSlots = useGameStore((s) => s.saveSlots);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const language = useGameStore((s) => s.language);
  const quality = useGameStore((s) => s.quality);
  const audio = useGameStore((s) => s.audio);
  const autoCamera = useGameStore((s) => s.autoCamera);
  const botChatterEnabled = useGameStore((s) => s.botChatterEnabled);
  const fastForwardBots = useGameStore((s) => s.fastForwardBots);
  const autoEndTurn = useGameStore((s) => s.autoEndTurn);
  const nonBlockingTrades = useGameStore((s) => s.nonBlockingTrades);
  const showDiceRangePreview = useGameStore((s) => s.showDiceRangePreview);
  const undoStack = useGameStore((s) => s.undoStack);
  const selectedTileIndex = useGameStore((s) => s.selectedTileIndex);
  const recentEvents = useGameStore((s) => s.recentEvents);
  const cameraOverride = useGameStore((s) => s.cameraOverride);
  const activeCard = useGameStore((s) => s.activeCard);
  const activeBanner = useGameStore((s) => s.activeBanner);
  const botChatter = useGameStore((s) => s.botChatter);

  const startGame = useGameStore((s) => s.startGame);
  const resumeSavedGame = useGameStore((s) => s.resumeSavedGame);
  const backToLobby = useGameStore((s) => s.backToLobby);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const dispatchBatch = useGameStore((s) => s.dispatchBatch);
  const undoLastAction = useGameStore((s) => s.undoLastAction);
  const focusTile = useGameStore((s) => s.focusTile);
  const setExternalState = useGameStore((s) => s.setExternalState);
  const setLanguage = useGameStore((s) => s.setLanguage);
  const setQuality = useGameStore((s) => s.setQuality);
  const setAudio = useGameStore((s) => s.setAudio);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setAutoCamera = useGameStore((s) => s.setAutoCamera);
  const setBotChatterEnabled = useGameStore((s) => s.setBotChatterEnabled);
  const setFastForwardBots = useGameStore((s) => s.setFastForwardBots);
  const setAutoEndTurn = useGameStore((s) => s.setAutoEndTurn);
  const setNonBlockingTrades = useGameStore((s) => s.setNonBlockingTrades);
  const setShowDiceRangePreview = useGameStore((s) => s.setShowDiceRangePreview);
  const selectTile = useGameStore((s) => s.selectTile);
  const cycleCamera = useGameStore((s) => s.cycleCamera);
  const setCamera = useGameStore((s) => s.setCamera);
  const cycleSpeed = useGameStore((s) => s.cycleSpeed);
  const dismissCard = useGameStore((s) => s.dismissCard);
  const quickSave = useGameStore((s) => s.quickSave);
  const saveGameToSlot = useGameStore((s) => s.saveGameToSlot);
  const loadGameFromSlot = useGameStore((s) => s.loadGameFromSlot);
  const deleteSaveSlot = useGameStore((s) => s.deleteSaveSlot);
  const exportSaveSlot = useGameStore((s) => s.exportSaveSlot);
  const importGameJson = useGameStore((s) => s.importGameJson);

  const isAnimating = useAnimationDirector((s) => s.isAnimating);
  const speed = useAnimationDirector((s) => s.speed);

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

  return (
    <AppErrorBoundary>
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
              onPreviewMapChange={setLobbyMapId}
              onUiSound={playUiSound}
              onChangeLanguage={setLanguage}
              onChangeQuality={setQuality}
              onStartGame={startGame}
              onResumeGame={resumeSavedGame}
              onOpenSaveLoad={() => setShowSaveLoad(true)}
            />
          </div>
        ) : (
          <div className="pointer-events-none relative z-10 h-dvh w-dvw">
            <HudOverlay
              gameState={gameState}
              language={language}
              quality={quality}
              muted={audio.sfxMuted && audio.bgmMuted}
              speed={speed}
              selectedTileIndex={selectedTileIndex}
              recentEvents={recentEvents}
              isAnimating={isAnimating}
              activeCard={activeCard}
              activeBanner={activeBanner}
              botChatter={botChatter}
              onSelectTile={selectTile}
              onDispatch={dispatchCommand}
              onToggleLanguage={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
              onChangeQuality={setQuality}
              onCycleCamera={cycleCamera}
              onCycleSpeed={cycleSpeed}
              onToggleMute={toggleMute}
              onDismissCard={dismissCard}
              onQuickSave={quickSave}
              onOpenSaveLoad={() => setShowSaveLoad(true)}
              onOpenSettings={() => setShowSettings(true)}
              onModalOpenChange={setHudModalOpen}
              onHighlightTiles={setHighlightedTileIndices}
              onDiceHighlightsChange={setDiceRangeHighlights}
              onFocusTile={focusTile}
              onDispatchBatch={dispatchBatch}
              canUndo={undoStack.length > 0}
              onUndo={undoLastAction}
              autoEndTurn={autoEndTurn}
              nonBlockingTrades={nonBlockingTrades}
              showDiceRangePreview={showDiceRangePreview}
              onUiSound={playUiSound}
              onBackToLobby={backToLobby}
            />
          </div>
        )}
      </main>

      <SaveLoadModal
        open={showSaveLoad}
        mode={screen === 'playing' ? 'ingame' : 'lobby'}
        language={language}
        slots={saveSlots}
        onSaveSlot={(slotId) => saveGameToSlot(slotId)}
        onLoadSlot={(slotId) => {
          loadGameFromSlot(slotId);
          setShowSaveLoad(false);
        }}
        onDeleteSlot={(slotId) => deleteSaveSlot(slotId)}
        onExportSlot={(slotId) => exportSaveSlot(slotId)}
        onImportJson={(txt) => {
          const r = importGameJson(txt);
          if (r.ok) setShowSaveLoad(false);
          return r;
        }}
        onClose={() => setShowSaveLoad(false)}
      />

      <SettingsModal
        open={showSettings}
        language={language}
        quality={quality}
        audio={audio}
        autoCamera={autoCamera}
        botChatterEnabled={botChatterEnabled}
        fastForwardBots={fastForwardBots}
        autoEndTurn={autoEndTurn}
        autoDeclineBotTrades={isAutoDeclineBotTradesEnabled(gameState)}
        nonBlockingTrades={nonBlockingTrades}
        showDiceRangePreview={showDiceRangePreview}
        onChangeAudio={setAudio}
        onChangeAutoCamera={setAutoCamera}
        onChangeBotChatter={setBotChatterEnabled}
        onChangeFastForwardBots={setFastForwardBots}
        onChangeAutoEndTurn={setAutoEndTurn}
        onChangeAutoDeclineBotTrades={(enabled) =>
          dispatchAutoDeclineToggle(gameState, dispatchCommand, enabled)
        }
        onChangeNonBlockingTrades={setNonBlockingTrades}
        onChangeShowDiceRangePreview={setShowDiceRangePreview}
        onChangeQuality={setQuality}
        onChangeLanguage={setLanguage}
        onClose={() => setShowSettings(false)}
      />
    </AppErrorBoundary>
  );
}
