import {
  type DomainEvent,
  type GameCommand,
  type GameState,
  getBoardConfig,
  getLegalCommandTypes,
  type Language,
} from '@bil/engine';
import type { AnimationSpeed, QualityTier } from '@bil/shared';
import { useEffect, useMemo } from 'react';
import { useT } from '../i18n/translations';
import type { ActiveBanner, ActiveCardOverlay, BotChatterBubble, OnlineHudContext } from '../types';
import {
  getLatestEventText,
  getWaitingLabel,
  HudBottomConsoleSlot,
  HudEventTickerPill,
  HudIncomingTradeSlot,
  HudTileInspectorSlot,
  HudTopBarSection,
  TurnChangeRibbon,
} from './_internal/HudChromeParts';
import { HudModalsLayer } from './_internal/HudModalsLayer';
import type { CommandDispatch } from './_internal/propertyActions';
import {
  canPlayerConcede,
  computeHudOverlayFlags,
  computePassAndPlayTurnKey,
  getActingPlayer,
  getLastRejectedPrefill,
  getLocalBuildableCount,
  resolveToggleModal,
  useAutoEndTurnCountdown,
  useDiceRangePreviewSync,
  useHudModalState,
  usePortfolioHighlight,
  useTurnChangeRibbon,
} from './_internal/useHudDerivedState';
import { useHudKeyboardShortcuts } from './_internal/useHudKeyboardShortcuts';
import { EventBanner } from './EventBanner';

/** Optional UI sound cue identifiers emitted by HUD interactions. */
export type HudSoundCue = 'uiClick' | 'panelOpen' | 'turnChime';

/** Props for the primary in-game HUD overlay layer. */
export interface HudOverlayProps {
  gameState: GameState;
  language: Language;
  quality: QualityTier;
  muted: boolean;
  speed: AnimationSpeed;
  selectedTileIndex: number | null;
  recentEvents: readonly DomainEvent[];
  isAnimating: boolean;
  activeCard?: ActiveCardOverlay;
  activeBanner?: ActiveBanner;
  botChatter?: BotChatterBubble;
  onSelectTile: (idx: number | null) => void;
  onDispatch: CommandDispatch;
  onToggleLanguage: () => void;
  onChangeQuality: (q: QualityTier) => void;
  onCycleCamera: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onDismissCard?: () => void;
  onQuickSave?: () => void;
  onOpenSaveLoad?: () => void;
  onOpenSettings?: () => void;
  onModalOpenChange?: (open: boolean) => void;
  onHighlightTiles?: (indices: number[]) => void;
  onDiceHighlightsChange?: (highlights: { danger: number[]; opportunity: number[] }) => void;
  onFocusTile?: (tileIndex: number) => void;
  onDispatchBatch?: (cmds: readonly GameCommand[]) => void;
  canUndo?: boolean;
  onUndo?: () => void;
  autoEndTurn?: boolean;
  nonBlockingTrades?: boolean;
  showDiceRangePreview?: boolean;
  passAndPlayGate?: boolean;
  online?: OnlineHudContext | null;
  onRematch?: () => void;
  onFastResolveBotAuction?: () => void;
  onToggleDiceRangePreview?: () => void;
  onUiSound?: (id: HudSoundCue) => void;
  onBackToLobby: () => void;
}

