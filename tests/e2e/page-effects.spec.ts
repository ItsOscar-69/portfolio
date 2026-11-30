import { test, expect } from './fixtures.ts';
import type { Page, Route } from '@playwright/test';
import { TERMS, TERMS_INTRO } from '../../src/content/halcyon-terms.ts';
import { violations } from './axe.ts';

// Decrypt Reveal on the HALCYON terms, run with HTML-in-canvas on (html-in-canvas), forced off (no-html-in-canvas) and
// as this Chromium ships it (default, off on the Pi's Chromium 149). Under Playwright the GPU is SwiftShader, so a
// test that mounts the effect gets more time.
const HALCYON = 'projects/halcyon-somatics/';
const terms = (page: Page) => page.getByTestId('halcyon-terms');
const host = (page: Page) => page.getByTestId('decrypt-host');
const list = (page: Page) => host(page).locator('ol');
const LOGGED = 'Decrypt Reveal'; // how the host names the effect in its console.error
const CHUNKS = '**/_next/static/chunks/**';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

// The terms are near the bottom, so the host waits until they come within a screen of the viewport.
async function toTerms(page: Page) {
  await host(page).scrollIntoViewIfNeeded({ timeout: 15_000 });
}

// Holds the chunk that carries Canvas UI's DecryptReveal (picked out by a string minifying keeps) until release() lets
// it through or fail() aborts it. Every other chunk goes through, so a client-side navigation works while it is held.
async function holdEffectChunk(page: Page) {
  let open: (through: boolean) => void = () => {};
  const gate = new Promise<boolean>((resolve) => { open = resolve; });
  let held = 0;
  await page.route(CHUNKS, async (route: Route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes('DecryptReveal shader error')) {
      held += 1;
      if (!(await gate)) return route.abort();
    }
    await route.fulfill({ response, body });
  });
  return { release: () => open(true), fail: () => open(false), held: () => held };
}

test('the HALCYON terms are real text', async ({ page }) => {
  await page.goto(HALCYON);
  await expect(terms(page).getByRole('heading', { level: 3 })).toHaveText('Terms of installation');
  await expect(terms(page).locator('p').first()).toHaveText(TERMS_INTRO);
  const items = terms(page).locator('ol > li');
  await expect(items).toHaveCount(12);
  await expect(items).toHaveText(TERMS.map((t) => `${t.num} ${t.text}`));
  await expect(items.locator('span').first()).toHaveText('§01');
  await expect(items.last().locator('span')).toHaveText('§12');
});

test('Decrypt Reveal mounts on the terms', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(HALCYON);
  await toTerms(page);
  await expect(host(page)).toHaveAttribute('data-page-effect', 'ready', { timeout: 120_000 });
  // With HTML-in-canvas the terms are drawn through a canvas; without it they stay plain HTML under the effect's canvas.
  if (testInfo.project.name === 'html-in-canvas') await expect(host(page).locator('canvas ol')).toHaveCount(1);
  else await expect(host(page).locator('canvas ol')).toHaveCount(0);
  await expect(list(page)).toBeVisible();
  expect(await violations(page)).toEqual([]);
  expect(errors).toEqual([]);

  // Leaving by "All projects" lets the effect's WebGL2 context go.
  await host(page).evaluate((el) => {
    const contexts = [...el.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).filter((c) => c !== null);
    (window as unknown as { __effectContexts: WebGL2RenderingContext[] }).__effectContexts = contexts;
  });
  expect(await page.evaluate(() => (window as unknown as { __effectContexts: unknown[] }).__effectContexts.length)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.locator('#opening')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __effectContexts: WebGL2RenderingContext[] }).__effectContexts.every((c) => c.isContextLost())), {
    message: "the effect's WebGL2 context was released on leaving",
    timeout: 10_000,
  }).toBe(true);
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('reduced motion leaves the terms plain', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'off');
    await expect(host(page).locator('canvas')).toHaveCount(0);
    await expect(list(page)).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('without WebGL the terms stay plain', async ({ page }) => {
  // The live HALCYON page in the iframe keeps its own WebGL; only the project page loses it.
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : get.call(this, type, ...(rest as []));
    } as typeof get;
  });
  const errors = watchErrors(page);
  await page.goto(HALCYON);
  await toTerms(page);
  await expect(host(page)).toHaveAttribute('data-page-effect', 'off');
  await expect(host(page).locator('canvas')).toHaveCount(0);
  await expect(list(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('an effect that throws', () => {
  // Canvas UI makes its WebGL2 context, then throws while it sets up (only in the project page, not the iframe).
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (window.top !== window) return;
      const made: WebGL2RenderingContext[] = [];
      (window as unknown as { __made: WebGL2RenderingContext[] }).__made = made;
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        const ctx = get.call(this, type, ...(rest as []));
        if (type === 'webgl2' && ctx) made.push(ctx as WebGL2RenderingContext);
        return ctx;
      } as typeof get;
      WebGL2RenderingContext.prototype.createBuffer = () => { throw new Error('createBuffer refused by the test'); };
    });
  });

  test('leaves the terms and lets its context go', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'failed', { timeout: 60_000 });
    await expect(host(page).locator('canvas')).toHaveCount(0);
    await expect(list(page)).toBeVisible();
    expect(errors.filter((e) => e.includes(LOGGED))).toHaveLength(1);
    // Every WebGL2 context made on the page (the host's check and the effect's) is lost, without leaving the page.
    await expect.poll(() => page.evaluate(() => {
      const made = (window as unknown as { __made: WebGL2RenderingContext[] }).__made;
      return made.length > 1 && made.every((c) => c.isContextLost());
    }), { message: "the effect's WebGL2 context was released", timeout: 10_000 }).toBe(true);
  });
});

