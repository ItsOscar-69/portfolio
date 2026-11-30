import { test, expect } from './fixtures.ts';
import { existsSync, readFileSync } from 'node:fs';
import { projects } from '../../src/content/projects.ts';
import { formatMonth, statusLabel } from '../../src/content/format.ts';
import { basePath } from '../../site.config.mjs';
import { violations } from './axe.ts';
import type { Page } from '@playwright/test';

// Scrolls every demo and page effect on the page near the screen, then waits until none is still waiting or loading
// (a host that is off, failed or has no WebGL has settled too), so the page is measured with its demos loaded.
async function loadDemos(page: Page) {
  const hosts = page.locator('[data-demo], [data-page-effect]');
  for (const host of await hosts.all()) await host.scrollIntoViewIfNeeded();
  await page.locator('#try-it').scrollIntoViewIfNeeded();
  await expect.poll(
    () => hosts.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.demo ?? (e as HTMLElement).dataset.pageEffect).filter((s) => s === 'waiting' || s === 'loading')),
    { timeout: 120_000 },
  ).toEqual([]);
}

for (const [i, p] of projects.entries()) {
  test.describe(p.id, () => {
    test('has its title, sections, facts, credit and timeline', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.title);
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(['The idea', 'Who did what', "What's inside", 'How it was made', 'Try it', 'Next project']);
      await expect(page).toHaveTitle(`${p.title} · Portfolio`);
      await expect(page.getByTestId('fact-date')).toHaveText(formatMonth(p.date));
      await expect(page.getByTestId('fact-status')).toHaveText(statusLabel(p.status));
      await expect(page.getByTestId('fact-made-with')).toHaveText(p.tags.join(', '));
      await expect(page.getByTestId('credit-me')).toContainText(p.credit.me);
      await expect(page.getByTestId('credit-claude')).toContainText(p.credit.claude);
      await expect(page.locator('ol[data-testid="timeline"] > li')).toHaveText(p.timeline);
      for (const img of await page.locator('main img').all()) expect(await img.getAttribute('alt')).not.toBeNull();
    });

    test('links to the next project and back to all projects', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
      const next = projects[(i + 1) % projects.length];
      await expect(page.getByRole('link', { name: /Next project/ })).toHaveAttribute('href', `${basePath}/projects/${next.id}/`);
      await expect(page.getByRole('link', { name: 'All projects' })).toHaveAttribute('href', `${basePath}/`);
    });

    test('section pictures carry their size and a small copy', async ({ page }) => {
      test.setTimeout(240_000); // a page effect may mount, under SwiftShader
      await page.goto(`projects/${p.id}/`);
      // A page effect swaps its plain content for its own as it loads (ASCII Sweep moves its two pictures into Canvas
      // UI's panels), and a picture found before the swap is gone after it. So each effect is brought near and settles
      // first. The hosts themselves are never swapped.
      for (const host of await page.locator('[data-page-effect]').all()) {
        await host.scrollIntoViewIfNeeded();
        await expect(host).not.toHaveAttribute('data-page-effect', /^(waiting|loading)$/, { timeout: 120_000 });
      }
      const imgs = await page.locator('section figure img').all();
      for (const img of imgs) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth)).toBeGreaterThan(0);
        const [w, h, nw, nh] = [await img.getAttribute('width'), await img.getAttribute('height'), ...(await img.evaluate((e: HTMLImageElement) => [e.naturalWidth, e.naturalHeight]))].map(Number);
        expect(w).toBeGreaterThan(0);
        expect(h).toBeGreaterThan(0);
        expect(Math.abs(w / h / (nw / nh) - 1)).toBeLessThan(0.01);
        const src = (await img.getAttribute('src')) ?? '';
        const small = src.replace(/\.webp$/, '-900.webp');
        if (existsSync(`public/${small.slice(basePath.length + 1)}`)) {
          expect(await img.getAttribute('srcset')).toContain('-900.webp 900w');
          expect(await img.getAttribute('srcset')).toContain(`${src} ${w}w`);
          expect(await img.getAttribute('sizes')).toBe('(min-width: 768px) 50vw, 100vw');
        }
      }
    });

    test('every section picture has a caption', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
      for (const fig of await page.locator('section figure').all()) {
        expect((await fig.locator('figcaption').textContent())?.trim()).toBeTruthy();
      }
    });

    test('the hero title sits in a header', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
      await expect(page.locator('main header h1')).toHaveCount(1);
    });

    test('"Jump to the demo" reaches Try it', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
      await page.getByTestId('fact-try-it').click();
      await expect.poll(() => page.locator('#try-it').evaluate((e) => Math.abs(e.getBoundingClientRect().top))).toBeLessThanOrEqual(2);
    });

    test('fits a 375 px phone', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`projects/${p.id}/`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    });

    test('axe finds no violations', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
      expect(await violations(page)).toEqual([]);
    });

    test('no horizontal overflow at 375 px with the demos loaded', async ({ page }) => {
      test.setTimeout(240_000); // the demos and effects mount under SwiftShader
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`projects/${p.id}/`);
      await loadDemos(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    });

    test('axe finds no violations in Try it with the demos loaded', async ({ page }) => {
      test.setTimeout(240_000);
      await page.goto(`projects/${p.id}/`);
      await loadDemos(page);
      expect(await violations(page)).toEqual([]);
    });
  });
}

test('dead-tired links back to halcyon-somatics', async ({ page }) => {
  await page.goto('projects/dead-tired/');
  await expect(page.getByRole('link', { name: /Next project/ })).toHaveAttribute('href', `${basePath}/projects/halcyon-somatics/`);
});

test('pico-light-show shows lines 13 to 31 of boot.py', async ({ page }) => {
  await page.goto('projects/pico-light-show/');
  const lines = readFileSync('public/projects/pico-light-show/boot.py', 'utf8').split(/\r?\n/).slice(12, 31);
  expect(await page.locator('pre[data-testid="code-excerpt"]').textContent()).toBe(lines.join('\n'));
});

test('halcyon-somatics embeds the live page', async ({ page }) => {
  await page.goto('projects/halcyon-somatics/');
  const frame = page.locator('#try-it iframe[title="The live HALCYON SOMATICS page"]');
  await expect(frame).toHaveAttribute('src', /\/halcyon\/index\.html$/);
  await expect(page.frameLocator('#try-it iframe').locator('#sec-01-title')).toBeAttached();
});

for (const p of projects.filter((q) => q.links?.length)) {
  test(`${p.id} lists its links in Try it, after the demo`, async ({ page }) => {
    await page.goto(`projects/${p.id}/`);
    const links = page.locator('#try-it ul li a');
    await expect(links).toHaveCount(p.links!.length);
    for (const [i, l] of p.links!.entries()) {
      await expect(links.nth(i)).toHaveText(l.label);
      await expect(links.nth(i)).toHaveAttribute('href', l.href.startsWith('/') ? `${basePath}${l.href}` : l.href);
    }
    const after = await page.locator('#try-it').evaluate((root) => {
      const list = root.querySelector('ul')!;
      const demo = root.querySelector('iframe, img')!;
      return Boolean(demo.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(after).toBe(true);
  });
}
