import { defineConfig } from '@playwright/test';
import { basePath } from './site.config.mjs';

const live = process.env.PW_BASE_URL; // e.g. https://itsoscar-69.github.io/portfolio/ to check the published site
const channel = process.env.PW_CHANNEL || 'msedge';
const swiftshader = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const local = `http://localhost:4173${basePath}/`;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: live || local,
    ...(channel === 'chromium' ? {} : { channel }),
    launchOptions: { args: swiftshader },
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    { name: 'default' },
    // HTML-in-canvas (drawElementImage, requestPaint) switched on, for the page effects in milestone 3, and forced off.
    // They exist so the page effects are tested with HTML-in-canvas on and off (spec §6.3, §9); `default` runs both
    // specs too, with whatever this Chromium ships.
    { name: 'html-in-canvas', testMatch: ['html-in-canvas.spec.ts', 'page-effects.spec.ts'], use: { launchOptions: { args: [...swiftshader, '--enable-blink-features=CanvasDrawElement'] } } },
    { name: 'no-html-in-canvas', testMatch: ['html-in-canvas.spec.ts', 'page-effects.spec.ts'], use: { launchOptions: { args: [...swiftshader, '--disable-blink-features=CanvasDrawElement'] } } },
  ],
  ...(live ? {} : { webServer: { command: 'npm run build && npm run serve', url: local, reuseExistingServer: false, timeout: 180_000 } }),
});
