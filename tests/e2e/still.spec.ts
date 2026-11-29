import { test, expect } from './fixtures.ts';

test('?still=<id> reaches its rest state with the page furniture hidden', async ({ page }) => {
  await page.goto('?still=halcyon-somatics&tier=high');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-still', 'halcyon-somatics');
  await expect(html).toHaveAttribute('data-still-ready', 'true', { timeout: 120_000 });
  await expect(html).toHaveAttribute('data-rest', 'halcyon-somatics');
  for (const group of [page.locator('[data-ui]'), page.locator('[data-scrim]'), page.locator('header'), page.getByTestId('chapter-index')]) {
    for (const el of await group.all()) await expect(el).toBeHidden();
  }
});

test('?still=nope is ignored', async ({ page }) => {
  await page.goto('?still=nope');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
  await expect(html).not.toHaveAttribute('data-still', /.*/);
  await expect(html).not.toHaveAttribute('data-still-ready', /.*/);
  await expect(page.locator('[data-ui]').first()).toBeVisible();
  await expect(page.getByTestId('chapter-index')).toBeVisible();
});
