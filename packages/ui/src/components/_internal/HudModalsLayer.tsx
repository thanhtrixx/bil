import { type BoardConfig, type GameCommand, isBotOnlyAuction } from '@bil/engine';
import type { AnimationSpeed } from '@bil/shared';
import { useT } from '../../i18n/translations';
import type { TradePrefill } from '../../types';
import { ActivityLogDrawer } from '../ActivityLogDrawer';
import { AuctionModal } from '../AuctionModal';
import { CardRevealOverlay } from '../CardRevealOverlay';
import { ConfirmModal } from '../ConfirmModal';
import { DebtAssistantModal } from '../DebtAssistantModal';
import type { HudOverlayProps } from '../HudOverlay';
import { PlayerPortfolioModal } from '../PlayerPortfolioModal';
import { PropertyManagerModal } from '../PropertyManagerModal';
import { RulesModal } from '../RulesModal';
import { TradeModal } from '../TradeModal';
import { getConfirmCopy } from './HudChromeParts';
import { HudGameOverModal } from './HudGameOverModal';
import type { HudModalState } from './useHudDerivedState';

const BOT_CARD_DISMISS_MS: Record<AnimationSpeed, number> = {
  normal: 1700,
  fast: 800,
  instant: 600,
};

const NOOP = () => {};

/** Props for the HUD modals and overlays layer. */
export interface HudModalsLayerProps {
  hud: HudOverlayProps;
  board: BoardConfig;
  actingPlayerId: string;
  localPlayerId: string;
  canProposeTrade: boolean;
  modals: HudModalState;
  lastRejectedPrefill: TradePrefill | null;
  suppressIncomingTrade: boolean;
}

/** Layer rendering all HUD card reveals, auctions, management modals, drawers, and confirmations. */
export function HudModalsLayer({
  hud,
  board,
  actingPlayerId,
  localPlayerId,
  canProposeTrade,
  modals: m,
  lastRejectedPrefill,
  suppressIncomingTrade,
}: HudModalsLayerProps) {
  const { gameState, language, speed, recentEvents, online, onDispatch, onBackToLobby } = hud;
  const canUndo = hud.canUndo ?? false;
  const t = useT(language);
  const confirmCopy = getConfirmCopy(m.confirmAction, t);

  const dispatchBatch = (cmds: readonly GameCommand[]) => {
    if (hud.onDispatchBatch) {
      hud.onDispatchBatch(cmds);
    } else {
      for (const c of cmds) onDispatch(c);
    }
  };

  return (
    <>
      <CardRevealOverlay
        card={hud.activeCard ?? null}
        language={language}
        autoDismissMs={BOT_CARD_DISMISS_MS[speed]}
        onDismiss={hud.onDismissCard ?? NOOP}
      />

      <AuctionModal
        gameState={gameState}
        language={language}
        localPlayerId={online?.localPlayerId}
        canFastResolveBots={isBotOnlyAuction(gameState)}
        onFastResolveBots={hud.onFastResolveBotAuction}
        onDispatch={onDispatch}
      />

      <PropertyManagerModal
        open={m.showPropsModal}
        gameState={gameState}
        language={language}
        playerId={localPlayerId}
        canUndo={canUndo}
        onUndo={hud.onUndo}
        onFocusTile={hud.onFocusTile}
        onDispatch={onDispatch}
        onDispatchBatch={hud.onDispatchBatch}
        onClose={() => m.patch({ showPropsModal: false })}
      />

      <DebtAssistantModal
        open={m.showDebtModal}
        gameState={gameState}
        board={board}
        language={language}
        debtorId={actingPlayerId}
        canUndo={canUndo}
        canProposeTrade={canProposeTrade}
        onDispatch={onDispatch}
        onDispatchBatch={dispatchBatch}
        onUndo={hud.onUndo}
        onOpenRescueTrade={() => m.patch({ showDebtModal: false, showTradeModal: true })}
        onRequestBankruptcy={() => m.patch({ showDebtModal: false, confirmAction: 'bankruptcy' })}
        onClose={() => m.patch({ showDebtModal: false })}
      />

      <TradeModal
        open={m.showTradeModal}
        gameState={gameState}
        language={language}
        proposerId={localPlayerId}
        localPlayerId={online?.localPlayerId}
        prefill={m.tradePrefill}
        lastRejectedPrefill={lastRejectedPrefill}
        suppressIncoming={suppressIncomingTrade}
        onCounterOffer={m.openTradeWith}
        onDispatch={onDispatch}
        onClose={() =>
          m.patch({ showTradeModal: false, forceInspectIncomingTrade: false, tradePrefill: null })
        }
      />

      <RulesModal
        open={m.showRulesModal}
        gameState={gameState}
        language={language}
        onClose={() => m.patch({ showRulesModal: false })}
      />

      <ActivityLogDrawer
        open={m.showLogDrawer}
        gameState={gameState}
        language={language}
        events={recentEvents}
        onFocusTile={hud.onFocusTile}
        onClose={() => m.patch({ showLogDrawer: false })}
      />

      <PlayerPortfolioModal
        open={m.portfolioPlayerId !== null}
        gameState={gameState}
        language={language}
        playerId={m.portfolioPlayerId}
        actingPlayerId={actingPlayerId}
        canProposeTrade={canProposeTrade}
        onQuickTradePlayer={(partnerId) => m.openTradeWith({ partnerId })}
        onQuickTradeTile={(partnerId, tileIndex) =>
          m.openTradeWith({ partnerId, requestTileIndices: [tileIndex] })
        }
        onSelectTile={(tileIndex) => {
          m.patch({ portfolioPlayerId: null });
          hud.onSelectTile(tileIndex);
        }}
        onClose={() => m.patch({ portfolioPlayerId: null })}
      />

      <ConfirmModal
        open={m.confirmAction !== null}
        title={confirmCopy.title}
        message={confirmCopy.message}
        confirmLabel={t.confirmAction}
        cancelLabel={t.cancel}
        tone="danger"
        onConfirm={() => {
          const action = m.confirmAction;
          m.patch({ confirmAction: null });
          if (action === 'bankruptcy') {
            onDispatch({ type: 'DECLARE_BANKRUPTCY', playerId: actingPlayerId });
          } else if (action === 'concede') {
            onDispatch({ type: 'CONCEDE', playerId: localPlayerId });
          } else if (action === 'backToLobby') {
            onBackToLobby();
          }
        }}
        onCancel={() => m.patch({ confirmAction: null })}
      />

      <HudGameOverModal
        open={gameState.phase === 'GAME_OVER' && !m.viewBoardOnGameOver}
        gameState={gameState}
        board={board}
        language={language}
        onViewBoard={() => m.patch({ viewBoardOnGameOver: true })}
        onPlayAgain={onBackToLobby}
        onRematch={hud.onRematch}
      />
    </>
  );
}
