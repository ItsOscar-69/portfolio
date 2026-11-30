import { test, expect, RELEASE_MS } from './fixtures.ts';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { projects } from '../../src/content/projects.ts';
import { EFFECTS } from '../../src/lib/led/effects.js';
import { PARTS } from '../../src/lib/pi-parts.js';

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

// DEAD TIRED's layers demo (src/demos/LayersDemo.tsx). data-progress is on the demo's root, [data-demo] on the world's
// box inside it (ruling M3-R2).
const DEAD = 'projects/dead-tired/';
const layers = (page: Page) => page.getByTestId('layers-demo');
const layersBox = (page: Page) => layers(page).locator('[data-demo]');
const layersPlay = (page: Page) => layers(page).getByRole('button', { name: 'Play', exact: true });
const skeletonToggle = (page: Page) => page.getByRole('button', { name: 'Show the skeleton', exact: true });
const progressOf = async (page: Page) => Number(await layers(page).getAttribute('data-progress'));
// Placed by the demo's picture, its 4:3 box, which is what LayersDemo measures (under reduced motion Play sits below it).
const centreLayers = (page: Page) => layersBox(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
// Scrolls so the demo's top is `share` of the way down the viewport.
const layersTopAt = (page: Page, share: number) =>
  layersBox(page).evaluate((el, s) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * s), share);
