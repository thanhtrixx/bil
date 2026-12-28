import { BoardCanvas } from '@bil/scene-3d';
import type { GuestProfile } from '@bil/shared';
import { LobbyScreen } from '@bil/ui';
import { AppHudLayer } from './_internal/AppHudLayer';
import { SaveLoadModalHost, SettingsModalHost } from './_internal/AppModals';
import { useMonopolyGameController } from './_internal/useMonopolyGameController';

/** Props for the lazily loaded Monopoly 3D application shell. */
export interface MonopolyGameAppProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

/** Lazily loaded 3D Monopoly experience mounting one persistent BoardCanvas under LobbyScreen or HudOverlay. */
export default function MonopolyGameApp(props: MonopolyGameAppProps) {
  const ctrl = useMonopolyGameController(props);

  return (
    <>
      <main className="relative h-dvh w-dvw overflow-hidden bg-[#16110e]">
        <div className="fixed inset-0 z-0 h-dvh w-dvw">
          <BoardCanvas
            gameState={ctrl.canvasState}
            language={ctrl.language}
            quality={ctrl.quality}
            selectedTileIndex={ctrl.selectedTileIndex}
            highlightedTileIndices={ctrl.highlightedTileIndices}
            dangerTileIndices={ctrl.diceRangeHighlights.danger}
            opportunityTileIndices={ctrl.diceRangeHighlights.opportunity}
            cameraOverride={ctrl.cameraOverride}
            autoFollowCamera={ctrl.autoCamera}
            attractMode={!ctrl.isPlaying}
            canRollDice={ctrl.canHumanRollDice}
            onRollDice={ctrl.onRollDice}
            paused={ctrl.boardPaused}
            onSelectTile={ctrl.onSelectTile}
            statsGetterRef={ctrl.statsGetterRef}
            requestRenderRef={ctrl.requestRenderRef}
          />
        </div>

        {!ctrl.isPlaying || !ctrl.gameState ? (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-y-auto">
            <LobbyScreen
              language={ctrl.language}
              quality={ctrl.quality}
              hasSavedGame={ctrl.hasSavedGame}
              initialMapId={ctrl.lobbyMapId}
              online={ctrl.onlineLobbyProps}
              onPreviewMapChange={ctrl.setLobbyMapId}
              onUiSound={ctrl.onUiSound}
              onChangeLanguage={ctrl.setLanguage}
              onChangeQuality={ctrl.setQuality}
              onStartGame={ctrl.startGame}
              onResumeGame={ctrl.resumeSavedGame}
              onOpenSaveLoad={() => ctrl.setShowSaveLoad(true)}
              onBackToPortal={ctrl.handleBackToPortal}
            />
          </div>
        ) : (
          <AppHudLayer
            gameState={ctrl.gameState}
            onlineHudContext={ctrl.onlineHudContext}
            onOpenSaveLoad={() => ctrl.setShowSaveLoad(true)}
            onOpenSettings={() => ctrl.setShowSettings(true)}
            onModalOpenChange={ctrl.setHudModalOpen}
            onHighlightTiles={ctrl.setHighlightedTileIndices}
            onDiceHighlightsChange={ctrl.setDiceRangeHighlights}
            onUiSound={ctrl.onUiSound}
          />
        )}
      </main>

      <SaveLoadModalHost open={ctrl.showSaveLoad} onClose={() => ctrl.setShowSaveLoad(false)} />
      <SettingsModalHost open={ctrl.showSettings} onClose={() => ctrl.setShowSettings(false)} />
    </>
  );
}
