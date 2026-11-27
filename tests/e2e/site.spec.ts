import { test, expect } from '@playwright/test';

const LOCAL = new Set(['localhost', '127.0.0.1']);
const PAGES = ['', 'projects/halcyon-somatics/', 'projects/ascii-mirror/', 'projects/pico-light-show/', 'projects/dead-tired/', 'halcyon/'];

for (const path of PAGES) {
  test(`/${path} loads with no errors and no third-party requests`, async ({ page }) => {
    const errors: string[] = [];
    const outside: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (u.protocol.startsWith('http') && !LOCAL.has(u.hostname)) outside.push(req.url());
    });
    const response = await page.goto(`./${path}`, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);
    expect(errors).toEqual([]);
    expect(outside).toEqual([]);
  });
}
