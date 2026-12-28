import { type MatchPlayerSeat, type ViewerId, verifyGameDefinition } from '@bil/game-core';
import { PLAYER_COLORS, TOKEN_KINDS } from '@bil/shared';
import { describe, expect, it } from 'vitest';
import { chooseBotCommand } from '../bot/botAgent';
import type { GameCommand } from '../commands';
import {
  chooseMonopolyTimeoutCommand,
  MonopolyGameConfigSchema,
  monopolyGameDefinition,
} from '../definition';
import { calculateNetWorth } from '../rules/helpers';
import { DEFAULT_HOUSE_RULES, type GameState, type TradeOffer } from '../types';

function makeSeats(count: number): MatchPlayerSeat[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: true,
    personality: 'balanced',
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length]!,
  }));
}

function makeBaseState(playerCount = 2): GameState {
  return monopolyGameDefinition.createInitialState({
    seed: 1234,
    players: makeSeats(playerCount),
    config: monopolyGameDefinition.defaultConfig,
  }).state;
}

function makeSampleTrade(fromPlayerId: string, toPlayerId: string): TradeOffer {
  return {
    id: 'trade-1',
    fromPlayerId,
    toPlayerId,
    offerCash: 100,
    requestCash: 0,
    offerTileIndices: [],
    requestTileIndices: [1],
    offerJailCards: 0,
    requestJailCards: 0,
  };
}

function checkMonopolySecretLeak(
  _state: GameState,
  _viewerId: ViewerId,
  projected: GameState,
): string | null {
  if (projected.seed !== 0) return `expected seed=0, got ${projected.seed}`;
  if (projected.rngState !== 0) return `expected rngState=0, got ${projected.rngState}`;
  if (projected.chanceDeck.length !== 0) return 'chanceDeck was not redacted';
  if (projected.chestDeck.length !== 0) return 'chestDeck was not redacted';
  return null;
}

