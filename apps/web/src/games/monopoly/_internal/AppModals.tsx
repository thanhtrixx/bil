import { type GameState, getActingPlayerId } from '@bil/engine';
import { SaveLoadModal, SettingsModal } from '@bil/ui';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../../store/gameStore';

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

function dispatchAutoDeclineToggle(enabled: boolean): void {
  const st = useGameStore.getState();
  const humanId = resolveHumanPlayerId(st.gameState, st.onlineMode, st.onlinePlayerId);
  if (humanId) {
    st.dispatchCommand({
      type: 'UPDATE_TRADE_PREFERENCES',
      playerId: humanId,
      autoDeclineBotTrades: enabled,
    });
  }
}

/** Store-connected host for the SaveLoadModal dialog. */
export function SaveLoadModalHost({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { screen, language, saveSlots } = useGameStore(
    useShallow((st) => ({
      screen: st.screen,
      language: st.language,
      saveSlots: st.saveSlots,
    })),
  );
  const actions = useGameStore.getState();
  return (
    <SaveLoadModal
      open={open}
      mode={screen === 'playing' ? 'ingame' : 'lobby'}
      language={language}
      slots={saveSlots}
      onSaveSlot={actions.saveGameToSlot}
      onLoadSlot={(slotId) => {
        actions.loadGameFromSlot(slotId);
        onClose();
      }}
      onDeleteSlot={actions.deleteSaveSlot}
      onExportSlot={actions.exportSaveSlot}
      onImportJson={(txt) => {
        const r = actions.importGameJson(txt);
        if (r.ok) onClose();
        return r;
      }}
      onClose={onClose}
    />
  );
}

/** Store-connected host for the SettingsModal dialog. */
export function SettingsModalHost({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useGameStore(
    useShallow((st) => ({
      language: st.language,
      quality: st.quality,
      audio: st.audio,
      autoCamera: st.autoCamera,
      botChatterEnabled: st.botChatterEnabled,
      fastForwardBots: st.fastForwardBots,
      autoEndTurn: st.autoEndTurn,
      autoDeclineBotTrades: isAutoDeclineBotTradesEnabled(
        st.gameState,
        st.onlineMode,
        st.onlinePlayerId,
      ),
      nonBlockingTrades: st.nonBlockingTrades,
      showDiceRangePreview: st.showDiceRangePreview,
      passAndPlayGate: st.passAndPlayGate,
    })),
  );
  const actions = useGameStore.getState();
  return (
    <SettingsModal
      open={open}
      language={s.language}
      quality={s.quality}
      audio={s.audio}
      autoCamera={s.autoCamera}
      botChatterEnabled={s.botChatterEnabled}
      fastForwardBots={s.fastForwardBots}
      autoEndTurn={s.autoEndTurn}
      autoDeclineBotTrades={s.autoDeclineBotTrades}
      nonBlockingTrades={s.nonBlockingTrades}
      showDiceRangePreview={s.showDiceRangePreview}
      passAndPlayGate={s.passAndPlayGate}
      onChangeAudio={actions.setAudio}
      onChangeAutoCamera={actions.setAutoCamera}
      onChangeBotChatter={actions.setBotChatterEnabled}
      onChangeFastForwardBots={actions.setFastForwardBots}
      onChangeAutoEndTurn={actions.setAutoEndTurn}
      onChangeAutoDeclineBotTrades={dispatchAutoDeclineToggle}
      onChangeNonBlockingTrades={actions.setNonBlockingTrades}
      onChangeShowDiceRangePreview={actions.setShowDiceRangePreview}
      onChangePassAndPlayGate={actions.setPassAndPlayGate}
      onChangeQuality={actions.setQuality}
      onChangeLanguage={actions.setLanguage}
      onClose={onClose}
    />
  );
}
