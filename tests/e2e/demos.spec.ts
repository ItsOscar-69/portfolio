import { test, expect } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { projects } from '../../src/content/projects.ts';
import { EFFECTS } from '../../src/lib/led/effects.js';

// The project pages' own demos. Under Playwright the GPU is SwiftShader, which pickTier maps to 'low', and the world
// runner draws on the CPU, so a test that waits for a demo to go live gets more time.
const PICO = 'projects/pico-light-show/';
const show = (page: Page) => page.getByTestId('light-show');
const demo = (page: Page) => show(page).locator('[data-demo]');
const panel = (page: Page) => page.getByTestId('code-panel');
const playButton = (page: Page) => show(page).locator('.lightshow__play');
const chip = (page: Page, label: string) => show(page).getByRole('button', { name: label, exact: true });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

// The 20 dots at the top of the code panel, in the LEDs' colours. (The controls have a second strip for when there's
// no 3D strip; the panel's is always there.)
const dotColours = (page: Page) => panel(page).locator('.lightshow__now .lightshow__strip i').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.backgroundColor));

async function toTryIt(page: Page) {
  await page.locator('#try-it').evaluate((el) => el.scrollIntoView({ block: 'start' }));
}

// Poll until scrollY has been the same for several frames.
async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    let last = -1;
    let same = 0;
    const tick = () => {
      same = window.scrollY === last ? same + 1 : 0;
      last = window.scrollY;
      if (same >= 8 && !document.documentElement.classList.contains('lenis-scrolling')) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

const SWIFTSHADER_MS = 180_000;

const blockWebGL = (page: Page) => page.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  const blocked = new Set(['webgl', 'webgl2', 'experimental-webgl']);
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    return blocked.has(type) ? null : original.call(this, type as '2d', ...(rest as []));
  } as typeof original;
});

// Counts getContext calls on the demo's own canvas ([data-demo] > canvas), not the throwaway WebGL2 probe.
async function countDemoContexts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __demoContexts: number };
    w.__demoContexts = 0;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (this.parentElement?.hasAttribute('data-demo')) w.__demoContexts += 1;
      return get.call(this, type as '2d', ...(rest as []));
    } as typeof get;
  });
  return () => page.evaluate(() => (window as unknown as { __demoContexts: number }).__demoContexts);
}

