import {
  createInitialState,
  type DomainEvent,
  type GameCommandType,
  type GameState,
  type TradeOffer,
} from '@bil/engine';
import { describe, expect, it } from 'vitest';
import type { OnlineHudContext } from '../../types';
import {
  canPlayerConcede,
  computeHudOverlayFlags,
  computePassAndPlayTurnKey,
  getActingPlayer,
  getLastRejectedPrefill,
  type HudModalState,
  resolveToggleModal,
} from '../_internal/useHudDerivedState';
import type { HudOverlayProps } from '../HudOverlay';

const noop = () => {};

function makeGameState(overrides: Partial<GameState> = {}): GameState {
  const { state } = createInitialState({
    mapId: 'vietnam',
    seed: 101,
    players: [
      { id: 'p1', name: 'An', isBot: false, token: 'tophat', color: '#ef4444' },
      { id: 'p2', name: 'Binh', isBot: true, token: 'car', color: '#3b82f6' },
      { id: 'p3', name: 'Chi', isBot: false, token: 'ship', color: '#22c55e' },
    ],
  });
  return { ...state, ...overrides };
}

function makeOnline(overrides: Partial<OnlineHudContext> = {}): OnlineHudContext {
  return {
    roomCode: 'ABCD',
    localPlayerId: 'p1',
    connectionStatus: 'connected',
    turnDeadlineMs: null,
    timerExtendedThisTurn: false,
    isBotTakeover: false,
    ...overrides,
  };
}

function makeTradeOffer(overrides: Partial<TradeOffer> = {}): TradeOffer {
  return {
    id: 'trade-1',
    fromPlayerId: 'p2',
    toPlayerId: 'p1',
    offerCash: 100,
    requestCash: 50,
    offerTileIndices: [1],
    requestTileIndices: [3],
    offerJailCards: 0,
    requestJailCards: 1,
    ...overrides,
  };
}

function rejectedEvent(
  offer: TradeOffer,
  reason: Extract<DomainEvent, { type: 'TRADE_REJECTED' }>['reason'],
): DomainEvent {
  return {
    type: 'TRADE_REJECTED',
    fromPlayerId: offer.fromPlayerId,
    toPlayerId: offer.toPlayerId,
    offer,
    reason,
  };
}

function makeModalState(overrides: Partial<HudModalState> = {}): HudModalState {
  return {
    showPropsModal: false,
    showTradeModal: false,
    showDebtModal: false,
    forceInspectIncomingTrade: false,
    hoveringRollDice: false,
    cancelledTurnKey: null,
    tradePrefill: null,
    showRulesModal: false,
    showLogDrawer: false,
    portfolioPlayerId: null,
    confirmAction: null,
    viewBoardOnGameOver: false,
    ackTurnKey: null,
    patch: noop,
    toggle: noop,
    openTradeWith: noop,
    ...overrides,
  };
}

function makeHudProps(
  gameState: GameState,
  overrides: Partial<HudOverlayProps> = {},
): HudOverlayProps {
  return {
    gameState,
    language: 'vi',
    quality: 'medium',
    muted: false,
    speed: 'normal',
    selectedTileIndex: null,
    recentEvents: [],
    isAnimating: false,
    onSelectTile: noop,
    onDispatch: () => ({ ok: true }),
    onToggleLanguage: noop,
    onChangeQuality: noop,
    onCycleCamera: noop,
    onCycleSpeed: noop,
    onToggleMute: noop,
    onBackToLobby: noop,
    ...overrides,
  };
}

function computeFlags(
  hud: HudOverlayProps,
  modal: HudModalState = makeModalState(),
  ctxOverrides: Partial<{
    actingPlayer: GameState['players'][number];
    needsPassAndPlayAck: boolean;
    legal: ReadonlySet<GameCommandType>;
    turnPhaseKey: string;
    buildableCount: number;
  }> = {},
) {
  const { actingPlayer } = getActingPlayer(hud.gameState);
  return computeHudOverlayFlags(hud, modal, {
    actingPlayer: ctxOverrides.actingPlayer ?? actingPlayer,
    needsPassAndPlayAck: ctxOverrides.needsPassAndPlayAck ?? false,
    legal: ctxOverrides.legal ?? new Set<GameCommandType>(),
    turnPhaseKey: ctxOverrides.turnPhaseKey ?? '101:1:p1:POST_ROLL',
    buildableCount: ctxOverrides.buildableCount ?? 0,
  });
}

