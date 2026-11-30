import zlib from 'node:zlib';
import { test, expect } from './fixtures.ts';
import type { Page, Response } from '@playwright/test';
import { projects } from '../../src/content/projects.ts';

// Spec §8.1: "Initial JS is under 250 KB gzipped, excluding three.js, the stage and the effects, which load after
// first paint."
const BUDGET = 250 * 1024;
// A string from three's own source (its duplicate-import warning); minifiers keep string literals.
const THREE_MARKER = 'WARNING: Multiple instances of Three.js being imported.';

// A string from each page effect's own chunk that minifying keeps (page-effects.spec.ts picks chunks the same way).
const EFFECT_MARKER: Record<string, string> = {
  'decrypt-reveal': 'DecryptReveal shader error',
  'peel': 'Peel shader error',
  'ascii-sweep': 'Unknown shader error', // the shared shader helper, which only the Sweep's chunk carries
};

type Script = { url: string; gzipped: number; hasThree: boolean; effects: string[] };

// Records every JavaScript response from now on; `done()` waits for the bodies and returns them.
function recordScripts(page: Page) {
  const pending: Promise<Script>[] = [];
  const onResponse = (res: Response) => {
    const type = res.headers()['content-type'] ?? '';
    if (!/javascript/.test(type) && !new URL(res.url()).pathname.endsWith('.js')) return;
    pending.push(res.body().then(
      (b) => ({ url: res.url(), gzipped: zlib.gzipSync(b).length, hasThree: b.includes(THREE_MARKER), effects: Object.keys(EFFECT_MARKER).filter((k) => b.includes(EFFECT_MARKER[k])) }),
      () => ({ url: res.url(), gzipped: 0, hasThree: false, effects: [] }),
    ));
  };
  page.on('response', onResponse);
  return { done: async () => { page.off('response', onResponse); return Promise.all(pending); } };
}

// Bytes of every image response from now on (ruling M3-R26: attached for milestone 4's image bar, never asserted).
function recordImages(page: Page) {
  const pending: Promise<number>[] = [];
  const onResponse = (res: Response) => {
    if (!/^image\//.test(res.headers()['content-type'] ?? '')) return;
    pending.push(res.body().then((b) => b.length, () => 0));
  };
  page.on('response', onResponse);
  return { done: async () => { page.off('response', onResponse); return (await Promise.all(pending)).reduce((a, b) => a + b, 0); } };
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

  test.describe('project pages', () => {
    test.describe('reduced motion', () => {
      test.use({ contextOptions: { reducedMotion: 'reduce' } });
      for (const p of projects) {
        test(`initial JavaScript is under 250 KB gzipped on ${p.id}`, async ({ page }, testInfo) => {
          const rec = recordScripts(page);
          await page.goto(`projects/${p.id}/`);
          await page.waitForLoadState('networkidle');
          const scripts = await rec.done();
          await testInfo.attach('gzipped-bytes.txt', { body: String(total(scripts)), contentType: 'text/plain' });
          expect(total(scripts)).toBeGreaterThan(0);
          expect(total(scripts)).toBeLessThanOrEqual(BUDGET);
          expect(scripts.filter((s) => s.hasThree).map((s) => s.url), 'three.js under reduced motion').toEqual([]);
        });
      }
    });

    for (const p of projects) {
      test(`${p.id}: three.js and the demo's chunk wait until it nears the screen`, async ({ page }, testInfo) => {
        test.setTimeout(240_000); // the demo and effect mount under SwiftShader
        const rec = recordScripts(page);
        const images = recordImages(page);
        await page.goto(`projects/${p.id}/`, { waitUntil: 'load' });
        const beforeLoad = await rec.done();
        const imageBytes = await images.done();
        const hosts = page.locator('[data-demo], [data-page-effect]');
        const status = () => hosts.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.demo ?? (e as HTMLElement).dataset.pageEffect));
        // The hosts start waiting, so for now nothing of theirs has loaded: no three.js and no effect chunk.
        expect((await status()).every((s) => s === 'waiting'), `hosts at load: ${await status()}`).toBe(true);
        const idle = recordScripts(page);
        await page.waitForTimeout(1500);
        const stillWaiting = await idle.done();
        expect(beforeLoad.concat(stillWaiting).filter((s) => s.hasThree).map((s) => s.url), 'three.js before a demo is near').toEqual([]);
        expect(beforeLoad.concat(stillWaiting).filter((s) => s.effects.length).map((s) => s.url), 'an effect chunk before it is near').toEqual([]);
        // Bring every host near; each one leaves waiting and loading.
        const later = recordScripts(page);
        for (const host of await hosts.all()) await host.scrollIntoViewIfNeeded();
        await expect.poll(async () => (await status()).filter((s) => s === 'waiting' || s === 'loading'), { timeout: 120_000 }).toEqual([]);
        const afterLoad = await later.done();
        const hostCount = (await status()).length;
        const bytes = total(beforeLoad);
        await testInfo.attach('bytes.txt', { body: `JS before load (gzipped): ${bytes}\nJS after, once the demos and effects are near: ${total(afterLoad)}\nimages before load: ${imageBytes}\nhosts: ${hostCount}`, contentType: 'text/plain' });
        expect(bytes).toBeGreaterThan(0);
        expect(bytes).toBeLessThanOrEqual(BUDGET);
        if (p.pageEffect && p.pageEffect !== 'none') expect(afterLoad.some((s) => s.effects.includes(p.pageEffect!)), 'the effect chunk once it is near').toBe(true);
        if (await page.locator('[data-demo]').count()) expect(afterLoad.filter((s) => s.hasThree).length, 'three.js once a demo is near').toBeGreaterThan(0);
      });
    }
  });
});
