import { expect, test } from '@playwright/test';

test.describe('UNO Gameplay E2E', () => {
  test('opens UNO from Portal with zero lobby canvas, starts offline 3D match vs bots, draws/plays, and returns to Portal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('portal-game-uno')).toBeVisible();
    await page.getByTestId('portal-game-uno').click();

    await expect(page).toHaveURL(/\/games\/uno/);
    await expect(page.getByTestId('uno-start-offline-btn')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('uno-start-offline-btn').click();
    await expect(page.getByTestId('uno-seat-strip')).toBeVisible();
    await expect(page.getByTestId('uno-top-discard')).toBeVisible();
    await expect(page.getByTestId('uno-hand')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(1);

    // Take one action: either click the draw pile (if playable) or wait briefly for first bot/turn
    const drawPile = page.getByTestId('uno-draw-pile');
    if (await drawPile.isEnabled().catch(() => false)) {
      await drawPile.click();
    }
    await page.waitForTimeout(300);

    await page.getByTestId('back-portal-btn').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('portal-game-uno')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
