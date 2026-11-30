import { test, expect } from './fixtures.ts';
import type { CDPSession, Page } from '@playwright/test';
import { projects } from '../../src/content/projects.ts';

// The Canvas UI rest effects: Particle Object on the opening, Chrome Object on HALCYON and ASCII Object on ASCII Mirror.
// Under Playwright the GPU is SwiftShader, which pickTier maps to 'low'.
const html = (page: Page) => page.locator('html');
const effect = (page: Page, id: string) => page.locator(`#${id} [data-effect-slot] > [data-rest-effect]`);
const EFFECTS = ['opening', 'halcyon-somatics', 'ascii-mirror'];

// The page background behind each effect at rest: the section's tint (app/page.tsx).
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const TINT: Record<string, [number, number, number]> = Object.fromEntries([['opening', rgb('#050607')], ...projects.map((p) => [p.id, rgb(p.colour.tint)])]);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

async function live(page: Page) {
  await page.goto('');
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
}

// Poll until scrollY has been the same for several frames and Lenis has finished easing. (Its last fraction of a
// pixel can outlast eight frames, and a jump made while it eases is undone.)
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

// Waits a few frames, so the page has handled a jump and React has drawn what follows from it.
const frames = (page: Page, n = 3) => page.evaluate((count) => new Promise<void>((resolve) => {
  const tick = (left: number) => (left ? requestAnimationFrame(() => tick(left - 1)) : resolve());
  tick(count);
}), n);

// A one-finger drag from (x, y) by (dx, dy), as raw CDP touch events, which go through the browser's touch-action
// handling. (Input.synthesizeScrollGesture scrolls nothing in Playwright's headless Chromium here, not even on a plain
// page, so it can't tell a trapped swipe from a free one.)
async function drag(cdp: CDPSession, x: number, y: number, dx: number, dy: number) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 10; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const centreOf = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);

async function goTo(page: Page, id: string) {
  const y = await centreOf(page, id);
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await settle(page);
}

// data-shape-box (left, top, right, bottom in CSS px) and its centre.
async function shapeBox(page: Page, id: string) {
  const box = await page.locator(`#${id}`).evaluate((el) => (el.getAttribute('data-shape-box') ?? '').split(',').map(Number));
  expect(box, `${id} data-shape-box`).toHaveLength(4);
  const [l, t, r, b] = box as [number, number, number, number];
  return { box, x: Math.round((l + r) / 2), y: Math.round((t + b) / 2) };
}

// At rest on `id`, with its effect ready and the 400 ms fade-in finished (ruling R2: the opacity is on the RestEffect
// wrapper inside the slot).
async function restOn(page: Page, id: string) {
  await goTo(page, id);
  await expect(html(page)).toHaveAttribute('data-rest', id);
  await expect(page.locator(`#${id}`)).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });
  await expect(effect(page, id)).toHaveCSS('opacity', '1');
}

const hitsEffect = (page: Page, id: string, x: number, y: number) => page.evaluate(({ id, x, y }) => {
  const canvas = document.querySelector(`#${id} [data-effect-slot] canvas`);
  return canvas !== null && document.elementFromPoint(x, y) === canvas;
}, { id, x, y });

// Decodes a screenshot inside the page and finds the pixels that differ from the tint, in CSS px:
// - rows: the first and last rows holding a pixel whose luminance differs from the tint's by more than 0.1;
// - box: the box of the pixels whose colour differs from the tint by more than 0.1 in any channel, counting only rows
//   and columns with at least two of them, so a stray pixel can't stretch it.
async function inkOf(page: Page, png: Buffer, tint: [number, number, number]) {
  return page.evaluate(async ({ b64, tint }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const k = width / window.innerWidth; // image px per CSS px
    const luma = (r: number, g: number, b: number) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const tintLuma = luma(...tint);
    const perRow = new Uint32Array(height);
    const perCol = new Uint32Array(width);
    let top = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
        if (Math.abs(luma(r, g, b) - tintLuma) > 0.1) {
          if (top < 0) top = y;
          bottom = y;
        }
        if (Math.max(Math.abs(r - tint[0]), Math.abs(g - tint[1]), Math.abs(b - tint[2])) > 25.5) {
          perRow[y]! += 1;
          perCol[x]! += 1;
        }
      }
    }
    const first = (a: Uint32Array) => a.findIndex((n) => n >= 2);
    const last = (a: Uint32Array) => { for (let i = a.length - 1; i >= 0; i--) if (a[i]! >= 2) return i; return -1; };
    const l = first(perCol);
    return {
      rows: top < 0 ? null : [top / k, (bottom + 1) / k],
      box: l < 0 ? null : [l / k, first(perRow) / k, (last(perCol) + 1) / k, (last(perRow) + 1) / k].map(Math.round),
    };
  }, { b64: png.toString('base64'), tint });
}

