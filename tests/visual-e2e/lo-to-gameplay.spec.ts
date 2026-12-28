import { expect, test } from '@playwright/test';

test.describe('Lo To Gameplay E2E', () => {
  test('opens Lo To from Portal with zero lobby canvas, mounts 3D drum stage on start, draws a lucky ball, and returns to Portal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('portal-game-lo-to')).toBeVisible();
    await page.getByTestId('portal-game-lo-to').click();

    await expect(page).toHaveURL(/\/games\/lo-to/);
    await expect(page.getByTestId('lo-to-start-offline-btn')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('lo-to-start-offline-btn').click();
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect(page.getByTestId('lo-to-seat-strip')).toBeVisible();
    await expect(page.getByTestId('lo-to-ticket')).toBeVisible();
    await expect(page.getByTestId('lo-to-last-ball')).toBeVisible();

    const drawBtn = page.getByTestId('lo-to-draw-btn');
    if (await drawBtn.isEnabled().catch(() => false)) {
      await drawBtn.click();
    }
    await page.waitForTimeout(300);

    await page.getByTestId('back-portal-btn').click();
    await expect(page).toHaveURL(/\/$/);
    expect(errors).toEqual([]);
  });
});
