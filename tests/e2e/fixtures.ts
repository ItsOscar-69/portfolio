import { test as base, expect } from '@playwright/test';

const LOCAL = new Set(['localhost', '127.0.0.1']);

type Recorders = {
  /** Every request to a host other than localhost or 127.0.0.1. */
  outsideRequests: string[];
  /** Every response with status 400 or above, as "status url". */
  badResponses: string[];
  /** Set to false with test.use() for a deliberate case that expects a failing or outside request. */
  strictNetwork: boolean;
};

export const test = base.extend<Recorders>({
  strictNetwork: [true, { option: true }],
  outsideRequests: [
    async ({ page, strictNetwork }, use) => {
      const seen: string[] = [];
      page.on('request', (req) => {
        const u = new URL(req.url());
        if (u.protocol.startsWith('http') && !LOCAL.has(u.hostname)) seen.push(req.url());
      });
      await use(seen);
      if (strictNetwork) expect(seen, 'requests to third-party hosts').toEqual([]);
    },
    { auto: true },
  ],
  badResponses: [
    async ({ page, strictNetwork }, use) => {
      const seen: string[] = [];
      page.on('response', (res) => {
        if (res.status() >= 400) seen.push(`${res.status()} ${res.url()}`);
      });
      await use(seen);
      if (strictNetwork) expect(seen, 'responses with status 400 or above').toEqual([]);
    },
    { auto: true },
  ],
});

// How long a test waits for a WebGL context to be released after leaving a page (or after an effect fails). Under
// SwiftShader a busy GPU process makes the synchronous WEBGL_lose_context.loseContext() block the page's main thread
// (12.3 s measured on the Pi after the model viewer's drag), so no page.evaluate can answer before then. A missing
// release still fails, only later.
export const RELEASE_MS = 60_000;

export { expect };
