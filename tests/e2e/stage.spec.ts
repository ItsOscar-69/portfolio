import { test, expect } from './fixtures.ts';
import type { Page } from '@playwright/test';

// Under Playwright the GPU is SwiftShader, which pickTier maps to 'low': 8000 particles per shape.
const html = (page: Page) => page.locator('html');
const stageCanvas = (page: Page) => page.locator('canvas[data-stage-canvas]');

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

// Every value <html data-stage> takes, in order, with repeats collapsed. Starts before the page's own scripts.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __stages: string[] }).__stages = seen;
    const push = (v: string | null) => { if (v !== null && seen[seen.length - 1] !== v) seen.push(v); };
    // A record holds the value before its change, so changes made in one task (loading, then off) all show up.
    const record = (records: MutationRecord[]) => {
      for (const r of records) push(r.oldValue);
      push(document.documentElement.getAttribute('data-stage'));
    };
    // <html> doesn't exist yet when this runs, so watch the document and everything under it.
    new MutationObserver(record).observe(document, { attributes: true, attributeOldValue: true, subtree: true, attributeFilter: ['data-stage'] });
  });
});
const stages = (page: Page) => page.evaluate(() => (window as unknown as { __stages: string[] }).__stages);

async function live(page: Page, path = '') {
  await page.goto(path);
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

// data-shape-box as numbers, and whether it sits inside the viewport.
const shapeBox = (page: Page, id: string) => page.locator(`#${id}`).evaluate((el) => {
  const box = (el.getAttribute('data-shape-box') ?? '').split(',').map(Number);
  const w = document.documentElement.clientWidth;
  const h = window.innerHeight;
  const [l, t, r, b] = box;
  const inside = box.length === 4 && box.every(Number.isFinite) && l >= 0 && l < r && r <= w && t >= 0 && t < b && b <= h;
  return { box, inside };
});

test('the stage goes live and hides the posters', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await expect(html(page)).toHaveAttribute('data-stage-tier', 'low');
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)words:8000(,|$)/);
  await expect(page.locator('#opening [data-poster]')).toHaveCSS('opacity', '0');
  await expect(stageCanvas(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(stageCanvas(page)).toHaveCSS('pointer-events', 'none');
  expect(await stages(page)).toEqual(['off', 'loading', 'live']);
  expect(errors).toEqual([]);
});

test('?tier=high gives data-stage-tier high', async ({ page }) => {
  await live(page, '?tier=high');
  await expect(html(page)).toHaveAttribute('data-stage-tier', 'high');
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)words:40000(,|$)/);
});

test('reduced motion keeps the posters and runs no stage', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('', { waitUntil: 'networkidle' });
  await expect(html(page)).toHaveAttribute('data-tint', 'live');
  await page.waitForTimeout(1500); // past load + idle, when the stage would have started
  await expect(html(page)).toHaveAttribute('data-stage', 'off');
  expect(await stages(page)).toEqual(['off']);
  await expect(stageCanvas(page)).toHaveCount(0);
  const posters = page.locator('[data-poster]');
  for (let i = 0; i < (await posters.count()); i += 1) await expect(posters.nth(i)).toHaveCSS('opacity', '1');
  await goTo(page, 'halcyon-somatics');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(6, 16, 18)');
});

test('without WebGL the posters stay and the page still works', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    const blocked = new Set(['webgl', 'webgl2', 'experimental-webgl']);
    // @ts-expect-error -- replacing an overloaded method for the test
    HTMLCanvasElement.prototype.getContext = function getContext(type: string, ...rest: unknown[]) {
      if (blocked.has(type)) return null;
      return original.call(this, type as '2d', ...(rest as []));
    };
  });
  const errors = watchErrors(page);
  await page.goto('');
  // The stage starts (loading), finds no WebGL 2 and turns itself off. That isn't an error.
  await expect.poll(() => stages(page), { timeout: 30_000 }).toEqual(['off', 'loading', 'off']);
  await expect(html(page)).toHaveAttribute('data-stage', 'off');
  await expect(page.locator('#opening [data-poster]')).toHaveCSS('opacity', '1');
  await expect(page.locator('#halcyon-somatics [data-poster]')).toHaveCSS('opacity', '1');
  await page.keyboard.press('ArrowDown');
  await settle(page);
  expect(Math.abs(await page.locator('#halcyon-somatics').evaluate((el) => el.getBoundingClientRect().top))).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('a lost context brings the posters back', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await expect(page.locator('#opening [data-poster]')).toHaveCSS('opacity', '0');
  await stageCanvas(page).evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(html(page)).toHaveAttribute('data-stage', 'failed');
  await expect(page.locator('#opening [data-poster]')).toHaveCSS('opacity', '1');
  await expect(stageCanvas(page)).toHaveCSS('opacity', '0');
  // Exactly one error, and it names the stage.
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatch(/stage/i);
});

// Review Focus 3: arriving far away lands on that chapter's shape, with no throw or frozen stage.
test('opening #dead-tired lands at rest there', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page, '#dead-tired');
  await expect(html(page)).toHaveAttribute('data-rest', 'dead-tired');
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)shirt:8000(,|$)/);
  expect(await stages(page)).toEqual(['off', 'loading', 'live']);
  expect(errors).toEqual([]);
});

