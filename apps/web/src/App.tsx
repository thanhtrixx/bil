import { soundEngine } from '@bil/audio';
import {
  createInitialState,
  DEFAULT_HOUSE_RULES,
  type GameSetupConfig,
  type GameState,
  getActingPlayerId,
  getLegalCommandTypes,
  type MapId,
  RoomCodeSchema,
} from '@bil/engine';
import {
  BoardCanvas,
  type PerfStats,
  registerBilDebugHarness,
  useAnimationDirector,
} from '@bil/scene-3d';
import {
  HudOverlay,
  LobbyScreen,
  type OnlineHudContext,
  type OnlineLobbyProps,
  SaveLoadModal,
  SettingsModal,
} from '@bil/ui';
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

function getInitialRoomCodeFromUrl(): string | undefined {
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (!raw) return undefined;
    const upper = raw.trim().toUpperCase();
    return RoomCodeSchema.safeParse(upper).success ? upper : undefined;
  } catch {
    return undefined;
  }
}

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

function resolveHumanPlayerId(
  gameState: GameState | null,
  onlineMode: boolean,
  onlinePlayerId: string | null,
): string | null {
  if (!gameState) return null;
  if (onlineMode && onlinePlayerId) return onlinePlayerId;
  const actingId = getActingPlayerId(gameState);
  const acting = actingId ? gameState.players.find((p) => p.id === actingId) : undefined;
  if (acting && !acting.isBot && !acting.bankrupt) return acting.id;
  const active = gameState.players[gameState.activePlayerIndex];
  if (active && !active.isBot && !active.bankrupt) return active.id;
  return gameState.players.find((p) => !p.isBot && !p.bankrupt)?.id ?? null;
}

function isAutoDeclineBotTradesEnabled(
  gameState: GameState | null,
  onlineMode: boolean,
  onlinePlayerId: string | null,
): boolean {
  const humanId = resolveHumanPlayerId(gameState, onlineMode, onlinePlayerId);
  return Boolean(humanId && gameState?.autoDeclineBotTrades?.[humanId]);
}

function dispatchAutoDeclineToggle(
  gameState: GameState | null,
  onlineMode: boolean,
  onlinePlayerId: string | null,
  dispatchCommand: ReturnType<typeof useGameStore.getState>['dispatchCommand'],
  enabled: boolean,
): void {
  const humanId = resolveHumanPlayerId(gameState, onlineMode, onlinePlayerId);
  if (humanId) {
    dispatchCommand({
      type: 'UPDATE_TRADE_PREFERENCES',
      playerId: humanId,
      autoDeclineBotTrades: enabled,
    });
  }
}

function buildOnlineHudContext(params: {
  onlineMode: boolean;
  onlineRoom: ReturnType<typeof useGameStore.getState>['onlineRoom'];
  onlinePlayerId: string | null;
  onlineConnectionStatus: ReturnType<typeof useGameStore.getState>['onlineConnectionStatus'];
  onlineEmote: ReturnType<typeof useGameStore.getState>['onlineEmote'];
  emoteId: number;
  onExtendTimer: () => void;
  onResumeControl: () => void;
  onSendEmote: ReturnType<typeof useGameStore.getState>['sendOnlineEmote'];
}): OnlineHudContext | null {
  if (!params.onlineMode || !params.onlineRoom || !params.onlinePlayerId) return null;
  const localSeat = params.onlineRoom.seats.find((s) => s.playerId === params.onlinePlayerId);
  return {
    roomCode: params.onlineRoom.roomCode,
    localPlayerId: params.onlinePlayerId,
    connectionStatus: params.onlineConnectionStatus,
    turnDeadlineMs: params.onlineRoom.turnDeadlineMs,
    timerExtendedThisTurn: params.onlineRoom.timerExtendedThisTurn,
    isBotTakeover: Boolean(localSeat?.botTakeover),
    lastEmote: params.onlineEmote
      ? {
          playerId: params.onlineEmote.playerId,
          emote: params.onlineEmote.emoteId,
          id: params.emoteId,
        }
      : null,
    onExtendTimer: params.onExtendTimer,
    onResumeControl: params.onResumeControl,
    onSendEmote: params.onSendEmote,
  };
}

