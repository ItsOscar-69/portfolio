import { test, expect } from '@playwright/test';

test('HTML-in-canvas is available when switched on', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'html-in-canvas', 'runs only in the html-in-canvas project');
  await page.goto('./');
  // The API is too new for the TypeScript DOM types, so it is read through prototype objects typed as records.
  const available = await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>;
    const canvas = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
    return typeof ctx.drawElementImage === 'function' && typeof canvas.requestPaint === 'function';
  });
  expect(available).toBe(true);
});
