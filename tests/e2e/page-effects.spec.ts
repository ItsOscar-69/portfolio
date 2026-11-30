import { test, expect, RELEASE_MS } from './fixtures.ts';
import type { Page, Route } from '@playwright/test';
import { TERMS, TERMS_INTRO } from '../../src/content/halcyon-terms.ts';
import { violations } from './axe.ts';

// The page effects, Decrypt Reveal on the HALCYON terms and Peel on the DEAD TIRED design, run with HTML-in-canvas on (html-in-canvas), forced off (no-html-in-canvas) and
// as the browser ships it (default: off on the Pi's Chromium 149, on in Chrome 157 and later), so a test that depends
// on the API reads its state from the page. Under Playwright the GPU is SwiftShader, so a test that mounts the effect
// gets more time.
const HALCYON = 'projects/halcyon-somatics/';
const terms = (page: Page) => page.getByTestId('halcyon-terms');
const host = (page: Page) => page.getByTestId('decrypt-host');
const list = (page: Page) => host(page).locator('ol');
const LOGGED = 'Decrypt Reveal'; // how the host names the effect in its console.error
const BOUNDARY = `[page-effect] ${LOGGED} failed, so the plain content shows instead.`; // EffectBoundary's message
const WATCHDOG = `[page-effect] ${LOGGED} was still loading after 10 s, so the plain content shows instead.`;
const CHUNKS = '**/_next/static/chunks/**';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

// Whether Canvas UI draws through HTML-in-canvas in this browser, read as its supportsHtmlInCanvas does: both API
// functions exist, and the device isn't Android (isHtmlInCanvasBlocked).
function drawsThroughCanvas(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>;
    const canvas = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
    const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
    const android = platform === 'Android' || /Android/i.test(navigator.userAgent);
    return !android && typeof ctx.drawElementImage === 'function' && typeof canvas.requestPaint === 'function';
  });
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

// Peel on the DEAD TIRED design, and the skeleton toggle beside it (src/demos/PeelDesign.tsx).
const DEAD = 'projects/dead-tired/';
const peelHost = (page: Page) => page.getByTestId('peel-host');
const designView = (page: Page) => page.getByTestId('design-view');
const skeletonView = (page: Page) => page.getByTestId('skeleton-view');
const skeletonToggle = (page: Page) => page.getByRole('button', { name: 'Show the skeleton', exact: true });
const DESIGN = '[aria-label="The finished DEAD TIRED design"]';

// Records each view's own transitionend (propertyName and elapsedTime in ms), so a test can see a whole 400 ms
// opacity transition ran, however SwiftShader times the frames. It returns a function that reads the records so far
// and clears them.
async function watchFades(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __fades: Record<string, string[]> };
    w.__fades = { 'design-view': [], 'skeleton-view': [] };
    for (const id of Object.keys(w.__fades)) {
      const el = document.querySelector(`[data-testid="${id}"]`)!;
      el.addEventListener('transitionend', (e) => {
        const t = e as TransitionEvent;
        if (t.target === el) w.__fades[id].push(`${t.propertyName} ${Math.round(t.elapsedTime * 1000)} ms`);
      });
    }
  });
  return () => page.evaluate(() => {
    const w = window as unknown as { __fades: Record<string, string[]> };
    const seen = JSON.parse(JSON.stringify(w.__fades)) as Record<string, string[]>;
    for (const id of Object.keys(w.__fades)) w.__fades[id] = [];
    return seen;
  });
}
const BOTH_FADED = { 'design-view': ['opacity 400 ms'], 'skeleton-view': ['opacity 400 ms'] };

// ASCII Sweep between the drawing and the photo on the ASCII Mirror page (src/demos/SweepPanels.tsx).
const ASCII = 'projects/ascii-mirror/';
const sweepHost = (page: Page) => page.getByTestId('sweep-host');
const sweepButton = (page: Page, name: string) => sweepHost(page).getByRole('button', { name, exact: true });
const DRAWING = {
  src: /\/projects\/ascii-mirror\/sweep-drawing\.webp$/,
  alt: 'The Pi 5 build drawn in coloured ASCII characters',
  caption: 'The build as ASCII, the way the home page draws it',
};
const PHOTO = {
  src: /\/projects\/ascii-mirror\/pi-side\.webp$/,
  alt: 'The Pi 5 build from the side, with the camera in its printed mount and its ribbon cable looping over the top',
  caption: 'The real build, from the side',
};
// Scrolls so the host's top is `share` of the way down the viewport: 0.85 puts it within a screen (so it loads) but
// well under 60% in view (so it doesn't sweep by itself), with its button, at the top of the host, on screen.
const sweepTopAt = (page: Page, share: number) =>
  sweepHost(page).evaluate((el, s) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * s), share);