function useEmoteSequence(
  onlineEmote: ReturnType<typeof useGameStore.getState>['onlineEmote'],
): number {
  const seqRef = useRef(0);
  const lastRef = useRef<typeof onlineEmote>(null);
  if (onlineEmote !== lastRef.current) {
    lastRef.current = onlineEmote;
    if (onlineEmote) seqRef.current += 1;
  }
  return seqRef.current;
}

function useOnlineLobbyProps(initialRoomCode: string | undefined): OnlineLobbyProps {
  const onlineRoom = useGameStore((s) => s.onlineRoom);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const onlineConnectionStatus = useGameStore((s) => s.onlineConnectionStatus);
  const onlineError = useGameStore((s) => s.onlineError);
  const createOnlineRoom = useGameStore((s) => s.createOnlineRoom);
  const joinOnlineRoom = useGameStore((s) => s.joinOnlineRoom);
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom);
  const updateOnlineSeat = useGameStore((s) => s.updateOnlineSeat);
  const updateOnlineConfig = useGameStore((s) => s.updateOnlineConfig);
  const addOnlineBot = useGameStore((s) => s.addOnlineBot);
  const removeOnlineSeat = useGameStore((s) => s.removeOnlineSeat);
  const startOnlineGame = useGameStore((s) => s.startOnlineGame);

  return useMemo(
    () => ({
      room: onlineRoom,
      localPlayerId: onlinePlayerId,
      connectionStatus: onlineConnectionStatus,
      error: onlineError,
      initialRoomCode,
      onCreateRoom: (opts) => {
        void createOnlineRoom(opts);
      },
      onJoinRoom: joinOnlineRoom,
      onLeaveRoom: leaveOnlineRoom,
      onUpdateSeat: updateOnlineSeat,
      onUpdateRoomConfig: updateOnlineConfig,
      onAddBot: addOnlineBot,
      onRemoveSeat: removeOnlineSeat,
      onStartMatch: startOnlineGame,
    }),
    [
      onlineRoom,
      onlinePlayerId,
      onlineConnectionStatus,
      onlineError,
      initialRoomCode,
      createOnlineRoom,
      joinOnlineRoom,
      leaveOnlineRoom,
      updateOnlineSeat,
      updateOnlineConfig,
      addOnlineBot,
      removeOnlineSeat,
      startOnlineGame,
    ],
  );
}

function useOnlineHudContext(): OnlineHudContext | null {
  const onlineMode = useGameStore((s) => s.onlineMode);
  const onlineRoom = useGameStore((s) => s.onlineRoom);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const onlineConnectionStatus = useGameStore((s) => s.onlineConnectionStatus);
  const onlineEmote = useGameStore((s) => s.onlineEmote);
  const extendOnlineTimer = useGameStore((s) => s.extendOnlineTimer);
  const resumeOnlineControl = useGameStore((s) => s.resumeOnlineControl);
  const sendOnlineEmote = useGameStore((s) => s.sendOnlineEmote);
  const emoteId = useEmoteSequence(onlineEmote);

  return useMemo(
    () =>
      buildOnlineHudContext({
        onlineMode,
        onlineRoom,
        onlinePlayerId,
        onlineConnectionStatus,
        onlineEmote,
        emoteId,
        onExtendTimer: extendOnlineTimer,
        onResumeControl: resumeOnlineControl,
        onSendEmote: sendOnlineEmote,
      }),
    [
      onlineMode,
      onlineRoom,
      onlinePlayerId,
      onlineConnectionStatus,
      onlineEmote,
      emoteId,
      extendOnlineTimer,
      resumeOnlineControl,
      sendOnlineEmote,
    ],
  );
}

