import { expect, test } from '@playwright/test';

test.describe('UX Enhancements: Rules, Activity Log, Portfolio, Trade, PropertyManager & Lobby', () => {
  test('supports 6P + Bot personality in Lobby, tabbed RulesModal, ActivityLogDrawer, and PlayerPortfolioModal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await expect(page.getByTestId('start-game-btn')).toBeVisible({ timeout: 15_000 });

    // Select 6P and change Bot personality
    await page.getByRole('button', { name: '6P' }).click();
    const botSelect = page.getByTestId('lobby-bot-personality-1');
    await expect(botSelect).toBeVisible();
    await botSelect.selectOption('aggressive');

    // Start game
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    // Load midgame-hotels for rich properties & events
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('midgame-hotels');
      window.__BIL_DEBUG__?.waitForIdle();
    });

    // 1. Open RulesModal and inspect House Rules tab
    await page.getByRole('button', { name: '?' }).click();
    const rulesDialog = page.locator('dialog[open]');
    await expect(rulesDialog).toBeVisible();
    await rulesDialog.getByRole('button', { name: /Luật bàn chơi|House Rules/i }).click();
    await expect(rulesDialog.getByText(/Tiền khởi đầu|Starting Cash/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(rulesDialog).toBeHidden();

    // 2. Open ActivityLogDrawer via toolbar button
    await page.getByTestId('open-log-btn').click();
    const logDialog = page.locator('dialog[open]');
    await expect(logDialog).toBeVisible();
    await expect(logDialog.getByTestId('activity-log-list')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(logDialog).toBeHidden();

    // 3. Click player card p4 to open PlayerPortfolioModal and trigger Quick Trade
    await page.getByTestId('player-card-p4').click();
    const portfolioDialog = page.locator('dialog[open]');
    await expect(portfolioDialog).toBeVisible();
    await portfolioDialog.getByTestId('portfolio-trade-btn').click();

    // 4. TradeModal opens with p4 pre-selected & fairness bar visible
    const tradeDialog = page.locator('dialog[open]');
    await expect(tradeDialog).toBeVisible();
    await tradeDialog.getByRole('button', { name: '+$100' }).first().click();
    await expect(tradeDialog.getByTestId('trade-offer-cash')).toHaveValue('100');
    await expect(tradeDialog.getByTestId('trade-fairness-bar')).toBeVisible();
    await page.keyboard.press('Escape');

    // 5. PropertyManagerModal shows cash and filter tabs
    await page.getByTestId('manage-props-btn').click();
    await expect(page.getByTestId('prop-manager-cash')).toBeVisible();
    await page.getByTestId('prop-filter-monopoly').click();
    await expect(page.getByTestId('build-tile-1')).toBeVisible();
    await page.keyboard.press('Escape');

    expect(errors).toEqual([]);
  });
});
