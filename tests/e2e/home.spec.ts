import { test, expect } from '@playwright/test';
import { projects } from '../../src/content/projects.ts';
import { chapterLabel } from '../../src/content/format.ts';
import { basePath } from '../../site.config.mjs';
import { violations } from './axe.ts';

test('shows the opening, one chapter per project, and About this site', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('section[data-chapter]')).toHaveCount(projects.length);
  await expect(page.locator('section[data-chapter] h2')).toHaveText(projects.map((p) => p.title));
  await expect(page.getByText('Four things I made with Claude Code in 2026, and who did what')).toBeVisible();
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
