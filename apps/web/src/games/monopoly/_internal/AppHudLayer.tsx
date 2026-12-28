import type { GameState } from '@bil/engine';
import { HudOverlay, type OnlineHudContext } from '@bil/ui';
import { useAppHudBindings } from './useAppHudBindings';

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
  const hudBindings = useAppHudBindings(onOpenSaveLoad);

  return (
    <div className="pointer-events-none relative z-10 h-dvh w-dvw">
      <HudOverlay
        {...hudBindings}
        gameState={gameState}
        online={onlineHudContext}
        onOpenSettings={onOpenSettings}
        onModalOpenChange={onModalOpenChange}
        onHighlightTiles={onHighlightTiles}
        onDiceHighlightsChange={onDiceHighlightsChange}
        onUiSound={onUiSound}
      />
    </div>
  );
}
