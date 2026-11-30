import { test, expect, RELEASE_MS } from './fixtures.ts';
import type { Page, Route } from '@playwright/test';

// Leaving the home page for a project page and coming back with the browser's Back button, all client-side: the next
// visit starts clean and its stage goes live, whatever the last visit left loading. Under Playwright the GPU is
// SwiftShader, which pickTier maps to 'low'.
const html = (page: Page) => page.locator('html');
const openProject = (page: Page, id: string) => page.locator(`#${id}`).getByRole('link', { name: 'Open project' });

// What only the home page puts on <html>.
const HOME_ONLY = ['data-stage', 'data-stage-tier', 'data-stage-shapes', 'data-stage-alpha', 'data-rest', 'data-words-font', 'data-still', 'data-still-ready', 'data-current', 'data-tint'];
const homeLeftovers = (page: Page) => html(page).evaluate((el, names) => ({
  attributes: names.filter((n) => el.hasAttribute(n)),
  tint: el.style.getPropertyValue('--tint'),
}), HOME_ONLY);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

// Poll until scrollY has been the same for several frames and Lenis has finished easing.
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

const centreOf = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);
const topOf = (page: Page, id: string) => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top);

async function goTo(page: Page, id: string) {
  const y = await centreOf(page, id);
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await settle(page);
}

// A flag on window survives only a client-side navigation, so a test can tell it never reloaded the page.
const markPage = (page: Page) => page.evaluate(() => { (window as unknown as { __sameDocument: boolean }).__sameDocument = true; });
const samePage = (page: Page) => page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument === true);

// Finding 1 of the milestone 2 final review: a stage still loading its first shape when the visitor leaves must not
// touch the next visit's stage when that shape arrives later.
test('a stage still loading when you leave never touches the next visit', async ({ page }) => {
  const errors = watchErrors(page);
  // The first request for HALCYON's body is held, so the first visit's stage stays loading. Later ones go through.
  let held: Route | null = null;
  let onHeld = () => {};
  const arrived = new Promise<void>((resolve) => { onHeld = resolve; });
  await page.route('**/body-wireframe.svg', (route) => {
    if (held) return route.continue();
    held = route;
    onHeld();
  });

  // At HALCYON, the stage waits for the body before it goes live.
  await page.goto('#halcyon-somatics');
  await arrived;
  await expect(html(page)).toHaveAttribute('data-stage', 'loading');
  await markPage(page);
  await page.locator('canvas[data-stage-canvas]').evaluate((c: HTMLCanvasElement) => {
    (window as unknown as { __firstStage: WebGL2RenderingContext | null }).__firstStage = c.getContext('webgl2');
  });

  await openProject(page, 'halcyon-somatics').click();
  await expect(page).toHaveURL(/\/projects\/halcyon-somatics\/$/);
  // The first stage is torn down on leaving, even though its shape hasn't arrived: its WebGL context is let go.
  await expect.soft.poll(() => page.evaluate(() => (window as unknown as { __firstStage: WebGL2RenderingContext | null }).__firstStage?.isContextLost()), {
    message: 'the first stage released its WebGL context on leaving',
    timeout: RELEASE_MS,
  }).toBe(true);

  await page.goBack();
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  expect(await samePage(page), 'Back stayed in the same document').toBe(true);

  // Now the first stage's body arrives. Every value data-stage takes from here on is recorded.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __afterRelease: string[] }).__afterRelease = seen;
    new MutationObserver(() => seen.push(document.documentElement.getAttribute('data-stage') ?? '(removed)'))
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-stage'] });
  });
  const route = held as Route | null;
  expect(route, 'the held request').not.toBeNull();
  await route!.continue();
  await (await route!.request().response())?.finished();
  await page.waitForTimeout(3000);

  const afterRelease = await page.evaluate(() => (window as unknown as { __afterRelease: string[] }).__afterRelease);
  expect(afterRelease.filter((v) => v !== 'live'), 'data-stage after the late body arrived').toEqual([]);
  await expect(html(page)).toHaveAttribute('data-stage', 'live');
  await expect(html(page)).toHaveAttribute('data-stage-tier', 'low');
  // The opening's Particle Object needs this visit's words image, which the first stage must not have revoked.
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  await expect(page.locator('#opening')).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });
  expect(errors).toEqual([]);
});

