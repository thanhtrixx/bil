import { createInitialState, type GameSetupConfig, type GameState } from '@bil/engine';
import { PLAYER_COLORS } from '@bil/shared';

/** Deterministic fixture scenario ID loadable via window.__BIL_DEBUG__.loadScenario(). */
export type DebugScenarioId =
  | 'overview-vietnam'
  | 'overview-international'
  | 'midgame-hotels'
  | 'auction-active'
  | 'trade-modal'
  | 'bankruptcy-debt'
  | 'gameover-summary';

const BASE_PLAYERS: GameSetupConfig['players'] = [
  { id: 'p1', name: 'Minh', isBot: false, token: 'tophat', color: PLAYER_COLORS[0] },
  {
    id: 'p2',
    name: 'Linh',
    isBot: true,
    personality: 'balanced',
    token: 'car',
    color: PLAYER_COLORS[1],
  },
  {
    id: 'p3',
    name: 'Khang',
    isBot: true,
    personality: 'aggressive',
    token: 'ship',
    color: PLAYER_COLORS[2],
  },
  {
    id: 'p4',
    name: 'Vy',
    isBot: true,
    personality: 'conservative',
    token: 'crown',
    color: PLAYER_COLORS[3],
  },
];

/** Construct a deterministic GameState fixture for visual regression and E2E testing. */
export function buildDebugScenario(id: DebugScenarioId): GameState {
  if (id === 'overview-international') {
    return createInitialState({ mapId: 'international', seed: 2026, players: BASE_PLAYERS }).state;
  }

  const base = createInitialState({ mapId: 'vietnam', seed: 2026, players: BASE_PLAYERS }).state;
  if (id === 'overview-vietnam') {
    return base;
  }

  const midgame: GameState = {
    ...base,
    turnNumber: 18,
    phase: 'POST_ROLL',
    lastDice: [4, 3],
    players: base.players.map((p, i) => ({
      ...p,
      position: [39, 14, 24, 10][i]!,
      cash: [1850, 920, 1240, 610][i]!,
      inJail: i === 3,
      jailTurns: i === 3 ? 1 : 0,
    })),
    properties: {
      '1': { ownerId: 'p1', houses: 3, mortgaged: false },
      '3': { ownerId: 'p1', houses: 3, mortgaged: false },
      '5': { ownerId: 'p1', houses: 0, mortgaged: false },
      '6': { ownerId: 'p2', houses: 4, mortgaged: false },
      '8': { ownerId: 'p2', houses: 4, mortgaged: false },
      '9': { ownerId: 'p2', houses: 4, mortgaged: false },
      '11': { ownerId: 'p3', houses: 2, mortgaged: false },
      '13': { ownerId: 'p3', houses: 2, mortgaged: false },
      '14': { ownerId: 'p3', houses: 1, mortgaged: false },
      '21': { ownerId: 'p1', houses: 5, mortgaged: false },
      '23': { ownerId: 'p1', houses: 5, mortgaged: false },
      '24': { ownerId: 'p1', houses: 5, mortgaged: false },
      '37': { ownerId: 'p4', houses: 0, mortgaged: false },
      '39': { ownerId: 'p4', houses: 0, mortgaged: true },
    },
    bankHouses: 32 - 23,
    bankHotels: 12 - 3,
  };

  if (id === 'midgame-hotels') {
    return midgame;
  }

  if (id === 'auction-active') {
    return {
      ...midgame,
      phase: 'AUCTION',
      auction: {
        tileIndex: 29,
        highestBid: 210,
        highestBidderId: 'p2',
        activeBidderIds: ['p1', 'p2', 'p3'],
        currentTurnBidderId: 'p1',
        passedIds: ['p4'],
      },
    };
  }

  if (id === 'trade-modal') {
    return {
      ...midgame,
      pendingTrade: {
        id: 'debug_trade',
        fromPlayerId: 'p2',
        toPlayerId: 'p1',
        offerCash: 250,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [5],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    };
  }

  if (id === 'gameover-summary') {
    const winnerProperties = Object.fromEntries(
      Object.entries(midgame.properties).map(([idx, prop]) => [idx, { ...prop, ownerId: 'p1' }]),
    );
    return {
      ...midgame,
      turnNumber: 42,
      phase: 'GAME_OVER',
      winnerId: 'p1',
      properties: winnerProperties,
      players: midgame.players.map((p, i) => ({
        ...p,
        cash: i === 0 ? 3450 : 0,
        bankrupt: i !== 0,
        inJail: false,
        jailTurns: 0,
      })),
    };
  }

  // bankruptcy-debt
  return {
    ...midgame,
    phase: 'DEBT_RESOLUTION',
    pendingDebt: {
      debtorId: 'p1',
      creditorId: 'p4',
      amount: 2400,
      reason: 'Rent: Nguyen Hue',
    },
  };
}
