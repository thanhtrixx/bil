import {
  type BoardConfig,
  type DomainEvent,
  type GameCommandType,
  type GameState,
  getActingPlayerId,
  getDiceRangePreview,
  type PlayerState,
} from '@bil/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { OnlineHudContext, TradePrefill } from '../../types';
import type { HudOverlayProps, HudSoundCue } from '../HudOverlay';
import type { CommandDispatch } from './propertyActions';
import type { ToggleableModalKind } from './useHudKeyboardShortcuts';

/** Confirmation modal action kind for destructive HUD operations. */
export type ConfirmActionKind = 'bankruptcy' | 'backToLobby' | 'concede' | null;

/** State bag returned by useHudModalState for controlling HUD modals and drawers. */
export type HudModalState = ReturnType<typeof useHudModalState>;

const INITIAL_HUD_UI = {
  showPropsModal: false,
  showTradeModal: false,
  showDebtModal: false,
  forceInspectIncomingTrade: false,
  hoveringRollDice: false,
  cancelledTurnKey: null as string | null,
  tradePrefill: null as TradePrefill | null,
  showRulesModal: false,
  showLogDrawer: false,
  portfolioPlayerId: null as string | null,
  confirmAction: null as ConfirmActionKind,
  viewBoardOnGameOver: false,
  ackTurnKey: null as string | null,
};

type HudUiState = typeof INITIAL_HUD_UI;

const MANAGEABLE_PHASES = new Set<GameState['phase']>([
  'PRE_ROLL',
  'AWAITING_BUY_DECISION',
  'POST_ROLL',
  'DEBT_RESOLUTION',
]);

/** Resolve the active turn player and the currently expected acting player. */
export function getActingPlayer(gameState: GameState) {
  const activePlayer = gameState.players[gameState.activePlayerIndex]!;
  const actingId = getActingPlayerId(gameState) ?? activePlayer.id;
  const actingPlayer = gameState.players.find((p) => p.id === actingId) ?? activePlayer;
  return { activePlayer, actingPlayer };
}

/** Sync modal-open callback, portfolio tile highlights, and 3D dice-range highlights. */
export function useHudSideEffects(
  hud: HudOverlayProps,
  board: BoardConfig,
  actingPlayerId: string,
  portfolioPlayerId: string | null,
  flags: { isAnyModalOpen: boolean; dicePreviewActive: boolean },
): void {
  const { gameState, onModalOpenChange, onHighlightTiles, onDiceHighlightsChange } = hud;
  const { isAnyModalOpen, dicePreviewActive } = flags;

  useEffect(() => {
    onModalOpenChange?.(isAnyModalOpen);
    return () => onModalOpenChange?.(false);
  }, [isAnyModalOpen, onModalOpenChange]);

  useEffect(() => {
    if (!onHighlightTiles) return;
    if (!portfolioPlayerId) return onHighlightTiles([]);
    const owned = Object.entries(gameState.properties)
      .filter(([, own]) => own.ownerId === portfolioPlayerId)
      .map(([idx]) => Number(idx));
    onHighlightTiles(owned);
    return () => onHighlightTiles([]);
  }, [portfolioPlayerId, gameState.properties, onHighlightTiles]);

  useEffect(() => {
    if (!onDiceHighlightsChange) return;
    if (!dicePreviewActive) return onDiceHighlightsChange({ danger: [], opportunity: [] });
    const hints = getDiceRangePreview(gameState, board, actingPlayerId);
    onDiceHighlightsChange({
      danger: hints.filter((h) => h.kind === 'danger').map((h) => h.tileIndex),
      opportunity: hints.filter((h) => h.kind === 'opportunity').map((h) => h.tileIndex),
    });
  }, [dicePreviewActive, gameState, board, actingPlayerId, onDiceHighlightsChange]);
}

function clearTimer(timerRef: { current: number | null }): void {
  if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  timerRef.current = null;
}

