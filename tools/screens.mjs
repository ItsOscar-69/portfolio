// Shots for the design pass (spec §8.4): the built site at ?tier=high, one PNG per view and screen size, in
// screens/<milestone>/<width>x<height>/<name>.png (gitignored, never committed). Milestone 2's are the home page's
// views in screens/m2/; milestone 3's are every project page, its top and its Try it, in screens/m3/ at 1440x900 and
// 375x812. Run `npm run build` first, then `node tools/screens.mjs`, or name sizes and shots to re-take only those:
// `node tools/screens.mjs 375x812 menu about` or `node tools/screens.mjs 1440x900 dead-tired-try-it`.
// Every shot waits for the page to settle the way the browser tests do, and a wait that times out writes nothing.
import fs from 'node:fs';
import { projects } from '../src/content/projects.ts';
import { launch } from './lib/browser.mjs';
import { serveDir } from './lib/static-server.mjs';

const SIZES = [[1440, 900], [1024, 768], [768, 1024], [375, 812], [812, 375]];
const PHONES = new Set(['375x812', '812x375']); // emulated as touch phones
const WAIT_MS = 120_000; // SwiftShader draws 40k particles and the effects on the CPU, so everything is slow
const CANVAS_UI = new Set(['opening', ...projects.filter((p) => p.homeEffect === 'chrome-object' || p.homeEffect === 'ascii-object').map((p) => p.id)]);
const SHAPE = { opening: 'words', about: 'field', ...Object.fromEntries(projects.map((p) => [p.id, { svg: 'body', glb: 'pi', led: 'led', layers: 'shirt' }[p.shape.kind]])) };
const [HALCYON, ASCII, PICO] = ['halcyon-somatics', 'ascii-mirror', 'pico-light-show'];

async function until(page, what, fn, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout: WAIT_MS, polling: 100 });
  } catch (err) {
    throw new Error(`waiting for ${what}: ${err.message.split('\n')[0]}`);
  }
}

// Until scrollY has held for 8 frames and Lenis has finished easing (a jump made while it eases is undone).
const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  let last = -1;
  let same = 0;
  const tick = () => {
    same = window.scrollY === last ? same + 1 : 0;
    last = window.scrollY;
    if (same >= 8 && !document.documentElement.classList.contains('lenis-scrolling')) resolve();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}));

// The scrollY that puts a section's centre at the view centre, as the rest window measures it.
const centreOf = (page, id) => page.locator(`#${id}`).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return r.top + window.scrollY + r.height / 2 - window.innerHeight / 2;
});

async function scrollTo(page, y) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
  await settle(page);
}

// At rest on `id` with its rest content fully faded in: its effect or scene ready, the particles faded out under a
// Canvas UI effect and the effect itself shown, the poster gone, Pico's label up, then 1.5 s for the HALCYON title to
// decode and the 400 ms fades to finish.
async function atRest(page, id) {
  await scrollTo(page, await centreOf(page, id));
  await until(page, `${id} at rest`, (s) => document.documentElement.dataset.rest === s, id);
  await until(page, `${id}'s effect`, (s) => document.getElementById(s)?.dataset.effect === 'ready', id);
  await until(page, `${id}'s poster to fade`, (s) => getComputedStyle(document.querySelector(`#${s} [data-poster]`)).opacity === '0', id);
  if (CANVAS_UI.has(id)) {
    await until(page, 'the particles to fade', () => document.documentElement.dataset.stageAlpha === '0');
    await until(page, `${id}'s effect to show`, (s) => {
      const el = document.querySelector(`#${s} [data-rest-effect]`);
      return !!el && getComputedStyle(el).opacity === '1';
    }, id);
  }
  if (id === PICO) await until(page, 'Now playing', () => !!document.querySelector('[data-testid="now-playing"]'));
  await page.waitForTimeout(1500);
}

// Halfway between two section centres: nothing at rest, both shapes built, so the particles are mid hand-off.
async function halfway(page, a, b) {
  await scrollTo(page, ((await centreOf(page, a)) + (await centreOf(page, b))) / 2);
  await until(page, 'nothing at rest', () => document.documentElement.dataset.rest === '');
  await until(page, `the ${SHAPE[a]} and ${SHAPE[b]} shapes`, (names) => {
    const built = (document.documentElement.dataset.stageShapes ?? '').split(',').map((s) => s.split(':')[0]);
    return names.every((n) => built.includes(n));
  }, [SHAPE[a], SHAPE[b]]);
  await until(page, 'the particles to show', () => document.documentElement.dataset.stageAlpha === '1');
  await page.waitForTimeout(1000); // the effects' 400 ms fade-outs
}

// About at scrollY `y`: the field built and the particles' alpha holding for a second (the stage caps each frame's fade
// step, so on slow frames a timer alone could catch it mid-fade).
async function atAbout(page, y) {
  await scrollTo(page, y);
  await page.evaluate(() => { delete window.__alpha; delete window.__same; }); // the count starts again at each shot
  await until(page, 'the field shape', () => (document.documentElement.dataset.stageShapes ?? '').split(',').some((s) => s.startsWith('field:')));
  await until(page, 'the particles to settle', () => {
    const w = /** @type {Window & { __alpha?: string, __same?: number }} */ (window);
    const alpha = document.documentElement.dataset.stageAlpha;
    w.__same = w.__alpha === alpha ? (w.__same ?? 0) + 1 : 0;
    w.__alpha = alpha;
    return w.__same >= 10;
  });
}

