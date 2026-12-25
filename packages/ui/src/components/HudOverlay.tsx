import {
  type DomainEvent,
  type GameCommand,
  type GameState,
  getBoardConfig,
  getBuildableTiles,
  getDiceRangePreview,
  getLegalCommandTypes,
  type Language,
  type PlayerState,
} from '@bil/engine';
import type { AnimationSpeed, QualityTier } from '@bil/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/translations';
import { GameIcon } from '../primitives';
import type { ActiveBanner, ActiveCardOverlay, BotChatterBubble, TradePrefill } from '../types';
import { HudActionDock } from './_internal/HudActionDock';
import { HudGameOverModal } from './_internal/HudGameOverModal';
import { HudPlayerRoster, HudToolbar } from './_internal/HudTopBar';
import { IncomingTradeToast } from './_internal/IncomingTradeToast';
import type { CommandDispatch } from './_internal/propertyActions';
import {
  type ToggleableModalKind,
  useHudKeyboardShortcuts,
} from './_internal/useHudKeyboardShortcuts';
import { ActivityLogDrawer, formatEventEntry } from './ActivityLogDrawer';
import { AuctionModal } from './AuctionModal';
import { CardRevealOverlay } from './CardRevealOverlay';
import { ConfirmModal } from './ConfirmModal';
import { DebtAssistantModal } from './DebtAssistantModal';
import { EventBanner } from './EventBanner';
import { PlayerPortfolioModal } from './PlayerPortfolioModal';
import { PropertyManagerModal } from './PropertyManagerModal';
import { RulesModal } from './RulesModal';
import { TileInspectorCard } from './TileInspectorCard';
import { TradeModal } from './TradeModal';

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
  onUiSound?: (id: HudSoundCue) => void;
  onBackToLobby: () => void;
}

const MANAGEABLE_PHASES = new Set<GameState['phase']>([
  'PRE_ROLL',
  'AWAITING_BUY_DECISION',
  'POST_ROLL',
  'DEBT_RESOLUTION',
]);

function getActingPlayer(gameState: GameState): {
  activePlayer: PlayerState;
  actingPlayer: PlayerState;
} {
  const activePlayer = gameState.players[gameState.activePlayerIndex]!;
  const actingId =
    gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt
      ? gameState.pendingDebt.debtorId
      : activePlayer.id;
  const actingPlayer = gameState.players.find((p) => p.id === actingId) ?? activePlayer;
  return { activePlayer, actingPlayer };
}

function getConfirmCopy(
  confirmAction: 'bankruptcy' | 'backToLobby' | null,
  t: ReturnType<typeof useT>,
): { title: string; message: string } {
  if (confirmAction === 'bankruptcy') {
    return { title: t.confirmBankruptcyTitle, message: t.confirmBankruptcyBody };
  }
  return { title: t.confirmBackToLobbyTitle, message: t.confirmBackToLobbyBody };
}

function usePortfolioHighlight(
  portfolioPlayerId: string | null,
  properties: GameState['properties'],
  onHighlightTiles?: (indices: number[]) => void,
): void {
  useEffect(() => {
    if (!onHighlightTiles) return;
    if (!portfolioPlayerId) {
      onHighlightTiles([]);
      return;
    }
    const ownedIndices = Object.entries(properties)
      .filter(([, own]) => own.ownerId === portfolioPlayerId)
      .map(([idxStr]) => Number(idxStr));
    onHighlightTiles(ownedIndices);
    return () => {
      onHighlightTiles([]);
    };
  }, [portfolioPlayerId, properties, onHighlightTiles]);
}

interface TurnMeta {
  seed: number;
  playerId: string;
  turnNumber: number;
}

function clearOptionalTimer(timerRef: { current: number | null }): void {
  if (timerRef.current !== null) {
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }
}

function shouldShowTurnRibbon(
  prev: TurnMeta | null,
  next: TurnMeta,
  phase: GameState['phase'],
): boolean {
  if (!prev || prev.seed !== next.seed) return false;
  return (
    prev.playerId !== next.playerId && next.turnNumber > prev.turnNumber && phase !== 'GAME_OVER'
  );
}

