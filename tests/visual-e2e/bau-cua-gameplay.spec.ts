import { expect, test } from '@playwright/test';

test.describe('Bau Cua Gameplay E2E', () => {
  test('opens Bau Cua from Portal, mounts 3D table on start, places bets, clears, locks, reveals 3 dice, and returns to Portal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('portal-game-bau-cua')).toBeVisible();
    await page.getByTestId('portal-game-bau-cua').click();

    await expect(page).toHaveURL(/\/games\/bau-cua/);
    await expect(page.getByTestId('bau-cua-start-offline-btn')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('bau-cua-start-offline-btn').click();
    await expect(page.getByTestId('bau-cua-seat-strip')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect(page.getByTestId('bau-cua-mat-bau')).toBeVisible();

    await page.getByTestId('bau-cua-mat-bau').click();
    await expect(page.getByTestId('bau-cua-clear-btn')).toBeEnabled();
    await page.getByTestId('bau-cua-clear-btn').click();
    await expect(page.getByTestId('bau-cua-clear-btn')).toBeDisabled();

    await page.getByTestId('bau-cua-mat-bau').click();
    await page.getByTestId('bau-cua-lock-btn').click();

    await expect(page.getByTestId('bau-cua-dice-tray')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('bau-cua-next-round-btn')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('bau-cua-next-round-btn').click();
    await expect(page.getByTestId('bau-cua-lock-btn')).toBeVisible();

    await page.getByTestId('back-portal-btn').click();
    await expect(page).toHaveURL(/\/$/);
    expect(errors).toEqual([]);
  });
});
