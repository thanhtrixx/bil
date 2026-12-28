import type { GameState } from '@bil/engine';
import { useAnimationDirector } from '@bil/scene-3d';
import { HudOverlay, type OnlineHudContext } from '@bil/ui';
import { useGameStore } from '../../../store/gameStore';
import { resolveRematchHandler } from './onlineAdapters';

/** Store-connected HUD overlay layer rendered when a Monopoly match is active. */
export function AppHudLayer({
  gameState,
  onlineHudContext,
  onOpenSaveLoad,
  onOpenSettings,
  onModalOpenChange,
  onHighlightTiles,
  onDiceHighlightsChange,
  onUiSound,
}: {
  gameState: GameState;
  onlineHudContext: OnlineHudContext | null;
  onOpenSaveLoad: () => void;
  onOpenSettings: () => void;
  onModalOpenChange: (open: boolean) => void;
  onHighlightTiles: (indices: number[]) => void;
  onDiceHighlightsChange: (highlights: { danger: number[]; opportunity: number[] }) => void;
  onUiSound: (id: 'uiClick' | 'panelOpen' | 'turnChime') => void;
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
        onUiSound={onUiSound}
        onBackToLobby={backToLobby}
      />
    </div>
  );
}