// In page order, so each step only scrolls down (the menu opens over the opening).
const SHOTS = [
  { name: 'opening', take: (page) => atRest(page, 'opening') },
  {
    name: 'menu',
    take: async (page) => {
      await atRest(page, 'opening');
      await page.locator('header button[aria-haspopup="dialog"]').click();
      await until(page, 'the menu to open', () => document.querySelector('dialog')?.open === true);
      await page.waitForTimeout(500);
    },
    after: async (page) => {
      // The menu's own close listener hands focus back to the Projects button. This one is added after it, so it runs
      // after it, and blurs the button: its keyboard focus ring would otherwise show in every later shot.
      await page.evaluate(() => document.querySelector('dialog')?.addEventListener('close', () => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        window.__menuClosed = true;
      }, { once: true }));
      await page.keyboard.press('Escape');
      await until(page, 'the menu to close', () => window.__menuClosed === true);
    },
  },
  { name: 'opening-to-halcyon', take: (page) => halfway(page, 'opening', HALCYON) },
  { name: HALCYON, take: (page) => atRest(page, HALCYON) },
  { name: ASCII, take: (page) => atRest(page, ASCII) },
  { name: 'ascii-to-pico', take: (page) => halfway(page, ASCII, PICO) },
  { name: PICO, take: (page) => atRest(page, PICO) },
  { name: 'dead-tired', take: (page) => atRest(page, 'dead-tired') },
  // About as the menu, the index and the keys land on it (its top), then its end, where the footer is.
  { name: 'about', take: async (page) => atAbout(page, await page.locator('#about').evaluate((el) => el.getBoundingClientRect().top + window.scrollY)) },
  { name: 'about-end', take: async (page) => atAbout(page, await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)) },
];

// A project page has no stage, so none of the home waits apply. A shot goes to the page's top, or to Try it after every
// demo and page effect has been brought near and has left waiting/loading (off, failed and no-webgl have settled too),
// its images are in, and 1.5 s have passed (8 s more for a framed live page, which boots itself) for the effects' fades.
async function onProjectPage(page, base, id, target) {
  await page.goto(`${base}/projects/${id}/?tier=high`);
  const hosts = page.locator('[data-demo], [data-page-effect]');
  const states = () => hosts.evaluateAll((els) => els.map((e) => e.dataset.demo ?? e.dataset.pageEffect));
  if (target === 'try-it') {
    for (const host of await hosts.all()) await host.scrollIntoViewIfNeeded();
    await until(page, `${id}'s demos to load`, () => ![...document.querySelectorAll('[data-demo], [data-page-effect]')].some((e) => ['waiting', 'loading'].includes(e.dataset.demo ?? e.dataset.pageEffect)));
    await page.evaluate(() => document.getElementById('try-it').scrollIntoView({ behavior: 'instant', block: 'start' }));
  }
  await settle(page);
  await until(page, `${id}'s images`, () => [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight * 2).every((i) => i.complete));
  if (target === 'try-it' && (await page.locator('#try-it iframe').count())) await page.waitForTimeout(8000); // HALCYON's own boot sequence
  await page.waitForTimeout(1500);
  const left = (await states()).filter((s) => s === 'waiting' || s === 'loading');
  if (target === 'try-it' && left.length) throw new Error(`${id}: a demo is still ${left[0]}`);
}
const PAGE_SIZES = [[1440, 900], [375, 812]];
const PAGE_SHOTS = projects.flatMap((p) => [
  { name: `${p.id}-top`, take: (page, base) => onProjectPage(page, base, p.id, 'top') },
  { name: `${p.id}-try-it`, take: (page, base) => onProjectPage(page, base, p.id, 'try-it') },
]);
const GROUPS = [
  { dir: 'screens/m2', sizes: SIZES, shots: SHOTS, url: '/?tier=high', stage: true },
  { dir: 'screens/m3', sizes: PAGE_SIZES, shots: PAGE_SHOTS },
];

const args = process.argv.slice(2);
const wantSize = (w, h) => !args.some((a) => /^\d+x\d+$/.test(a)) || args.includes(`${w}x${h}`);
const wantShot = (s) => !args.some((a) => !/^\d+x\d+$/.test(a)) || args.includes(s.name);
if (!fs.existsSync('out/index.html')) {
  console.error('out/ has no build. Run npm run build first.');
  process.exit(1);
}

const server = await serveDir('out');
const browser = await launch();
const failures = [];
try {
  for (const group of GROUPS) {
    const shots = group.shots.filter(wantShot);
    for (const [width, height] of group.sizes.filter(([w, h]) => wantSize(w, h))) {
      if (!shots.length) break;
      const size = `${width}x${height}`;
      const dir = `${group.dir}/${size}`;
      fs.mkdirSync(dir, { recursive: true });
      const phone = PHONES.has(size);
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
      try {
        if (group.stage) {
          await page.goto(`${server.url}${group.url}`);
          await until(page, 'the stage to go live', () => document.documentElement.dataset.stage === 'live');
        }
        for (const shot of shots) {
          const started = Date.now();
          await shot.take(page, server.url);
          await page.screenshot({ path: `${dir}/${shot.name}.png`, timeout: WAIT_MS });
          await shot.after?.(page);
          console.log(`wrote ${dir}/${shot.name}.png (${((Date.now() - started) / 1000).toFixed(1)} s)`);
        }
      } catch (err) {
        // The rest of this size is skipped: the page may be left mid-way. The other sizes still run.
        failures.push(`${size}: ${err.message}`);
        console.error(`${size} stopped: ${err.message}`);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failures.length) {
  console.error(`\n${failures.length} size(s) incomplete:\n${failures.join('\n')}`);
  process.exit(1);
}
