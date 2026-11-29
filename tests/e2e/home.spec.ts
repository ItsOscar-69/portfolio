import { test, expect } from './fixtures.ts';
import { projects } from '../../src/content/projects.ts';
import { chapterLabel } from '../../src/content/format.ts';
import { basePath } from '../../site.config.mjs';
import { violations } from './axe.ts';
import type { Page } from '@playwright/test';

test('shows the opening, one chapter per project, and About this site', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('section[data-chapter]')).toHaveCount(projects.length);
  const titles = page.locator('section[data-chapter] h2');
  await expect(titles).toHaveCount(projects.length);
  for (const [i, p] of projects.entries()) await expect(titles.nth(i)).toHaveAccessibleName(p.title);
  await expect(page.getByText(/things I made with Claude Code/)).toHaveCount(0);
  await expect(page.getByTestId('project-count')).toHaveText(`${projects.length} projects`);
  const h1 = page.locator('#opening h1');
  await expect(h1).toHaveText('Built with Claude Code');
  await expect(h1).toHaveClass(/sr-only/);
  for (const p of projects) {
    const ch = page.locator(`section[data-chapter="${p.id}"]`);
    await expect(ch.getByTestId('chapter-label')).toHaveText(chapterLabel(projects.indexOf(p), p.date));
    await expect(ch.getByRole('link', { name: 'Open project' })).toHaveAttribute('href', `${basePath}/projects/${p.id}/`);
    await expect(ch.getByTestId('badge')).toHaveCount(p.badge ? 1 : 0);
  }
  await expect(page.locator('#about').getByRole('heading', { level: 2 })).toHaveText('Claude Code wrote the code. I picked the idea and the style.');
  await expect(page.locator('#about li a')).toHaveText(projects.map((p) => p.title));
  await expect(page.getByRole('link', { name: 'Code on GitHub' })).toHaveAttribute('href', 'https://github.com/ItsOscar-69/portfolio');
});

test('fits a 375 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

for (const [name, size, reduced] of [
  ['desktop', { width: 1440, height: 900 }, 'no-preference'],
  ['phone', { width: 375, height: 812 }, 'no-preference'],
  ['reduced motion', { width: 1440, height: 900 }, 'reduce'],
] as const) {
  test(`axe finds no violations (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: reduced });
    await page.goto('');
    expect(await violations(page)).toEqual([]);
  });
}

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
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

test('the arrow keys and Page keys move one section at a time', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('ArrowDown');
  await settle(page);
  expect(Math.abs(await topOf(page, 'halcyon-somatics'))).toBeLessThanOrEqual(2);
  await page.keyboard.press('PageDown');
  await settle(page);
  expect(Math.abs(await topOf(page, 'ascii-mirror'))).toBeLessThanOrEqual(2);
  await page.keyboard.press('ArrowUp');
  await settle(page);
  expect(Math.abs(await topOf(page, 'halcyon-somatics'))).toBeLessThanOrEqual(2);
  for (let i = 0; i < 4; i += 1) { await page.keyboard.press('ArrowDown'); await settle(page); }
  expect(Math.abs(await topOf(page, 'about'))).toBeLessThanOrEqual(2);
  const y = await scrollY(page);
  await page.keyboard.press('ArrowDown');
  await settle(page);
  expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(1);
});

test('the keys are ignored while the menu is open', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('PageDown');
  await settle(page);
  expect(await scrollY(page)).toBe(0);
});

test('the Projects button opens the chapter menu', async ({ page }) => {
  await ready(page);
  const button = page.getByRole('button', { name: 'Projects' });
  await button.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link')).toContainText([...projects.map((p) => p.title), 'About this site']);
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await page.getByRole('dialog').getByRole('link', { name: 'DEAD TIRED' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await settle(page);
  expect(Math.abs(await topOf(page, 'dead-tired'))).toBeLessThanOrEqual(2);
});

// The menu's own padding is part of the menu: only a click outside it, on the backdrop, closes it.
test('a click in the menu keeps it open, and a click outside closes it', async ({ page }) => {
  await ready(page);
  await page.getByRole('banner').getByRole('button', { name: 'Projects' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  await page.mouse.click(box.x + 6, box.y + 6);
  await expect(dialog).toBeVisible();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height + 12);
  await expect(dialog).toBeHidden();
});

test('the background follows the scroll', async ({ page }) => {
  await ready(page);
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const centreOf = (id: string) => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);
  const a = await centreOf('halcyon-somatics');
  const b = await centreOf('ascii-mirror');
  await page.evaluate((y) => window.scrollTo(0, y), a);
  await settle(page);
  await expect.poll(bg).toBe('rgb(6, 16, 18)');
  await page.evaluate((y) => window.scrollTo(0, y), (a + b) / 2);
  await settle(page);
  await page.waitForTimeout(100);
  const mid = await bg();
  expect(mid).not.toBe('rgb(6, 16, 18)');
  expect(mid).not.toBe('rgb(5, 10, 7)');
});

// About can be taller than the screen: while it's the current section, the top bar fades its text out beneath it.
test('the top bar fades what scrolls under it on About, and only there', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await ready(page);
  const fade = () => page.locator('header').evaluate((el) => getComputedStyle(el, '::before').opacity);
  await expect(page.locator('html')).toHaveAttribute('data-current', 'opening');
  await expect.poll(fade).toBe('0');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  await expect(page.locator('html')).toHaveAttribute('data-current', 'about');
  await expect.poll(fade).toBe('1');
});

test('the top bar stays on screen', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  await expect(page.getByRole('link', { name: 'Oscar' })).toBeInViewport();
});

test('reduced motion turns smooth scrolling off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.classList.contains('lenis'))).toBe(false);
  await page.keyboard.press('ArrowDown');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  expect(Math.abs(await topOf(page, 'halcyon-somatics'))).toBeLessThanOrEqual(2);
});
