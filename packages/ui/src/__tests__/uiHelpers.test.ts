import { createInitialState, type DomainEvent } from '@bil/engine';
import { describe, expect, it } from 'vitest';
import { formatEventEntry } from '../components/ActivityLogDrawer';
import { translateRuleReason, UI_COPY } from '../i18n/translations';

describe('formatEventEntry', () => {
  it('formats key DomainEvent categories in both vi and en', () => {
    const { state } = createInitialState({
      mapId: 'vietnam',
      seed: 42,
      players: [
        { id: 'p1', name: 'An', isBot: false, token: 'tophat', color: '#ef4444' },
        { id: 'p2', name: 'Binh', isBot: true, token: 'car', color: '#3b82f6' },
      ],
    });
    const cases: Array<{ ev: DomainEvent; category: string }> = [
      {
        ev: { type: 'DICE_ROLLED', playerId: 'p1', dice: [3, 4], isDoubles: false },
        category: 'movement',
      },
      {
        ev: { type: 'RENT_PAID', fromPlayerId: 'p2', toPlayerId: 'p1', tileIndex: 1, amount: 50 },
        category: 'rent',
      },
      {
        ev: { type: 'HOUSE_BUILT', playerId: 'p1', tileIndex: 1, houses: 1, cost: 50 },
        category: 'build',
      },
      {
        ev: { type: 'AUCTION_WON', playerId: 'p2', tileIndex: 3, amount: 120 },
        category: 'auction',
      },
      {
        ev: {
          type: 'TRADE_ACCEPTED',
          fromPlayerId: 'p1',
          toPlayerId: 'p2',
          offer: {
            id: 'trade-1',
            fromPlayerId: 'p1',
            toPlayerId: 'p2',
            offerCash: 100,
            requestCash: 0,
            offerTileIndices: [],
            requestTileIndices: [3],
            offerJailCards: 0,
            requestJailCards: 0,
          },
        },
        category: 'trade',
      },
      {
        ev: {
          type: 'CARD_DRAWN',
          playerId: 'p1',
          deck: 'chance',
          cardId: 'c1',
          text: { vi: 'Thưởng $50', en: 'Bonus $50' },
        },
        category: 'other',
      },
    ];

    for (const { ev, category } of cases) {
      const viEntry = formatEventEntry(ev, state, 'vi');
      const enEntry = formatEventEntry(ev, state, 'en');
      expect(viEntry.category).toBe(category);
      expect(enEntry.category).toBe(category);
      expect(viEntry.text.length).toBeGreaterThan(0);
      expect(enEntry.text.length).toBeGreaterThan(0);
      expect(viEntry.text).not.toBe(enEntry.text);
    }
  });
});

describe('translateRuleReason & UI_COPY', () => {
  it('translates known rule reasons in vi and en and falls back for unknown/empty reasons', () => {
    expect(translateRuleReason('Insufficient cash', 'vi')).toBe('Không đủ tiền mặt');
    expect(translateRuleReason('Insufficient cash', 'en')).toBe('Insufficient cash');
    expect(translateRuleReason('Unknown custom reason', 'vi')).toBe('Unknown custom reason');
    expect(translateRuleReason(undefined, 'en')).toBe('');
  });

  it('maintains strict key parity between vi and en UI_COPY dictionaries', () => {
    const viKeys = Object.keys(UI_COPY.vi).sort();
    const enKeys = Object.keys(UI_COPY.en).sort();
    expect(viKeys).toEqual(enKeys);
    for (const key of viKeys) {
      const k = key as keyof typeof UI_COPY.vi;
      expect(typeof UI_COPY.vi[k]).toBe(typeof UI_COPY.en[k]);
    }
  });
});
