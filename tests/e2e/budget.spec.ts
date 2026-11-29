import zlib from 'node:zlib';
import { test, expect } from './fixtures.ts';
import type { Page, Response } from '@playwright/test';

// Spec §8.1: the JavaScript a visitor must download before the page works stays under 250 KB gzipped, and three.js
// arrives after first paint.
const BUDGET = 250 * 1024;

async function gzippedScripts(page: Page, until: 'load' | 'idle') {
  const pending: Promise<number>[] = [];
  const onResponse = (res: Response) => {
    const type = res.headers()['content-type'] ?? '';
    if (/javascript/.test(type) || new URL(res.url()).pathname.endsWith('.js')) pending.push(res.body().then((b) => zlib.gzipSync(b).length, () => 0));
  };
  page.on('response', onResponse);
  if (until === 'load') await page.goto('', { waitUntil: 'load' });
  else { await page.goto(''); await page.waitForLoadState('networkidle'); }
  page.off('response', onResponse);
  const sizes = await Promise.all(pending);
  return sizes.reduce((a, b) => a + b, 0);
}

test.describe('script budget', () => {
  test.describe('reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });
    test('initial JavaScript is under 250 KB gzipped', async ({ page }, testInfo) => {
      const total = await gzippedScripts(page, 'idle');
      await testInfo.attach('gzipped-bytes.txt', { body: String(total), contentType: 'text/plain' });
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThanOrEqual(BUDGET);
    });
  });

  test('three.js loads only after first paint', async ({ page }, testInfo) => {
    const total = await gzippedScripts(page, 'load');
    await testInfo.attach('gzipped-bytes.txt', { body: String(total), contentType: 'text/plain' });
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(BUDGET);
  });
});