test.describe('the Pico light show', () => {
  test('the light show plays and its chips switch effects', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    const errors = watchErrors(page);
    await page.goto(PICO);
    await toTryIt(page);
    await expect(demo(page)).toHaveAttribute('data-demo', 'ready', { timeout: 120_000 });
    await expect(dotColours(page)).resolves.toHaveLength(20);
    // The [data-demo] box is the bare 4:3 picture: the frame's border and corners are on the element around it.
    const box = await demo(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const css = getComputedStyle(el);
      return { width: r.width, height: r.height, border: css.borderTopWidth, radius: css.borderTopLeftRadius };
    });
    expect(Math.abs(box.width - (box.height * 4) / 3), `a 4:3 box, not ${box.width}×${box.height}`).toBeLessThanOrEqual(1);
    expect([box.border, box.radius]).toEqual(['0px', '0px']);

    await chip(page, 'Fire').click();
    await expect(chip(page, 'Fire')).toHaveAttribute('aria-pressed', 'true');
    await expect(panel(page).locator('.lightshow__name')).toHaveText('fire');
    const [first, last] = EFFECTS.find((e) => e.name === 'fire')!.lines;
    await expect.poll(async () => {
      const running = await panel(page).locator('.code-line.is-running').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.line)));
      return running.length === 1 && running[0] >= first && running[0] <= last;
    }, { message: `one running line within Fire's lines ${first}-${last}`, timeout: 2_000 }).toBe(true);
    expect(errors).toEqual([]);
  });

  test('pause holds the strip', async ({ page }) => {
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Pause');
    const playing = await dotColours(page);
    await expect.poll(() => dotColours(page), { message: 'the dots move while it plays' }).not.toEqual(playing);

    await playButton(page).click();
    await expect(playButton(page)).toHaveText('Play');
    const held = await dotColours(page);
    await page.waitForTimeout(500);
    expect(await dotColours(page)).toEqual(held);
  });

  test('under reduced motion the strip waits for play', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Play');
    const waiting = await dotColours(page);
    expect(waiting).toHaveLength(20);
    await page.waitForTimeout(500);
    expect(await dotColours(page)).toEqual(waiting);

    await playButton(page).click();
    await expect(playButton(page)).toHaveText('Pause');
    await expect.poll(() => dotColours(page), { message: 'the dots move once it plays' }).not.toEqual(waiting);
  });

  // Rulings M3-R18, R18a: the still stays, and the demo makes no WebGL context, until the show first plays.
  test('under reduced motion the demo keeps its still until play', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const contexts = await countDemoContexts(page);
    const errors = watchErrors(page);
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Play');
    await page.waitForTimeout(2000); // long enough for the demo to have loaded had it started
    await expect(demo(page)).toHaveAttribute('data-demo', 'waiting');
    await expect(demo(page).locator('img')).toBeVisible();
    expect(await contexts(), 'contexts made on the demo canvas before play').toBe(0);
    const waiting = await dotColours(page);

    await playButton(page).click();
    await expect(demo(page)).toHaveAttribute('data-demo', 'ready', { timeout: 120_000 });
    expect(await contexts()).toBeGreaterThan(0);
    await expect.poll(() => dotColours(page), { message: 'the dots move once it plays' }).not.toEqual(waiting);
    expect(errors).toEqual([]);
  });

  test('under reduced motion a chip starts the demo too', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const contexts = await countDemoContexts(page);
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Play');
    await page.waitForTimeout(2000);
    await expect(demo(page)).toHaveAttribute('data-demo', 'waiting');
    expect(await contexts()).toBe(0);

    await chip(page, 'Plasma').click();
    await expect(playButton(page)).toHaveText('Pause');
    await expect(demo(page)).toHaveAttribute('data-demo', 'ready', { timeout: 120_000 });
  });

  test("without WebGL there's a still and the controls still work", async ({ page }) => {
    await blockWebGL(page);
    const errors = watchErrors(page);
    await page.goto(PICO);
    await toTryIt(page);
    await expect(demo(page)).toHaveAttribute('data-demo', 'no-webgl');
    await expect(page.getByTestId('needs-webgl')).toBeVisible();
    await expect(page.getByTestId('needs-webgl')).toHaveText("This demo needs WebGL, so here's a still instead.");
    await expect(demo(page).locator('img')).toBeVisible();
    await expect(demo(page).locator('canvas')).toHaveCount(0);

    await chip(page, 'Starfield').click();
    await expect(chip(page, 'Starfield')).toHaveAttribute('aria-pressed', 'true');
    await expect(panel(page).locator('.lightshow__name')).toHaveText('starfield');
    expect(errors).toEqual([]);
  });

  test('under reduced motion without WebGL the note shows before any play', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await blockWebGL(page);
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Play');
    await expect(demo(page)).toHaveAttribute('data-demo', 'no-webgl');
    await expect(page.getByTestId('needs-webgl')).toBeVisible();
  });

  // Ruling M3-R6: the player is one page-wide object, and the home page's strip plays it too.
  test("leaving the page doesn't leave the home strip paused", async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Pause');
    await playButton(page).click();
    await expect(playButton(page)).toHaveText('Play');

    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
    const y = await page.locator('#pico-light-show').evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await settle(page);
    // Only the precondition: the home scene sets this whenever it draws, paused or not.
    await expect(page.locator('#pico-light-show')).toHaveAttribute('data-pico', 'running', { timeout: 60_000 });
    // 3 s of the Pico index line's colour, one sample every 100 ms, taken inside the page. A frozen strip is one value.
    const colours = await page.getByTestId('index-line').nth(2).evaluate((el) => new Promise<string[]>((resolve) => {
      const seen: string[] = [];
      const timer = setInterval(() => {
        seen.push(getComputedStyle(el).color);
        if (seen.length >= 30) {
          clearInterval(timer);
          resolve(seen);
        }
      }, 100);
    }));
    expect(new Set(colours).size, `the Pico line's colours over 3 s: ${[...new Set(colours)].join(' / ')}`).toBeGreaterThanOrEqual(2);
  });

  // Review Focus 3. Under reduced motion the home page runs no stage and no Lenis, so after leaving nothing should be
  // asking for frames.
  test('leaving the page stops the light show', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const w = window as unknown as { __frames: number };
      w.__frames = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb: FrameRequestCallback) => {
        w.__frames += 1;
        return raf(cb);
      };
    });
    const frames = () => page.evaluate(() => (window as unknown as { __frames: number }).__frames);
    const framesIn = async (ms: number) => {
      const start = await frames();
      await page.waitForTimeout(ms);
      return (await frames()) - start;
    };
    await page.goto(PICO);
    await toTryIt(page);
    await expect(playButton(page)).toHaveText('Play');
    await playButton(page).click();
    await expect(playButton(page)).toHaveText('Pause');
    expect(await framesIn(1000), 'frames while the light show plays').toBeGreaterThan(10);

    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('#opening')).toBeVisible();
    await page.waitForTimeout(250); // the navigation's own frames
    expect(await framesIn(1000), 'frames in the second after leaving').toBeLessThanOrEqual(2);

    const setHidden = (hidden: boolean) => page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await setHidden(true);
    await setHidden(false);
    expect(await framesIn(1000), 'frames after the tab was hidden and shown again').toBeLessThanOrEqual(2);
  });
});

test('the placeholder line is gone', async ({ page }) => {
  for (const path of ['', ...projects.map((p) => `projects/${p.id}/`)]) {
    await page.goto(path);
    await expect(page.locator('body'), path || 'home').not.toContainText('The live demo arrives in milestone 3');
  }
});