test.describe('a failing or cut-off load', () => {
  test.use({ strictNetwork: false }); // the aborted and held chunks are the point

  test('a Canvas UI chunk that fails to load leaves the terms', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    // Chunk names are hashed, so every later chunk fails: the effect's, and the home page's that the links prefetch.
    await page.route(CHUNKS, (route) => route.abort());
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'failed');
    await expect(list(page)).toBeVisible();
    // The aborted requests log their own errors; the host logs one that names the effect.
    expect(errors.filter((e) => e.includes(LOGGED))).toHaveLength(1);
  });

  test('a chunk that never arrives leaves the terms after 10 s', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    const chunk = await holdEffectChunk(page);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'loading');
    await expect.poll(() => chunk.held(), { message: "the effect's chunk is held" }).toBe(1);
    await expect(list(page)).toBeVisible(); // the plain terms stay while it loads
    await expect(host(page)).toHaveAttribute('data-page-effect', 'failed', { timeout: 15_000 });
    await expect(list(page)).toBeVisible();
    expect(errors.filter((e) => e.includes(LOGGED))).toHaveLength(1);
    chunk.release();
  });

  test('a reload while the effect loads is silent', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    await page.route(CHUNKS, () => {}); // held open: still loading when the page reloads
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'loading');
    await expect(list(page)).toBeVisible();
    // Released before the reload, or the new page's chunks are held too and its load never finishes.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.reload();
    await expect(host(page)).toBeAttached();
    expect(errors.filter((e) => e.includes(LOGGED))).toEqual([]);
  });

  // A real reload here never lets the old page report the cut-off chunk, so the test above passes with or without the
  // pagehide rule. This one plays the reload's order by hand: pagehide, then the chunk is cut off.
  test('a chunk cut off after pagehide reports nothing', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    const chunk = await holdEffectChunk(page);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'loading');
    await expect.poll(() => chunk.held(), { message: "the effect's chunk is held" }).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    chunk.fail();
    await page.waitForTimeout(12_000); // longer than the host's 10 s watchdog
    expect(errors.filter((e) => e.includes(LOGGED))).toEqual([]);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'loading'); // no status is set either
    await expect(list(page)).toBeVisible();
  });

  test('leaving by "All projects" while the effect loads is silent', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    const chunk = await holdEffectChunk(page);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'loading');
    await expect.poll(() => chunk.held(), { message: "the effect's chunk is held" }).toBe(1);
    await expect(list(page)).toBeVisible();
    expect(errors).toEqual([]);

    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('#opening')).toBeVisible(); // home, with the effect's chunk still held
    chunk.release();
    await page.waitForTimeout(12_000); // longer than the host's 10 s watchdog
    expect(errors).toEqual([]);
  });
});
