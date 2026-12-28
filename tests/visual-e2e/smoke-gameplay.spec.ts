import { expect, test } from '@playwright/test';

test.describe('Smoke Gameplay E2E', () => {
  test('launches lobby, starts Vietnam game, plays a turn, toggles language, switches to International', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await expect(page.getByTestId('start-game-btn')).toBeVisible({ timeout: 15_000 });

    // Start Vietnam game
    await page.getByTestId('map-option-vietnam').click();
    await page.getByTestId('start-game-btn').click();

    // Verify 3D canvas mounted with non-zero box
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
    await expect(async () => {
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(200);
      expect(box!.height).toBeGreaterThan(200);
    }).toPass({ timeout: 5000 });

    // Roll dice
    await page.getByTestId('roll-dice-btn').click();
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    // Dismiss Chance/Chest card overlay if drawn
    const dismissCardBtn = page.getByRole('button', { name: /Tiếp Tục|Continue/i });
    if (await dismissCardBtn.isVisible().catch(() => false)) {
      await dismissCardBtn.click();
    }

    // Toggle language VI -> EN -> VI
    const langBtn = page.getByTestId('toggle-lang-btn');
    await langBtn.click();
    await expect(langBtn).toHaveText('en');
    await langBtn.click();
    await expect(langBtn).toHaveText('vi');

    // Back to lobby (with confirmation dialog) and launch International
    await page.getByTestId('back-lobby-btn').click();
    await page.getByTestId('confirm-modal-confirm').click();
    await page.getByTestId('map-option-international').click();
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    expect(errors).toEqual([]);
  });
});