test('each Canvas UI chapter shows its effect at rest', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  for (const id of EFFECTS) {
    await restOn(page, id);
    await expect(page.locator(`#${id} [data-effect-slot] canvas`), id).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});

// Ruling R15: the stage's rest fade, which nothing could trigger before the Canvas UI effects existed.
test('the particles fade out under a ready effect and come back after it', async ({ page }) => {
  await live(page);
  await restOn(page, 'halcyon-somatics');
  await expect(html(page)).toHaveAttribute('data-stage-alpha', '0');
  // Halfway to ASCII Mirror nothing is at rest, so the particles are back.
  const from = await centreOf(page, 'halcyon-somatics');
  const to = await centreOf(page, 'ascii-mirror');
  await page.evaluate((y) => window.scrollTo(0, y), (from + to) / 2);
  await settle(page);
  await expect(html(page)).toHaveAttribute('data-rest', '');
  await expect(html(page)).toHaveAttribute('data-stage-alpha', '1');
});

test('the HALCYON effect draws a whole body', async ({ page }) => {
  await live(page);
  await restOn(page, 'halcyon-somatics');
  // The text is hidden, and so is everything else but the effect and the scrim over it: the particles alone would pass
  // this whatever the effect drew, and the fixed top bar and index sit at the top and bottom of the shot. The section
  // itself is hidden then, so it's measured first and shot as a clip of the page.
  const clip = await page.locator('#halcyon-somatics').boundingBox();
  await page.addStyleTag({ content: 'body * { visibility: hidden !important; } [data-effect-slot], [data-effect-slot] *, [data-scrim] { visibility: visible !important; }' });
  const { rows } = await inkOf(page, await page.screenshot({ clip: clip! }), TINT['halcyon-somatics']!);
  const vh = await page.evaluate(() => window.innerHeight);
  console.log(`HALCYON effect rows: ${JSON.stringify(rows)} of ${vh}`);
  expect(rows).not.toBeNull();
  // Milestone 1's effect drew only the four filled joint circles, which spanned under 10%.
  expect((rows![1]! - rows![0]!) / vh).toBeGreaterThanOrEqual(0.5);
});

// 812×375 is a phone on its side, where a chapter's text makes its section taller than the screen: the effect's slot is
// one screen tall, so the effect is still fitted to the same box as the particles.
for (const [name, size] of [['1440×900', { width: 1440, height: 900 }], ['375×812', { width: 375, height: 812 }], ['812×375', { width: 812, height: 375 }]] as const) {
  test(`the effect lands where the particles did (${name})`, async ({ page }) => {
    // SwiftShader draws the three effects on the CPU, and at 1440×900 that takes about 100 s on a Pi 5 limited to two
    // cores, past the default 90 s.
    test.setTimeout(180_000);
    await page.setViewportSize(size);
    await live(page);
    for (const id of EFFECTS) {
      await restOn(page, id);
      const { box } = await shapeBox(page, id);
      // Only the effect is left showing: the text, scrims and stage canvas are hidden, and so are the posters (already
      // faded out), the top bar and the index, which would add pixels of their own.
      const style = await page.addStyleTag({ content: 'body * { visibility: hidden !important; } [data-effect-slot], [data-effect-slot] * { visibility: visible !important; }' });
      const ink = await inkOf(page, await page.screenshot(), TINT[id]!);
      await style.evaluate((el) => (el as Element).remove());
      console.log(`${name} ${id}: effect ${JSON.stringify(ink.box)}, particles ${JSON.stringify(box)}`);
      expect(ink.box, `${id} drew nothing`).not.toBeNull();
      ink.box!.forEach((edge, i) => {
        expect(Math.abs(edge - box[i]!), `${id} ${['left', 'top', 'right', 'bottom'][i]}: effect ${ink.box} vs particles ${box}`).toBeLessThanOrEqual(size.height * 0.1);
      });
    }
  });
}

