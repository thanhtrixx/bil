import {
  type DomainEvent,
  type GameCommand,
  type GameState,
  getActingPlayerId,
  type getBoardConfig,
  getBuildableTiles,
  getDiceRangePreview,
  type PlayerState,
} from '@bil/engine';
import { useEffect, useRef, useState } from 'react';
import type { ActiveCardOverlay, OnlineHudContext, TradePrefill } from '../../types';
import type { CommandDispatch } from './propertyActions';
import type { ToggleableModalKind } from './useHudKeyboardShortcuts';

/** Confirmation modal action kind for destructive HUD operations. */
export type ConfirmActionKind = 'bankruptcy' | 'backToLobby' | 'concede' | null;

const MANAGEABLE_PHASES = new Set<GameState['phase']>([
  'PRE_ROLL',
  'AWAITING_BUY_DECISION',
  'POST_ROLL',
  'DEBT_RESOLUTION',
]);

/** Resolve the active turn player and the currently expected acting player. */
export function getActingPlayer(gameState: GameState): {
  activePlayer: PlayerState;
  actingPlayer: PlayerState;
} {
  const activePlayer = gameState.players[gameState.activePlayerIndex]!;
  const actingId = getActingPlayerId(gameState) ?? activePlayer.id;
  const actingPlayer = gameState.players.find((p) => p.id === actingId) ?? activePlayer;
  return { activePlayer, actingPlayer };
}

