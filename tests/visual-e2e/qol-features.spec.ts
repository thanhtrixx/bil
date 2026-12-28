import { expect, test } from '@playwright/test';

test.describe('PO Quality-of-Life Features: Shortcuts, Debt Assistant, Anti-Spam Trade & Bulk Actions', () => {
  test('supports modal toggle shortcuts, auction % badge & shortcuts, and anti-spam trade lock', async ({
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

    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('midgame-hotels');
    });
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    // 1. Toggle PropertyManager with P open & P close
    await page.keyboard.press('p');
    await expect(page.getByTestId('prop-manager-cash')).toBeVisible();
    await page.keyboard.press('p');
    await expect(page.getByTestId('prop-manager-cash')).toBeHidden();

    // 2. Toggle Activity Log with L open & L close
    await page.keyboard.press('l');
    await expect(page.getByTestId('activity-log-list')).toBeVisible();
    await page.keyboard.press('l');
    await expect(page.getByTestId('activity-log-list')).toBeHidden();

    // 3. Toggle Rules with ? open & ? close
    await page.keyboard.press('?');
    await expect(page.locator('dialog[open]')).toBeVisible();
    await page.keyboard.press('?');
    await expect(page.locator('dialog[open]')).toBeHidden();

    // 4. Bulk group build (+1 group) & Undo
    await page.keyboard.press('p');
    await expect(page.getByTestId('build-group-brown')).toBeVisible();
    await page.getByTestId('build-group-brown').click();
    await expect(page.getByTestId('build-tile-1')).toContainText('Nâng Khách Sạn');
    await page.getByTestId('prop-undo-btn').click();
    await expect(page.getByTestId('build-tile-1')).not.toContainText('Nâng Khách Sạn');
    await page.keyboard.press('p');

    // 5. Auction % of price badge & X pass shortcut
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('auction-active');
    });
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
    await expect(page.getByTestId('auction-value-pct')).toBeVisible();
    await page.keyboard.press('x');
    await expect(page.getByTestId('auction-value-pct')).toBeHidden();

    // 6. Incoming trade: D ("Không bán ô này") rejects & locks tile
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('trade-modal');
    });
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
    await expect(page.getByTestId('trade-reject-lock-btn')).toBeVisible();
    await page.keyboard.press('d');
    await expect(page.getByTestId('trade-reject-lock-btn')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('resolves debt in 1 click using Smart Debt Assistant and supports Trade Auto-Balance', async ({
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

    // Load bankruptcy-debt (p1 has $1850 cash, owes $2400 -> shortfall $550, plenty of houses/tiles to liquidate)
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.loadScenario('bankruptcy-debt');
    });
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    await page.getByTestId('debt-assistant-btn').click();
    await expect(page.getByTestId('debt-shortfall-badge')).toBeVisible();
    await page.getByTestId('debt-execute-plan-btn').click();

    // Debt settled -> back to POST_ROLL, end turn button visible
    await expect(page.getByTestId('end-turn-btn')).toBeVisible();

    // Open TradeModal -> test Auto-Balance & Bot Likelihood indicator
    await page.getByTestId('trade-btn').click();
    await page.getByTestId('trade-partner-p4').click();
    await page.getByTestId('trade-request-tile-37').click();
    await expect(page.getByTestId('trade-auto-balance-btn')).toBeVisible();
    await page.getByTestId('trade-auto-balance-btn').click();
    await expect(page.getByTestId('trade-bot-likelihood')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