const centreSweep = (page: Page) => sweepHost(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
// Canvas UI marks the panel it has swapped out inert (the panel's canvas with HTML-in-canvas, its div without).
const swappedOut = (page: Page, alt: string) => sweepHost(page).locator(`img[alt="${alt}"]`).evaluate((img) => img.closest('[inert]') !== null);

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
  const native = await drawsThroughCanvas(page);
  if (testInfo.project.name === 'html-in-canvas') expect(native, 'HTML-in-canvas is on in this project').toBe(true);
  if (testInfo.project.name === 'no-html-in-canvas') expect(native, 'HTML-in-canvas is off in this project').toBe(false);
  await expect(host(page).locator('canvas ol')).toHaveCount(native ? 1 : 0);
  await expect(list(page)).toBeVisible();
  // toBeVisible() isn't enough: with HTML-in-canvas the list sits in absolutely placed canvases and keeps its own box
  // even when the effect's wrapper collapses to 0 px and nothing is painted. So the host and the effect's output canvas
  // must be as tall as the list.
  const heights = await host(page).evaluate((el) => ({
    host: el.getBoundingClientRect().height,
    list: el.querySelector('ol')!.getBoundingClientRect().height,
    output: [...el.querySelectorAll('canvas[aria-hidden]')].map((c) => c.getBoundingClientRect().height),
  }));
  expect(heights.list, 'the list height').toBeGreaterThan(0);
  expect(heights.host, 'the host height').toBeGreaterThanOrEqual(heights.list - 1);
  expect(heights.output, "the effect's output canvas").toHaveLength(1);
  expect(heights.output[0], "the output canvas's height").toBeGreaterThanOrEqual(heights.list - 1);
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
    timeout: RELEASE_MS,
  }).toBe(true);
});

// Review Focus 2: the toggle is the way to see the skeleton wherever Peel does nothing (no HTML-in-canvas, reduced
// motion, no WebGL), so it is a real button in every browser. axe runs with it pressed and not.
test('the skeleton toggle works in every browser', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(DEAD);
  const toggle = skeletonToggle(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.scrollIntoViewIfNeeded();
  await expect(designView(page)).toHaveCSS('opacity', '1');
  await expect(skeletonView(page)).toHaveCSS('opacity', '0');
  expect(await violations(page), 'axe with the toggle not pressed').toEqual([]);

  // A 400 ms crossfade, each way: both views finish a 400 ms opacity transition (transitionend's elapsedTime), which
  // a swap or a jump wouldn't give, and it starts at once (elapsedTime leaves out a delay, so that is read itself).
  for (const view of [designView(page), skeletonView(page)]) await expect(view).toHaveCSS('transition-delay', '0s');
  const takeFades = await watchFades(page);
  // Both views' records, gathered until each has one.
  const crossfade = async (message: string) => {
    const seen: Record<string, string[]> = { 'design-view': [], 'skeleton-view': [] };
    await expect.poll(async () => {
      for (const [id, ends] of Object.entries(await takeFades())) seen[id].push(...ends);
      return seen;
    }, { message }).toEqual(BOTH_FADED);
  };
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await crossfade('both views crossfade over 400 ms');
  await expect(skeletonView(page), 'the skeleton shows').toHaveCSS('opacity', '1');
  await expect(designView(page), 'the design fades out').toHaveCSS('opacity', '0');
  await expect(designView(page)).toHaveJSProperty('inert', true);
  await expect(skeletonView(page)).toHaveJSProperty('inert', false);
  expect(await violations(page), 'axe with the toggle pressed').toEqual([]);

  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await crossfade('both views crossfade back over 400 ms');
  await expect(designView(page)).toHaveCSS('opacity', '1');
  await expect(skeletonView(page)).toHaveCSS('opacity', '0');
  await expect(skeletonView(page)).toHaveJSProperty('inert', true);
  await expect(designView(page)).toHaveJSProperty('inert', false);
  expect(errors).toEqual([]);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('the skeleton toggle works in every browser, by a tap too', async ({ page }) => {
    await page.goto(DEAD);
    const toggle = skeletonToggle(page);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.scrollIntoViewIfNeeded();
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });
});

