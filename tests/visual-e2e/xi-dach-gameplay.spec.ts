import { expect, test } from '@playwright/test';

test.describe('Xi Dach Gameplay E2E', () => {
  test('opens Xi Dach from Portal with 3D table stage, places bet, locks round, deals cards, and returns to Portal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('portal-game-xi-dach')).toBeVisible();
    await page.getByTestId('portal-game-xi-dach').click();

    await expect(page).toHaveURL(/\/games\/xi-dach/);
    await expect(page.getByTestId('xi-dach-start-offline-btn')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('xi-dach-start-offline-btn').click();
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect(page.getByTestId('xi-dach-seat-strip')).toBeVisible();
    await expect(page.getByTestId('xi-dach-bet-btn')).toBeVisible();
    await page.getByTestId('xi-dach-bet-btn').click();
    await page.getByTestId('xi-dach-lock-btn').click();

    await expect(page.getByTestId('xi-dach-dealer-hand')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(400);

    await page.getByTestId('back-portal-btn').click();
    await expect(page).toHaveURL(/\/$/);
    expect(errors).toEqual([]);
  });
});
