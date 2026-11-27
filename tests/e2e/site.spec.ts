import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';

const PAGES = ['', 'projects/halcyon-somatics/', 'projects/ascii-mirror/', 'projects/pico-light-show/', 'projects/dead-tired/', 'halcyon/'];

// Lazy pictures, the HALCYON iframe and the Canvas UI effects only load near the viewport, so walk to the bottom first.
async function scrollToBottom(page: Page) {
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(200);
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1500);
  await page.waitForLoadState('networkidle');
}

for (const path of PAGES) {
  test(`/${path} loads with no errors, no bad responses and no third-party requests`, async ({ page, outsideRequests, badResponses }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const response = await page.goto(`./${path}`, { waitUntil: 'networkidle' });
    await scrollToBottom(page);
    expect(response?.status()).toBe(200);
    expect(outsideRequests).toEqual([]);
    expect(badResponses).toEqual([]);
    expect(errors).toEqual([]);
    await expect(page.locator('h1').first()).toBeVisible();
  });
}
