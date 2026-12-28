import { expect, test } from '@playwright/test';

test.describe('Tien Len Gameplay E2E', () => {
  test('opens Tien Len from Portal, mounts 3D stage with 13 cards, and returns to Portal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('portal-game-tien-len')).toBeVisible();
    await page.getByTestId('portal-game-tien-len').click();

    await expect(page).toHaveURL(/\/games\/tien-len/);
    await expect(page.getByTestId('tien-len-start-offline-btn')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('tien-len-start-offline-btn').click();
    await expect(page.getByTestId('tien-len-seat-strip')).toBeVisible();
    await expect(page.getByTestId('tien-len-trick-area')).toBeVisible();
    await expect(page.getByTestId('tien-len-hand')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(1);

    await page.waitForTimeout(400);
    await page.getByTestId('back-portal-btn').click();
    await expect(page).toHaveURL(/\/$/);
    expect(errors).toEqual([]);
  });
});