function useTurnChangeRibbon(
  gameState: GameState,
  activePlayer: PlayerState,
  onUiSound?: (id: HudSoundCue) => void,
): { id: number; player: PlayerState } | null {
  const [ribbon, setRibbon] = useState<{ id: number; player: PlayerState } | null>(null);
  const prevRef = useRef<TurnMeta | null>(null);
  const idRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const soundRef = useRef(onUiSound);
  soundRef.current = onUiSound;

  useEffect(() => () => clearOptionalTimer(timerRef), []);

  useEffect(() => {
    const nextMeta: TurnMeta = {
      seed: gameState.seed,
      playerId: activePlayer.id,
      turnNumber: gameState.turnNumber,
    };
    const prev = prevRef.current;
    prevRef.current = nextMeta;

    if (prev && prev.seed !== nextMeta.seed) {
      clearOptionalTimer(timerRef);
      setRibbon(null);
      return;
    }
    if (!shouldShowTurnRibbon(prev, nextMeta, gameState.phase)) return;

    idRef.current += 1;
    setRibbon({ id: idRef.current, player: activePlayer });
    soundRef.current?.('turnChime');
    clearOptionalTimer(timerRef);
    timerRef.current = window.setTimeout(() => setRibbon(null), 1200);
  }, [gameState.seed, gameState.turnNumber, gameState.phase, activePlayer]);

  return ribbon;
}

function TurnChangeRibbon({
  ribbon,
  language,
}: {
  ribbon: { id: number; player: PlayerState } | null;
  language: Language;
}) {
  const t = useT(language);
  if (!ribbon) return null;

  const label = ribbon.player.isBot
    ? `${t.turnBannerPrefix} ${ribbon.player.name}`
    : t.yourTurnBanner;

  return (
    <div
      key={ribbon.id}
      className="animate-turn-ribbon-in pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2"
    >
      <div className="game-panel flex items-center gap-2 rounded-full border-amber-400/80 px-4 py-1.5 shadow-xl shadow-amber-950/50">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-amber-100/70"
          style={{ backgroundColor: ribbon.player.color }}
        />
        <span className="game-font-display text-xs font-extrabold tracking-wide text-amber-200 sm:text-sm">
          {label}
        </span>
      </div>
    </div>
  );
}

function getLastRejectedPrefill(
  recentEvents: readonly DomainEvent[],
  proposerId: string,
): TradePrefill | null {
  for (let i = recentEvents.length - 1; i >= 0; i--) {
    const ev = recentEvents[i]!;
    if (
      ev.type === 'TRADE_REJECTED' &&
      ev.offer &&
      ev.offer.fromPlayerId === proposerId &&
      ev.reason !== 'manual'
    ) {
      return {
        partnerId: ev.offer.toPlayerId,
        offerCash: ev.offer.offerCash,
        requestCash: ev.offer.requestCash,
        offerTileIndices: ev.offer.offerTileIndices,
        requestTileIndices: ev.offer.requestTileIndices,
        offerJailCards: ev.offer.offerJailCards,
        requestJailCards: ev.offer.requestJailCards,
      };
    }
  }
  return null;
}

function resolveToggleModal(
  showPropsModal: boolean,
  showLogDrawer: boolean,
  showRulesModal: boolean,
): ToggleableModalKind {
  if (showPropsModal) return 'props';
  if (showLogDrawer) return 'log';
  if (showRulesModal) return 'rules';
  return null;
}

function useDiceRangePreviewSync(
  enabled: boolean,
  gameState: GameState,
  board: ReturnType<typeof getBoardConfig>,
  playerId: string,
  onDiceHighlightsChange?: (highlights: { danger: number[]; opportunity: number[] }) => void,
): void {
  useEffect(() => {
    if (!onDiceHighlightsChange) return;
    if (!enabled) {
      onDiceHighlightsChange({ danger: [], opportunity: [] });
      return;
    }
    const hints = getDiceRangePreview(gameState, board, playerId);
    onDiceHighlightsChange({
      danger: hints.filter((h) => h.kind === 'danger').map((h) => h.tileIndex),
      opportunity: hints.filter((h) => h.kind === 'opportunity').map((h) => h.tileIndex),
    });
  }, [enabled, gameState, board, playerId, onDiceHighlightsChange]);
}

