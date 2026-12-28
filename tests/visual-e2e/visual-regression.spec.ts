import { expect, test } from '@playwright/test';

test.describe('Visual Regression Snapshots', () => {
  test('captures deterministic golden screenshots for Desktop and Mobile', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();

    const isMobile = testInfo.project.name.includes('mobile');

    const scenarios = isMobile
      ? (['overview-vietnam', 'midgame-hotels'] as const)
      : ([
          'overview-vietnam',
          'overview-international',
          'midgame-hotels',
          'auction-active',
          'trade-modal',
          'gameover-summary',
        ] as const);

    for (const scenario of scenarios) {
      await page.evaluate((sc) => {
        window.__BIL_DEBUG__?.setQuality('medium');
        window.__BIL_DEBUG__?.loadScenario(sc);
        window.__BIL_DEBUG__?.setCamera('overview');
      }, scenario);
      await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
      await page.waitForTimeout(150);

      await expect(page).toHaveScreenshot(`${testInfo.project.name}-${scenario}.png`, {
        maxDiffPixelRatio: 0.03,
        timeout: 20_000,
      });
    }

    expect(errors).toEqual([]);
  });
});