// Finding 2: a project page carries nothing of the home page, and coming back after leaving with the menu open leaves
// the keys working.
test('a round trip to a project page and back starts the home page clean', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('');
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  await markPage(page);
  await goTo(page, 'halcyon-somatics');
  await expect(page.locator('#halcyon-somatics')).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });

  await openProject(page, 'halcyon-somatics').click();
  await expect(page).toHaveURL(/\/projects\/halcyon-somatics\/$/);
  await expect.soft.poll(() => homeLeftovers(page), { message: 'home-only state on the project page' }).toEqual({ attributes: [], tint: '' });

  await page.goBack();
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  await goTo(page, 'halcyon-somatics');
  await expect(page.locator('#halcyon-somatics')).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });
  await expect(page.locator('#halcyon-somatics [data-effect-slot] > [data-rest-effect]')).toHaveCSS('opacity', '1');

  // The menu is modal, so the way out with it open is the browser's Forward button. Its close event never fires then.
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/projects\/halcyon-somatics\/$/);
  await expect.soft.poll(() => homeLeftovers(page), { message: 'home-only state on the project page' }).toEqual({ attributes: [], tint: '' });

  await page.goBack();
  await expect(html(page)).toHaveAttribute('data-tint', 'live');
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  await page.keyboard.press('ArrowDown');
  await settle(page);
  expect(Math.abs(await topOf(page, 'halcyon-somatics')), 'ArrowDown moved one section').toBeLessThanOrEqual(2);
  expect(await samePage(page), 'every step stayed in the same document').toBe(true);
  expect(errors).toEqual([]);
});

// HomeClient's main effect also re-runs while the home page stays (the "Oscar" link here gives it new props), so the
// reset for the next visit must wait for a real unmount, or it turns off the effects still showing.
test('the Oscar link on the home page leaves its effects showing', async ({ page }) => {
  await page.goto('');
  await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  await expect(page.locator('#opening')).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });
  await markPage(page);
  await page.locator('#opening').evaluate((el) => {
    const seen: string[] = [];
    (window as unknown as { __effect: string[] }).__effect = seen;
    new MutationObserver(() => seen.push(el.getAttribute('data-effect') ?? '(removed)')).observe(el, { attributes: true, attributeFilter: ['data-effect'] });
  });
  await page.getByRole('link', { name: 'Oscar' }).click();
  await page.waitForTimeout(3000);
  const values = await page.evaluate(() => (window as unknown as { __effect: string[] }).__effect);
  expect(values.filter((v) => v !== 'ready'), "the opening's data-effect after the click").toEqual([]);
  await expect(page.locator('#opening')).toHaveAttribute('data-effect', 'ready');
  await expect(html(page)).toHaveAttribute('data-stage', 'live');
  expect(await samePage(page), 'the click stayed in the same document').toBe(true);
});

test.describe('an effect that failed on the last visit', () => {
  test.use({ strictNetwork: false }); // the silhouette's first 404 is the point

  test('is tried again on the next', async ({ page }) => {
    let failed = false;
    await page.route('**/body-silhouette.svg', (route) => {
      if (failed) return route.continue();
      failed = true;
      return route.fulfill({ status: 404, body: '' });
    });
    await page.goto('#halcyon-somatics');
    await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
    await expect(page.locator('#halcyon-somatics')).toHaveAttribute('data-effect', 'failed', { timeout: 60_000 });
    await markPage(page);

    await openProject(page, 'halcyon-somatics').click();
    await expect(page).toHaveURL(/\/projects\/halcyon-somatics\/$/);
    await page.goBack();
    await expect(html(page)).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
    await goTo(page, 'halcyon-somatics');
    await expect(page.locator('#halcyon-somatics')).toHaveAttribute('data-effect', 'ready', { timeout: 60_000 });
    expect(await samePage(page), 'Back stayed in the same document').toBe(true);
  });
});
