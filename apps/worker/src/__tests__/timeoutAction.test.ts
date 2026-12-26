import { createInitialState, type GameState } from '@bil/engine';
import { describe, expect, it } from 'vitest';
import { chooseTimeoutCommand } from '../_internal/timeoutAction';

function makeTwoPlayerState(): GameState {
  return createInitialState({
    mapId: 'vietnam',
    seed: 12345,
    players: [
      { id: 'p1', name: 'Alice', isBot: false, token: 'tophat', color: '#ef4444' },
      { id: 'p2', name: 'Bob', isBot: false, token: 'car', color: '#3b82f6' },
    ],
  }).state;
}

describe('chooseTimeoutCommand', () => {
  it('rejects incoming pendingTrade when target times out', () => {
    const base = makeTwoPlayerState();
    const state: GameState = {
      ...base,
      pendingTrade: {
        id: 't1',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 100,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [],
        offerJailCards: 0,
        requestJailCards: 0,
      },
    };
    expect(chooseTimeoutCommand(state, 'p2')).toEqual({
      type: 'REJECT_TRADE',
      playerId: 'p2',
      reason: 'manual',
    });
  });

  it('maps PRE_ROLL, AWAITING_BUY_DECISION, AUCTION, POST_ROLL, and GAME_OVER', () => {
    const base = makeTwoPlayerState();
    expect(chooseTimeoutCommand({ ...base, phase: 'PRE_ROLL' }, 'p1')).toEqual({
      type: 'ROLL_DICE',
      playerId: 'p1',
    });
    expect(chooseTimeoutCommand({ ...base, phase: 'AWAITING_BUY_DECISION' }, 'p1')).toEqual({
      type: 'DECLINE_PROPERTY',
      playerId: 'p1',
    });
    expect(chooseTimeoutCommand({ ...base, phase: 'AUCTION' }, 'p1')).toEqual({
      type: 'PASS_AUCTION',
      playerId: 'p1',
    });
    expect(chooseTimeoutCommand({ ...base, phase: 'POST_ROLL' }, 'p1')).toEqual({
      type: 'END_TURN',
      playerId: 'p1',
    });
    expect(chooseTimeoutCommand({ ...base, phase: 'GAME_OVER' }, 'p1')).toBeNull();
  });

  it('delegates DEBT_RESOLUTION to deterministic bot command', () => {
    const base = makeTwoPlayerState();
    const state: GameState = {
      ...base,
      phase: 'DEBT_RESOLUTION',
      pendingDebt: { debtorId: 'p1', creditorId: 'bank', amount: 50, reason: 'Tax' },
    };
    expect(chooseTimeoutCommand(state, 'p1')).toEqual({
      type: 'SETTLE_DEBT',
      playerId: 'p1',
    });
  });
});