function AppModals({
  showSaveLoad,
  showSettings,
  onCloseSaveLoad,
  onCloseSettings,
}: {
  showSaveLoad: boolean;
  showSettings: boolean;
  onCloseSaveLoad: () => void;
  onCloseSettings: () => void;
}) {
  const s = useGameStore();

  return (
    <>
      <SaveLoadModal
        open={showSaveLoad}
        mode={s.screen === 'playing' ? 'ingame' : 'lobby'}
        language={s.language}
        slots={s.saveSlots}
        onSaveSlot={(slotId) => s.saveGameToSlot(slotId)}
        onLoadSlot={(slotId) => {
          s.loadGameFromSlot(slotId);
          onCloseSaveLoad();
        }}
        onDeleteSlot={(slotId) => s.deleteSaveSlot(slotId)}
        onExportSlot={(slotId) => s.exportSaveSlot(slotId)}
        onImportJson={(txt) => {
          const r = s.importGameJson(txt);
          if (r.ok) onCloseSaveLoad();
          return r;
        }}
        onClose={onCloseSaveLoad}
      />

      <SettingsModal
        open={showSettings}
        language={s.language}
        quality={s.quality}
        audio={s.audio}
        autoCamera={s.autoCamera}
        botChatterEnabled={s.botChatterEnabled}
        fastForwardBots={s.fastForwardBots}
        autoEndTurn={s.autoEndTurn}
        autoDeclineBotTrades={isAutoDeclineBotTradesEnabled(
          s.gameState,
          s.onlineMode,
          s.onlinePlayerId,
        )}
        nonBlockingTrades={s.nonBlockingTrades}
        showDiceRangePreview={s.showDiceRangePreview}
        passAndPlayGate={s.passAndPlayGate}
        onChangeAudio={s.setAudio}
        onChangeAutoCamera={s.setAutoCamera}
        onChangeBotChatter={s.setBotChatterEnabled}
        onChangeFastForwardBots={s.setFastForwardBots}
        onChangeAutoEndTurn={s.setAutoEndTurn}
        onChangeAutoDeclineBotTrades={(enabled) =>
          dispatchAutoDeclineToggle(
            s.gameState,
            s.onlineMode,
            s.onlinePlayerId,
            s.dispatchCommand,
            enabled,
          )
        }
        onChangeNonBlockingTrades={s.setNonBlockingTrades}
        onChangeShowDiceRangePreview={s.setShowDiceRangePreview}
        onChangePassAndPlayGate={s.setPassAndPlayGate}
        onChangeQuality={s.setQuality}
        onChangeLanguage={s.setLanguage}
        onClose={onCloseSettings}
      />
    </>
  );
}

function resolveRematchHandler(opts: {
  onlineMode: boolean;
  onlinePlayerId: string | null;
  onlineRoom: ReturnType<typeof useGameStore.getState>['onlineRoom'];
  lastGameConfig: ReturnType<typeof useGameStore.getState>['lastGameConfig'];
  rematchOnline: () => void;
  rematch: () => void;
}): (() => void) | undefined {
  if (opts.onlineMode) {
    const isHost = Boolean(
      opts.onlinePlayerId &&
        opts.onlineRoom?.seats.some((seat) => seat.playerId === opts.onlinePlayerId && seat.isHost),
    );
    return isHost ? opts.rematchOnline : undefined;
  }
  return opts.lastGameConfig ? opts.rematch : undefined;
}