describe('getActingPlayer', () => {
  it('returns activePlayer when no pending auction/debt override exists', () => {
    const state = makeGameState({ activePlayerIndex: 2 });
    const result = getActingPlayer(state);
    expect(result.activePlayer.id).toBe('p3');
    expect(result.actingPlayer.id).toBe('p3');
  });

  it('returns the expected bidder as actingPlayer during AUCTION phase', () => {
    const state = makeGameState({
      phase: 'AUCTION',
      activePlayerIndex: 0,
      auction: {
        tileIndex: 1,
        highestBid: 20,
        highestBidderId: 'p1',
        currentTurnBidderId: 'p2',
        passedIds: [],
        activeBidderIds: ['p1', 'p2', 'p3'],
      },
    });
    const result = getActingPlayer(state);
    expect(result.activePlayer.id).toBe('p1');
    expect(result.actingPlayer.id).toBe('p2');
  });
});

describe('getLastRejectedPrefill', () => {
  it('returns null when no qualifying TRADE_REJECTED event exists', () => {
    const events: DomainEvent[] = [
      rejectedEvent(makeTradeOffer({ fromPlayerId: 'p1', toPlayerId: 'p2' }), 'manual'),
      rejectedEvent(makeTradeOffer({ fromPlayerId: 'p2', toPlayerId: 'p1' }), 'low_value'),
    ];
    expect(getLastRejectedPrefill(events, 'p1')).toBeNull();
  });

  it('returns the most recent non-manual rejected offer from proposerId', () => {
    const older = makeTradeOffer({ fromPlayerId: 'p1', toPlayerId: 'p2', offerCash: 50 });
    const newer = makeTradeOffer({
      fromPlayerId: 'p1',
      toPlayerId: 'p3',
      offerCash: 250,
      requestCash: 0,
      offerTileIndices: [1, 3],
      requestTileIndices: [6],
      offerJailCards: 1,
      requestJailCards: 0,
    });
    const events: DomainEvent[] = [
      rejectedEvent(older, 'low_value'),
      rejectedEvent(newer, 'protects_monopoly'),
      rejectedEvent(older, 'manual'),
    ];
    expect(getLastRejectedPrefill(events, 'p1')).toEqual({
      partnerId: 'p3',
      offerCash: 250,
      requestCash: 0,
      offerTileIndices: [1, 3],
      requestTileIndices: [6],
      offerJailCards: 1,
      requestJailCards: 0,
    });
  });
});

describe('resolveToggleModal', () => {
  it('respects props > log > rules priority and returns null when all closed', () => {
    expect(resolveToggleModal(makeModalState())).toBeNull();
    expect(resolveToggleModal(makeModalState({ showRulesModal: true }))).toBe('rules');
    expect(resolveToggleModal(makeModalState({ showLogDrawer: true, showRulesModal: true }))).toBe(
      'log',
    );
    expect(
      resolveToggleModal(
        makeModalState({ showPropsModal: true, showLogDrawer: true, showRulesModal: true }),
      ),
    ).toBe('props');
  });
});

describe('computePassAndPlayTurnKey', () => {
  it('requires ack only in local pass-and-play mode with 2+ active humans', () => {
    const state = makeGameState();
    const active = state.players[0]!;
    const turnKey = `${state.seed}:${state.turnNumber}:${active.id}`;

    expect(computePassAndPlayTurnKey(makeHudProps(state), active, null)).toEqual({
      turnKey,
      needsAck: false,
    });
    expect(
      computePassAndPlayTurnKey(makeHudProps(state, { passAndPlayGate: true }), active, null),
    ).toEqual({ turnKey, needsAck: true });
    expect(
      computePassAndPlayTurnKey(makeHudProps(state, { passAndPlayGate: true }), active, turnKey),
    ).toEqual({ turnKey, needsAck: false });
  });

  it('skips ack for online, bot, game-over, or single remaining human', () => {
    const state = makeGameState();
    const [human, bot] = [state.players[0]!, state.players[1]!];
    const check = (
      gs: GameState,
      player: GameState['players'][number],
      online?: OnlineHudContext,
    ) =>
      computePassAndPlayTurnKey(makeHudProps(gs, { passAndPlayGate: true, online }), player, null)
        .needsAck;
    const oneHuman = makeGameState({
      players: state.players.map((p) => (p.id === 'p3' ? { ...p, bankrupt: true } : p)),
    });
    expect(check(state, human, makeOnline())).toBe(false);
    expect(check(state, bot)).toBe(false);
    expect(check(makeGameState({ phase: 'GAME_OVER' }), human)).toBe(false);
    expect(check(oneHuman, human)).toBe(false);
  });
});

