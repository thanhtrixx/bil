import { expect, test } from '@playwright/test';

test.describe('WebGL Performance Budget & GPU Leak Gate', () => {
  test('enforces drawCalls <= 90, triangles <= 160k, 0 WebGL errors, and bounded GPU memory across map switches', async ({
    page,
  }) => {
    // 9 quality×scenario renders plus 6 map switches run on software SwiftShader in CI.
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/games/monopoly');
    await page.getByTestId('start-game-btn').click();
    await expect(page.locator('canvas')).toBeVisible();

    for (const quality of ['low', 'medium', 'high'] as const) {
      for (const scenario of [
        'overview-vietnam',
        'overview-international',
        'midgame-hotels',
      ] as const) {
        await page.evaluate(
          ({ q, s }) => {
            window.__BIL_DEBUG__?.setQuality(q);
            window.__BIL_DEBUG__?.loadScenario(s);
            window.__BIL_DEBUG__?.setCamera('overview');
          },
          { q: quality, s: scenario },
        );
        await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
        const stats = await page.evaluate(() => window.__BIL_DEBUG__?.getPerfStats());
        expect(stats).toBeDefined();
        expect(stats!.drawCalls).toBeGreaterThan(0);
        expect(stats!.drawCalls).toBeLessThanOrEqual(90);
        expect(stats!.triangles).toBeLessThanOrEqual(160_000);
      }
    }

    // GPU Memory Leak Gate across 6 map switches
    await page.evaluate(() => {
      window.__BIL_DEBUG__?.setQuality('medium');
      window.__BIL_DEBUG__?.loadScenario('overview-vietnam');
    });
    await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
    const baseline = await page.evaluate(() => window.__BIL_DEBUG__?.getPerfStats());

    for (let i = 0; i < 6; i++) {
      const s = i % 2 === 0 ? ('overview-international' as const) : ('overview-vietnam' as const);
      await page.evaluate((sc) => window.__BIL_DEBUG__?.loadScenario(sc), s);
      await page.evaluate(() => window.__BIL_DEBUG__?.waitForIdle());
    }
    const afterSwitches = await page.evaluate(() => window.__BIL_DEBUG__?.getPerfStats());

    expect(afterSwitches!.geometries - baseline!.geometries).toBeLessThanOrEqual(10);
    expect(afterSwitches!.textures - baseline!.textures).toBeLessThanOrEqual(10);
    expect(errors).toEqual([]);
  });
});