function AppHudLayer({
  gameState,
  onlineHudContext,
  onOpenSaveLoad,
  onOpenSettings,
  onModalOpenChange,
  onHighlightTiles,
  onDiceHighlightsChange,
}: {
  gameState: GameState;
  onlineHudContext: OnlineHudContext | null;
  onOpenSaveLoad: () => void;
  onOpenSettings: () => void;
  onModalOpenChange: (open: boolean) => void;
  onHighlightTiles: (indices: number[]) => void;
  onDiceHighlightsChange: (highlights: { danger: number[]; opportunity: number[] }) => void;
}) {
  const language = useGameStore((s) => s.language);
  const quality = useGameStore((s) => s.quality);
  const audio = useGameStore((s) => s.audio);
  const selectedTileIndex = useGameStore((s) => s.selectedTileIndex);
  const recentEvents = useGameStore((s) => s.recentEvents);
  const activeCard = useGameStore((s) => s.activeCard);
  const activeBanner = useGameStore((s) => s.activeBanner);
  const botChatter = useGameStore((s) => s.botChatter);
  const undoStack = useGameStore((s) => s.undoStack);
  const autoEndTurn = useGameStore((s) => s.autoEndTurn);
  const nonBlockingTrades = useGameStore((s) => s.nonBlockingTrades);
  const showDiceRangePreview = useGameStore((s) => s.showDiceRangePreview);
  const passAndPlayGate = useGameStore((s) => s.passAndPlayGate);
  const onlineMode = useGameStore((s) => s.onlineMode);
  const onlineRoom = useGameStore((s) => s.onlineRoom);
  const onlinePlayerId = useGameStore((s) => s.onlinePlayerId);
  const lastGameConfig = useGameStore((s) => s.lastGameConfig);

  const selectTile = useGameStore((s) => s.selectTile);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const setLanguage = useGameStore((s) => s.setLanguage);
  const setQuality = useGameStore((s) => s.setQuality);
  const cycleCamera = useGameStore((s) => s.cycleCamera);
  const cycleSpeed = useGameStore((s) => s.cycleSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const dismissCard = useGameStore((s) => s.dismissCard);
  const quickSave = useGameStore((s) => s.quickSave);
  const focusTile = useGameStore((s) => s.focusTile);
  const dispatchBatch = useGameStore((s) => s.dispatchBatch);
  const undoLastAction = useGameStore((s) => s.undoLastAction);
  const rematch = useGameStore((s) => s.rematch);
  const rematchOnline = useGameStore((s) => s.rematchOnline);
  const fastResolveBotAuction = useGameStore((s) => s.fastResolveBotAuction);
  const setShowDiceRangePreview = useGameStore((s) => s.setShowDiceRangePreview);
  const backToLobby = useGameStore((s) => s.backToLobby);

  const isAnimating = useAnimationDirector((s) => s.isAnimating);
  const speed = useAnimationDirector((s) => s.speed);

  const onRematch = resolveRematchHandler({
    onlineMode,
    onlinePlayerId,
    onlineRoom,
    lastGameConfig,
    rematchOnline,
    rematch,
  });

  return (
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
        onQuickSave={onlineMode ? undefined : quickSave}
        onOpenSaveLoad={onlineMode ? undefined : onOpenSaveLoad}
        onOpenSettings={onOpenSettings}
        onModalOpenChange={onModalOpenChange}
        onHighlightTiles={onHighlightTiles}
        onDiceHighlightsChange={onDiceHighlightsChange}
        onFocusTile={focusTile}
        onDispatchBatch={dispatchBatch}
        canUndo={!onlineMode && undoStack.length > 0}
        onUndo={undoLastAction}
        autoEndTurn={autoEndTurn}
        nonBlockingTrades={nonBlockingTrades}
        showDiceRangePreview={showDiceRangePreview}
        passAndPlayGate={passAndPlayGate}
        online={onlineHudContext}
        onRematch={onRematch}
        onFastResolveBotAuction={onlineMode ? undefined : fastResolveBotAuction}
        onToggleDiceRangePreview={() => setShowDiceRangePreview(!showDiceRangePreview)}
        onUiSound={playUiSound}
        onBackToLobby={backToLobby}
      />
    </div>
  );
}

/** Root React composition shell mounting one persistent BoardCanvas under LobbyScreen or HudOverlay. */
export function App() {
  useBotController();

  const [initialRoomCode] = useState<string | undefined>(() => getInitialRoomCodeFromUrl());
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
  const setQuality = useGameStore((s) => s.setQuality);
  const selectTile = useGameStore((s) => s.selectTile);
  const setCamera = useGameStore((s) => s.setCamera);

  const isAnimating = useAnimationDirector((s) => s.isAnimating);

  const onlineLobbyProps = useOnlineLobbyProps(initialRoomCode);
  const onlineHudContext = useOnlineHudContext();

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
              online={onlineLobbyProps}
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
          <AppHudLayer
            gameState={gameState}
            onlineHudContext={onlineHudContext}
            onOpenSaveLoad={() => setShowSaveLoad(true)}
            onOpenSettings={() => setShowSettings(true)}
            onModalOpenChange={setHudModalOpen}
            onHighlightTiles={setHighlightedTileIndices}
            onDiceHighlightsChange={setDiceRangeHighlights}
          />
        )}
      </main>

      <AppModals
        showSaveLoad={showSaveLoad}
        showSettings={showSettings}
        onCloseSaveLoad={() => setShowSaveLoad(false)}
        onCloseSettings={() => setShowSettings(false)}
      />
    </AppErrorBoundary>
  );
}