describe('canPlayerConcede', () => {
  it('allows active non-bot player outside GAME_OVER and AUCTION', () => {
    const state = makeGameState({ phase: 'PRE_ROLL' });
    expect(canPlayerConcede(state, 'p1')).toBe(true);
    expect(canPlayerConcede(state, 'p2')).toBe(false);
    expect(canPlayerConcede(state, 'missing')).toBe(false);
    expect(canPlayerConcede(makeGameState({ phase: 'AUCTION' }), 'p1')).toBe(false);
    expect(canPlayerConcede(makeGameState({ phase: 'GAME_OVER' }), 'p1')).toBe(false);

    const bankruptState = makeGameState({
      players: state.players.map((p) => (p.id === 'p1' ? { ...p, bankrupt: true } : p)),
    });
    expect(canPlayerConcede(bankruptState, 'p1')).toBe(false);
  });
});

describe('computeHudOverlayFlags — trade toast suppression', () => {
  it('shows non-blocking toast for bot incoming trade when nonBlockingTrades is enabled', () => {
    const state = makeGameState({ pendingTrade: makeTradeOffer({ fromPlayerId: 'p2' }) });
    const flags = computeFlags(makeHudProps(state, { nonBlockingTrades: true }));
    expect(flags.showNonBlockingToast).toBe(true);
    expect(flags.suppressIncomingTrade).toBe(true);
    expect(flags.isBlockingModalOpen).toBe(false);
  });

  it('blocks for human incoming trade even when nonBlockingTrades is enabled', () => {
    const state = makeGameState({
      pendingTrade: makeTradeOffer({ fromPlayerId: 'p3', toPlayerId: 'p1' }),
    });
    const flags = computeFlags(makeHudProps(state, { nonBlockingTrades: true }));
    expect(flags.showNonBlockingToast).toBe(false);
    expect(flags.suppressIncomingTrade).toBe(false);
    expect(flags.isBlockingModalOpen).toBe(true);
  });

  it('blocks bot trade when forceInspectIncomingTrade or showTradeModal is set', () => {
    const state = makeGameState({ pendingTrade: makeTradeOffer({ fromPlayerId: 'p2' }) });
    const hud = makeHudProps(state, { nonBlockingTrades: true });

    const inspected = computeFlags(hud, makeModalState({ forceInspectIncomingTrade: true }));
    expect(inspected.showNonBlockingToast).toBe(false);
    expect(inspected.isBlockingModalOpen).toBe(true);

    const modalOpen = computeFlags(hud, makeModalState({ showTradeModal: true }));
    expect(modalOpen.showNonBlockingToast).toBe(false);
    expect(modalOpen.isBlockingModalOpen).toBe(true);
  });

  it('suppresses trade for online spectator and keeps participant trade blocking', () => {
    const state = makeGameState({
      pendingTrade: makeTradeOffer({ fromPlayerId: 'p3', toPlayerId: 'p2' }),
    });
    const spectator = computeFlags(
      makeHudProps(state, { online: makeOnline({ localPlayerId: 'p1' }) }),
    );
    expect(spectator.showNonBlockingToast).toBe(false);
    expect(spectator.suppressIncomingTrade).toBe(true);
    expect(spectator.isBlockingModalOpen).toBe(false);

    const sender = computeFlags(
      makeHudProps(state, { online: makeOnline({ localPlayerId: 'p3' }) }),
    );
    expect(sender.suppressIncomingTrade).toBe(false);
    expect(sender.isBlockingModalOpen).toBe(true);
  });
});

