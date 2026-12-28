import { expect, test } from '@playwright/test';

test.describe('Multi-Game Portal Shell E2E', () => {
  test('filters catalog, persists guest profile, lazy-loads Monopoly, and returns to Portal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('portal-game-monopoly')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);

    // Category filtering
    await page.getByTestId('portal-cat-tet').click();
    await expect(page.getByTestId('portal-game-bau-cua')).toBeVisible();
    await expect(page.getByTestId('portal-game-lo-to')).toBeVisible();
    await expect(page.getByTestId('portal-game-monopoly')).toHaveCount(0);

    await page.getByTestId('portal-cat-all').click();
    await expect(page.getByTestId('portal-game-monopoly')).toBeVisible();

    // Guest profile edit + persistence across reload
    await page.getByTestId('portal-profile-btn').click();
    await page.getByTestId('portal-profile-name-input').fill('Lan');
    await page.getByTestId('portal-profile-save-btn').click();
    await expect(page.getByTestId('portal-profile-btn')).toContainText('Lan');

    await page.reload();
    await expect(page.getByTestId('portal-profile-btn')).toContainText('Lan');
    await expect(page.locator('canvas')).toHaveCount(0);

    // Lazy-load Monopoly & return to Portal
    await page.getByTestId('portal-game-monopoly').click();
    await expect(page).toHaveURL(/\/games\/monopoly/);
    await expect(page.getByTestId('start-game-btn')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('back-portal-btn').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page).not.toHaveURL(/\/games\/monopoly/);
    await expect(page.getByTestId('portal-game-monopoly')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});
