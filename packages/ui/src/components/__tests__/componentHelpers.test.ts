import { createInitialState, getBoardConfig } from '@bil/engine';
import { describe, expect, it } from 'vitest';
import { evaluatePropertyActions, getOwnerActionHint } from '../_internal/propertyActions';
import {
  computeInitialTradeDraft,
  createEmptyTradeDraft,
  hasTradeOfferContent,
  partitionOwnerTiles,
} from '../_internal/tradeHelpers';

function makeBoardState() {
  return createInitialState({
    mapId: 'international',
    seed: 99,
    players: [
      { id: 'p1', name: 'Alice', isBot: false, token: 'crown', color: '#10b981' },
      { id: 'p2', name: 'Bob', isBot: true, token: 'ship', color: '#f59e0b' },
    ],
  }).state;
}

describe('tradeHelpers', () => {
  it('partitions tradable vs house-locked tiles and builds initial drafts', () => {
    const state = makeBoardState();
    const board = getBoardConfig(state.mapId);
    state.properties[1] = { ownerId: 'p1', houses: 1, mortgaged: false };
    state.properties[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
    state.properties[6] = { ownerId: 'p1', houses: 0, mortgaged: false };
    state.properties[8] = { ownerId: 'p2', houses: 0, mortgaged: false };

    const partitioned = partitionOwnerTiles(state, board, 'p1');
    expect(partitioned.locked).toEqual([1, 3]);
    expect(partitioned.tradable).toEqual([6]);

    expect(createEmptyTradeDraft('p2')).toEqual({
      partnerId: 'p2',
      offerCash: 0,
      requestCash: 0,
      offerTiles: [],
      requestTiles: [],
      offerJailCards: 0,
      requestJailCards: 0,
    });

    const draft = computeInitialTradeDraft(state, board, 'p1', {
      partnerId: 'p2',
      offerCash: 99999,
      requestCash: 50,
      offerTileIndices: [1, 6],
      requestTileIndices: [8, 999],
      offerJailCards: 2,
      requestJailCards: 0,
    });
    expect(draft.partnerId).toBe('p2');
    expect(draft.offerCash).toBe(state.players[0]!.cash);
    expect(draft.requestCash).toBe(50);
    expect(draft.offerTiles).toEqual([6]);
    expect(draft.requestTiles).toEqual([8]);
    expect(draft.offerJailCards).toBe(0);
  });

  it('detects whether a TradeOffer has any content', () => {
    expect(hasTradeOfferContent(null)).toBe(false);
    expect(
      hasTradeOfferContent({
        id: 'trade-empty',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 0,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [],
        offerJailCards: 0,
        requestJailCards: 0,
      }),
    ).toBe(false);
    expect(
      hasTradeOfferContent({
        id: 'trade-cash',
        fromPlayerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 100,
        requestCash: 0,
        offerTileIndices: [],
        requestTileIndices: [],
        offerJailCards: 0,
        requestJailCards: 0,
      }),
    ).toBe(true);
  });
});

describe('propertyActions', () => {
  it('evaluates property actions and returns localized owner action hints', () => {
    const state = makeBoardState();
    const board = getBoardConfig(state.mapId);
    const tile1 = board.tiles[1]!;

    state.properties[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
    const checks = evaluatePropertyActions(state, board, 'p1', 1);
    expect(checks.buildCheck.ok).toBe(false);
    expect(checks.mortgageVal).toBeGreaterThan(0);
    expect(checks.unmortgageCost).toBeGreaterThan(checks.mortgageVal);

    const hintVi = getOwnerActionHint(state.properties[1], tile1, checks, 'vi');
    expect(hintVi.length).toBeGreaterThan(0);

    state.properties[1] = { ownerId: 'p1', houses: 0, mortgaged: true };
    const mortChecks = evaluatePropertyActions(state, board, 'p1', 1);
    expect(mortChecks.unmortCheck.ok).toBe(true);
    expect(getOwnerActionHint(state.properties[1], tile1, mortChecks, 'en')).toBe('');
  });
});
