import {
  type BoardConfig,
  type DomainEvent,
  type GameCommand,
  type GameState,
  isBotOnlyAuction,
  type Language,
} from '@bil/engine';
import type { AnimationSpeed } from '@bil/shared';
import { useT } from '../../i18n/translations';
import type { ActiveCardOverlay, OnlineHudContext, TradePrefill } from '../../types';
import { ActivityLogDrawer } from '../ActivityLogDrawer';
import { AuctionModal } from '../AuctionModal';
import { CardRevealOverlay } from '../CardRevealOverlay';
import { ConfirmModal } from '../ConfirmModal';
import { DebtAssistantModal } from '../DebtAssistantModal';
import { PlayerPortfolioModal } from '../PlayerPortfolioModal';
import { PropertyManagerModal } from '../PropertyManagerModal';
import { RulesModal } from '../RulesModal';
import { TradeModal } from '../TradeModal';
import { getConfirmCopy } from './HudChromeParts';
import { HudGameOverModal } from './HudGameOverModal';
import type { CommandDispatch } from './propertyActions';
import {
  executeConfirmAction,
  runBatchCommands,
  type useHudModalState,
} from './useHudDerivedState';

const BOT_CARD_DISMISS_MS: Record<AnimationSpeed, number> = {
  normal: 1700,
  fast: 800,
  instant: 600,
};

const NOOP = () => {};

/** Props for the HUD modals and overlays layer. */
export interface HudModalsLayerProps {
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  speed: AnimationSpeed;
  activeCard: ActiveCardOverlay;
  recentEvents: readonly DomainEvent[];
  online: OnlineHudContext | null;
  actingPlayerId: string;
  localPlayerId: string;
  canProposeTrade: boolean;
  canUndo: boolean;
  modals: ReturnType<typeof useHudModalState>;
  lastRejectedPrefill: TradePrefill | null;
  suppressIncomingTrade: boolean;
  onDismissCard?: () => void;
  onFastResolveBotAuction?: () => void;
  onDispatch: CommandDispatch;
  onDispatchBatch?: (cmds: readonly GameCommand[]) => void;
  onUndo?: () => void;
  onFocusTile?: (tileIndex: number) => void;
  onSelectTile: (idx: number | null) => void;
  onBackToLobby: () => void;
  onRematch?: () => void;
}

/** Layer rendering all HUD card reveals, auctions, management modals, drawers, and confirmations. */
export function HudModalsLayer({
  gameState,
  board,
  language,
  speed,
  activeCard,
  recentEvents,
  online,
  actingPlayerId,
  localPlayerId,
  canProposeTrade,
  canUndo,
  modals: m,
  lastRejectedPrefill,
  suppressIncomingTrade,
  onDismissCard,
  onFastResolveBotAuction,
  onDispatch,
  onDispatchBatch,
  onUndo,
  onFocusTile,
  onSelectTile,
  onBackToLobby,
  onRematch,
}: HudModalsLayerProps) {
  const t = useT(language);
  const confirmCopy = getConfirmCopy(m.confirmAction, t);

  const openTradeWith = (prefill: TradePrefill) => {
    m.setTradePrefill(prefill);
    m.setShowTradeModal(true);
  };

  return (
    <>
      <CardRevealOverlay
        card={activeCard}
        language={language}
        autoDismissMs={BOT_CARD_DISMISS_MS[speed]}
        onDismiss={onDismissCard ?? NOOP}
      />

      <AuctionModal
        gameState={gameState}
        language={language}
        localPlayerId={online?.localPlayerId}
        canFastResolveBots={isBotOnlyAuction(gameState)}
        onFastResolveBots={onFastResolveBotAuction}
        onDispatch={onDispatch}
      />

      <PropertyManagerModal
        open={m.showPropsModal}
        gameState={gameState}
        language={language}
        playerId={localPlayerId}
        canUndo={canUndo}
        onUndo={onUndo}
        onFocusTile={onFocusTile}
        onDispatch={onDispatch}
        onDispatchBatch={onDispatchBatch}
        onClose={() => m.setShowPropsModal(false)}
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
        onDispatchBatch={(cmds) => runBatchCommands(cmds, onDispatch, onDispatchBatch)}
        onUndo={onUndo}
        onOpenRescueTrade={() => {
          m.setShowDebtModal(false);
          m.setShowTradeModal(true);
        }}
        onRequestBankruptcy={() => {
          m.setShowDebtModal(false);
          m.setConfirmAction('bankruptcy');
        }}
        onClose={() => m.setShowDebtModal(false)}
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
        onCounterOffer={openTradeWith}
        onDispatch={onDispatch}
        onClose={() => {
          m.setShowTradeModal(false);
          m.setForceInspectIncomingTrade(false);
          m.setTradePrefill(null);
        }}
      />

      <RulesModal
        open={m.showRulesModal}
        gameState={gameState}
        language={language}
        onClose={() => m.setShowRulesModal(false)}
      />

      <ActivityLogDrawer
        open={m.showLogDrawer}
        gameState={gameState}
        language={language}
        events={recentEvents}
        onFocusTile={onFocusTile}
        onClose={() => m.setShowLogDrawer(false)}
      />

      <PlayerPortfolioModal
        open={m.portfolioPlayerId !== null}
        gameState={gameState}
        language={language}
        playerId={m.portfolioPlayerId}
        actingPlayerId={actingPlayerId}
        canProposeTrade={canProposeTrade}
        onQuickTradePlayer={(partnerId) => {
          m.setPortfolioPlayerId(null);
          openTradeWith({ partnerId });
        }}
        onQuickTradeTile={(partnerId, tileIndex) => {
          m.setPortfolioPlayerId(null);
          openTradeWith({ partnerId, requestTileIndices: [tileIndex] });
        }}
        onSelectTile={(tileIndex) => {
          m.setPortfolioPlayerId(null);
          onSelectTile(tileIndex);
        }}
        onClose={() => m.setPortfolioPlayerId(null)}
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
          m.setConfirmAction(null);
          executeConfirmAction({
            action,
            actingPlayerId,
            localPlayerId,
            onDispatch,
            onBackToLobby,
          });
        }}
        onCancel={() => m.setConfirmAction(null)}
      />

      <HudGameOverModal
        open={gameState.phase === 'GAME_OVER' && !m.viewBoardOnGameOver}
        gameState={gameState}
        board={board}
        language={language}
        onViewBoard={() => m.setViewBoardOnGameOver(true)}
        onPlayAgain={onBackToLobby}
        onRematch={onRematch}
      />
    </>
  );
}
