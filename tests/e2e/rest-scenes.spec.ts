import { test, expect } from './fixtures.ts';
import type { Page } from '@playwright/test';

// The stage's own rest scenes: the Pico strip and the DEAD TIRED layers. Under Playwright the GPU is SwiftShader,
// which pickTier maps to 'low': 8000 particles per shape, and no bloom.
const html = (page: Page) => page.locator('html');
const pico = (page: Page) => page.locator('#pico-light-show');
const nowPlaying = (page: Page) => page.getByTestId('now-playing');
const picoLine = (page: Page) => page.getByTestId('index-line').nth(2);
const LABEL = /^Now playing: (Power up|Rainbow glitter|Twin comets|Fire|Starfield|Plasma|Heartbeat)$/;
const ACCENT = 'rgb(255, 154, 216)';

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

// Poll until scrollY has been the same for several frames.
async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    let last = -1;
    let same = 0;
    const tick = () => {
      same = window.scrollY === last ? same + 1 : 0;
      last = window.scrollY;
      if (same >= 8) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

const centreOf = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);

async function goTo(page: Page, id: string) {
  const y = await centreOf(page, id);
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await settle(page);
}

test('the Pico chapter runs the strip and names its effect', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await goTo(page, 'pico-light-show');
  await expect(html(page)).toHaveAttribute('data-rest', 'pico-light-show');
  await expect(pico(page)).toHaveAttribute('data-pico', 'running');
  await expect(nowPlaying(page)).toHaveText(LABEL);
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)led:8000(,|$)/);
  expect(errors).toEqual([]);
});

test('leaving the Pico chapter stops the strip', async ({ page }) => {
  await live(page);
  await goTo(page, 'pico-light-show');
  await expect(pico(page)).toHaveAttribute('data-pico', 'running');
  await expect(nowPlaying(page)).toBeVisible();
  await goTo(page, 'dead-tired');
  await expect(pico(page)).toHaveAttribute('data-pico', 'stopped');
  await expect(nowPlaying(page)).toBeHidden();
});

test('the DEAD TIRED chapter shows the layers', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await goTo(page, 'dead-tired');
  await expect(html(page)).toHaveAttribute('data-rest', 'dead-tired');
  await expect(page.locator('#dead-tired')).toHaveAttribute('data-effect', 'ready');
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)shirt:8000(,|$)/);
  expect(errors).toEqual([]);
});

test('the Pico index line follows the strip', async ({ page }) => {
  await live(page);
  await goTo(page, 'pico-light-show');
  await expect(pico(page)).toHaveAttribute('data-pico', 'running');
  await expect(picoLine(page)).toHaveAttribute('aria-current', 'true');
  // 3 s of samples, one every 100 ms, taken inside the page.
  const colours = await picoLine(page).evaluate((el) => new Promise<string[]>((resolve) => {
    const seen: string[] = [];
    const timer = setInterval(() => {
      seen.push(getComputedStyle(el).color);
      if (seen.length >= 30) {
        clearInterval(timer);
        resolve(seen);
      }
    }, 100);
  }));
  expect(colours.some((c) => c !== ACCENT), `line 03 stayed ${ACCENT} for 3 s`).toBe(true);
});

// Spec §4.3: on a phone a sideways drag reaches the scene and a vertical swipe scrolls. Pinch-zoom stays (ruling R12).
test('the Pico and DEAD TIRED chapters let a sideways drag through and keep pinch-zoom', async ({ page }) => {
  await page.goto('');
  for (const id of ['pico-light-show', 'dead-tired']) {
    await expect(page.locator(`#${id}`), id).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  }
});

test.describe('a rest world that fails', () => {
  test.use({ strictNetwork: false }); // the manifest's 404 is the point

  test('keeps its poster, logs once, and the stage carries on', async ({ page }) => {
    const errors = watchErrors(page);
    await page.route('**/layers.json', (route) => route.fulfill({ status: 404, body: '' }));
    await live(page);
    await goTo(page, 'dead-tired');
    await expect(page.locator('#dead-tired')).toHaveAttribute('data-effect', 'failed');
    await expect(page.locator('#dead-tired [data-poster]')).toHaveCSS('opacity', '1');
    // Far enough away that the shirt's shape is dropped, then back: the world isn't tried again.
    await goTo(page, 'ascii-mirror');
    await goTo(page, 'dead-tired');
    await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)shirt:8000(,|$)/);
    await expect(html(page)).toHaveAttribute('data-stage', 'live');
    await expect(page.locator('#dead-tired')).toHaveAttribute('data-effect', 'failed');
    expect(errors.filter((e) => /rest scene/.test(e))).toHaveLength(1);
  });
});

test('a lost context stops the strip', async ({ page }) => {
  await live(page);
  await goTo(page, 'pico-light-show');
  await expect(pico(page)).toHaveAttribute('data-pico', 'running');
  await page.locator('canvas[data-stage-canvas]').evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(html(page)).toHaveAttribute('data-stage', 'failed');
  await expect(pico(page)).toHaveAttribute('data-pico', 'stopped');
  await expect(nowPlaying(page)).toHaveCount(0);
  await expect(picoLine(page)).toHaveCSS('color', ACCENT);
});

test("under reduced motion the Pico line keeps its accent and there's no label", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await expect(html(page)).toHaveAttribute('data-tint', 'live');
  await goTo(page, 'pico-light-show');
  await page.waitForTimeout(1500); // past load and idle, when the stage would have started
  await expect(picoLine(page)).toHaveAttribute('aria-current', 'true');
  await expect(picoLine(page)).toHaveCSS('color', ACCENT);
  await expect(nowPlaying(page)).toHaveCount(0);
  await expect(pico(page)).toHaveAttribute('data-pico', 'stopped');
});