/** Track turn transitions and emit a transient turn-change ribbon and chime cue. */
export function useTurnChangeRibbon(
  gameState: GameState,
  activePlayer: PlayerState,
  onUiSound?: (id: HudSoundCue) => void,
): { id: number; player: PlayerState } | null {
  const [ribbon, setRibbon] = useState<{ id: number; player: PlayerState } | null>(null);
  const prevRef = useRef<{ seed: number; playerId: string; turnNumber: number } | null>(null);
  const idRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const soundRef = useRef(onUiSound);
  soundRef.current = onUiSound;

  useEffect(() => () => clearTimer(timerRef), []);

  useEffect(() => {
    const { seed, turnNumber, phase } = gameState;
    const next = { seed, playerId: activePlayer.id, turnNumber };
    const prev = prevRef.current;
    prevRef.current = next;

    if (prev && prev.seed !== seed) {
      clearTimer(timerRef);
      return setRibbon(null);
    }
    if (!prev || prev.playerId === next.playerId || turnNumber <= prev.turnNumber) return;
    if (phase === 'GAME_OVER') return;

    idRef.current += 1;
    setRibbon({ id: idRef.current, player: activePlayer });
    soundRef.current?.('turnChime');
    clearTimer(timerRef);
    timerRef.current = window.setTimeout(() => setRibbon(null), 1200);
  }, [gameState, activePlayer]);

  return ribbon;
}

/** Find the most recent non-manual rejected trade offer from proposerId for quick-repropose prefill. */
export function getLastRejectedPrefill(
  recentEvents: readonly DomainEvent[],
  proposerId: string,
): TradePrefill | null {
  for (let i = recentEvents.length - 1; i >= 0; i--) {
    const ev = recentEvents[i]!;
    if (ev.type !== 'TRADE_REJECTED' || !ev.offer || ev.reason === 'manual') continue;
    if (ev.offer.fromPlayerId !== proposerId) continue;
    const o = ev.offer;
    return {
      partnerId: o.toPlayerId,
      offerCash: o.offerCash,
      requestCash: o.requestCash,
      offerTileIndices: o.offerTileIndices,
      requestTileIndices: o.requestTileIndices,
      offerJailCards: o.offerJailCards,
      requestJailCards: o.requestJailCards,
    };
  }
  return null;
}

/** Determine which toggleable HUD drawer or modal is currently open. */
export function resolveToggleModal(m: HudModalState): ToggleableModalKind {
  if (m.showPropsModal) return 'props';
  if (m.showLogDrawer) return 'log';
  return m.showRulesModal ? 'rules' : null;
}

/** Count down and dispatch END_TURN automatically when auto-end-turn is eligible. */
export function useAutoEndTurnCountdown(
  eligible: boolean,
  playerId: string,
  onDispatch: CommandDispatch,
): number | null {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    setSecondsLeft(eligible ? 2 : null);
    if (!eligible) return;
    const t1 = window.setTimeout(() => setSecondsLeft(1), 800);
    const t2 = window.setTimeout(() => onDispatch({ type: 'END_TURN', playerId }), 1600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [eligible, playerId, onDispatch]);

  return secondsLeft;
}

function isLocalPlayerTurn(player: PlayerState, online?: OnlineHudContext | null): boolean {
  return online ? player.id === online.localPlayerId && !online.isBotTakeover : !player.isBot;
}

function isLocalTradeParticipant(
  pending: GameState['pendingTrade'],
  online?: OnlineHudContext | null,
): boolean {
  if (!pending) return false;
  return (
    !online ||
    pending.toPlayerId === online.localPlayerId ||
    pending.fromPlayerId === online.localPlayerId
  );
}

function hasBlockingOverlay(hud: HudOverlayProps, m: HudModalState, blockingTrade: boolean) {
  return (
    m.showTradeModal ||
    blockingTrade ||
    m.showDebtModal ||
    m.portfolioPlayerId !== null ||
    m.confirmAction !== null ||
    hud.gameState.phase === 'AUCTION' ||
    Boolean(hud.activeCard && !hud.activeCard.isBot)
  );
}

