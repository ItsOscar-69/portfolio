import { test, expect } from './fixtures.ts';
import { projects } from '../../src/content/projects.ts';
import { violations } from './axe.ts';
import type { Page } from '@playwright/test';

const topOf = (page: Page, id: string) => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top);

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

async function ready(page: Page) {
  await page.goto('');
  await expect(page.locator('html')).toHaveAttribute('data-tint', 'live');
}

const centreOf = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);

async function goTo(page: Page, id: string) {
  const y = await centreOf(page, id);
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await settle(page);
}

const names = projects.map((p, i) => `${String(i + 1).padStart(2, '0')} ${p.title.toUpperCase()}`);

test('clicking an index line jumps to its chapter', async ({ page }) => {
  await ready(page);
  await page.getByTestId('index-line').nth(2).click();
  await settle(page);
  expect(Math.abs(await topOf(page, 'pico-light-show'))).toBeLessThanOrEqual(2);
});

test('the index lines have their numbered names', async ({ page }) => {
  await ready(page);
  const lines = page.getByTestId('chapter-index').getByRole('button');
  for (let i = 0; i < names.length; i += 1) await expect(lines.nth(i)).toHaveAccessibleName(names[i]);
});

test('the current line follows the scroll', async ({ page }) => {
  await ready(page);
  const lines = page.getByTestId('index-line');
  await expect(page.locator('[data-testid="index-line"][aria-current]')).toHaveCount(0);
  await goTo(page, 'ascii-mirror');
  await expect(page.locator('[data-testid="index-line"][aria-current="true"]')).toHaveCount(1);
  await expect(lines.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(lines.nth(1)).toHaveCSS('color', 'rgb(141, 255, 158)');
  await goTo(page, 'about');
  await expect(page.locator('[data-testid="index-line"][aria-current]')).toHaveCount(0);
});

test('on a phone the index is a pill that opens the menu', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await ready(page);
  await expect(page.getByTestId('chapter-index')).toBeHidden();
  const pill = page.getByTestId('index-pill');
  await expect(pill).toHaveText('Projects');
  await goTo(page, 'ascii-mirror');
  await expect(pill).toHaveText('02 · ASCII Mirror');
  await goTo(page, 'about');
  await expect(pill).toHaveText('About this site');
  const box = (await pill.boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(375 - 17);
  expect(812 - (box.y + box.height)).toBeLessThanOrEqual(16);
  await pill.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('Tab reaches every link and button in reading order', async ({ page }) => {
  await ready(page);
  const about = await page.locator('#about a').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.trim()));
  expect(about.at(-1)).toBe('Code on GitHub');
  const expected = ['Oscar', 'Projects', ...projects.map(() => 'Open project'), ...about, ...names];
  const seen: string[] = [];
  for (let i = 0; i < expected.length; i += 1) {
    await page.keyboard.press('Tab');
    seen.push(await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return '(body)';
      return (el.getAttribute('aria-label') ?? el.innerText).replace(/\s+/g, ' ').replace(/ →$/, '').trim();
    }));
  }
  expect(seen).toEqual(expected);
});

for (const [name, size] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 375, height: 812 }]] as const) {
  test(`axe finds no violations with the index (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await ready(page);
    expect(await violations(page)).toEqual([]);
    await goTo(page, 'ascii-mirror');
    expect(await violations(page)).toEqual([]);
  });

  test(`axe finds no violations with the menu open (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await ready(page);
    await page.getByRole('button', { name: 'Projects' }).and(page.locator(':visible')).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}
