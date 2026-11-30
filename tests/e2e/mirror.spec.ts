import { test, expect, RELEASE_MS } from './fixtures.ts';
import type { Page } from '@playwright/test';

// The ASCII Mirror page's webcam mirror. The camera is replaced by a stub: getUserMedia records its constraints and
// returns the captureStream of a moving test canvas, and every track's stop() is counted.
const PAGE = 'projects/ascii-mirror/';
const start = (page: Page) => page.getByRole('button', { name: 'Try the mirror' });
const stop = (page: Page) => page.getByRole('button', { name: 'Stop the camera' });
const on = (page: Page) => page.locator('.mirror__on');
const status = (page: Page) => page.locator('.mirror [role="status"]');
const BLOCKED = 'Camera access was blocked. You can allow the camera for this site in your browser and try again.';

type Probe = { calls: unknown[]; made: number; stopped: number };
const probe = (page: Page) => page.evaluate(() => (window as unknown as { __cam: Probe }).__cam);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

async function stubCamera(page: Page, reject?: string) {
  await page.addInitScript((rejectName) => {
    const cam = { calls: [] as unknown[], made: 0, stopped: 0 };
    (window as unknown as { __cam: typeof cam }).__cam = cam;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        async getUserMedia(constraints: unknown) {
          cam.calls.push(constraints);
          if (rejectName) throw Object.assign(new Error('stub'), { name: rejectName });
          const c = document.createElement('canvas');
          c.width = 160;
          c.height = 120;
          const g = c.getContext('2d')!;
          let t = 0;
          setInterval(() => {
            t += 1;
            g.fillStyle = '#000';
            g.fillRect(0, 0, 160, 120);
            g.fillStyle = '#fff';
            g.fillRect((t * 7) % 120, 20, 40, 80);
          }, 30);
          const stream = c.captureStream(30);
          stream.getTracks().forEach((track) => {
            cam.made += 1;
            const real = track.stop.bind(track);
            track.stop = () => { cam.stopped += 1; real(); };
          });
          return stream;
        },
      },
    });
  }, reject ?? null);
}