/** Derive HUD actionability, modal blocking, trade toast, and auto-end flags from current state. */
export function computeHudOverlayFlags(
  hud: HudOverlayProps,
  m: HudModalState,
  ctx: {
    actingPlayer: PlayerState;
    needsPassAndPlayAck: boolean;
    legal: ReadonlySet<GameCommandType>;
    turnPhaseKey: string;
    buildableCount: number;
  },
) {
  const { gameState, online } = hud;
  const pendingIncoming = gameState.pendingTrade;
  const isTradeParticipant = isLocalTradeParticipant(pendingIncoming, online);
  const incomingFromBot = Boolean(
    pendingIncoming &&
      gameState.players.some((p) => p.id === pendingIncoming.fromPlayerId && p.isBot),
  );
  const showNonBlockingToast =
    isTradeParticipant &&
    Boolean(hud.nonBlockingTrades) &&
    incomingFromBot &&
    !m.forceInspectIncomingTrade &&
    !m.showTradeModal;

  const isBlockingModalOpen = hasBlockingOverlay(
    hud,
    m,
    isTradeParticipant && !showNonBlockingToast,
  );
  const isLocalTurn = isLocalPlayerTurn(ctx.actingPlayer, online);
  const canHumanAct = isLocalTurn && !hud.isAnimating && !ctx.needsPassAndPlayAck;
  const isAnyModalOpen =
    isBlockingModalOpen || m.showPropsModal || m.showRulesModal || m.showLogDrawer;

  return {
    canHumanAct,
    canManageProps: isLocalTurn && MANAGEABLE_PHASES.has(gameState.phase),
    pendingIncoming,
    showNonBlockingToast,
    suppressIncomingTrade: showNonBlockingToast || !isTradeParticipant,
    isBlockingModalOpen,
    isAnyModalOpen,
    dicePreviewActive:
      (Boolean(hud.showDiceRangePreview) || m.hoveringRollDice) &&
      canHumanAct &&
      ctx.legal.has('ROLL_DICE'),
    autoEndEligible:
      Boolean(hud.autoEndTurn) &&
      m.cancelledTurnKey !== ctx.turnPhaseKey &&
      canHumanAct &&
      gameState.phase === 'POST_ROLL' &&
      ctx.legal.has('END_TURN') &&
      ctx.buildableCount === 0 &&
      !isAnyModalOpen,
  };
}

/** Compute the pass-and-play turn key and whether a handoff acknowledgement gate is required. */
export function computePassAndPlayTurnKey(
  hud: HudOverlayProps,
  activePlayer: PlayerState,
  ackTurnKey: string | null,
) {
  const { gameState } = hud;
  const turnKey = `${gameState.seed}:${gameState.turnNumber}:${activePlayer.id}`;
  if (hud.online || !hud.passAndPlayGate || activePlayer.isBot || gameState.phase === 'GAME_OVER') {
    return { turnKey, needsAck: false };
  }
  const activeHumans = gameState.players.filter((p) => !p.isBot && !p.bankrupt).length;
  return { turnKey, needsAck: activeHumans >= 2 && ackTurnKey !== turnKey };
}

/** Return true if localPlayerId is an active non-bot player eligible to concede. */
export function canPlayerConcede(gameState: GameState, localPlayerId: string): boolean {
  return (
    gameState.phase !== 'GAME_OVER' &&
    gameState.phase !== 'AUCTION' &&
    gameState.players.some((p) => p.id === localPlayerId && !p.isBot && !p.bankrupt)
  );
}

/** Local UI state and setters for HUD modals, drawers, trade prefill, and confirmation prompts. */
export function useHudModalState(pendingIncoming?: GameState['pendingTrade']) {
  const [state, setState] = useState<HudUiState>(INITIAL_HUD_UI);
  useEffect(() => {
    if (!pendingIncoming) {
      setState((s) =>
        s.forceInspectIncomingTrade ? { ...s, forceInspectIncomingTrade: false } : s,
      );
    }
  }, [pendingIncoming]);
  const patch = useCallback((p: Partial<HudUiState>) => setState((s) => ({ ...s, ...p })), []);
  const toggle = useCallback(
    (key: 'showPropsModal' | 'showRulesModal' | 'showLogDrawer') =>
      setState((s) => ({ ...s, [key]: !s[key] })),
    [],
  );
  const openTradeWith = useCallback(
    (tradePrefill: TradePrefill) =>
      setState((s) => ({ ...s, portfolioPlayerId: null, tradePrefill, showTradeModal: true })),
    [],
  );
  return { ...state, patch, toggle, openTradeWith };
}
