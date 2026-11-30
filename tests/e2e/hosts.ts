import { expect } from './fixtures.ts';
import type { Page } from '@playwright/test';

// The things on a project page that load once they near the screen: each demo (`data-demo`), each page effect
// (`data-page-effect`) and the ASCII Mirror's 3D model viewer, which has no status of its own: its figure gains the
// class `is-ready` once its canvas has drawn.
const HOSTS = '[data-demo], [data-page-effect], [data-model]';

export const hostStates = (page: Page) => page.locator(HOSTS).evaluateAll((els) => els.map((e) => {
  const el = e as HTMLElement;
  return el.dataset.demo ?? el.dataset.pageEffect ?? (el.hasAttribute('data-model') ? (el.classList.contains('is-ready') ? 'ready' : 'waiting') : 'unknown');
}));

// Scrolls every host near the screen, then waits until all of them are `ready`. In the default Playwright project
// (SwiftShader WebGL2, normal motion) every demo, page effect and model viewer on every project page ends `ready`
// (measured), so `failed`, `off`, `no-webgl` or a host that never settles fails here and a demo that broke cannot
// look loaded. A page with no host at all fails too.
export async function loadDemos(page: Page) {
  expect(await page.locator(HOSTS).count(), 'demos or effects on the page').toBeGreaterThan(0);
  for (const host of await page.locator(HOSTS).all()) await host.scrollIntoViewIfNeeded();
  await page.locator('#try-it').scrollIntoViewIfNeeded();
  await expect.poll(() => hostStates(page), { timeout: 120_000, message: 'every demo, effect and the model viewer ready' })
    .toEqual((await hostStates(page)).map(() => 'ready'));
}