/** In-game HUD overlay wiring top bar, player plaques, action console, event ticker, and game modals. */
export function HudOverlay(props: HudOverlayProps) {
  const {
    gameState,
    language,
    speed,
    selectedTileIndex,
    recentEvents,
    activeCard = null,
    activeBanner = null,
    botChatter = null,
    canUndo = false,
    autoEndTurn = false,
    nonBlockingTrades = false,
    showDiceRangePreview = false,
    passAndPlayGate = false,
    online = null,
    onSelectTile,
    onDispatch,
    onModalOpenChange,
    onUiSound,
    onBackToLobby,
  } = props;

  const t = useT(language);
  const m = useHudModalState(gameState.pendingTrade);

  const board = getBoardConfig(gameState.mapId);
  const { activePlayer, actingPlayer } = getActingPlayer(gameState);
  const localPlayerId = online?.localPlayerId ?? actingPlayer.id;
  const legal = useMemo(
    () => new Set(getLegalCommandTypes(gameState, actingPlayer.id)),
    [gameState, actingPlayer.id],
  );

  const passAndPlay = computePassAndPlayTurnKey({
    online,
    passAndPlayGate,
    activePlayer,
    gameState,
    ackTurnKey: m.ackTurnKey,
  });

  const currentTile = board.tiles[activePlayer.position];
  const buildableCount = getLocalBuildableCount(gameState, actingPlayer, localPlayerId);
  const turnPhaseKey = `${gameState.turnNumber}:${gameState.phase}:${actingPlayer.id}`;

  const flags = computeHudOverlayFlags({
    gameState,
    actingPlayer,
    isAnimating: props.isAnimating,
    online,
    needsPassAndPlayAck: passAndPlay.needsAck,
    nonBlockingTrades,
    forceInspectIncomingTrade: m.forceInspectIncomingTrade,
    showTradeModal: m.showTradeModal,
    showDebtModal: m.showDebtModal,
    showPropsModal: m.showPropsModal,
    showRulesModal: m.showRulesModal,
    showLogDrawer: m.showLogDrawer,
    portfolioPlayerId: m.portfolioPlayerId,
    confirmAction: m.confirmAction,
    activeCard,
    showDiceRangePreview,
    hoveringRollDice: m.hoveringRollDice,
    canRollDice: legal.has('ROLL_DICE'),
    canEndTurn: legal.has('END_TURN'),
    autoEndTurn,
    cancelledTurnKey: m.cancelledTurnKey,
    turnPhaseKey,
    buildableCount,
  });

  useEffect(() => {
    onModalOpenChange?.(flags.isAnyModalOpen);
    return () => onModalOpenChange?.(false);
  }, [flags.isAnyModalOpen, onModalOpenChange]);

  usePortfolioHighlight(m.portfolioPlayerId, gameState.properties, props.onHighlightTiles);
  const turnRibbon = useTurnChangeRibbon(gameState, activePlayer, onUiSound);
  useDiceRangePreviewSync(
    flags.dicePreviewActive,
    gameState,
    board,
    actingPlayer.id,
    props.onDiceHighlightsChange,
  );
  const autoEndTurnSecondsLeft = useAutoEndTurnCountdown(
    flags.autoEndEligible,
    actingPlayer.id,
    onDispatch,
  );

  const lastRejectedPrefill = useMemo(
    () => getLastRejectedPrefill(recentEvents, actingPlayer.id),
    [recentEvents, actingPlayer.id],
  );

  useHudKeyboardShortcuts({
    activeToggleModal: resolveToggleModal(m.showPropsModal, m.showLogDrawer, m.showRulesModal),
    isBlockingModalOpen: flags.isBlockingModalOpen,
    canHumanAct: flags.canHumanAct,
    canManageProps: flags.canManageProps,
    canUndo,
    selectedTileIndex,
    playerIds: gameState.players.map((p) => p.id),
    legal,
    actingPlayerId: actingPlayer.id,
    onDispatch,
    onToggleLog: () => m.setShowLogDrawer((v) => !v),
    onToggleRules: () => m.setShowRulesModal((v) => !v),
    onToggleProps: () => m.setShowPropsModal((v) => !v),
    onOpenTrade: () => m.setShowTradeModal(true),
    onSelectPlayer: (pid) => m.setPortfolioPlayerId(pid),
    onClearSelectedTile: () => onSelectTile(null),
    onCycleCamera: props.onCycleCamera,
    onCycleSpeed: props.onCycleSpeed,
    onToggleMute: props.onToggleMute,
    onQuickSave: props.onQuickSave,
    onUndo: props.onUndo,
  });

  const latestEventText = useMemo(
    () => getLatestEventText(recentEvents, gameState, language, t.expandLog),
    [recentEvents, gameState, language, t.expandLog],
  );

  const canProposeTrade = flags.canHumanAct && legal.has('PROPOSE_TRADE');

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      <EventBanner banner={activeBanner} />
      <TurnChangeRibbon ribbon={turnRibbon} language={language} />

      <HudTopBarSection
        gameState={gameState}
        language={language}
        online={online}
        actingPlayerId={actingPlayer.id}
        onSelectPlayer={m.setPortfolioPlayerId}
        onUiSound={onUiSound}
        toolbar={{
          board,
          turnNumber: gameState.turnNumber,
          language,
          muted: props.muted,
          speed,
          showDiceRangePreview,
          onToggleDiceRangePreview: props.onToggleDiceRangePreview,
          onRequestConcede: canPlayerConcede(gameState, localPlayerId)
            ? () => m.setConfirmAction('concede')
            : undefined,
          onCycleCamera: props.onCycleCamera,
          onCycleSpeed: props.onCycleSpeed,
          onToggleMute: props.onToggleMute,
          onToggleLanguage: props.onToggleLanguage,
          onQuickSave: props.onQuickSave,
          onOpenSaveLoad: props.onOpenSaveLoad,
          onOpenSettings: props.onOpenSettings,
          onOpenLog: () => m.setShowLogDrawer(true),
          onOpenRules: () => m.setShowRulesModal(true),
          onRequestBackToLobby: () =>
            gameState.phase === 'GAME_OVER' ? onBackToLobby() : m.setConfirmAction('backToLobby'),
          onUiSound,
        }}
      />

      <HudTileInspectorSlot
        selectedTileIndex={selectedTileIndex}
        inspectorProps={{
          gameState,
          language,
          actingPlayerId: actingPlayer.id,
          canProposeTrade,
          onQuickTradeTile: (partnerId, tileIndex) =>
            m.openTradeWith({ partnerId, requestTileIndices: [tileIndex] }),
          onDispatch,
          onClose: () => onSelectTile(null),
        }}
      />

      <HudIncomingTradeSlot
        visible={flags.showNonBlockingToast}
        pending={flags.pendingIncoming}
        toastProps={{
          gameState,
          board,
          language,
          onInspect: () => m.setForceInspectIncomingTrade(true),
          onDispatch,
        }}
      />

      <HudBottomConsoleSlot
        needsPassAndPlayAck={passAndPlay.needsAck}
        activePlayer={activePlayer}
        language={language}
        onReady={() => m.setAckTurnKey(passAndPlay.turnKey)}
        dockProps={{
          gameState,
          language,
          botChatter,
          actingPlayer,
          currentTile,
          canHumanAct: flags.canHumanAct,
          waitingLabel: getWaitingLabel(online, actingPlayer, t),
          canManageProps: flags.canManageProps,
          buildableCount,
          autoEndTurnSecondsLeft,
          legal,
          viewBoardOnGameOver: m.viewBoardOnGameOver,
          onShowGameOverSummary: () => m.setViewBoardOnGameOver(false),
          onBackToLobby,
          onDispatch,
          onOpenProps: () => m.setShowPropsModal(true),
          onOpenTrade: () => m.setShowTradeModal(true),
          onOpenDebtAssistant: () => m.setShowDebtModal(true),
          onCancelAutoEndTurn: () => m.setCancelledTurnKey(turnPhaseKey),
          onHoverRollDice: m.setHoveringRollDice,
          onRequestBankruptcy: () => m.setConfirmAction('bankruptcy'),
          onUiSound,
        }}
      />

      <HudEventTickerPill
        title={t.activityLogTitle}
        latestEventText={latestEventText}
        onClick={() => {
          onUiSound?.('panelOpen');
          m.setShowLogDrawer(true);
        }}
      />

      <HudModalsLayer
        gameState={gameState}
        board={board}
        language={language}
        speed={speed}
        activeCard={activeCard}
        recentEvents={recentEvents}
        online={online}
        actingPlayerId={actingPlayer.id}
        localPlayerId={localPlayerId}
        canProposeTrade={canProposeTrade}
        canUndo={canUndo}
        modals={m}
        lastRejectedPrefill={lastRejectedPrefill}
        suppressIncomingTrade={flags.suppressIncomingTrade}
        onDismissCard={props.onDismissCard}
        onFastResolveBotAuction={props.onFastResolveBotAuction}
        onDispatch={onDispatch}
        onDispatchBatch={props.onDispatchBatch}
        onUndo={props.onUndo}
        onFocusTile={props.onFocusTile}
        onSelectTile={onSelectTile}
        onBackToLobby={onBackToLobby}
        onRematch={props.onRematch}
      />
    </div>
  );
}
