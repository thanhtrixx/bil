import { describe, expect, it } from 'vitest';
import {
  analyzeDebtLiquidation,
  applyCommand,
  assertGameInvariants,
  ClientWsMessageSchema,
  type ColorGroup,
  calculateNetWorth,
  calculateRent,
  chooseBotCommand,
  createInitialState,
  evaluateBotTradeDecision,
  evaluateTradeFairness,
  type GameSetupConfig,
  type GameState,
  GameStateSchema,
  getActingPlayerId,
  getBoardConfig,
  getDiceRangePreview,
  getLegalCommandTypes,
  getUpcomingRentRisk,
  hasMonopoly,
  isBotOnlyAuction,
  LocalGameSession,
  movePlayerBySteps,
  movePlayerToTile,
  planBuildGroupRound,
  planSellGroupRound,
  planUnmortgageAll,
  redactStateForClient,
  resolveBotOnlyAuction,
  resolveTileLanding,
  ServerWsMessageSchema,
  type TradeOffer,
} from '../index';

function makeSetup(mapId: 'vietnam' | 'international' = 'vietnam', count = 3): GameSetupConfig {
  const players = [
    { id: 'p1', name: 'An', isBot: false, token: 'tophat' as const, color: '#ef4444' },
    {
      id: 'p2',
      name: 'Binh',
      isBot: true,
      personality: 'balanced' as const,
      token: 'car' as const,
      color: '#3b82f6',
    },
    {
      id: 'p3',
      name: 'Chi',
      isBot: true,
      personality: 'aggressive' as const,
      token: 'ship' as const,
      color: '#10b981',
    },
    {
      id: 'p4',
      name: 'Dung',
      isBot: true,
      personality: 'conservative' as const,
      token: 'crown' as const,
      color: '#f59e0b',
    },
  ].slice(0, count);
  return { mapId, seed: 42, players };
}

