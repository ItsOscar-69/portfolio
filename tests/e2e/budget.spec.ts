import zlib from 'node:zlib';
import { test, expect } from './fixtures.ts';
import type { Page, Response } from '@playwright/test';

// Spec §8.1: "Initial JS is under 250 KB gzipped, excluding three.js, the stage and the effects, which load after
// first paint."
const BUDGET = 250 * 1024;
// A string from three's own source (its duplicate-import warning); minifiers keep string literals.
const THREE_MARKER = 'WARNING: Multiple instances of Three.js being imported.';

type Script = { url: string; gzipped: number; hasThree: boolean };

// Records every JavaScript response from now on; `done()` waits for the bodies and returns them.
function recordScripts(page: Page) {
  const pending: Promise<Script>[] = [];
  const onResponse = (res: Response) => {
    const type = res.headers()['content-type'] ?? '';
    if (!/javascript/.test(type) && !new URL(res.url()).pathname.endsWith('.js')) return;
    pending.push(res.body().then(
      (b) => ({ url: res.url(), gzipped: zlib.gzipSync(b).length, hasThree: b.includes(THREE_MARKER) }),
      () => ({ url: res.url(), gzipped: 0, hasThree: false }),
    ));
  };
  page.on('response', onResponse);
  return { done: async () => { page.off('response', onResponse); return Promise.all(pending); } };
}

const total = (scripts: Script[]) => scripts.reduce((sum, s) => sum + s.gzipped, 0);

test.describe('script budget', () => {
  test.describe('reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });
    test('initial JavaScript is under 250 KB gzipped', async ({ page }, testInfo) => {
      const rec = recordScripts(page);
      await page.goto('');
      await page.waitForLoadState('networkidle');
      const scripts = await rec.done();
      await testInfo.attach('gzipped-bytes.txt', { body: String(total(scripts)), contentType: 'text/plain' });
      expect(total(scripts)).toBeGreaterThan(0);
      expect(total(scripts)).toBeLessThanOrEqual(BUDGET);
      expect(scripts.filter((s) => s.hasThree).map((s) => s.url), 'three.js under reduced motion').toEqual([]);
    });
  });

  test('three.js loads only after first paint', async ({ page }, testInfo) => {
    const rec = recordScripts(page);
    await page.goto('', { waitUntil: 'load' });
    // Stop recording at `load`, then record again until the stage is live.
    const beforeLoad = await rec.done();
    const later = recordScripts(page);
    await expect(page.locator('html')).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
    const afterLoad = await later.done();
    await testInfo.attach('gzipped-bytes.txt', { body: `before load: ${total(beforeLoad)}\nafter load, up to live: ${total(afterLoad)}`, contentType: 'text/plain' });

    expect(total(beforeLoad)).toBeGreaterThan(0);
    expect(total(beforeLoad)).toBeLessThanOrEqual(BUDGET);
    expect(beforeLoad.filter((s) => s.hasThree).map((s) => s.url), 'three.js before load').toEqual([]);
    expect(afterLoad.filter((s) => s.hasThree).length, 'three.js after load').toBeGreaterThan(0);
  });
});
