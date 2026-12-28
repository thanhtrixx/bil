import { expect, test } from '@playwright/test';

test.describe('Core Gameplay Features: Build/Upgrade, Mortgage, Trade', () => {
  test('builds evenly up to Hotel, sells house, and reopens PropertyManager after Esc', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();

    // Load midgame-hotels where p1 owns brown monopoly (tiles 1 & 3, each with 3 houses) and $1850 cash
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('midgame-hotels');
      window.__BIL_DEBUG__?.waitForIdle();
    });

    // Open PropertyManager
    await page.getByTestId('manage-props-btn').click();
    await expect(page.getByTestId('build-tile-1')).toBeVisible();

    // Build 4th house on tile 1 and tile 3
    await page.getByTestId('build-tile-1').click();
    await page.getByTestId('build-tile-3').click();

    // Now tile 1 & 3 have 4 houses -> button should say Nâng Khách Sạn
    await expect(page.getByTestId('build-tile-1')).toContainText('Nâng Khách Sạn');
    await page.getByTestId('build-tile-1').click();

    // Tile 1 is now Hotel (maxed), so build-tile-1 disappears and "Đã đạt Khách sạn" is shown
    await expect(page.getByTestId('build-tile-1')).toHaveCount(0);
    await expect(page.getByText('Đã đạt Khách sạn').first()).toBeVisible();

    // Sell Hotel on tile 1 back down to 4 houses
    await page.getByTestId('sell-tile-1').click();
    await expect(page.getByTestId('build-tile-1')).toContainText('Nâng Khách Sạn');

    // Dismiss with Escape and verify reopening works cleanly (ModalDialog onClose sync)
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('build-tile-1')).toBeHidden();

    await page.getByTestId('manage-props-btn').click();
    await expect(page.getByTestId('build-tile-1')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('mortgages and unmortgages properties, including mortgaging during AWAITING_BUY_DECISION', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();

    // Give p1 tile 14 ($160 -> mortgage +$80) and tile 15 ($200 -> mortgage +$100),
    // standing on tile 39 ($400) with $250 cash in AWAITING_BUY_DECISION
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('overview-vietnam');
      const s = {
        version: 1 as const,
        seed: 2026,
        rngState: 12345,
        mapId: 'vietnam' as const,
        turnNumber: 5,
        activePlayerIndex: 0,
        phase: 'AWAITING_BUY_DECISION' as const,
        doublesCount: 0,
        lastDice: [3, 4] as [number, number],
        players: [
          {
            id: 'p1',
            name: 'Minh',
            isBot: false,
            token: 'tophat' as const,
            color: '#ef4444',
            position: 39,
            cash: 250,
            inJail: false,
            jailTurns: 0,
            jailFreeCards: 0,
            bankrupt: false,
            turnsTaken: 1,
          },
          {
            id: 'p2',
            name: 'Linh',
            isBot: true,
            personality: 'balanced' as const,
            token: 'car' as const,
            color: '#3b82f6',
            position: 5,
            cash: 1500,
            inJail: false,
            jailTurns: 0,
            jailFreeCards: 0,
            bankrupt: false,
            turnsTaken: 1,
          },
        ],
        properties: {
          '14': { ownerId: 'p1', houses: 0, mortgaged: false },
          '15': { ownerId: 'p1', houses: 0, mortgaged: false },
        },
        bankHouses: 32,
        bankHotels: 12,
        chanceDeck: ['ch_go'],
        chestDeck: ['cc_go'],
        auction: null,
        pendingDebt: null,
        pendingTrade: null,
        winnerId: null,
        rentOverride: null,
        houseRules: {
          fastMode: false,
          freeParkingJackpot: false,
          doubleGoOnExactLand: false,
          maxTurns: null,
        },
        freeParkingPool: 0,
        tradeProposedThisTurn: false,
        stats: {
          rentCollectedByPlayer: {},
          rentPaidByPlayer: {},
          rentEarnedByTile: {},
          propertiesBoughtByPlayer: {},
        },
      };
      window.__BIL_DEBUG__?.setState(s);
    });
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    // Buy button should initially be disabled ($250 < $400)
    await expect(page.getByTestId('buy-property-btn')).toBeDisabled();

    // Open Property Manager during AWAITING_BUY_DECISION and mortgage tiles 14 & 15
    await page.getByTestId('manage-props-btn').click();
    await page.getByTestId('mortgage-tile-14').click();
    await expect(page.getByTestId('unmortgage-tile-14')).toBeVisible();
    await page.getByTestId('mortgage-tile-15').click();
    await page.keyboard.press('Escape');

    // Now p1 has $250 + $80 + $100 = $430 -> Buy button is enabled!
    await expect(page.getByTestId('buy-property-btn')).toBeEnabled();
    await page.getByTestId('buy-property-btn').click();

    // Now in POST_ROLL, unmortgage tile 15 (cost $110? Wait: $430 - $400 = $30, so unmortgage is disabled due to insufficient cash)
    await page.getByTestId('manage-props-btn').click();
    await expect(page.getByTestId('unmortgage-tile-15')).toBeDisabled();

    expect(errors).toEqual([]);
  });

  test('proposes trade, bot accepts/rejects, and resets stale state on reopen', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();

    // Use midgame-hotels (p1 has $1850 and owns tile 5, p4 owns tile 37 unmortgaged with 0 houses)
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('midgame-hotels');
      window.__BIL_DEBUG__?.waitForIdle();
    });

    // Open Trade modal
    await page.getByTestId('trade-btn').click();
    await expect(page.getByTestId('trade-propose-btn')).toBeDisabled();

    // Select partner p4 (Vy, conservative, owns darkBlue pair 37+39, tile 37 strategic value ~458) and offer $500 for tile 37
    await page.getByTestId('trade-partner-p4').click();
    await page.getByTestId('trade-offer-cash').fill('500');
    await page.getByTestId('trade-request-tile-37').click();
    await expect(page.getByTestId('trade-propose-btn')).toBeEnabled();
    await page.getByTestId('trade-propose-btn').click();

    // Wait for Bot p4 to accept trade -> banner appears
    await expect(page.getByText('Giao dịch thành công!')).toBeVisible({ timeout: 5000 });

    // Reopen TradeModal: verify offerCash was reset to 0 and propose button is disabled again
    await page.getByTestId('trade-btn').click();
    await expect(page.getByTestId('trade-offer-cash')).toHaveValue('0');
    await expect(page.getByTestId('trade-propose-btn')).toBeDisabled();

    // Propose an unfair trade to p4 ($10 for tile 39) -> Bot rejects
    await page.getByTestId('trade-partner-p4').click();
    await page.getByTestId('trade-offer-cash').fill('10');
    await page.getByTestId('trade-request-tile-39').click();
    await page.getByTestId('trade-propose-btn').click();
    await expect(page.getByText('Đề nghị giao dịch bị từ chối.')).toBeVisible({ timeout: 5000 });

    expect(errors).toEqual([]);
  });
});