function useAutoEndTurnCountdown(
  eligible: boolean,
  playerId: string,
  onDispatch: CommandDispatch,
): number | null {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!eligible) {
      setSecondsLeft(null);
      return;
    }
    setSecondsLeft(2);
    const t1 = window.setTimeout(() => setSecondsLeft(1), 800);
    const t2 = window.setTimeout(() => onDispatch({ type: 'END_TURN', playerId }), 1600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [eligible, playerId, onDispatch]);

  return secondsLeft;
}

function runBatchCommands(
  cmds: readonly GameCommand[],
  onDispatch: CommandDispatch,
  onDispatchBatch?: (cmds: readonly GameCommand[]) => void,
): void {
  if (onDispatchBatch) {
    onDispatchBatch(cmds);
    return;
  }
  for (const c of cmds) onDispatch(c);
}

function computeHudOverlayFlags(opts: {
  gameState: GameState;
  actingPlayer: PlayerState;
  isAnimating: boolean;
  nonBlockingTrades: boolean;
  forceInspectIncomingTrade: boolean;
  showTradeModal: boolean;
  showDebtModal: boolean;
  showPropsModal: boolean;
  showRulesModal: boolean;
  showLogDrawer: boolean;
  portfolioPlayerId: string | null;
  confirmAction: 'bankruptcy' | 'backToLobby' | null;
  activeCard: ActiveCardOverlay;
  showDiceRangePreview: boolean;
  hoveringRollDice: boolean;
  canRollDice: boolean;
  canEndTurn: boolean;
  autoEndTurn: boolean;
  cancelledTurnKey: string | null;
  turnPhaseKey: string;
  buildableCount: number;
}) {
  const { gameState, actingPlayer } = opts;
  const pendingIncoming = gameState.pendingTrade;
  const incomingFromBot = Boolean(
    pendingIncoming && gameState.players.find((p) => p.id === pendingIncoming.fromPlayerId)?.isBot,
  );
  const showNonBlockingToast =
    Boolean(pendingIncoming) &&
    opts.nonBlockingTrades &&
    incomingFromBot &&
    !opts.forceInspectIncomingTrade &&
    !opts.showTradeModal;

  const isBlockingModalOpen =
    opts.showTradeModal ||
    (pendingIncoming !== null && !showNonBlockingToast) ||
    opts.showDebtModal ||
    opts.portfolioPlayerId !== null ||
    opts.confirmAction !== null ||
    gameState.phase === 'AUCTION' ||
    opts.activeCard !== null;

  const canHumanAct = !actingPlayer.isBot && !opts.isAnimating;
  const isAnyModalOpen =
    isBlockingModalOpen || opts.showPropsModal || opts.showRulesModal || opts.showLogDrawer;

  return {
    canHumanAct,
    canManageProps: !actingPlayer.isBot && MANAGEABLE_PHASES.has(gameState.phase),
    pendingIncoming,
    showNonBlockingToast,
    isBlockingModalOpen,
    isAnyModalOpen,
    dicePreviewActive:
      (opts.showDiceRangePreview || opts.hoveringRollDice) && canHumanAct && opts.canRollDice,
    autoEndEligible:
      opts.autoEndTurn &&
      opts.cancelledTurnKey !== opts.turnPhaseKey &&
      canHumanAct &&
      gameState.phase === 'POST_ROLL' &&
      opts.canEndTurn &&
      opts.buildableCount === 0 &&
      !isAnyModalOpen,
  };
}