describe('Monopoly Engine Rules', () => {
  it('initializes both Vietnam and International boards with 40 tiles and 16 cards each', () => {
    for (const mapId of ['vietnam', 'international'] as const) {
      const board = getBoardConfig(mapId);
      expect(board.tiles).toHaveLength(40);
      expect(board.chanceCards).toHaveLength(16);
      expect(board.chestCards).toHaveLength(16);
      const { state } = createInitialState(makeSetup(mapId));
      expect(state.bankHouses).toBe(32);
      expect(state.bankHotels).toBe(12);
      assertGameInvariants(state);
    }
  });

  it('calculates rent for monopoly 2x, houses, hotel, stations, and utilities', () => {
    const board = getBoardConfig('vietnam');
    const { state } = createInitialState(makeSetup('vietnam', 2));

    // Single brown tile (1 = Sa Pa, base rent 2)
    let s: GameState = {
      ...state,
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };
    expect(calculateRent(s, board, 1, 7)).toBe(2);

    // Monopoly (1 & 3 = Sa Pa & Da Lat) -> 2x base rent
    s = {
      ...s,
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };
    expect(calculateRent(s, board, 1, 7)).toBe(4);

    // With 3 houses on tile 1 -> 90
    s = {
      ...s,
      properties: {
        ...s.properties,
        '1': { ownerId: 'p1', houses: 3, mortgaged: false },
      },
    };
    expect(calculateRent(s, board, 1, 7)).toBe(90);

    // Mortgaged -> 0
    s = {
      ...s,
      properties: {
        ...s.properties,
        '1': { ownerId: 'p1', houses: 0, mortgaged: true },
      },
    };
    expect(calculateRent(s, board, 1, 7)).toBe(0);

    // Stations (5 & 15) -> 50
    s = {
      ...s,
      properties: {
        '5': { ownerId: 'p2', houses: 0, mortgaged: false },
        '15': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    expect(calculateRent(s, board, 5, 8)).toBe(50);

    // Utilities (12 only -> 4x, 12 & 28 -> 10x)
    s = {
      ...s,
      properties: {
        '12': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    expect(calculateRent(s, board, 12, 9)).toBe(36);
    s = {
      ...s,
      properties: {
        ...s.properties,
        '28': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    expect(calculateRent(s, board, 12, 9)).toBe(90);
  });

  it('enforces even-building, hotel upgrade returning 4 houses, and mortgage rules', () => {
    const { state } = createInitialState(makeSetup('vietnam', 2));
    let s: GameState = {
      ...state,
      phase: 'POST_ROLL',
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };

    // Build on tile 1 -> ok
    let res = applyCommand(s, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    s = res.state;
    expect(s.bankHouses).toBe(31);

    // Building second house on tile 1 before tile 3 violates even building
    const bad = applyCommand(s, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 });
    expect(bad.ok).toBe(false);

    // Cannot mortgage tile 3 while tile 1 has a house
    const badMortgage = applyCommand(s, {
      type: 'MORTGAGE_PROPERTY',
      playerId: 'p1',
      tileIndex: 3,
    });
    expect(badMortgage.ok).toBe(false);

    // Build up to hotels on both
    const sequence = [3, 1, 3, 1, 3, 1, 3, 1, 3];
    for (const tileIndex of sequence) {
      res = applyCommand(s, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      s = res.state;
    }
    expect(s.properties['1']?.houses).toBe(5);
    expect(s.properties['3']?.houses).toBe(5);
    expect(s.bankHouses).toBe(32);
    expect(s.bankHotels).toBe(10);
    assertGameInvariants(s);
  });

  it('handles auction all-pass and winning bid cleanly', () => {
    const { state } = createInitialState(makeSetup('vietnam', 3));
    const s: GameState = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 1 } : p)),
      phase: 'AWAITING_BUY_DECISION',
    };

    const dec = applyCommand(s, { type: 'DECLINE_PROPERTY', playerId: 'p1' });
    expect(dec.ok).toBe(true);
    if (!dec.ok) return;
    expect(dec.state.phase).toBe('AUCTION');

    // p1 bids 50, p2 passes, p3 passes -> p1 wins for 50
    let cur = applyCommand(dec.state, { type: 'PLACE_BID', playerId: 'p1', amount: 50 });
    expect(cur.ok).toBe(true);
    if (!cur.ok) return;
    cur = applyCommand(cur.state, { type: 'PASS_AUCTION', playerId: 'p2' });
    expect(cur.ok).toBe(true);
    if (!cur.ok) return;
    cur = applyCommand(cur.state, { type: 'PASS_AUCTION', playerId: 'p3' });
    expect(cur.ok).toBe(true);
    if (!cur.ok) return;

    expect(cur.state.phase).toBe('POST_ROLL');
    expect(cur.state.properties['1']?.ownerId).toBe('p1');
    expect(cur.state.players[0]!.cash).toBe(1450);
  });

  it('handles trading and bankruptcy to creditor with game over', () => {
    const { state } = createInitialState(makeSetup('vietnam', 2));
    let s: GameState = {
      ...state,
      phase: 'POST_ROLL',
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };

    const prop = applyCommand(s, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      offer: {
        id: 't1',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 100,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [3],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    });
    expect(prop.ok).toBe(true);
    if (!prop.ok) return;

    const acc = applyCommand(prop.state, { type: 'ACCEPT_TRADE', playerId: 'p2' });
    expect(acc.ok).toBe(true);
    if (!acc.ok) return;
    expect(acc.state.properties['3']?.ownerId).toBe('p1');
    expect(acc.state.players[0]!.cash).toBe(1400);
    expect(acc.state.players[1]!.cash).toBe(1600);

    // Bankruptcy of p2 to p1 triggers GAME_OVER
    s = {
      ...acc.state,
      phase: 'DEBT_RESOLUTION',
      pendingDebt: { debtorId: 'p2', creditorId: 'p1', amount: 5000, reason: 'Huge rent' },
    };
    const bankr = applyCommand(s, { type: 'DECLARE_BANKRUPTCY', playerId: 'p2' });
    expect(bankr.ok).toBe(true);
    if (!bankr.ok) return;
    expect(bankr.state.phase).toBe('GAME_OVER');
    expect(bankr.state.winnerId).toBe('p1');
    assertGameInvariants(bankr.state);
  });

  it('fastMode deals 2 street tiles per player deterministically without creating a monopoly', () => {
    const setup: GameSetupConfig = {
      ...makeSetup('vietnam', 4),
      houseRules: { fastMode: true },
    };
    const { state: s1 } = createInitialState(setup);
    const { state: s2 } = createInitialState(setup);
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));

    const board = getBoardConfig('vietnam');
    const groups: ColorGroup[] = [
      'brown',
      'lightBlue',
      'pink',
      'orange',
      'red',
      'yellow',
      'green',
      'darkBlue',
    ];
    for (const p of s1.players) {
      const owned = Object.values(s1.properties).filter((o) => o.ownerId === p.id);
      expect(owned).toHaveLength(2);
      for (const g of groups) {
        expect(hasMonopoly(s1, board, p.id, g)).toBe(false);
      }
    }
    assertGameInvariants(s1);
  });

  it('freeParkingJackpot accumulates taxes and awards pool on tile 20', () => {
    const board = getBoardConfig('vietnam');
    const { state } = createInitialState({
      ...makeSetup('vietnam', 2),
      houseRules: { freeParkingJackpot: true },
    });

    // Land on Income Tax (tile 4, amount 200)
    let s: GameState = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 4 } : p)),
    };
    const taxRes = resolveTileLanding(s, board, 'p1', 4);
    expect(taxRes.state.freeParkingPool).toBe(200);
    expect(taxRes.events).toContainEqual({
      type: 'TAX_PAID',
      playerId: 'p1',
      tileIndex: 4,
      amount: 200,
    });

    // Land on Free Parking (tile 20)
    s = {
      ...taxRes.state,
      players: taxRes.state.players.map((p, i) => (i === 0 ? { ...p, position: 20 } : p)),
    };
    const fpRes = resolveTileLanding(s, board, 'p1', 6);
    expect(fpRes.state.freeParkingPool).toBe(0);
    expect(fpRes.state.players[0]!.cash).toBe(1500);
    expect(fpRes.events).toContainEqual({
      type: 'FREE_PARKING_COLLECTED',
      playerId: 'p1',
      amount: 200,
    });
  });

  it('doubleGoOnExactLand awards 2x goSalary when landing directly on tile 0', () => {
    const board = getBoardConfig('vietnam');
    const { state } = createInitialState({
      ...makeSetup('vietnam', 2),
      houseRules: { doubleGoOnExactLand: true },
    });

    // Normal roll from 35 by 5 steps -> lands on 0
    const s1: GameState = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 35 } : p)),
    };
    const stepRes = movePlayerBySteps(s1, board, 'p1', 5, 'roll', 5);
    expect(stepRes.state.players[0]!.cash).toBe(1500 + board.goSalary * 2);
    expect(stepRes.events).toContainEqual({
      type: 'PASSED_GO',
      playerId: 'p1',
      amount: board.goSalary * 2,
    });

    // Card moveTo tile 0 with collectGo: true from tile 15
    const s2: GameState = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 15 } : p)),
    };
    const cardRes = movePlayerToTile(s2, board, 'p1', 0, true, 'card', 5);
    expect(cardRes.state.players[0]!.cash).toBe(1500 + board.goSalary * 2);
    expect(cardRes.events).toContainEqual({
      type: 'PASSED_GO',
      playerId: 'p1',
      amount: board.goSalary * 2,
    });
  });

  it('maxTurns ends the game and picks the highest net worth winner', () => {
    const { state } = createInitialState({
      ...makeSetup('vietnam', 2),
      houseRules: { maxTurns: 1 },
    });

    // Give p2 a mortgaged property + houses on another group? Just unmortgaged property so p2 > p1
    const s: GameState = {
      ...state,
      phase: 'POST_ROLL',
      players: state.players.map((p, i) => (i === 0 ? { ...p, cash: 1000 } : { ...p, cash: 1100 })),
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false }, // 1000 + 60 = 1060
        '39': { ownerId: 'p2', houses: 0, mortgaged: true }, // 1100 + 200 = 1300
      },
    };
    expect(calculateNetWorth(s, 'p1')).toBe(1060);
    expect(calculateNetWorth(s, 'p2')).toBe(1300);

    const endRes = applyCommand(s, { type: 'END_TURN', playerId: 'p1' });
    expect(endRes.ok).toBe(true);
    if (!endRes.ok) return;
    expect(endRes.state.phase).toBe('GAME_OVER');
    expect(endRes.state.winnerId).toBe('p2');
    expect(endRes.events).toContainEqual({ type: 'GAME_WON', winnerId: 'p2' });
  });

  it('emits MONOPOLY_COMPLETED on buy, auction win, and trade accept, and tracks stats', () => {
    const applyOk = (s: GameState, cmd: Parameters<typeof applyCommand>[1]) => {
      const res = applyCommand(s, cmd);
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.error);
      return res;
    };
    const withP1At = (s: GameState, position: number): GameState => ({
      ...s,
      players: s.players.map((p, i) => (i === 0 ? { ...p, position } : p)),
    });

    const board = getBoardConfig('vietnam');
    const { state } = createInitialState(makeSetup('vietnam', 3));

    // 1. Buy completes brown monopoly (owns 1, buys 3)
    const buySetup: GameState = {
      ...withP1At(state, 3),
      phase: 'AWAITING_BUY_DECISION',
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };
    const buyRes = applyOk(buySetup, { type: 'BUY_PROPERTY', playerId: 'p1' });
    expect(buyRes.events).toContainEqual({
      type: 'MONOPOLY_COMPLETED',
      playerId: 'p1',
      group: 'brown',
      tileIndices: [1, 3],
    });
    expect(buyRes.state.stats.propertiesBoughtByPlayer.p1).toBe(1);

    // 2. Auction win completes darkBlue monopoly (p2 owns 37, wins 39)
    const aucSetup: GameState = {
      ...withP1At(buyRes.state, 39),
      phase: 'AWAITING_BUY_DECISION',
      properties: {
        ...buyRes.state.properties,
        '37': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    let cur = applyOk(aucSetup, { type: 'DECLINE_PROPERTY', playerId: 'p1' });
    cur = applyOk(cur.state, { type: 'PASS_AUCTION', playerId: 'p1' });
    cur = applyOk(cur.state, { type: 'PLACE_BID', playerId: 'p2', amount: 100 });
    cur = applyOk(cur.state, { type: 'PASS_AUCTION', playerId: 'p3' });
    expect(cur.events).toContainEqual({
      type: 'MONOPOLY_COMPLETED',
      playerId: 'p2',
      group: 'darkBlue',
      tileIndices: [37, 39],
    });
    expect(cur.state.stats.propertiesBoughtByPlayer.p2).toBe(1);

    // 3. Rent paid updates stats
    const rentRes = resolveTileLanding(withP1At(cur.state, 39), board, 'p1', 7);
    expect(rentRes.state.stats.rentPaidByPlayer.p1).toBe(100);
    expect(rentRes.state.stats.rentCollectedByPlayer.p2).toBe(100);
    expect(rentRes.state.stats.rentEarnedByTile['39']).toBe(100);

    // 4. Trade accept emits MONOPOLY_COMPLETED
    const tradeSetup: GameState = {
      ...state,
      phase: 'POST_ROLL',
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    const prop = applyOk(tradeSetup, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      offer: {
        id: 't1',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 100,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [3],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    });
    const acc = applyOk(prop.state, { type: 'ACCEPT_TRADE', playerId: 'p2' });
    expect(acc.events).toContainEqual({
      type: 'MONOPOLY_COMPLETED',
      playerId: 'p1',
      group: 'brown',
      tileIndices: [1, 3],
    });
  });

  it('allows mortgaging and selling houses during AWAITING_BUY_DECISION and blocks while pendingTrade exists', () => {
    const { state } = createInitialState(makeSetup('vietnam', 2));
    // p1 is on tile 39 (price 400) with only 250 cash, owns tile 1 (Sa Pa, mortgage 30) and 3 (Da Lat, mortgage 30)
    // Wait: give p1 tile 14 (Phu Quoc, price 160 -> mortgage 80) and tile 15 (Ga Da Nang, price 200 -> mortgage 100)
    let s: GameState = {
      ...state,
      phase: 'AWAITING_BUY_DECISION',
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 39, cash: 250 } : p)),
      properties: {
        '14': { ownerId: 'p1', houses: 0, mortgaged: false },
        '15': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };

    const m1 = applyCommand(s, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileIndex: 14 });
    expect(m1.ok).toBe(true);
    if (!m1.ok) return;
    s = m1.state;
    expect(s.players[0]!.cash).toBe(330);

    const m2 = applyCommand(s, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileIndex: 15 });
    expect(m2.ok).toBe(true);
    if (!m2.ok) return;
    s = m2.state;
    expect(s.players[0]!.cash).toBe(430);

    // Now p1 can afford tile 39 ($400)!
    const buy = applyCommand(s, { type: 'BUY_PROPERTY', playerId: 'p1' });
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;
    expect(buy.state.properties['39']?.ownerId).toBe('p1');

    // Pending trade blocks build/mortgage
    const withTrade: GameState = {
      ...buy.state,
      phase: 'POST_ROLL',
      pendingTrade: {
        id: 't_block',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 10,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    };
    const blockedMort = applyCommand(withTrade, {
      type: 'MORTGAGE_PROPERTY',
      playerId: 'p1',
      tileIndex: 39,
    });
    expect(blockedMort.ok).toBe(false);
  });

  it('evaluates trade fairness with cash, jail cards, mortgaged vs unmortgaged tiles, and monopoly completion', () => {
    const board = getBoardConfig('vietnam');
    const { state } = createInitialState(makeSetup('vietnam', 2));
    // Brown: 1 (60), 3 (60). LightBlue: 6 (100), 8 (100), 9 (120)
    const s: GameState = {
      ...state,
      players: state.players.map((p) => ({ ...p, jailFreeCards: 1 })),
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p2', houses: 0, mortgaged: true }, // mortgaged: floor(60 * 0.55) = 33
        '6': { ownerId: 'p1', houses: 0, mortgaged: false }, // unmortgaged: 100
        '8': { ownerId: 'p2', houses: 0, mortgaged: false },
        '9': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };

    const offer: TradeOffer = {
      id: 'fair_1',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 40,
      requestCash: 10,
      offerTileIndices: [6], // 100 -> completes lightBlue for p2
      requestTileIndices: [3], // 33 (mortgaged) -> completes brown for p1
      offerJailCards: 1, // 50
      requestJailCards: 1, // 50
    };

    const evalResult = evaluateTradeFairness(s, board, offer);
    expect(evalResult.offerValue).toBe(40 + 50 + 100);
    expect(evalResult.requestValue).toBe(10 + 50 + 33);
    expect(evalResult.delta).toBe(190 - 93);
    expect(evalResult.proposerCompletesMonopolies).toEqual(['brown']);
    expect(evalResult.recipientCompletesMonopolies).toEqual(['lightBlue']);
    // Must not mutate state
    expect(s.properties['6']?.ownerId).toBe('p1');
    expect(s.properties['3']?.ownerId).toBe('p2');
  });

  it('evaluates bot trade decisions with accept, protects_monopoly, and low_value reasons', () => {
    const { state } = createInitialState(makeSetup('vietnam', 2));
    // p2 is balanced bot
    // 1. Accept generous offer
    const sAccept: GameState = {
      ...state,
      properties: {
        '6': { ownerId: 'p2', houses: 0, mortgaged: false }, // price 100
      },
    };
    const generousOffer: TradeOffer = {
      id: 'bot_acc',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 150,
      requestCash: 0,
      offerTileIndices: [],
      requestTileIndices: [6],
      offerJailCards: 0,
      requestJailCards: 0,
    };
    expect(evaluateBotTradeDecision(sAccept, 'p2', generousOffer)).toEqual({ accept: true });

    // 2. Reject low_value when no monopoly is threatened
    const lowOffer: TradeOffer = {
      ...generousOffer,
      id: 'bot_low',
      offerCash: 50,
    };
    expect(evaluateBotTradeDecision(sAccept, 'p2', lowOffer)).toEqual({
      accept: false,
      reason: 'low_value',
    });

    // 3. Reject protects_monopoly when proposer would complete a monopoly
    const sProposerMono: GameState = {
      ...state,
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    const monoThreatOffer: TradeOffer = {
      id: 'bot_mono_p1',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 40,
      requestCash: 0,
      offerTileIndices: [],
      requestTileIndices: [3],
      offerJailCards: 0,
      requestJailCards: 0,
    };
    expect(evaluateBotTradeDecision(sProposerMono, 'p2', monoThreatOffer)).toEqual({
      accept: false,
      reason: 'protects_monopoly',
    });

    // 4. Reject protects_monopoly when bot owns groupTiles.length - 1 or all
    const sBotMono: GameState = {
      ...state,
      properties: {
        '1': { ownerId: 'p2', houses: 0, mortgaged: false },
        '3': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };
    expect(evaluateBotTradeDecision(sBotMono, 'p2', monoThreatOffer)).toEqual({
      accept: false,
      reason: 'protects_monopoly',
    });

    // Verify chooseBotCommand passes reason into REJECT_TRADE
    const botCmd = chooseBotCommand({ ...sProposerMono, pendingTrade: monoThreatOffer }, 'p2');
    expect(botCmd).toEqual({
      type: 'REJECT_TRADE',
      playerId: 'p2',
      reason: 'protects_monopoly',
    });
  });

  it('includes offer and reason in TRADE_ACCEPTED and TRADE_REJECTED events', () => {
    const { state } = createInitialState(makeSetup('vietnam', 2));
    const offer: TradeOffer = {
      id: 'ev_trade',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 80,
      requestCash: 0,
      offerTileIndices: [],
      requestTileIndices: [6],
      offerJailCards: 0,
      requestJailCards: 0,
    };
    const baseState: GameState = {
      ...state,
      phase: 'POST_ROLL',
      properties: {
        '6': { ownerId: 'p2', houses: 0, mortgaged: false },
      },
    };

    const prop = applyCommand(baseState, { type: 'PROPOSE_TRADE', playerId: 'p1', offer });
    expect(prop.ok).toBe(true);
    if (!prop.ok) return;

    // Accept includes offer
    const acc = applyCommand(prop.state, { type: 'ACCEPT_TRADE', playerId: 'p2' });
    expect(acc.ok).toBe(true);
    if (!acc.ok) return;
    expect(acc.events).toContainEqual({
      type: 'TRADE_ACCEPTED',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offer,
    });

    // Reject without reason defaults to 'manual'
    const rejDefault = applyCommand(prop.state, { type: 'REJECT_TRADE', playerId: 'p2' });
    expect(rejDefault.ok).toBe(true);
    if (!rejDefault.ok) return;
    expect(rejDefault.events).toContainEqual({
      type: 'TRADE_REJECTED',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offer,
      reason: 'manual',
    });

    // Reject with explicit reason preserves it
    const rejExplicit = applyCommand(prop.state, {
      type: 'REJECT_TRADE',
      playerId: 'p2',
      reason: 'low_value',
    });
    expect(rejExplicit.ok).toBe(true);
    if (!rejExplicit.ok) return;
    expect(rejExplicit.events).toContainEqual({
      type: 'TRADE_REJECTED',
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offer,
      reason: 'low_value',
    });
  });

  it('LocalGameSession tracks command log, initial events, and notifies subscribers', () => {
    const session = new LocalGameSession({
      mapId: 'vietnam',
      seed: 123,
      players: [
        { id: 'p1', name: 'A', isBot: false, token: 'tophat', color: '#ef4444' },
        { id: 'p2', name: 'B', isBot: false, token: 'car', color: '#3b82f6' },
      ],
    });
    expect(session.getInitialEvents()).toEqual([
      { type: 'GAME_STARTED', mapId: 'vietnam', seed: 123 },
    ]);

    const received: number[] = [];
    const unsubscribe = session.subscribe((nextState) => {
      received.push(nextState.turnNumber);
    });

    const roll = session.dispatch({ type: 'ROLL_DICE', playerId: 'p1' });
    expect(roll.ok).toBe(true);
    expect(session.getCommandLog()).toHaveLength(1);
    expect(received).toHaveLength(1);

    unsubscribe();
    session.loadState(session.getState());
    expect(session.getCommandLog()).toHaveLength(0);
    expect(received).toHaveLength(1);
  });

  function applyStepsOrThrow(
    initial: GameState,
    cmds: readonly Parameters<typeof applyCommand>[1][],
  ): GameState {
    let sim = initial;
    for (const cmd of cmds) {
      const res = applyCommand(sim, cmd);
      expect(res.ok).toBe(true);
      if (res.ok) sim = res.state;
    }
    return sim;
  }

  function makeBotMonopolyTradeState(): GameState {
    const { state } = createInitialState(makeSetup('vietnam', 3));
    return {
      ...state,
      activePlayerIndex: 1,
      phase: 'POST_ROLL',
      turnNumber: 10,
      players: state.players.map((p) => ({ ...p, cash: 1500 })),
      properties: {
        '1': { ownerId: 'p2', houses: 0, mortgaged: false },
        '3': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };
  }

  it('enforces bot trade anti-spam cooldown, escalation, and 3-rejection stop', () => {
    let s = makeBotMonopolyTradeState();
    const cmd1 = chooseBotCommand(s, 'p2');
    expect(cmd1.type).toBe('PROPOSE_TRADE');
    const firstOfferCash = cmd1.type === 'PROPOSE_TRADE' ? cmd1.offer.offerCash : 0;

    s = applyStepsOrThrow(s, [cmd1, { type: 'REJECT_TRADE', playerId: 'p1' }]);
    expect(
      chooseBotCommand({ ...s, turnNumber: 11, tradeProposedThisTurn: false }, 'p2').type,
    ).toBe('END_TURN');

    const turn14 = { ...s, turnNumber: 14, tradeProposedThisTurn: false };
    const cmd2 = chooseBotCommand(turn14, 'p2');
    expect(cmd2.type).toBe('PROPOSE_TRADE');
    if (cmd2.type === 'PROPOSE_TRADE') {
      expect(cmd2.offer.offerCash).toBeGreaterThan(firstOfferCash);
    }

    s = applyStepsOrThrow(turn14, [cmd2, { type: 'REJECT_TRADE', playerId: 'p1' }]);
    const turn25 = { ...s, turnNumber: 25, tradeProposedThisTurn: false };
    s = applyStepsOrThrow(turn25, [
      chooseBotCommand(turn25, 'p2'),
      { type: 'REJECT_TRADE', playerId: 'p1' },
    ]);
    expect(
      chooseBotCommand({ ...s, turnNumber: 100, tradeProposedThisTurn: false }, 'p2').type,
    ).toBe('END_TURN');
  });

  it('respects tile locking and auto-decline trade preferences', () => {
    const fresh = makeBotMonopolyTradeState();
    const locked = applyStepsOrThrow(fresh, [
      chooseBotCommand(fresh, 'p2'),
      { type: 'REJECT_TRADE', playerId: 'p1', lockRequestedTiles: true },
    ]);
    expect(locked.tradeBlockedTiles?.p1).toContain(3);
    expect(
      chooseBotCommand({ ...locked, turnNumber: 50, tradeProposedThisTurn: false }, 'p2').type,
    ).toBe('END_TURN');

    const autoDeclined = applyStepsOrThrow(fresh, [
      { type: 'UPDATE_TRADE_PREFERENCES', playerId: 'p1', autoDeclineBotTrades: true },
    ]);
    expect(chooseBotCommand(autoDeclined, 'p2').type).toBe('END_TURN');
  });

  it('analyzes debt liquidation with minimal-loss subset and legal even-selling sequence', () => {
    const board = getBoardConfig('vietnam');
    const { state } = createInitialState(makeSetup('vietnam', 2));

    const debtState: GameState = {
      ...state,
      phase: 'DEBT_RESOLUTION',
      players: state.players.map((p, i) => ({ ...p, cash: i === 0 ? 100 : 1000 })),
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '5': { ownerId: 'p1', houses: 0, mortgaged: false },
        '39': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
      pendingDebt: { debtorId: 'p1', creditorId: 'p2', amount: 220, reason: 'Rent' },
    };

    const analysis = analyzeDebtLiquidation(debtState, board, 'p1');
    expect(analysis.canSurvive).toBe(true);
    expect(analysis.shortfall).toBe(120);
    expect(analysis.recommendedTotalProceeds).toBe(130);

    const settled = applyStepsOrThrow(debtState, [
      ...analysis.recommendedSteps.map((s) => s.command),
      { type: 'SETTLE_DEBT', playerId: 'p1' },
    ]);
    assertGameInvariants(settled);

    const houseDebtState: GameState = {
      ...state,
      phase: 'DEBT_RESOLUTION',
      players: state.players.map((p, i) => ({ ...p, cash: i === 0 ? 10 : 1000 })),
      properties: {
        '1': { ownerId: 'p1', houses: 3, mortgaged: false },
        '3': { ownerId: 'p1', houses: 3, mortgaged: false },
      },
      bankHouses: 32 - 6,
      pendingDebt: { debtorId: 'p1', creditorId: 'p2', amount: 80, reason: 'Rent' },
    };
    const houseAnalysis = analyzeDebtLiquidation(houseDebtState, board, 'p1');
    expect(houseAnalysis.canSurvive).toBe(true);
    const houseSettled = applyStepsOrThrow(houseDebtState, [
      ...houseAnalysis.recommendedSteps.map((s) => s.command),
      { type: 'SETTLE_DEBT', playerId: 'p1' },
    ]);
    assertGameInvariants(houseSettled);

    const doomed: GameState = {
      ...debtState,
      pendingDebt: { debtorId: 'p1', creditorId: 'p2', amount: 5000, reason: 'Rent' },
    };
    expect(analyzeDebtLiquidation(doomed, board, 'p1').canSurvive).toBe(false);
  });

  it('supports debt rescue-sale trade and blocks cash dumping in DEBT_RESOLUTION', () => {
    const { state } = createInitialState(makeSetup('vietnam', 2));
    const debtState: GameState = {
      ...state,
      phase: 'DEBT_RESOLUTION',
      players: state.players.map((p, i) => ({ ...p, cash: i === 0 ? 50 : 1000 })),
      properties: {
        '5': { ownerId: 'p1', houses: 0, mortgaged: false },
      },
      pendingDebt: { debtorId: 'p1', creditorId: 'bank', amount: 200, reason: 'Tax' },
    };
    expect(getLegalCommandTypes(debtState, 'p1')).toContain('PROPOSE_TRADE');

    // Invalid: debtor offering cash out
    const badRes = applyCommand(debtState, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      offer: {
        id: 'bad',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 10,
        requestCash: 200,
        offerTileIndices: [5],
        requestTileIndices: [],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    });
    expect(badRes.ok).toBe(false);

    // Valid: debtor selling tile 5 for $200 cash
    const goodRes = applyCommand(debtState, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      offer: {
        id: 'good',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 0,
        requestCash: 200,
        offerTileIndices: [5],
        requestTileIndices: [],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    });
    expect(goodRes.ok).toBe(true);
    if (!goodRes.ok) return;
    const acc = applyCommand(goodRes.state, { type: 'ACCEPT_TRADE', playerId: 'p2' });
    expect(acc.ok).toBe(true);
    if (!acc.ok) return;
    const settled = applyCommand(acc.state, { type: 'SETTLE_DEBT', playerId: 'p1' });
    expect(settled.ok).toBe(true);
    if (settled.ok) assertGameInvariants(settled.state);
  });

  it('plans bulk group build/sell, unmortgage-all, and dice range risk previews', () => {
    const board = getBoardConfig('vietnam');
    const { state } = createInitialState(makeSetup('vietnam', 2));
    const s: GameState = {
      ...state,
      phase: 'POST_ROLL',
      players: state.players.map((p, i) => ({
        ...p,
        position: i === 0 ? 0 : 10,
        cash: i === 0 ? 500 : 1500,
      })),
      properties: {
        '1': { ownerId: 'p1', houses: 0, mortgaged: false },
        '3': { ownerId: 'p1', houses: 0, mortgaged: false },
        '6': { ownerId: 'p2', houses: 2, mortgaged: false },
        '8': { ownerId: 'p2', houses: 2, mortgaged: false },
        '9': { ownerId: 'p2', houses: 2, mortgaged: false },
        '15': { ownerId: 'p1', houses: 0, mortgaged: true },
      },
    };

    const buildPlan = planBuildGroupRound(s, board, 'p1', 'brown');
    expect(buildPlan.count).toBe(2);
    expect(buildPlan.totalAmount).toBe(100);
    let sim = s;
    for (const cmd of buildPlan.commands) {
      const r = applyCommand(sim, cmd);
      expect(r.ok).toBe(true);
      if (r.ok) sim = r.state;
    }

    const sellPlan = planSellGroupRound(sim, board, 'p1', 'brown');
    expect(sellPlan.count).toBe(2);
    expect(sellPlan.totalAmount).toBe(50);

    const unmortPlan = planUnmortgageAll(sim, board, 'p1');
    expect(unmortPlan.count).toBe(1);
    expect(unmortPlan.totalAmount).toBeGreaterThanOrEqual(110);

    const hints = getDiceRangePreview(s, board, 'p1');
    expect(hints.some((h) => h.tileIndex === 6 && h.kind === 'danger')).toBe(true);
    expect(hints.some((h) => h.tileIndex === 5 && h.kind === 'opportunity')).toBe(true);

    const risk = getUpcomingRentRisk(s, board, 'p1');
    expect(risk.maxRent).toBe(200);
    expect(risk.worstTileIndex).toBe(4);
  });

  it('supports CONCEDE for active, non-active, debt-resolution, and last-player GAME_OVER', () => {
    const { state } = createInitialState(makeSetup('vietnam', 3));
    const sWithProps: GameState = {
      ...state,
      phase: 'PRE_ROLL',
      properties: {
        '1': { ownerId: 'p2', houses: 1, mortgaged: false },
        '3': { ownerId: 'p2', houses: 1, mortgaged: false },
      },
      bankHouses: state.bankHouses - 2,
    };

    // Non-active player p2 concedes while p1 is PRE_ROLL: preserves p1's turn & phase
    const r1 = applyCommand(sWithProps, { type: 'CONCEDE', playerId: 'p2' });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.phase).toBe('PRE_ROLL');
    expect(r1.state.activePlayerIndex).toBe(0);
    expect(r1.state.players[1]!.bankrupt).toBe(true);
    expect(r1.state.properties['1']).toBeUndefined();
    expect(r1.state.bankHouses).toBe(state.bankHouses);
    assertGameInvariants(r1.state);

    // Remaining active player p1 concedes -> p3 wins GAME_OVER
    const r2 = applyCommand(r1.state, { type: 'CONCEDE', playerId: 'p1' });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.phase).toBe('GAME_OVER');
    expect(r2.state.winnerId).toBe('p3');
    assertGameInvariants(r2.state);

    // Concede during DEBT_RESOLUTION credits creditor
    const debtState: GameState = {
      ...state,
      phase: 'DEBT_RESOLUTION',
      pendingDebt: { debtorId: 'p1', creditorId: 'p3', amount: 2000, reason: 'Rent' },
      properties: { '6': { ownerId: 'p1', houses: 0, mortgaged: false } },
    };
    const rDebt = applyCommand(debtState, { type: 'CONCEDE', playerId: 'p1' });
    expect(rDebt.ok).toBe(true);
    if (!rDebt.ok) return;
    expect(rDebt.state.properties['6']?.ownerId).toBe('p3');
    assertGameInvariants(rDebt.state);
  });

  it('resolves getActingPlayerId, bot-only auctions, redaction, and WS schemas', () => {
    const { state } = createInitialState({
      mapId: 'vietnam',
      seed: 99,
      players: [
        { id: 'p1', name: 'Human', isBot: false, token: 'tophat', color: '#ef4444' },
        {
          id: 'p2',
          name: 'Bot A',
          isBot: true,
          personality: 'aggressive',
          token: 'car',
          color: '#3b82f6',
        },
        {
          id: 'p3',
          name: 'Bot B',
          isBot: true,
          personality: 'balanced',
          token: 'ship',
          color: '#10b981',
        },
      ],
    });
    expect(getActingPlayerId(state)).toBe('p1');

    // Start auction on tile 39, human p1 passes -> bot-only auction -> fast-resolve
    const buyState: GameState = {
      ...state,
      phase: 'AWAITING_BUY_DECISION',
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 39 } : p)),
    };
    const declined = applyCommand(buyState, { type: 'DECLINE_PROPERTY', playerId: 'p1' });
    expect(declined.ok).toBe(true);
    if (!declined.ok) return;
    expect(isBotOnlyAuction(declined.state)).toBe(false);

    const passed = applyCommand(declined.state, { type: 'PASS_AUCTION', playerId: 'p1' });
    expect(passed.ok).toBe(true);
    if (!passed.ok) return;
    expect(getActingPlayerId(passed.state)).toBe('p2');
    expect(isBotOnlyAuction(passed.state)).toBe(true);

    const resolved = resolveBotOnlyAuction(passed.state);
    expect(resolved.commands.length).toBeGreaterThan(0);
    expect(resolved.state.phase).not.toBe('AUCTION');
    assertGameInvariants(resolved.state);

    // Redact RNG & decks for client
    const redacted = redactStateForClient(resolved.state);
    expect(redacted.seed).toBe(0);
    expect(redacted.rngState).toBe(0);
    expect(redacted.chanceDeck).toEqual([]);
    expect(redacted.chestDeck).toEqual([]);
    expect(() => GameStateSchema.parse(redacted)).not.toThrow();

    // WS schema roundtrip
    const clientMsg = ClientWsMessageSchema.parse({
      type: 'DISPATCH_COMMAND',
      command: { type: 'ROLL_DICE', playerId: 'p1' },
      clientSeq: 1,
    });
    expect(clientMsg.type).toBe('DISPATCH_COMMAND');
    const serverMsg = ServerWsMessageSchema.parse({
      type: 'EMOTE_BROADCAST',
      playerId: 'p1',
      emoteId: 'gg',
    });
    expect(serverMsg.type).toBe('EMOTE_BROADCAST');
  });
});