describe('monopolyGameDefinition', () => {
  it('passes verifyGameDefinition compliance checks with secret-leak protection', () => {
    const report = verifyGameDefinition(monopolyGameDefinition, {
      playerCount: 4,
      fuzzMatches: 10,
      maxCommandsPerMatch: 120,
      checkSecretLeak: checkMonopolySecretLeak,
    });

    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.matchesFuzzed).toBe(10);
    expect(report.totalCommandsApplied).toBeGreaterThan(0);
  });

  it('defaults MonopolyGameConfigSchema to vietnam map and DEFAULT_HOUSE_RULES', () => {
    expect(MonopolyGameConfigSchema.parse({})).toEqual({
      mapId: 'vietnam',
      houseRules: DEFAULT_HOUSE_RULES,
    });
  });

  describe('chooseMonopolyTimeoutCommand', () => {
    it('rejects a pending trade addressed to the timed-out player', () => {
      const state: GameState = {
        ...makeBaseState(),
        pendingTrade: makeSampleTrade('p1', 'p2'),
      };

      expect(chooseMonopolyTimeoutCommand(state, 'p2')).toEqual({
        type: 'REJECT_TRADE',
        playerId: 'p2',
        reason: 'manual',
      });
    });

    it('ignores a pending trade addressed to another player', () => {
      const state: GameState = {
        ...makeBaseState(),
        phase: 'POST_ROLL',
        pendingTrade: makeSampleTrade('p1', 'p2'),
      };

      expect(chooseMonopolyTimeoutCommand(state, 'p1')).toEqual({
        type: 'END_TURN',
        playerId: 'p1',
      });
    });

    it('maps PRE_ROLL, AWAITING_BUY_DECISION, AUCTION, POST_ROLL, and GAME_OVER phases', () => {
      const base = makeBaseState();

      expect(chooseMonopolyTimeoutCommand({ ...base, phase: 'PRE_ROLL' }, 'p1')).toEqual({
        type: 'ROLL_DICE',
        playerId: 'p1',
      });
      expect(
        chooseMonopolyTimeoutCommand({ ...base, phase: 'AWAITING_BUY_DECISION' }, 'p1'),
      ).toEqual({
        type: 'DECLINE_PROPERTY',
        playerId: 'p1',
      });
      expect(chooseMonopolyTimeoutCommand({ ...base, phase: 'AUCTION' }, 'p1')).toEqual({
        type: 'PASS_AUCTION',
        playerId: 'p1',
      });
      expect(chooseMonopolyTimeoutCommand({ ...base, phase: 'POST_ROLL' }, 'p1')).toEqual({
        type: 'END_TURN',
        playerId: 'p1',
      });
      expect(chooseMonopolyTimeoutCommand({ ...base, phase: 'GAME_OVER' }, 'p1')).toBeNull();
    });

    it('delegates DEBT_RESOLUTION timeouts to chooseBotCommand', () => {
      const state: GameState = {
        ...makeBaseState(),
        phase: 'DEBT_RESOLUTION',
        pendingDebt: {
          debtorId: 'p1',
          creditorId: 'bank',
          amount: 100,
          reason: 'Tax',
        },
      };

      expect(chooseMonopolyTimeoutCommand(state, 'p1')).toEqual(chooseBotCommand(state, 'p1'));
      expect(monopolyGameDefinition.chooseTimeoutCommand?.(state, 'p1')).toEqual(
        chooseBotCommand(state, 'p1'),
      );
    });
  });

  describe('classifyCommand', () => {
    it('classifies property and preference management commands as management', () => {
      const managementCommands: GameCommand[] = [
        { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 },
        { type: 'SELL_HOUSE', playerId: 'p1', tileIndex: 1 },
        { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileIndex: 1 },
        { type: 'UNMORTGAGE_PROPERTY', playerId: 'p1', tileIndex: 1 },
        { type: 'UPDATE_TRADE_PREFERENCES', playerId: 'p1', autoDeclineBotTrades: true },
      ];

      for (const cmd of managementCommands) {
        expect(monopolyGameDefinition.classifyCommand?.(cmd)).toBe('management');
      }
    });

    it('classifies active gameplay commands as turn-action', () => {
      const turnCommands: GameCommand[] = [
        { type: 'ROLL_DICE', playerId: 'p1' },
        { type: 'BUY_PROPERTY', playerId: 'p1' },
        { type: 'PLACE_BID', playerId: 'p1', amount: 50 },
        { type: 'ACCEPT_TRADE', playerId: 'p1' },
        { type: 'SETTLE_DEBT', playerId: 'p1' },
        { type: 'END_TURN', playerId: 'p1' },
      ];

      for (const cmd of turnCommands) {
        expect(monopolyGameDefinition.classifyCommand?.(cmd)).toBe('turn-action');
      }
    });
  });

  describe('getTimerPolicy', () => {
    it('returns a 20s extendable timer during auctions or pending trades and null otherwise', () => {
      const base = makeBaseState();
      const cfg = monopolyGameDefinition.defaultConfig;

      expect(monopolyGameDefinition.getTimerPolicy?.(base, cfg)).toBeNull();
      expect(
        monopolyGameDefinition.getTimerPolicy?.({ ...base, phase: 'POST_ROLL' }, cfg),
      ).toBeNull();
      expect(monopolyGameDefinition.getTimerPolicy?.({ ...base, phase: 'AUCTION' }, cfg)).toEqual({
        durationSeconds: 20,
        allowExtend: true,
      });
      expect(
        monopolyGameDefinition.getTimerPolicy?.(
          { ...base, pendingTrade: makeSampleTrade('p1', 'p2') },
          cfg,
        ),
      ).toEqual({
        durationSeconds: 20,
        allowExtend: true,
      });
    });
  });

  describe('createInitialState token fallback', () => {
    it('preserves valid avatars and assigns unused TOKEN_KINDS to missing or invalid avatars', () => {
      const seats: MatchPlayerSeat[] = [
        { id: 'p1', name: 'A', isBot: false, color: '#ef4444' },
        { id: 'p2', name: 'B', isBot: true, color: '#3b82f6', avatar: 'invalid-token' },
        { id: 'p3', name: 'C', isBot: true, color: '#10b981', avatar: TOKEN_KINDS[0] },
        { id: 'p4', name: 'D', isBot: true, color: '#f59e0b', avatar: TOKEN_KINDS[3] },
      ];

      const { state } = monopolyGameDefinition.createInitialState({
        seed: 77,
        players: seats,
        config: monopolyGameDefinition.defaultConfig,
      });

      expect(state.players.map((p) => p.token)).toEqual([
        TOKEN_KINDS[1],
        TOKEN_KINDS[2],
        TOKEN_KINDS[0],
        TOKEN_KINDS[3],
      ]);
    });

    it('assigns all TOKEN_KINDS sequentially when six seats omit avatars', () => {
      const { state } = monopolyGameDefinition.createInitialState({
        seed: 88,
        players: makeSeats(6),
        config: monopolyGameDefinition.defaultConfig,
      });

      expect(state.players.map((p) => p.token)).toEqual([...TOKEN_KINDS]);
    });
  });

  describe('isGameOver', () => {
    it('returns null while the match is still running', () => {
      expect(monopolyGameDefinition.isGameOver(makeBaseState())).toBeNull();
    });

    it('returns winnerId and player net-worth scores when finished with an explicit winner', () => {
      const base = makeBaseState(3);
      const state: GameState = {
        ...base,
        phase: 'GAME_OVER',
        winnerId: 'p2',
        players: base.players.map((p, idx) =>
          idx === 0 ? { ...p, bankrupt: true, cash: 0 } : { ...p, cash: 1000 + idx * 250 },
        ),
        properties: {
          '1': { ownerId: 'p2', houses: 0, mortgaged: false },
        },
      };

      expect(monopolyGameDefinition.isGameOver(state)).toEqual({
        winnerIds: ['p2'],
        reason: 'MONOPOLY_FINISHED',
        scores: {
          p1: 0,
          p2: calculateNetWorth(state, 'p2'),
          p3: calculateNetWorth(state, 'p3'),
        },
      });
    });

    it('falls back to non-bankrupt player ids when winnerId is null', () => {
      const base = makeBaseState(3);
      const state: GameState = {
        ...base,
        phase: 'GAME_OVER',
        winnerId: null,
        players: base.players.map((p, idx) => (idx === 1 ? { ...p, bankrupt: true, cash: 0 } : p)),
      };

      expect(monopolyGameDefinition.isGameOver(state)).toEqual({
        winnerIds: ['p1', 'p3'],
        reason: 'MONOPOLY_FINISHED',
        scores: {
          p1: calculateNetWorth(state, 'p1'),
          p2: 0,
          p3: calculateNetWorth(state, 'p3'),
        },
      });
    });
  });
});