test('Peel mounts on the design', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(DEAD);
  await expect(peelHost(page)).toBeAttached();
  await peelHost(page).scrollIntoViewIfNeeded({ timeout: 15_000 });
  await expect(peelHost(page)).toHaveAttribute('data-page-effect', 'ready', { timeout: 120_000 });
  // With HTML-in-canvas the design is drawn through Peel's canvas; without it, it stays plain HTML under Peel's canvas.
  // Peel mounts both canvases either way, so the design's place is what tells them apart.
  const native = await drawsThroughCanvas(page);
  if (testInfo.project.name === 'html-in-canvas') expect(native, 'HTML-in-canvas is on in this project').toBe(true);
  if (testInfo.project.name === 'no-html-in-canvas') expect(native, 'HTML-in-canvas is off in this project').toBe(false);
  await expect(peelHost(page).locator(`canvas ${DESIGN}`)).toHaveCount(native ? 1 : 0);
  await expect(peelHost(page).locator(DESIGN)).toBeVisible();
  // M3-R17: Peel's wrapper collapses to 0 px with HTML-in-canvas unless it is given a height, and the design keeps its
  // own box all the same. So the host and Peel's output canvas must be as tall as the design.
  const heights = await peelHost(page).evaluate((el, design) => ({
    host: el.getBoundingClientRect().height,
    design: el.querySelector(design)!.getBoundingClientRect().height,
    output: [...el.querySelectorAll('canvas[aria-hidden]')].map((c) => c.getBoundingClientRect().height),
  }), DESIGN);
  expect(heights.design, 'the design height').toBeGreaterThan(0);
  expect(heights.host, 'the host height').toBeGreaterThanOrEqual(heights.design - 1);
  expect(heights.output, "Peel's output canvas").toHaveLength(1);
  expect(heights.output[0], "the output canvas's height").toBeGreaterThanOrEqual(heights.design - 1);
  expect(await violations(page)).toEqual([]);
  expect(errors).toEqual([]);

  // Leaving by "All projects" lets Peel's WebGL2 context go.
  await peelHost(page).evaluate((el) => {
    const contexts = [...el.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).filter((c) => c !== null);
    (window as unknown as { __effectContexts: WebGL2RenderingContext[] }).__effectContexts = contexts;
  });
  expect(await page.evaluate(() => (window as unknown as { __effectContexts: unknown[] }).__effectContexts.length)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.locator('#opening')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __effectContexts: WebGL2RenderingContext[] }).__effectContexts.every((c) => c.isContextLost())), {
    message: "Peel's WebGL2 context was released on leaving",
    timeout: RELEASE_MS,
  }).toBe(true);
});

