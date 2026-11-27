import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { projects } from '../../src/content/projects.ts';
import { formatMonth, statusLabel } from '../../src/content/format.ts';
import { basePath } from '../../site.config.mjs';

// axe-core is injected from node_modules, so no request leaves the machine.
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

async function violations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected into the page
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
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

    test('fits a 375 px phone', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`projects/${p.id}/`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    });

    test('axe finds no violations', async ({ page }) => {
      await page.goto(`projects/${p.id}/`);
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
  await expect(page.getByRole('link', { name: 'Visit the live page' })).toHaveAttribute('href', `${basePath}/halcyon/`);
});