test('a reload halfway down the page lands on the right shape', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await goTo(page, 'ascii-mirror');
  await expect(html(page)).toHaveAttribute('data-rest', 'ascii-mirror');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  await expect(html(page)).toHaveAttribute('data-rest', 'ascii-mirror');
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)pi:8000(,|$)/, { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('the index jump from 01 to 04 keeps the stage live', async ({ page }) => {
  const errors = watchErrors(page);
  await live(page);
  await page.getByTestId('index-line').nth(3).click();
  await expect(html(page)).toHaveAttribute('data-rest', 'dead-tired');
  await settle(page);
  await expect(html(page)).toHaveAttribute('data-stage', 'live');
  await expect(html(page)).toHaveAttribute('data-stage-shapes', /(^|,)shirt:8000(,|$)/);
  expect(await stages(page)).toEqual(['off', 'loading', 'live']);
  expect(errors).toEqual([]);
});

// Review Focus 4: rotating a phone resizes the canvas and refits the shapes.
test('rotating a phone resizes the stage', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const errors = watchErrors(page);
  await live(page);
  // HALCYON's shape is loaded at the top too. Both boxes must exist before the rotation, so the boxes after it
  // can only come from the refit, not from a first fit.
  await expect.poll(async () => [(await shapeBox(page, 'opening')).inside, (await shapeBox(page, 'halcyon-somatics')).inside]).toEqual([true, true]);
  const before = {
    opening: (await shapeBox(page, 'opening')).box.join(','),
    halcyon: (await shapeBox(page, 'halcyon-somatics')).box.join(','),
  };
  await page.setViewportSize({ width: 812, height: 375 });
  await expect.poll(() => stageCanvas(page).evaluate((c: HTMLCanvasElement) => {
    const w = document.documentElement.clientWidth;
    const h = window.innerHeight;
    const sized = Math.abs(c.clientWidth - w) <= 1 && Math.abs(c.clientHeight - h) <= 1;
    const buffer = Math.abs(c.width / c.height - c.clientWidth / c.clientHeight) < 0.01;
    return sized && buffer;
  })).toBe(true);
  // The refit lands 150 ms after the resize. Each box changes and fits inside 812×375. The words stay centred
  // (x 406, within 1% of the width: they're posed as Canvas UI's camera sees them, from a little below, so perspective
  // draws a letter's lower edge a little larger and the box sits a few px off the middle), and the body moves to the
  // right, at least a quarter of the half-width off centre (the wide-screen layout), where a box that was only
  // re-projected, not refitted, would still sit near the middle.
  const centre = (box: number[]) => ((box[0] ?? NaN) + (box[2] ?? NaN)) / 2;
  await expect.poll(async () => {
    const opening = await shapeBox(page, 'opening');
    const halcyon = await shapeBox(page, 'halcyon-somatics');
    return {
      opening: { changed: opening.box.join(',') !== before.opening, inside: opening.inside, centred: Math.abs(centre(opening.box) - 406) <= 8 },
      halcyon: { changed: halcyon.box.join(',') !== before.halcyon, inside: halcyon.inside, onTheRight: centre(halcyon.box) >= 406 * 1.25 },
    };
  }).toEqual({
    opening: { changed: true, inside: true, centred: true },
    halcyon: { changed: true, inside: true, onTheRight: true },
  });
  await expect(html(page)).toHaveAttribute('data-stage', 'live');
  expect(errors).toEqual([]);
});

// Spec §4.1: under About, the particles thin out to a faint drifting field, so it keeps moving at rest.
test("About's field drifts", async ({ page }) => {
  await live(page);
  await goTo(page, 'about');
  await expect(html(page)).toHaveAttribute('data-rest', 'about');
  await page.waitForTimeout(1000); // past the 400 ms fades, so only the particles can still be moving
  const first = await stageCanvas(page).screenshot();
  await page.waitForTimeout(1000);
  const second = await stageCanvas(page).screenshot();
  expect(first.equals(second), 'two shots of the stage, 1 s apart, are identical').toBe(false);
});

// Review Focus 5: the words are drawn only once Hanken Grotesk has loaded.
test('the words wait for Hanken Grotesk', async ({ page }) => {
  await live(page);
  await expect(html(page)).toHaveAttribute('data-words-font', 'Hanken Grotesk');
  expect(await page.evaluate(() => document.fonts.check('500 64px "Hanken Grotesk"'))).toBe(true);
});

test("About's links work while the stage is live", async ({ page }) => {
  await live(page);
  await goTo(page, 'about');
  await page.locator('#about').getByRole('link', { name: 'DEAD TIRED' }).click();
  await expect(page).toHaveURL(/\/projects\/dead-tired\/$/);
});

test("the opening's shape box is written", async ({ page }) => {
  await live(page);
  const { box, inside } = await shapeBox(page, 'opening');
  expect(box, 'left,top,right,bottom inside the viewport').toHaveLength(4);
  expect(inside).toBe(true);
});
