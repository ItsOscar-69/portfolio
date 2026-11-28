import { test, expect } from './fixtures.ts';
import { projects } from '../../src/content/projects.ts';
import { basePath } from '../../site.config.mjs';
import type { Page } from '@playwright/test';

type Box = { left: number; top: number; right: number; bottom: number };

const boxOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });

const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

for (const size of [{ width: 375, height: 812 }, { width: 812, height: 375 }]) {
  test(`each chapter fits a phone (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('');
    const bar = await boxOf(page, 'header');
    for (const p of projects) {
      const section = page.locator(`section[data-chapter="${p.id}"]`);
      await section.scrollIntoViewIfNeeded();
      const ui = await section.locator('[data-ui]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      });
      const sec = await section.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      });
      expect(ui.top, `${p.id} top inside section`).toBeGreaterThanOrEqual(sec.top - 1);
      expect(ui.bottom, `${p.id} bottom inside section`).toBeLessThanOrEqual(sec.bottom + 1);
      expect(ui.left).toBeGreaterThanOrEqual(0);
      expect(ui.right).toBeLessThanOrEqual(size.width);
      // The text's own children, not the full-width wrapper, must clear the bar and the index.
      const kids = await section.locator('[data-ui] > *').evaluateAll((els) =>
        els.map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }));
      const visibleTop = Math.max(sec.top, 0);
      expect(Math.min(...kids.map((k) => k.top)), `${p.id} below the top bar`).toBeGreaterThanOrEqual(Math.max(bar.bottom, visibleTop) - 1);
      const pill = page.getByTestId('index-pill');
      const nav = page.getByTestId('chapter-index');
      for (const control of [pill, nav]) {
        if (!(await control.isVisible())) continue;
        const cb = await control.evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
        for (const k of kids) expect(overlaps(k, cb), `${p.id} text clear of the index`).toBe(false);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    }
  });
}

test('the desktop layout leaves room for the object', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('');
  for (const p of projects) {
    const ui = await boxOf(page, `section[data-chapter="${p.id}"] [data-ui]`);
    expect(ui.right, p.id).toBeLessThanOrEqual(1440 * 0.55);
  }
});

const overlay = (page: Page) => page.locator('section[data-chapter="halcyon-somatics"] [data-decode-overlay]');

test('the HALCYON title decodes, then reads HALCYON SOMATICS', async ({ page }) => {
  await page.goto('');
  const heading = page.getByRole('heading', { name: 'HALCYON SOMATICS' });
  await expect(heading).toHaveCount(1);
  await page.locator('#halcyon-somatics').scrollIntoViewIfNeeded();
  const seen = await page.evaluate(() => new Promise<boolean>((resolve) => {
    const el = document.querySelector('#halcyon-somatics [data-decode-overlay]')!;
    const t0 = performance.now();
    const tick = () => {
      if (el.textContent !== 'HALCYON SOMATICS') return resolve(true);
      if (performance.now() - t0 > 300) return resolve(false);
      requestAnimationFrame(tick);
    };
    tick();
  }));
  expect(seen).toBe(true);
  await expect(heading).toHaveCount(1);
  await page.waitForTimeout(1200);
  await expect(overlay(page)).toHaveText('HALCYON SOMATICS');
  await expect(heading).toHaveCount(1);
});

test('under reduced motion the title never scrambles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await page.locator('#halcyon-somatics').scrollIntoViewIfNeeded();
  const changed = await page.evaluate(() => new Promise<boolean>((resolve) => {
    const el = document.querySelector('#halcyon-somatics [data-decode-overlay]')!;
    const t0 = performance.now();
    const tick = () => {
      if (el.textContent !== 'HALCYON SOMATICS') return resolve(true);
      if (performance.now() - t0 > 1200) return resolve(false);
      requestAnimationFrame(tick);
    };
    tick();
  }));
  expect(changed).toBe(false);
});

test("the opening's h1 is visually hidden", async ({ page }) => {
  await page.goto('');
  const b = await page.locator('#opening h1').evaluate((el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  expect(b).toEqual({ w: 1, h: 1 });
});

test('"Open project" is named exactly that', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('link', { name: 'Open project', exact: true })).toHaveCount(projects.length);
  await expect(page.locator('section[data-chapter] a[href*="/projects/"] [aria-hidden="true"]')).toHaveCount(projects.length);
});

test('the badge sits beside the label, not inside it', async ({ page }) => {
  await page.goto('');
  const ascii = page.locator('section[data-chapter="ascii-mirror"]');
  const label = ascii.getByTestId('chapter-label');
  const badge = ascii.getByTestId('badge');
  await expect(badge).toHaveText('Finished');
  await expect(label.getByTestId('badge')).toHaveCount(0);
  const bh = await badge.elementHandle();
  expect(await label.evaluate((l, b) => l.parentElement === b!.parentElement && !l.contains(b), bh)).toBe(true);
});

const titleOf = (id: string) => projects.find((p) => p.id === id)!.title;

test('Open project and Next project lead to the right pages', async ({ page }) => {
  await page.goto('');
  await page.locator('section[data-chapter="halcyon-somatics"]').getByRole('link', { name: 'Open project' }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/projects/halcyon-somatics/$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(titleOf('halcyon-somatics'));
  await page.getByRole('link', { name: /Next project/ }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/projects/ascii-mirror/$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(titleOf('ascii-mirror'));
});