test('the object under the pointer is the effect', async ({ page }) => {
  await live(page);
  expect(await page.evaluate(() => matchMedia('(pointer: fine)').matches), 'a fine pointer').toBe(true);
  for (const id of ['opening', 'ascii-mirror']) {
    await restOn(page, id);
    const { x, y } = await shapeBox(page, id);
    expect(await hitsEffect(page, id, x, y), id).toBe(true);
  }
});

test('no more than two effects are mounted', async ({ page }) => {
  test.setTimeout(240_000); // SwiftShader draws the stage and up to two effects on the CPU, so frames are slow
  await live(page);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const counts: number[] = [];
  for (let y = 0; y <= height; y += 200) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await frames(page);
    await page.waitForTimeout(150); // time for an effect to mount
    counts.push(await page.locator('[data-effect-slot] canvas').count());
  }
  console.log(`effect canvases every 200 px: ${counts.join(' ')}`);
  expect(Math.max(...counts)).toBeLessThanOrEqual(2);
  expect(Math.max(...counts), 'two effects mounted between two Canvas UI chapters').toBe(2);
});

// Review Focus 2: Canvas UI never calls forceContextLoss, and Chrome drops the oldest context once 16 are open.
test('scrolling the page down and up ten times keeps the stage alive', async ({ page }) => {
  test.setTimeout(360_000);
  // A smaller window, so SwiftShader draws each frame sooner. The contexts don't depend on its size.
  await page.setViewportSize({ width: 720, height: 450 });
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (!m.text().includes('Too many active WebGL contexts')) return;
    warnings.push(m.text());
    console.log(`browser: ${m.text()}`);
  });
  await page.addInitScript(() => {
    // Every canvas that gets a WebGL context. A canvas counts as live while it's connected and its context hasn't
    // been lost; it's held here, so a context that's never lost can't be garbage-collected either.
    const tracked = new Set<HTMLCanvasElement>();
    const seen = new WeakSet<HTMLCanvasElement>();
    const state = { created: 0, max: 0, stageLost: false };
    const live = () => [...tracked].filter((c) => c.isConnected).length;
    (window as unknown as { __webgl: typeof state }).__webgl = state;
    const original = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- replacing an overloaded method for the test
    HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const context = original.call(this, type as '2d', ...(rest as []));
      if (context && type.startsWith('webgl') && !seen.has(this)) {
        seen.add(this);
        tracked.add(this);
        state.created += 1;
        this.addEventListener('webglcontextlost', () => {
          tracked.delete(this);
          if (this.hasAttribute('data-stage-canvas')) state.stageLost = true;
        });
        state.max = Math.max(state.max, live());
      }
      return context;
    };
    const sample = () => {
      state.max = Math.max(state.max, live());
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await live(page);
  const ids = await page.locator('[data-section]').evaluateAll((els) => els.map((el) => el.id));
  // Section by section, down to About and back up. At each Canvas UI chapter, wait for its canvas, so every visit
  // really mounts an effect (and makes a new context); the next stop unmounts it.
  for (let pass = 0; pass < 10; pass += 1) {
    for (const id of [...ids, ...[...ids].reverse()]) {
      await page.evaluate((y) => window.scrollTo(0, y), await centreOf(page, id));
      await expect(html(page)).toHaveAttribute('data-rest', id);
      await expect(html(page), `the stage on pass ${pass + 1}, at ${id}`).toHaveAttribute('data-stage', 'live');
      if (EFFECTS.includes(id)) await expect(page.locator(`#${id} [data-effect-slot] canvas`)).toHaveCount(1);
    }
  }
  const state = await page.evaluate(() => (window as unknown as { __webgl: { created: number; max: number; stageLost: boolean } }).__webgl);
  console.log(`WebGL contexts: ${state.created} created, at most ${state.max} live`);
  expect(state.created, 'the effects were mounted again and again').toBeGreaterThanOrEqual(30);
  expect(state.max).toBeLessThanOrEqual(3);
  await expect(html(page)).toHaveAttribute('data-stage', 'live');
  expect(state.stageLost, 'the stage canvas fired webglcontextlost').toBe(false);
  expect(warnings).toEqual([]);
});