test('ASCII Sweep swaps the drawing and the photo', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(ASCII);
  await expect(sweepHost(page)).toBeAttached();
  await sweepTopAt(page, 0.85);
  await expect(sweepHost(page)).toHaveAttribute('data-page-effect', 'ready', { timeout: 120_000 });
  await expect(sweepHost(page)).toHaveAttribute('data-index', '0');
  // With HTML-in-canvas both pictures are drawn through Canvas UI's source canvases; without it they stay plain HTML
  // under its output canvas. The host holds Canvas UI's canvases either way.
  const native = await drawsThroughCanvas(page);
  if (testInfo.project.name === 'html-in-canvas') expect(native, 'HTML-in-canvas is on in this project').toBe(true);
  if (testInfo.project.name === 'no-html-in-canvas') expect(native, 'HTML-in-canvas is off in this project').toBe(false);
  await expect(sweepHost(page).locator('canvas img')).toHaveCount(native ? 2 : 0);
  await expect(sweepHost(page).locator('canvas')).toHaveCount(3);
  // M3-R17: AsciiSweep's panels are absolutely placed in both modes, so its box collapses to 0 px unless it is given a
  // height, while the pictures keep theirs. The box is 4:3, from the drawing, and the host and Canvas UI's output canvas
  // are as tall as the drawing's panel.
  const geometry = await sweepHost(page).evaluate((el, alt) => {
    const box = el.querySelector('figure > div')!.getBoundingClientRect();
    const canvases = el.querySelector('figure > div')!.querySelectorAll(':scope > canvas');
    return {
      host: el.getBoundingClientRect().height,
      box: { width: box.width, height: box.height },
      drawing: el.querySelector(`img[alt="${alt}"]`)!.getBoundingClientRect().height,
      output: canvases[canvases.length - 1].getBoundingClientRect().height,
    };
  }, DRAWING.alt);
  expect(geometry.drawing, "the drawing's height").toBeGreaterThan(0);
  expect(geometry.host, 'the host height').toBeGreaterThanOrEqual(geometry.drawing - 1);
  expect(geometry.output, "the output canvas's height").toBeGreaterThanOrEqual(geometry.drawing - 1);
  expect(Math.abs(geometry.box.width - (geometry.box.height * 4) / 3), `a 4:3 box, not ${geometry.box.width}×${geometry.box.height}`).toBeLessThanOrEqual(1);
  await expect(sweepHost(page).locator('figcaption')).toHaveText(DRAWING.caption);
  expect(await violations(page)).toEqual([]);

  // The button names what it does, and the sweep reaches Canvas UI: the picture it swaps out goes inert.
  await sweepButton(page, 'Show the photo').click();
  await expect(sweepHost(page)).toHaveAttribute('data-index', '1');
  await expect(sweepButton(page, 'Show the drawing')).toBeVisible();
  await expect(sweepHost(page).locator('figcaption')).toHaveText(PHOTO.caption);
  await expect.poll(() => swappedOut(page, DRAWING.alt), { message: 'the drawing is swapped out' }).toBe(true);
  expect(await swappedOut(page, PHOTO.alt), 'the photo shows').toBe(false);
  await sweepButton(page, 'Show the drawing').click();
  await expect(sweepHost(page)).toHaveAttribute('data-index', '0');
  await expect(sweepButton(page, 'Show the photo')).toBeVisible();
  await expect.poll(() => swappedOut(page, PHOTO.alt), { message: 'the photo is swapped out' }).toBe(true);
  // Once the button has been used, coming fully into view doesn't sweep it by itself.
  await centreSweep(page);
  await page.waitForTimeout(3000);
  await expect(sweepHost(page)).toHaveAttribute('data-index', '0');
  expect(errors).toEqual([]);

  // Leaving by "All projects" lets the effect's WebGL2 context go.
  await sweepHost(page).evaluate((el) => {
    const contexts = [...el.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).filter((c) => c !== null);
    (window as unknown as { __effectContexts: WebGL2RenderingContext[] }).__effectContexts = contexts;
  });
  expect(await page.evaluate(() => (window as unknown as { __effectContexts: unknown[] }).__effectContexts.length)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.locator('#opening')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __effectContexts: WebGL2RenderingContext[] }).__effectContexts.every((c) => c.isContextLost())), {
    message: "the effect's WebGL2 context was released on leaving",
    timeout: RELEASE_MS,
  }).toBe(true);
});