/** In-game HUD overlay wiring top bar, player plaques, action console, event ticker, and game modals. */
export function HudOverlay({
  gameState,
  language,
  muted,
  speed,
  selectedTileIndex,
  recentEvents,
  isAnimating,
  activeCard = null,
  activeBanner = null,
  botChatter = null,
  onSelectTile,
  onDispatch,
  onToggleLanguage,
  onCycleCamera,
  onCycleSpeed,
  onToggleMute,
  onDismissCard,
  onQuickSave,
  onOpenSaveLoad,
  onOpenSettings,
  onModalOpenChange,
  onHighlightTiles,
  onDiceHighlightsChange,
  onFocusTile,
  onDispatchBatch,
  canUndo = false,
  onUndo,
  autoEndTurn = false,
  nonBlockingTrades = false,
  showDiceRangePreview = false,
  onUiSound,
  onBackToLobby,
}: HudOverlayProps) {
  const t = useT(language);
  const [showPropsModal, setShowPropsModal] = useState(false);
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [showDebtModal, setShowDebtModal] = useState(false);
  const [forceInspectIncomingTrade, setForceInspectIncomingTrade] = useState(false);
  const [hoveringRollDice, setHoveringRollDice] = useState(false);
  const [cancelledTurnKey, setCancelledTurnKey] = useState<string | null>(null);
  const [tradePrefill, setTradePrefill] = useState<TradePrefill | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [portfolioPlayerId, setPortfolioPlayerId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'bankruptcy' | 'backToLobby' | null>(null);
  const [viewBoardOnGameOver, setViewBoardOnGameOver] = useState(false);

  const board = getBoardConfig(gameState.mapId);
  const { activePlayer, actingPlayer } = getActingPlayer(gameState);
  const legal = useMemo(
    () => new Set(getLegalCommandTypes(gameState, actingPlayer.id)),
    [gameState, actingPlayer.id],
  );

  const currentTile = board.tiles[activePlayer.position];
  const buildableCount = actingPlayer.isBot
    ? 0
    : getBuildableTiles(gameState, actingPlayer.id).length;

  const turnPhaseKey = `${gameState.turnNumber}:${gameState.phase}:${actingPlayer.id}`;
  const {
    canHumanAct,
    canManageProps,
    pendingIncoming,
    showNonBlockingToast,
    isBlockingModalOpen,
    isAnyModalOpen,
    dicePreviewActive,
    autoEndEligible,
  } = computeHudOverlayFlags({
    gameState,
    actingPlayer,
    isAnimating,
    nonBlockingTrades,
    forceInspectIncomingTrade,
    showTradeModal,
    showDebtModal,
    showPropsModal,
    showRulesModal,
    showLogDrawer,
    portfolioPlayerId,
    confirmAction,
    activeCard,
    showDiceRangePreview,
    hoveringRollDice,
    canRollDice: legal.has('ROLL_DICE'),
    canEndTurn: legal.has('END_TURN'),
    autoEndTurn,
    cancelledTurnKey,
    turnPhaseKey,
    buildableCount,
  });

  useEffect(() => {
    if (!pendingIncoming) setForceInspectIncomingTrade(false);
  }, [pendingIncoming]);

  useEffect(() => {
    onModalOpenChange?.(isAnyModalOpen);
    return () => {
      onModalOpenChange?.(false);
    };
  }, [isAnyModalOpen, onModalOpenChange]);

  usePortfolioHighlight(portfolioPlayerId, gameState.properties, onHighlightTiles);
  const turnRibbon = useTurnChangeRibbon(gameState, activePlayer, onUiSound);

  useDiceRangePreviewSync(
    dicePreviewActive,
    gameState,
    board,
    actingPlayer.id,
    onDiceHighlightsChange,
  );

  const autoEndSecondsLeft = useAutoEndTurnCountdown(autoEndEligible, actingPlayer.id, onDispatch);

  const confirmCopy = getConfirmCopy(confirmAction, t);
  const lastRejectedPrefill = useMemo(
    () => getLastRejectedPrefill(recentEvents, actingPlayer.id),
    [recentEvents, actingPlayer.id],
  );

  useHudKeyboardShortcuts({
    activeToggleModal: resolveToggleModal(showPropsModal, showLogDrawer, showRulesModal),
    isBlockingModalOpen,
    canHumanAct,
    canManageProps,
    canUndo,
    selectedTileIndex,
    playerIds: gameState.players.map((p) => p.id),
    legal,
    actingPlayerId: actingPlayer.id,
    onDispatch,
    onToggleLog: () => setShowLogDrawer((v) => !v),
    onToggleRules: () => setShowRulesModal((v) => !v),
    onToggleProps: () => setShowPropsModal((v) => !v),
    onOpenTrade: () => setShowTradeModal(true),
    onSelectPlayer: (pid) => setPortfolioPlayerId(pid),
    onClearSelectedTile: () => onSelectTile(null),
    onCycleCamera,
    onCycleSpeed,
    onToggleMute,
    onQuickSave,
    onUndo,
  });

  const latestEventText = useMemo(() => {
    if (recentEvents.length === 0) return t.expandLog;
    const latest = recentEvents[recentEvents.length - 1]!;
    return formatEventEntry(latest, gameState, language).text;
  }, [recentEvents, gameState, language, t.expandLog]);

  const handleBackToLobbyRequest = () => {
    if (gameState.phase === 'GAME_OVER') {
      onBackToLobby();
      return;
    }
    setConfirmAction('backToLobby');
  };

  const handleConfirm = () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === 'bankruptcy') {
      onDispatch({ type: 'DECLARE_BANKRUPTCY', playerId: actingPlayer.id });
    } else if (action === 'backToLobby') {
      onBackToLobby();
    }
  };

  const openLogDrawer = () => {
    onUiSound?.('panelOpen');
    setShowLogDrawer(true);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      <EventBanner banner={activeBanner} />
      <TurnChangeRibbon ribbon={turnRibbon} language={language} />

      {/* Top Bar: Player Plaques + Compact Brass Icon Dock */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <HudPlayerRoster
          gameState={gameState}
          language={language}
          onSelectPlayer={setPortfolioPlayerId}
          onUiSound={onUiSound}
        />
        <HudToolbar
          board={board}
          turnNumber={gameState.turnNumber}
          language={language}
          muted={muted}
          speed={speed}
          onCycleCamera={onCycleCamera}
          onCycleSpeed={onCycleSpeed}
          onToggleMute={onToggleMute}
          onToggleLanguage={onToggleLanguage}
          onQuickSave={onQuickSave}
          onOpenSaveLoad={onOpenSaveLoad}
          onOpenSettings={onOpenSettings}
          onOpenLog={() => setShowLogDrawer(true)}
          onOpenRules={() => setShowRulesModal(true)}
          onRequestBackToLobby={handleBackToLobbyRequest}
          onUiSound={onUiSound}
        />
      </div>

      {/* Middle Floating Side Inspector */}
      <div className="flex flex-1 items-center justify-start py-2">
        <div className="pointer-events-auto">
          {selectedTileIndex !== null && (
            <TileInspectorCard
              gameState={gameState}
              language={language}
              tileIndex={selectedTileIndex}
              actingPlayerId={actingPlayer.id}
              canProposeTrade={canHumanAct && legal.has('PROPOSE_TRADE')}
              onQuickTradeTile={(ownerId, tileIndex) => {
                setTradePrefill({ partnerId: ownerId, requestTileIndices: [tileIndex] });
                setShowTradeModal(true);
              }}
              onDispatch={onDispatch}
              onClose={() => onSelectTile(null)}
            />
          )}
        </div>
      </div>

      {showNonBlockingToast && pendingIncoming && (
        <div className="mx-auto mb-2 flex w-full justify-center">
          <IncomingTradeToast
            pending={pendingIncoming}
            gameState={gameState}
            board={board}
            language={language}
            onInspect={() => setForceInspectIncomingTrade(true)}
            onDispatch={onDispatch}
          />
        </div>
      )}

      <HudActionDock
        gameState={gameState}
        language={language}
        botChatter={botChatter}
        actingPlayer={actingPlayer}
        currentTile={currentTile}
        canHumanAct={canHumanAct}
        canManageProps={canManageProps}
        buildableCount={buildableCount}
        autoEndTurnSecondsLeft={autoEndSecondsLeft}
        legal={legal}
        viewBoardOnGameOver={viewBoardOnGameOver}
        onShowGameOverSummary={() => setViewBoardOnGameOver(false)}
        onBackToLobby={onBackToLobby}
        onDispatch={onDispatch}
        onOpenProps={() => setShowPropsModal(true)}
        onOpenTrade={() => setShowTradeModal(true)}
        onOpenDebtAssistant={() => setShowDebtModal(true)}
        onCancelAutoEndTurn={() => setCancelledTurnKey(turnPhaseKey)}
        onHoverRollDice={setHoveringRollDice}
        onRequestBankruptcy={() => setConfirmAction('bankruptcy')}
        onUiSound={onUiSound}
      />

      {/* Sleek Single-Line Desktop Event Ticker Pill */}
      <button
        type="button"
        onClick={openLogDrawer}
        title={t.activityLogTitle}
        className="game-panel pointer-events-auto fixed right-4 bottom-4 z-10 hidden max-w-[10.5rem] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-amber-100/90 transition hover:border-amber-300/70 lg:inline-flex xl:max-w-[17rem]"
      >
        <GameIcon name="scroll" className="h-3.5 w-3.5 text-amber-300" />
        <span className="truncate font-medium">{latestEventText}</span>
      </button>

      {/* Overlays & Modals */}
      <CardRevealOverlay
        card={activeCard}
        language={language}
        onDismiss={onDismissCard ?? (() => {})}
      />

      <AuctionModal gameState={gameState} language={language} onDispatch={onDispatch} />

      <PropertyManagerModal
        open={showPropsModal}
        gameState={gameState}
        language={language}
        playerId={actingPlayer.id}
        canUndo={canUndo}
        onUndo={onUndo}
        onFocusTile={onFocusTile}
        onDispatch={onDispatch}
        onDispatchBatch={onDispatchBatch}
        onClose={() => setShowPropsModal(false)}
      />

      <DebtAssistantModal
        open={showDebtModal}
        gameState={gameState}
        board={board}
        language={language}
        debtorId={actingPlayer.id}
        canUndo={canUndo}
        canProposeTrade={canHumanAct && legal.has('PROPOSE_TRADE')}
        onDispatch={onDispatch}
        onDispatchBatch={(cmds) => runBatchCommands(cmds, onDispatch, onDispatchBatch)}
        onUndo={onUndo}
        onOpenRescueTrade={() => {
          setShowDebtModal(false);
          setShowTradeModal(true);
        }}
        onRequestBankruptcy={() => {
          setShowDebtModal(false);
          setConfirmAction('bankruptcy');
        }}
        onClose={() => setShowDebtModal(false)}
      />

      <TradeModal
        open={showTradeModal}
        gameState={gameState}
        language={language}
        proposerId={actingPlayer.id}
        prefill={tradePrefill}
        lastRejectedPrefill={lastRejectedPrefill}
        suppressIncoming={showNonBlockingToast}
        onCounterOffer={(nextPrefill) => {
          setTradePrefill(nextPrefill);
          setShowTradeModal(true);
        }}
        onDispatch={onDispatch}
        onClose={() => {
          setShowTradeModal(false);
          setForceInspectIncomingTrade(false);
          setTradePrefill(null);
        }}
      />

      <RulesModal
        open={showRulesModal}
        gameState={gameState}
        language={language}
        onClose={() => setShowRulesModal(false)}
      />

      <ActivityLogDrawer
        open={showLogDrawer}
        gameState={gameState}
        language={language}
        events={recentEvents}
        onFocusTile={onFocusTile}
        onClose={() => setShowLogDrawer(false)}
      />

      <PlayerPortfolioModal
        open={portfolioPlayerId !== null}
        gameState={gameState}
        language={language}
        playerId={portfolioPlayerId}
        actingPlayerId={actingPlayer.id}
        canProposeTrade={canHumanAct && legal.has('PROPOSE_TRADE')}
        onQuickTradePlayer={(partnerId) => {
          setPortfolioPlayerId(null);
          setTradePrefill({ partnerId });
          setShowTradeModal(true);
        }}
        onQuickTradeTile={(partnerId, tileIndex) => {
          setPortfolioPlayerId(null);
          setTradePrefill({ partnerId, requestTileIndices: [tileIndex] });
          setShowTradeModal(true);
        }}
        onSelectTile={(tileIndex) => {
          setPortfolioPlayerId(null);
          onSelectTile(tileIndex);
        }}
        onClose={() => setPortfolioPlayerId(null)}
      />

      <ConfirmModal
        open={confirmAction !== null}
        title={confirmCopy.title}
        message={confirmCopy.message}
        confirmLabel={t.confirmAction}
        cancelLabel={t.cancel}
        tone="danger"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction(null)}
      />

      <HudGameOverModal
        open={gameState.phase === 'GAME_OVER' && !viewBoardOnGameOver}
        gameState={gameState}
        board={board}
        language={language}
        onViewBoard={() => setViewBoardOnGameOver(true)}
        onPlayAgain={onBackToLobby}
      />
    </div>
  );
}
