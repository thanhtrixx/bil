import { expect, test } from '@playwright/test';

test.describe('Save / Load & Import / Delete E2E', () => {
  test('quick-saves to Slot 1, reloads page, loads Slot 1 from Lobby, and verifies canvas & roster', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('start-game-btn')).toBeVisible();

    // Start a game from Lobby
    await page.getByTestId('start-game-btn').click();
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    // Quick Save (writes to slot-1)
    await page.getByTestId('quick-save-btn').click();

    // Reload page and return to Lobby
    await page.reload();
    await expect(page.getByTestId('lobby-saveload-btn')).toBeVisible();

    // Open Save/Load modal from Lobby and load Slot 1
    await page.getByTestId('lobby-saveload-btn').click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();

    const slot1Row = dialog
      .locator('div.rounded-xl')
      .filter({ hasText: 'Slot 1' })
      .first();
    await expect(slot1Row).toBeVisible();
    await slot1Row.getByRole('button', { name: /^(Tải|Load)$/ }).click();

    // Verify 3D canvas & player roster load cleanly
    await expect(canvas).toBeVisible();
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
    await expect(page.getByText('Minh')).toBeVisible();
    await expect(page.getByText('Linh (Bot)')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('deletes a save slot and handles invalid JSON import without crashing', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());

    // Quick Save to Slot 1, then open Save/Load modal
    await page.getByTestId('quick-save-btn').click();
    await page.getByTestId('open-saveload-btn').click();

    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();

    // Delete Slot 1
    const slot1Row = dialog
      .locator('div.rounded-xl')
      .filter({ hasText: 'Slot 1' })
      .first();
    await slot1Row.getByRole('button', { name: /^(Xoá|Delete)$/ }).click();

    // Slot 1 should now be empty (no Load/Delete buttons)
    const emptySlot1Row = dialog
      .locator('div.rounded-xl')
      .filter({ hasText: /^(Ô lưu 1|Slot 1)/ })
      .first();
    await expect(
      emptySlot1Row.getByRole('button', { name: /^(Tải|Load)$/ }),
    ).toHaveCount(0);

    // Import invalid JSON syntax
    const textarea = dialog.locator('textarea');
    await textarea.fill('{not-valid-json');
    await dialog.getByRole('button', { name: /^(Nhập Bản Lưu|Import Save)$/ }).click();
    await expect(
      dialog.getByText(/Dữ liệu JSON không hợp lệ|Invalid JSON/),
    ).toBeVisible();

    // Import valid JSON with invalid save schema
    await textarea.fill('{"foo": "bar"}');
    await dialog.getByRole('button', { name: /^(Nhập Bản Lưu|Import Save)$/ }).click();
    await expect(
      dialog.getByText(/Dữ liệu JSON không hợp lệ|Invalid JSON|Invalid|không hợp lệ/i),
    ).toBeVisible();

    expect(errors).toEqual([]);
  });
});