/** Highlight all board tiles owned by the inspected portfolio player. */
export function usePortfolioHighlight(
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

/** Track turn transitions and emit a transient turn-change ribbon and chime cue. */
export function useTurnChangeRibbon(
  gameState: GameState,
  activePlayer: PlayerState,
  onUiSound?: (id: 'uiClick' | 'panelOpen' | 'turnChime') => void,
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

/** Find the most recent non-manual rejected trade offer from proposerId for quick-repropose prefill. */
export function getLastRejectedPrefill(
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

/** Determine which toggleable HUD drawer or modal is currently open. */
export function resolveToggleModal(
  showPropsModal: boolean,
  showLogDrawer: boolean,
  showRulesModal: boolean,
): ToggleableModalKind {
  if (showPropsModal) return 'props';
  if (showLogDrawer) return 'log';
  if (showRulesModal) return 'rules';
  return null;
}

/** Synchronize 3D danger/opportunity dice-range tile highlights when preview is active. */
export function useDiceRangePreviewSync(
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

/** Count down and dispatch END_TURN automatically when auto-end-turn is eligible. */
export function useAutoEndTurnCountdown(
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

/** Dispatch a list of commands via batch handler when provided, or sequentially otherwise. */
export function runBatchCommands(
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

function resolveIsLocalTurn(
  actingPlayer: PlayerState,
  online: OnlineHudContext | null | undefined,
): boolean {
  if (!online) return !actingPlayer.isBot;
  return actingPlayer.id === online.localPlayerId && !online.isBotTakeover;
}

function isLocalTradeParticipant(
  pending: GameState['pendingTrade'],
  online: OnlineHudContext | null | undefined,
): boolean {
  if (!pending) return false;
  if (!online) return true;
  return (
    pending.toPlayerId === online.localPlayerId || pending.fromPlayerId === online.localPlayerId
  );
}

function hasBlockingOverlay(opts: {
  showTradeModal: boolean;
  isTradeParticipant: boolean;
  showNonBlockingToast: boolean;
  showDebtModal: boolean;
  portfolioPlayerId: string | null;
  confirmAction: ConfirmActionKind;
  phase: GameState['phase'];
  activeCard: ActiveCardOverlay;
}): boolean {
  return (
    opts.showTradeModal ||
    (opts.isTradeParticipant && !opts.showNonBlockingToast) ||
    opts.showDebtModal ||
    opts.portfolioPlayerId !== null ||
    opts.confirmAction !== null ||
    opts.phase === 'AUCTION' ||
    Boolean(opts.activeCard && !opts.activeCard.isBot)
  );
}

/** Derive HUD actionability, modal blocking, trade toast, and auto-end flags from current state. */
export function computeHudOverlayFlags(opts: {
  gameState: GameState;
  actingPlayer: PlayerState;
  isAnimating: boolean;
  online?: OnlineHudContext | null;
  needsPassAndPlayAck: boolean;
  nonBlockingTrades: boolean;
  forceInspectIncomingTrade: boolean;
  showTradeModal: boolean;
  showDebtModal: boolean;
  showPropsModal: boolean;
  showRulesModal: boolean;
  showLogDrawer: boolean;
  portfolioPlayerId: string | null;
  confirmAction: ConfirmActionKind;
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
  const { gameState, actingPlayer, online } = opts;
  const pendingIncoming = gameState.pendingTrade;
  const isTradeParticipant = isLocalTradeParticipant(pendingIncoming, online);
  const incomingFromBot = Boolean(
    pendingIncoming && gameState.players.find((p) => p.id === pendingIncoming.fromPlayerId)?.isBot,
  );
  const showNonBlockingToast =
    isTradeParticipant &&
    opts.nonBlockingTrades &&
    incomingFromBot &&
    !opts.forceInspectIncomingTrade &&
    !opts.showTradeModal;

  const isBlockingModalOpen = hasBlockingOverlay({
    showTradeModal: opts.showTradeModal,
    isTradeParticipant,
    showNonBlockingToast,
    showDebtModal: opts.showDebtModal,
    portfolioPlayerId: opts.portfolioPlayerId,
    confirmAction: opts.confirmAction,
    phase: gameState.phase,
    activeCard: opts.activeCard,
  });

  const isLocalTurn = resolveIsLocalTurn(actingPlayer, online);
  const canHumanAct = isLocalTurn && !opts.isAnimating && !opts.needsPassAndPlayAck;
  const isAnyModalOpen =
    isBlockingModalOpen || opts.showPropsModal || opts.showRulesModal || opts.showLogDrawer;

  return {
    canHumanAct,
    canManageProps: isLocalTurn && MANAGEABLE_PHASES.has(gameState.phase),
    pendingIncoming,
    showNonBlockingToast,
    suppressIncomingTrade: showNonBlockingToast || !isTradeParticipant,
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

/** Compute the pass-and-play turn key and whether a handoff acknowledgement gate is required. */
export function computePassAndPlayTurnKey(opts: {
  online: OnlineHudContext | null;
  passAndPlayGate: boolean;
  activePlayer: PlayerState;
  gameState: GameState;
  ackTurnKey: string | null;
}): { turnKey: string; needsAck: boolean } {
  const turnKey = `${opts.gameState.seed}:${opts.gameState.turnNumber}:${opts.activePlayer.id}`;
  if (opts.online || !opts.passAndPlayGate || opts.activePlayer.isBot) {
    return { turnKey, needsAck: false };
  }
  if (opts.gameState.phase === 'GAME_OVER') {
    return { turnKey, needsAck: false };
  }
  const activeHumans = opts.gameState.players.filter((p) => !p.isBot && !p.bankrupt).length;
  return { turnKey, needsAck: activeHumans >= 2 && opts.ackTurnKey !== turnKey };
}

/** Return true if localPlayerId is an active non-bot player eligible to concede. */
export function canPlayerConcede(gameState: GameState, localPlayerId: string): boolean {
  if (gameState.phase === 'GAME_OVER' || gameState.phase === 'AUCTION') return false;
  const p = gameState.players.find((item) => item.id === localPlayerId);
  return Boolean(p && !p.isBot && !p.bankrupt);
}

/** Execute the confirmed destructive HUD action (bankruptcy, concede, or return to lobby). */
export function executeConfirmAction(opts: {
  action: ConfirmActionKind;
  actingPlayerId: string;
  localPlayerId: string;
  onDispatch: CommandDispatch;
  onBackToLobby: () => void;
}): void {
  if (opts.action === 'bankruptcy') {
    opts.onDispatch({ type: 'DECLARE_BANKRUPTCY', playerId: opts.actingPlayerId });
  } else if (opts.action === 'concede') {
    opts.onDispatch({ type: 'CONCEDE', playerId: opts.localPlayerId });
  } else if (opts.action === 'backToLobby') {
    opts.onBackToLobby();
  }
}

/** Return the number of buildable street tiles for localPlayerId when acting as a human. */
export function getLocalBuildableCount(
  gameState: GameState,
  actingPlayer: PlayerState,
  localPlayerId: string,
): number {
  return actingPlayer.isBot ? 0 : getBuildableTiles(gameState, localPlayerId).length;
}

/** Local UI state and setters for HUD modals, drawers, trade prefill, and confirmation prompts. */
export function useHudModalState(pendingIncoming?: GameState['pendingTrade']) {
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
  const [confirmAction, setConfirmAction] = useState<ConfirmActionKind>(null);
  const [viewBoardOnGameOver, setViewBoardOnGameOver] = useState(false);
  const [ackTurnKey, setAckTurnKey] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingIncoming) setForceInspectIncomingTrade(false);
  }, [pendingIncoming]);

  const openTradeWith = (prefill: TradePrefill) => {
    setTradePrefill(prefill);
    setShowTradeModal(true);
  };

  return {
    showPropsModal,
    setShowPropsModal,
    showTradeModal,
    setShowTradeModal,
    showDebtModal,
    setShowDebtModal,
    forceInspectIncomingTrade,
    setForceInspectIncomingTrade,
    hoveringRollDice,
    setHoveringRollDice,
    cancelledTurnKey,
    setCancelledTurnKey,
    tradePrefill,
    setTradePrefill,
    showRulesModal,
    setShowRulesModal,
    showLogDrawer,
    setShowLogDrawer,
    portfolioPlayerId,
    setPortfolioPlayerId,
    confirmAction,
    setConfirmAction,
    viewBoardOnGameOver,
    setViewBoardOnGameOver,
    ackTurnKey,
    setAckTurnKey,
    openTradeWith,
  };
}