// Review Focus 1: Canvas UI's canvases set touch-action: none inline, which would trap a visitor's swipe. Ruling R12
// keeps pinch-zoom.
test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('a swipe over an effect scrolls the page, and a sideways drag reaches the effect', async ({ page }) => {
    await live(page);
    await restOn(page, 'halcyon-somatics');
    const canvases = await page.locator('[data-effect-slot] canvas').all();
    expect(canvases.length).toBeGreaterThan(0);
    for (const canvas of canvases) await expect(canvas).toHaveCSS('touch-action', 'pan-y pinch-zoom');
    const { x, y } = await shapeBox(page, 'halcyon-somatics');
    expect(await hitsEffect(page, 'halcyon-somatics', x, y), 'the drags start on the effect').toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const scrollY = () => page.evaluate(() => window.scrollY);
    const before = await scrollY();

    // Sideways, the effect gets the pointer moves, and the browser doesn't take the gesture over (touch-action: auto
    // would end it with a pointercancel).
    await page.locator('#halcyon-somatics [data-effect-slot] canvas').evaluate((canvas) => {
      const seen = { moves: 0, cancels: 0 };
      (window as unknown as { __drag: typeof seen }).__drag = seen;
      canvas.addEventListener('pointermove', (e) => { if ((e as PointerEvent).pointerType === 'touch') seen.moves += 1; });
      canvas.addEventListener('pointercancel', () => { seen.cancels += 1; });
    });
    await drag(cdp, x, y, -120, 0);
    const sideways = await page.evaluate(() => (window as unknown as { __drag: { moves: number; cancels: number } }).__drag);
    expect(sideways.moves, 'pointer moves the effect got').toBeGreaterThanOrEqual(5);
    expect(sideways.cancels, 'pointercancel').toBe(0);
    expect(await scrollY()).toBe(before);

    // Up, the page scrolls (touch-action: none, Canvas UI's own, would keep it still).
    await drag(cdp, x, y, 0, -400);
    await expect.poll(scrollY).toBeGreaterThan(before + 100);
  });
});

test('the mouse wheel over an effect scrolls the page', async ({ page }) => {
  await live(page);
  for (const id of EFFECTS) {
    await restOn(page, id);
    const { x, y } = await shapeBox(page, id);
    await page.mouse.move(x, y);
    expect(await hitsEffect(page, id, x, y), id).toBe(true);
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY), { message: id }).toBeGreaterThan(before + 100);
    await settle(page);
  }
});

test.describe('an effect that fails', () => {
  test.use({ strictNetwork: false }); // the silhouette's 404 is the point

  test('keeps its poster, without the particles over it', async ({ page }) => {
    const errors = watchErrors(page);
    await page.route('**/body-silhouette.svg', (route) => route.fulfill({ status: 404, body: '' }));
    await live(page);
    await goTo(page, 'halcyon-somatics');
    await expect(page.locator('#halcyon-somatics')).toHaveAttribute('data-effect', 'failed', { timeout: 60_000 });
    await expect(page.locator('#halcyon-somatics [data-poster]')).toHaveCSS('opacity', '1');
    await expect(html(page)).toHaveAttribute('data-stage-alpha', '0'); // ruling R14
    await expect(html(page)).toHaveAttribute('data-stage', 'live');
    // Away and back: a failed effect isn't tried again, so it logs once and keeps its poster.
    await goTo(page, 'ascii-mirror');
    await goTo(page, 'halcyon-somatics');
    await expect(page.locator('#halcyon-somatics')).toHaveAttribute('data-effect', 'failed');
    await expect(page.locator('#halcyon-somatics [data-poster]')).toHaveCSS('opacity', '1');
    expect(errors.filter((e) => e.includes('[effects]'))).toHaveLength(1);
  });
});

// A reload while an effect is still loading cuts its fetch off, just after pagehide. That isn't the effect (or the
// stage's Pi shape, which reads the same file) failing, so nothing is logged, and the reloaded page lands back on it.
test('an effect cut off by a reload is not reported as failing', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await page.route('**/pi-assembly-draco.glb', () => {}); // held open: still loading when the page reloads
  await goTo(page, 'ascii-mirror');
  await expect(page.locator('#ascii-mirror')).toHaveAttribute('data-effect', 'loading');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  await expect(page.locator('#ascii-mirror')).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('About credits Canvas UI', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('#about').getByRole('link', { name: 'Canvas UI', exact: true })).toHaveAttribute('href', 'https://canvasui.dev');
});