test('ASCII Sweep shows the photo by itself once, 1.5 s after it is 60% in view', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(ASCII);
  await expect(sweepHost(page)).toBeAttached();
  await sweepTopAt(page, 0.85);
  await expect(sweepHost(page)).toHaveAttribute('data-page-effect', 'ready', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await expect(sweepHost(page), 'not by itself while under 60% in view').toHaveAttribute('data-index', '0');

  await centreSweep(page);
  const inView = Date.now();
  await expect(sweepHost(page)).toHaveAttribute('data-index', '1', { timeout: 15_000 });
  expect(Date.now() - inView, 'about 1.5 s after it came into view').toBeGreaterThanOrEqual(1400);
  await expect(sweepButton(page, 'Show the drawing')).toBeVisible();
  await expect.poll(() => swappedOut(page, DRAWING.alt), { message: 'the drawing is swapped out' }).toBe(true);

  // Only once: back to the drawing by the button, out of view and in again, and it stays.
  await sweepButton(page, 'Show the drawing').click();
  await expect(sweepHost(page)).toHaveAttribute('data-index', '0');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await centreSweep(page);
  await page.waitForTimeout(3000);
  await expect(sweepHost(page)).toHaveAttribute('data-index', '0');
  expect(errors).toEqual([]);
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('reduced motion shows both pictures plainly', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(ASCII);
    await expect(sweepHost(page)).toBeAttached();
    await centreSweep(page);
    await expect(sweepHost(page)).toHaveAttribute('data-page-effect', 'off');
    const figures = sweepHost(page).locator('figure');
    await expect(figures).toHaveCount(2);
    for (const [i, picture] of [DRAWING, PHOTO].entries()) {
      const img = figures.nth(i).locator('img');
      await expect(img).toHaveAttribute('src', picture.src);
      await expect(img).toHaveAttribute('alt', picture.alt);
      await expect(img).toBeVisible();
      await expect(figures.nth(i).locator('figcaption')).toHaveText(picture.caption);
    }
    // Side by side on a wide screen.
    const [first, second] = await figures.evaluateAll((els) => els.map((e) => ({ x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y })));
    expect(Math.abs(second.y - first.y), 'the two figures share a row').toBeLessThanOrEqual(1);
    expect(second.x).toBeGreaterThan(first.x);
    await expect(sweepHost(page).getByRole('button')).toHaveCount(0);
    await expect(sweepHost(page).locator('canvas')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('reduced motion leaves the terms plain', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'off');
    await expect(host(page).locator('canvas')).toHaveCount(0);
    await expect(list(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('reduced motion leaves the design plain', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(DEAD);
    await expect(peelHost(page)).toBeAttached();
    await peelHost(page).scrollIntoViewIfNeeded();
    await expect(peelHost(page)).toHaveAttribute('data-page-effect', 'off');
    await expect(peelHost(page).locator('canvas')).toHaveCount(0);
    await expect(peelHost(page).locator(DESIGN)).toBeVisible();

    await skeletonToggle(page).click();
    await expect(skeletonToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(skeletonView(page)).toHaveCSS('opacity', '1');
    await expect(designView(page)).toHaveCSS('opacity', '0');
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
    expect(errors.filter((e) => e.includes(BOUNDARY)), "the boundary's message").toHaveLength(1);
    // Every WebGL2 context made on the page (the host's check and the effect's) is lost, without leaving the page.
    await expect.poll(() => page.evaluate(() => {
      const made = (window as unknown as { __made: WebGL2RenderingContext[] }).__made;
      return made.length > 1 && made.every((c) => c.isContextLost());
    }), { message: "the effect's WebGL2 context was released", timeout: RELEASE_MS }).toBe(true);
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
    // The aborted requests log their own errors; the host logs one that names the effect, from the boundary (so the
    // 10 s watchdog can't stand in for it).
    expect(errors.filter((e) => e.includes(LOGGED))).toHaveLength(1);
    expect(errors.filter((e) => e.includes(BOUNDARY)), "the boundary's message").toHaveLength(1);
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
    expect(errors.filter((e) => e.includes(WATCHDOG)), "the watchdog's message").toHaveLength(1);
    chunk.release();
  });

  // A smoke check that a reload mid-load doesn't hang and reports nothing. It can't catch a broken pagehide rule: on
  // this Chromium a real reload never lets the old page report the cut-off chunk. The next test is the pin.
  test('a reload while the effect loads is silent (smoke check: the reload does not hang)', async ({ page }) => {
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

  // The pin for the pagehide rule. It plays a reload's order by hand: pagehide, then the chunk is cut off. Neither the
  // boundary nor the 10 s watchdog may report it.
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

  // The rest of the pin: pageshow (a page brought back from the back-forward cache) clears the flag, so a load cut off
  // after it is a real failure and is reported. A host loads its chunk once, and the test above has spent it, so this
  // one cuts off a second load, on a fresh page, after pagehide and pageshow.
  test('after pageshow, a chunk cut off is reported again', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(HALCYON);
    const chunk = await holdEffectChunk(page);
    await toTerms(page);
    await expect(host(page)).toHaveAttribute('data-page-effect', 'loading');
    await expect.poll(() => chunk.held(), { message: "the effect's chunk is held" }).toBe(1);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
      window.dispatchEvent(new PageTransitionEvent('pageshow'));
    });
    chunk.fail();
    // Well before the 10 s watchdog, so the failure is the boundary's.
    await expect(host(page)).toHaveAttribute('data-page-effect', 'failed', { timeout: 8_000 });
    expect(errors.filter((e) => e.includes(BOUNDARY)), "the boundary's message").toHaveLength(1);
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