describe('computeHudOverlayFlags — blocking modals', () => {
  it.each([
    ['showTradeModal', makeModalState({ showTradeModal: true })],
    ['showDebtModal', makeModalState({ showDebtModal: true })],
    ['portfolioPlayerId', makeModalState({ portfolioPlayerId: 'p2' })],
    ['confirmAction', makeModalState({ confirmAction: 'concede' })],
  ] as const)('marks %s as blocking', (_label, modal) => {
    const flags = computeFlags(makeHudProps(makeGameState()), modal);
    expect(flags.isBlockingModalOpen).toBe(true);
    expect(flags.isAnyModalOpen).toBe(true);
  });

  it('marks AUCTION phase and human activeCard as blocking, but not bot activeCard', () => {
    const auctionFlags = computeFlags(makeHudProps(makeGameState({ phase: 'AUCTION' })));
    expect(auctionFlags.isBlockingModalOpen).toBe(true);

    const humanCard = computeFlags(
      makeHudProps(makeGameState(), {
        activeCard: { deck: 'chance', text: { vi: 'a', en: 'a' }, playerName: 'An', isBot: false },
      }),
    );
    expect(humanCard.isBlockingModalOpen).toBe(true);

    const botCard = computeFlags(
      makeHudProps(makeGameState(), {
        activeCard: { deck: 'chance', text: { vi: 'a', en: 'a' }, playerName: 'Binh', isBot: true },
      }),
    );
    expect(botCard.isBlockingModalOpen).toBe(false);
  });

  it('treats props, rules, and log overlays as open but non-blocking', () => {
    const base = makeHudProps(makeGameState());
    for (const modal of [
      makeModalState({ showPropsModal: true }),
      makeModalState({ showRulesModal: true }),
      makeModalState({ showLogDrawer: true }),
    ]) {
      const flags = computeFlags(base, modal);
      expect(flags.isBlockingModalOpen).toBe(false);
      expect(flags.isAnyModalOpen).toBe(true);
    }
  });
});

describe('computeHudOverlayFlags — actionability, dice preview & auto-end', () => {
  it('gates canHumanAct and canManageProps on local turn, animation, ack, and phase', () => {
    const preRoll = makeGameState({ phase: 'PRE_ROLL' });
    expect(computeFlags(makeHudProps(preRoll)).canHumanAct).toBe(true);
    expect(computeFlags(makeHudProps(preRoll)).canManageProps).toBe(true);

    expect(computeFlags(makeHudProps(preRoll, { isAnimating: true })).canHumanAct).toBe(false);
    expect(
      computeFlags(makeHudProps(preRoll), makeModalState(), { needsPassAndPlayAck: true })
        .canHumanAct,
    ).toBe(false);

    const takeover = computeFlags(
      makeHudProps(preRoll, { online: makeOnline({ isBotTakeover: true }) }),
    );
    expect(takeover.canHumanAct).toBe(false);
    expect(takeover.canManageProps).toBe(false);

    const gameOver = makeGameState({ phase: 'GAME_OVER' });
    expect(computeFlags(makeHudProps(gameOver)).canManageProps).toBe(false);
  });

  it('enables dicePreviewActive only when requested, actionable, and ROLL_DICE is legal', () => {
    const state = makeGameState({ phase: 'PRE_ROLL' });
    const rollLegal = new Set<GameCommandType>(['ROLL_DICE']);
    const endLegal = new Set<GameCommandType>(['END_TURN']);
    const preview = (
      hudOv: Partial<HudOverlayProps>,
      modalOv: Partial<HudModalState>,
      legal: ReadonlySet<GameCommandType>,
    ) =>
      computeFlags(makeHudProps(state, hudOv), makeModalState(modalOv), { legal })
        .dicePreviewActive;

    expect(preview({ showDiceRangePreview: true }, {}, rollLegal)).toBe(true);
    expect(preview({}, { hoveringRollDice: true }, rollLegal)).toBe(true);
    expect(preview({ showDiceRangePreview: true }, {}, endLegal)).toBe(false);
  });

  it('computes autoEndEligible only when all guard conditions pass', () => {
    const postRoll = makeGameState({ phase: 'POST_ROLL' });
    const legal = new Set<GameCommandType>(['END_TURN']);
    const autoEnd = (gs: GameState, modalOv: Partial<HudModalState> = {}, buildableCount = 0) =>
      computeFlags(makeHudProps(gs, { autoEndTurn: true }), makeModalState(modalOv), {
        legal,
        buildableCount,
      }).autoEndEligible;

    expect(autoEnd(postRoll)).toBe(true);
    expect(autoEnd(postRoll, { cancelledTurnKey: '101:1:p1:POST_ROLL' })).toBe(false);
    expect(autoEnd(postRoll, {}, 1)).toBe(false);
    expect(autoEnd(postRoll, { showLogDrawer: true })).toBe(false);
    expect(autoEnd(makeGameState({ phase: 'PRE_ROLL' }))).toBe(false);
  });
});