async function toMirror(page: Page) {
  await page.getByRole('heading', { name: 'Try the mirror' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
}

test.describe('the webcam mirror', () => {
  test('the camera is asked for only after a click, for video only', async ({ page }) => {
    const errors = watchErrors(page);
    await stubCamera(page);
    await page.goto(PAGE);
    await expect(start(page)).toBeVisible();
    await toMirror(page);
    await page.waitForTimeout(500);
    expect((await probe(page)).calls).toHaveLength(0);
    await start(page).click();
    await expect(on(page)).toBeVisible();
    const { calls } = await probe(page);
    expect(calls).toHaveLength(1);
    expect((calls[0] as { audio: boolean }).audio).toBe(false);
    expect(errors).toEqual([]);
  });

  test('the mirror draws the camera as ASCII and stops', async ({ page }) => {
    const errors = watchErrors(page);
    await stubCamera(page);
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click();
    await expect(on(page)).toHaveText('Camera on');
    await expect(stop(page)).toBeVisible();
    await expect(stop(page)).toHaveText('Stop');
    await expect(status(page)).toHaveText('Camera on. The picture stays in your browser: nothing is sent or saved.');
    const drawn = () => page.locator('.mirror__canvas').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 0 && (data[i] > 10 || data[i + 1] > 20)) return true;
      return false;
    });
    await expect.poll(drawn, { timeout: 3000 }).toBe(true);
    await stop(page).click();
    await expect(on(page)).toBeHidden();
    const p = await probe(page);
    expect(p.made).toBeGreaterThan(0);
    expect(p.stopped).toBe(p.made);
    expect(errors).toEqual([]);
  });

  test('Camera on and Stop show while the video is still starting, and Stop ends it', async ({ page }) => {
    await stubCamera(page);
    await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => new Promise<void>(() => {}); });
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click();
    await expect(page.getByText('Camera on', { exact: true })).toBeVisible();
    await expect(stop(page)).toBeVisible();
    await stop(page).click();
    await expect.poll(async () => { const p = await probe(page); return p.made > 0 && p.stopped === p.made; }).toBe(true);
    await expect(page.getByText('Camera on', { exact: true })).toBeHidden();
    await expect(start(page)).toBeVisible();
    await expect(start(page)).toBeEnabled();
  });

  test('a video that cannot play turns the camera off and says why', async ({ page }) => {
    await stubCamera(page);
    await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.reject(Object.assign(new Error('stub'), { name: 'NotAllowedError' })); });
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click();
    await expect(status(page)).toHaveText(BLOCKED);
    await expect(page.getByText('Camera on', { exact: true })).toBeHidden();
    const p = await probe(page);
    expect(p.made).toBeGreaterThan(0);
    expect(p.stopped).toBe(p.made);
    await expect(start(page)).toBeEnabled();
  });

  test('a camera request that was stopped is not picked up by a later Start', async ({ page }) => {
    await page.addInitScript(() => {
      const cam = { calls: [] as unknown[], made: 0, stopped: 0 };
      const pending: Array<() => void> = [];
      const w = window as unknown as { __cam: typeof cam; __resolve: (i: number) => void };
      w.__cam = cam;
      w.__resolve = (i) => pending[i]();
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia(constraints: unknown) {
            cam.calls.push(constraints);
            return new Promise((resolve) => {
              pending.push(() => {
                const c = document.createElement('canvas');
                c.width = 160;
                c.height = 120;
                const g = c.getContext('2d')!;
                setInterval(() => { g.fillStyle = '#fff'; g.fillRect(Math.random() * 100, 20, 40, 80); }, 30);
                const stream = c.captureStream(30);
                stream.getTracks().forEach((track) => {
                  cam.made += 1;
                  const real = track.stop.bind(track);
                  track.stop = () => { cam.stopped += 1; real(); };
                });
                resolve(stream);
              });
            });
          },
        },
      });
    });
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click(); // request 1, the permission prompt is open
    await expect.poll(async () => (await probe(page)).calls.length).toBe(1);
    await page.evaluate(() => window.scrollTo(0, 0)); // a stop path while it is pending
    await expect(status(page)).toHaveText('The camera stopped when you scrolled away.');
    await toMirror(page);
    await expect(start(page)).toBeEnabled();
    await start(page).click(); // request 2
    await expect.poll(async () => (await probe(page)).calls.length).toBe(2);
    await page.evaluate(() => (window as unknown as { __resolve: (i: number) => void }).__resolve(0));
    await page.evaluate(() => (window as unknown as { __resolve: (i: number) => void }).__resolve(1));
    await expect(page.getByText('Camera on', { exact: true })).toBeVisible();
    await expect.poll(async () => { const p = await probe(page); return p.made === 2 && p.made - p.stopped; }).toBe(1); // only request 2's stream is live
    await stop(page).click();
    await expect.poll(async () => { const p = await probe(page); return p.stopped === p.made; }).toBe(true);
    await expect(start(page)).toBeEnabled();
  });

  test('a blocked camera says so', async ({ page }) => {
    await stubCamera(page, 'NotAllowedError');
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click();
    await expect(status(page)).toHaveText(BLOCKED);
    await expect(on(page)).toBeHidden();
    await expect(start(page)).toBeEnabled();
  });

  test('the mirror stops when its controls leave the screen', async ({ page }) => {
    await stubCamera(page);
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click();
    await expect(on(page)).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => { const p = await probe(page); return p.made > 0 && p.stopped === p.made; }).toBe(true);
    await expect(on(page)).toBeHidden();
    await expect(status(page)).toHaveText('The camera stopped when you scrolled away.');
  });

  test('leaving the page stops the camera', async ({ page }) => {
    const errors = watchErrors(page);
    await stubCamera(page);
    await watchTeardown(page);
    await page.goto(PAGE);
    await toMirror(page);
    await start(page).click();
    await expect(on(page)).toBeVisible();
    await page.getByRole('link', { name: 'All projects' }).click();
    await expect(page.locator('#ascii-mirror')).toBeAttached();
    await expect.poll(async () => { const p = await probe(page); return p.made > 0 && p.stopped === p.made; }, { timeout: RELEASE_MS }).toBe(true);
    // The mirror's own IntersectionObserver is switched off in this test (see watchTeardown), so only dispose() can have
    // stopped the camera. Its observer is also disconnected and its listeners removed.
    await expect.poll(async () => {
      const t = await page.evaluate(() => (window as unknown as { __teardown: Teardown }).__teardown);
      return { observers: t.observers, disconnected: t.disconnected, added: [...t.added].sort(), removed: [...t.removed].sort() };
    }, { timeout: RELEASE_MS }).toEqual({ observers: 1, disconnected: 1, added: ['pagehide', 'visibilitychange'], removed: ['pagehide', 'visibilitychange'] });
    expect(errors).toEqual([]);
  });
});

type Teardown = { observers: number; disconnected: number; added: string[]; removed: string[] };

// Records what the mirror sets up and takes down. createMirror observes its controls (the .mirror element) and adds its
// visibilitychange and pagehide listeners in the same synchronous run, so everything between that observe() and the end
// of the run is the mirror's.
async function watchTeardown(page: Page) {
  await page.addInitScript(() => {
    const t = { observers: 0, disconnected: 0, added: [] as string[], removed: [] as string[] };
    (window as unknown as { __teardown: typeof t }).__teardown = t;
    const mine = new WeakSet<object>();
    const listeners = new Map<EventListenerOrEventListenerObject, string>();
    let capturing = false;
    const observe = IntersectionObserver.prototype.observe;
    IntersectionObserver.prototype.observe = function (target: Element) {
      if (target.classList.contains('mirror')) {
        mine.add(this);
        t.observers += 1;
        capturing = true;
        queueMicrotask(() => { capturing = false; });
      }
      // The observer is never started: when the controls leave the DOM it would stop the camera by itself and hide a
      // dispose() that doesn't.
      if (target.classList.contains('mirror')) return undefined;
      return observe.call(this, target);
    };
    const disconnect = IntersectionObserver.prototype.disconnect;
    IntersectionObserver.prototype.disconnect = function () {
      if (mine.has(this)) t.disconnected += 1;
      return disconnect.call(this);
    };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type: string, listener: EventListenerOrEventListenerObject, ...rest: unknown[]) {
      if (capturing && listener && (type === 'visibilitychange' || type === 'pagehide')) { listeners.set(listener, type); t.added.push(type); }
      return (add as Function).call(this, type, listener, ...rest);
    };
    const remove = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.removeEventListener = function (type: string, listener: EventListenerOrEventListenerObject, ...rest: unknown[]) {
      if (listener && listeners.get(listener) === type) { listeners.delete(listener); t.removed.push(type); }
      return (remove as Function).call(this, type, listener, ...rest);
    };
  });
}