async function mouseToLayersCentre(page: Page) {
  const box = (await layersBox(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}
// The progress once it has stopped easing: the same reading three times running, 400 ms apart.
async function settledProgress(page: Page) {
  const reads: number[] = [];
  await expect.poll(async () => {
    reads.push(await progressOf(page));
    return reads.length >= 3 && reads.slice(-3).every((r) => r === reads[reads.length - 1]);
  }, { message: 'the progress settles', intervals: [400], timeout: 30_000 }).toBe(true);
  return reads[reads.length - 1];
}
// The mean absolute difference between two screenshots of the same size, per channel, 0 to 255.
async function meanDifference(a: Buffer, b: Buffer) {
  const [x, y] = await Promise.all([a, b].map((png) => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  expect([y.info.width, y.info.height], 'two shots of the same size').toEqual([x.info.width, x.info.height]);
  let sum = 0;
  for (let i = 0; i < x.data.length; i++) sum += Math.abs(x.data[i] - y.data[i]);
  return sum / x.data.length;
}

test.describe('the DEAD TIRED layers', () => {
  test('the layers demo comes apart and back together', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    const errors = watchErrors(page);
    await page.goto(DEAD);
    await expect(layers(page)).toBeVisible();
    await expect(layers(page)).toHaveCSS('touch-action', 'pan-y pinch-zoom'); // milestone 2 ruling R12
    await centreLayers(page);
    await expect(layersBox(page)).toHaveAttribute('data-demo', 'ready', { timeout: 120_000 });

    await centreLayers(page);
    await mouseToLayersCentre(page);
    await expect.poll(() => progressOf(page), { message: 'flat with the demo centred and the mouse at its centre' }).toBeCloseTo(0.7, 1);

    // Ruling M3-R22: the world draws the progress. data-progress is only LayersDemo's input, so the pictures must
    // differ too: flat against partly apart (the pointer far off lifts it to 0.42) by clearly more than two flat shots
    // a second apart, which differ only by the dust's drift. Each shot waits for the progress to settle and the
    // stack's turn to ease after it.
    await settledProgress(page);
    await page.waitForTimeout(1500);
    const flat = await layersBox(page).screenshot();
    await page.waitForTimeout(1000);
    const flatAgain = await layersBox(page).screenshot();
    await page.mouse.move(0, 0);
    await expect.poll(() => progressOf(page), { message: 'partly apart with the pointer far off' }).toBeLessThan(0.45);
    await settledProgress(page);
    await page.waitForTimeout(1500);
    const apart = await layersBox(page).screenshot();
    const drift = await meanDifference(flat, flatAgain);
    const moved = await meanDifference(flat, apart);
    expect(moved, `flat vs apart ${moved.toFixed(2)}, flat vs flat ${drift.toFixed(2)}`).toBeGreaterThan(Math.max(4 * drift, drift + 2));

    await layersTopAt(page, 0.85);
    await expect.poll(() => progressOf(page), { message: "apart with the demo's top at 85% of the viewport" }).toBeLessThan(0.35);
    expect(errors).toEqual([]);
  });

  // T5-1: the pointer's distance is measured again on every scroll, from where the pointer is now. A mouse that stays
  // put while the page scrolls the demo under it counts from the demo's new place, not from where it was.
  test('a mouse left still while the demo scrolls under it counts from where the demo is now', async ({ page }) => {
    await page.goto(DEAD);
    await expect.poll(() => progressOf(page), { message: 'apart, far below the screen' }).toBe(0);
    // Where the picture's centre will be once it is scrolled to the middle: its own x, the viewport's centre in y.
    const box = (await layersBox(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, 450);
    await page.waitForTimeout(300);
    await centreLayers(page);
    await expect.poll(() => progressOf(page), { message: 'flat with the demo scrolled under the still mouse' }).toBeCloseTo(0.7, 1);
  });

  test('under reduced motion the layers wait for play', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(DEAD);
    await expect(layersPlay(page)).toHaveAttribute('aria-pressed', 'false');
    await centreLayers(page);
    await layersTopAt(page, 0.85);
    await page.waitForTimeout(500);
    expect(await progressOf(page), 'held flat while scrolling').toBe(0.7);

    await centreLayers(page); // so Play is on screen and clicking it doesn't scroll
    await layersPlay(page).click();
    await expect(layersPlay(page)).toHaveAttribute('aria-pressed', 'true');
    await layersTopAt(page, 0.85);
    await expect.poll(() => progressOf(page), { message: 'follows the scroll once played' }).toBeLessThan(0.35);
    await centreLayers(page);
    await mouseToLayersCentre(page);
    await expect.poll(() => progressOf(page), { message: 'flat again with the demo centred' }).toBeCloseTo(0.7, 1);
  });

  // Rulings M3-R18, R18a: the still stays, and the demo makes no WebGL context, until the visitor first plays it.
  test('under reduced motion the layers keep their still until play', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const contexts = await countDemoContexts(page);
    const errors = watchErrors(page);
    await page.goto(DEAD);
    await expect(layersPlay(page)).toHaveAttribute('aria-pressed', 'false');
    await centreLayers(page);
    await page.waitForTimeout(2000); // long enough for the demo to have loaded had it started
    await expect(layersBox(page)).toHaveAttribute('data-demo', 'waiting');
    await expect(layersBox(page).locator('img')).toBeVisible();
    expect(await contexts(), 'contexts made on the demo canvas before play').toBe(0);

    await layersPlay(page).click();
    await expect(layersBox(page)).toHaveAttribute('data-demo', 'ready', { timeout: 120_000 });
    expect(await contexts()).toBeGreaterThan(0);
    // Ruling M3-R21: pressed again, nothing moves. The progress stays where it was (the pointer on Play, below the
    // picture, holds it partly apart), and the world's picture holds too, dust and all. The world it started stays
    // (start only goes false to true), and pressing Play once more moves it on again.
    await layersPlay(page).hover();
    await settledProgress(page);
    await layersPlay(page).click();
    await expect(layersPlay(page)).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(300);
    const held = await progressOf(page);
    expect(held, 'held partly apart, not snapped flat').toBeLessThan(0.6);
    await layersTopAt(page, 0);
    await page.waitForTimeout(500);
    expect(await progressOf(page), 'held where it was after a scroll').toBe(held);
    const first = await layersBox(page).screenshot();
    await page.waitForTimeout(1000);
    const second = await layersBox(page).screenshot();
    expect(await meanDifference(first, second), 'two shots of the held world a second apart').toBe(0);
    await expect(layersBox(page)).toHaveAttribute('data-demo', 'ready');

    await layersPlay(page).click();
    await expect(layersPlay(page)).toHaveAttribute('aria-pressed', 'true');
    await layersTopAt(page, 0.85);
    await expect.poll(() => progressOf(page), { message: 'moves again once played' }).toBeLessThan(0.35);
    expect(errors).toEqual([]);
  });

  test('without WebGL the layers show a still', async ({ page }) => {
    await blockWebGL(page);
    const errors = watchErrors(page);
    await page.goto(DEAD);
    await centreLayers(page);
    await expect(layersBox(page)).toHaveAttribute('data-demo', 'no-webgl');
    await expect(layers(page).getByTestId('needs-webgl')).toBeVisible();
    await expect(layers(page).getByTestId('needs-webgl')).toHaveText("This demo needs WebGL, so here's a still instead.");
    await expect(layersBox(page).getByRole('img', { name: 'The finished DEAD TIRED design' })).toBeVisible();
    await expect(layersBox(page).locator('canvas')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test.describe('a failing or held manifest', () => {
    test.use({ strictNetwork: false }); // the 404 is the point

    // Review Focus 4.
    test('a missing manifest leaves the still', async ({ page }) => {
      test.setTimeout(SWIFTSHADER_MS);
      const errors = watchErrors(page);
      await page.route('**/layers.json', (route) => route.fulfill({ status: 404, body: '' }));
      await page.goto(DEAD);
      await expect(layers(page)).toBeVisible();
      await centreLayers(page);
      await expect(layersBox(page)).toHaveAttribute('data-demo', 'failed', { timeout: 120_000 });
      await expect(layersBox(page).getByRole('img', { name: 'The finished DEAD TIRED design' })).toBeVisible();
      await expect(layersBox(page).locator('canvas')).toHaveCSS('opacity', '0'); // faded out, so the still shows
      expect(errors.filter((e) => e.includes('[demo] The layers demo stopped')), "the demo's one message").toHaveLength(1);

      // The design under it is built into the page, so the skeleton toggle doesn't need the manifest.
      await skeletonToggle(page).click();
      await expect(skeletonToggle(page)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('skeleton-view')).toHaveCSS('opacity', '1');
    });
  });

  // Review Focus 3. The manifest is held while the world loads; leaving by "All projects" and then letting it through
  // must log nothing, throw nothing, and let the demo's WebGL context go.
  test('leaving while the layers load leaves nothing running', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    const errors = watchErrors(page);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let held = 0;
    // Every layers.json request waits at the gate, the home page's too if it asks for one.
    await page.route('**/layers.json', async (route) => {
      held += 1;
      await gate;
      await route.continue().catch(() => {});
    });
    await page.goto(DEAD);
    await expect(layers(page)).toBeVisible();
    await centreLayers(page);
    await expect(layersBox(page)).toHaveAttribute('data-demo', 'loading', { timeout: 60_000 });
    await expect.poll(() => held, { message: 'the manifest is held' }).toBeGreaterThanOrEqual(1);
    await layersBox(page).locator('canvas').evaluate((c) => { (window as unknown as { __layersCanvas: HTMLCanvasElement }).__layersCanvas = c as HTMLCanvasElement; });

    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('#opening h1')).toBeVisible();
    release();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __layersCanvas: HTMLCanvasElement }).__layersCanvas.getContext('webgl2')?.isContextLost() ?? true), {
      message: "the demo's WebGL context is let go once its load settles",
      timeout: RELEASE_MS,
    }).toBe(true);
    await page.waitForTimeout(3000); // room for a late error
    await expect(page.locator('#opening h1')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

// The ASCII Mirror's 3D model viewer (src/demos/ModelViewer.tsx around src/demos/model-viewer.js).
const ASCII = 'projects/ascii-mirror/';
const modelViewer = (page: Page) => page.getByTestId('model-viewer');
const modelFigure = (page: Page) => modelViewer(page).locator('figure[data-model]');
const modelCanvas = (page: Page) => modelFigure(page).locator('canvas');
const modelParts = (page: Page) => modelFigure(page).getByRole('list', { name: 'Parts of the build' }).getByRole('button');
const modelPart = (page: Page, label: string) => modelParts(page).filter({ hasText: label });
const modelPoster = (page: Page) => modelFigure(page).getByRole('img', { name: 'A 3D model of the Pi 5 build: the case, the Pi, the AI HAT+, the printed mount and the camera' });
const toModel = (page: Page) => modelFigure(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
const GLB = '**/projects/ascii-mirror/pi-assembly.glb';

test.describe('the ASCII Mirror model viewer', () => {
  test('the model viewer turns and highlights parts', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    const errors = watchErrors(page);
    await page.goto(ASCII);
    await expect(modelFigure(page)).toHaveAttribute('data-model', /\/projects\/ascii-mirror\/pi-assembly\.glb$/);
    await toModel(page);
    await expect(modelFigure(page)).toHaveClass(/is-ready/, { timeout: 120_000 });
    await expect(modelCanvas(page)).toHaveCSS('touch-action', 'pan-y pinch-zoom'); // milestone 2 ruling R12
    await expect(modelParts(page)).toHaveCount(7);
    await expect(modelParts(page)).toHaveText(PARTS.map((p) => p.label));

    // A 200 px drag across the canvas turns the model: the picture changes by clearly more than it does sitting still.
    // The canvas is transparent around the model, so the shots wait for the poster under it to finish fading out.
    await toModel(page);
    await expect(modelPoster(page)).toHaveCSS('opacity', '0');
    const idle = await modelCanvas(page).screenshot();
    await page.waitForTimeout(1000);
    const idleAgain = await modelCanvas(page).screenshot();
    const box = (await modelCanvas(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1500); // the damping eases out
    const turned = await modelCanvas(page).screenshot();
    const still = await meanDifference(idle, idleAgain);
    const moved = await meanDifference(idle, turned);
    expect(moved, `dragged ${moved.toFixed(2)}, sitting still ${still.toFixed(2)}`).toBeGreaterThan(Math.max(4 * still, still + 2));

    await modelPart(page, 'Camera Module 3').click();
    await expect(modelFigure(page)).toHaveAttribute('data-highlight', 'camera');
    await expect(modelPart(page, 'Camera Module 3')).toHaveAttribute('aria-pressed', 'true');
    expect(errors).toEqual([]);

    // Leaving by "All projects" lets the viewer's WebGL context go.
    await modelCanvas(page).evaluate((c) => { (window as unknown as { __modelGl: WebGL2RenderingContext }).__modelGl = (c as HTMLCanvasElement).getContext('webgl2')!; });
    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('#opening')).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __modelGl: WebGL2RenderingContext }).__modelGl.isContextLost()), {
      message: "the viewer's WebGL context was released on leaving",
      timeout: RELEASE_MS,
    }).toBe(true);
    expect(errors).toEqual([]);
  });

  // Ruling M3-R1: the model viewer is one of the demos that shows the needs-WebGL note (spec §8.2).
  test('without WebGL the poster and the parts list stay', async ({ page }) => {
    await blockWebGL(page);
    const errors = watchErrors(page);
    const models: string[] = [];
    page.on('request', (r) => { if (r.url().endsWith('/pi-assembly.glb')) models.push(r.url()); });
    await page.goto(ASCII);
    await toModel(page);
    await expect(modelViewer(page).getByTestId('needs-webgl')).toBeVisible();
    await expect(modelViewer(page).getByTestId('needs-webgl')).toHaveText("This demo needs WebGL, so here's a still instead.");
    await expect(modelPoster(page)).toBeVisible();
    await expect(modelPoster(page)).toHaveCSS('opacity', '1');
    await expect(modelParts(page)).toHaveCount(7);
    await modelPart(page, 'Raspberry Pi 5').click();
    await expect(modelFigure(page)).toHaveAttribute('data-highlight', 'pi5');
    await page.waitForTimeout(1000); // room for a late load or error
    await expect(modelCanvas(page)).toHaveCount(0);
    expect(models, 'the model is not downloaded without WebGL').toEqual([]);
    expect(errors).toEqual([]);
  });

  test.describe('a missing model', () => {
    test.use({ strictNetwork: false }); // the 404 is the point

    // Review Focus 4.
    test('a missing model leaves the poster', async ({ page }) => {
      test.setTimeout(SWIFTSHADER_MS);
      const uncaught: string[] = [];
      page.on('pageerror', (e) => uncaught.push(e.message));
      const errors = watchErrors(page);
      await page.route(GLB, (route) => route.fulfill({ status: 404, body: '' }));
      const warned = page.waitForEvent('console', { predicate: (m) => m.text().includes('[model viewer] the model failed to load'), timeout: 120_000 });
      await page.goto(ASCII);
      await toModel(page);
      await warned;
      await expect(modelFigure(page)).not.toHaveClass(/is-ready/);
      await expect(modelPoster(page)).toBeVisible();
      await expect(modelPoster(page)).toHaveCSS('opacity', '1');
      await expect(modelCanvas(page)).toHaveCount(0);
      await expect(modelParts(page)).toHaveCount(7);
      await modelPart(page, 'AI HAT+').click();
      await expect(modelFigure(page)).toHaveAttribute('data-highlight', 'ai-hat');
      expect(uncaught, 'uncaught errors').toEqual([]);
      // The browser logs the 404 itself; nothing else may log an error.
      expect(errors.filter((e) => !e.includes('404'))).toEqual([]);
    });
  });

  // Carry note: the viewer's load can outlive the page. Leaving by "All projects" while the model is held, then letting
  // it through, must log nothing and let the viewer's WebGL context go.
  test('leaving while the model loads leaves nothing running', async ({ page }) => {
    test.setTimeout(SWIFTSHADER_MS);
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __modelContexts: WebGL2RenderingContext[] };
      w.__modelContexts = [];
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        const ctx = get.call(this, type as '2d', ...(rest as []));
        if (type === 'webgl2' && ctx && this.classList.contains('model__canvas')) w.__modelContexts.push(ctx as unknown as WebGL2RenderingContext);
        return ctx;
      } as typeof get;
    });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let held = 0;
    await page.route(GLB, async (route) => {
      held += 1;
      await gate;
      await route.continue().catch(() => {});
    });
    await page.goto(ASCII);
    await toModel(page);
    await expect.poll(() => held, { message: 'the model is held', timeout: 120_000 }).toBeGreaterThanOrEqual(1);
    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('#opening h1')).toBeVisible();
    release();
    await expect.poll(() => page.evaluate(() => {
      const made = (window as unknown as { __modelContexts: WebGL2RenderingContext[] }).__modelContexts;
      return made.length > 0 && made.every((c) => c.isContextLost());
    }), { message: "the viewer's WebGL context is let go", timeout: RELEASE_MS }).toBe(true);
    await page.waitForTimeout(3000); // room for a late error
    await expect(page.locator('#opening h1')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('the placeholder line is gone', async ({ page }) => {
  for (const path of ['', ...projects.map((p) => `projects/${p.id}/`)]) {
    await page.goto(path);
    await expect(page.locator('body'), path || 'home').not.toContainText('The live demo arrives in milestone 3');
  }
});
