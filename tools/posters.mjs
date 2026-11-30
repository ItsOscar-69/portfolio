// Re-renders stills from the live rest effects: the built site in still mode (?still=<id>&tier=high), one screenshot
// each. Every command builds first, with no BASE_PATH. On the Pi, put PW_CHANNEL=chromium in front of each
// (tools/lib/browser.mjs defaults to Edge).
//
// - `npm run posters`: every home poster, landscape 1600×1000 and portrait 900×1600, into public/posters/.
// - `npm run posters:demo` (`node tools/posters.mjs --demo` after a build): the project pages' centred demo stills
//   (ruling M3-R4), tools/lib/demo-stills.mjs's DEFAULT_DEMO_STILLS: the Pico still
//   (public/projects/pico-light-show/demo-still.webp) and the ASCII Sweep's drawing
//   (public/projects/ascii-mirror/sweep-drawing.webp). `--demo <id>…` renders only those.
//   Framing (ruling M3-R8): still mode at a 1200×1200 viewport (aspect 1.0, where the strip and the Pi sit at x 0),
//   deviceScaleFactor 2. The section's data-shape-box (left,top,right,bottom in CSS px, set by the stage) is padded on
//   every side by 25% of its larger dimension and widened to 4:3 about its centre; if that is bigger than the viewport
//   allows, it shrinks about the same centre, never moving (cropBox). The crop is scaled by 2 to the screenshot's pixels,
//   then written as a 1200×900 WebP, quality 82, with no metadata. Never edit the stills by hand; run
//   `npm run check:media` after. The home posters are not touched.
// - `npm run build && PW_CHANNEL=chromium node tools/posters.mjs --demo dead-tired`: DEAD TIRED's demo still
//   (public/projects/dead-tired/demo-still.webp), which a plain --demo skips (rulings M3-R12, R13). No crop of the home
//   page frames that print as the demo box does, so it is a screenshot of the live layers demo on the built project page:
//   1440×900 at deviceScaleFactor 2 with ?tier=high, the demo scrolled to the middle of the viewport and the mouse at its
//   centre, once the world is ready, its canvas has faded in, data-progress is at least 0.68 (the print assembled) and
//   30 more frames have drawn. The shot is the demo's 4:3 box (checked to within 1 px), written as a 1200×900 WebP,
//   quality 82, with no metadata. Before that file first exists, the still under the canvas is a 404, which the
//   opaque canvas covers. Look at the still after (is the print assembled?), run `npm run check:media`, and rebuild so
//   the page serves it.
import sharp from 'sharp';
import { projects } from '../src/content/projects.ts';
import { launch } from './lib/browser.mjs';
import { DEMO_STILL, DEMO_VIEWPORT, cropBox, demoJobs } from './lib/demo-stills.mjs';
import { posterJobs, stillPath } from './lib/posters.mjs';
import { serveDir } from './lib/static-server.mjs';

const demoAt = process.argv.indexOf('--demo');
const demo = demoAt >= 0;
// A demo still draws 4× the pixels (deviceScaleFactor 2). Under SwiftShader on the Pi, ASCII Object at 2400×2400 runs at
// under 1 fps, so still mode's 45 ready frames take about 3 minutes there.
const READY_MS = demo ? 360_000 : 120_000;
const jobs = demo ? demoJobs(process.argv.slice(demoAt + 1)) : posterJobs(['hero', ...projects.map((p) => p.id)]);
const server = await serveDir('out');
const browser = await launch();
let failed = null;

async function stillReady(page, label) {
  try {
    await page.waitForFunction(() => document.documentElement.dataset.stillReady === 'true', null, { timeout: READY_MS });
  } catch (err) {
    throw new Error(`"${label}" never became ready in still mode, so nothing was written: ${err.message.split('\n')[0]}`);
  }
}

// A home poster: the whole viewport.
async function poster(job) {
  const page = await browser.newPage({ viewport: { width: job.width, height: job.height }, deviceScaleFactor: 1 });
  try {
    await page.goto(server.url + '/' + stillPath(job.id));
    await stillReady(page, `${job.id} (${job.width}x${job.height})`);
    const png = await page.screenshot({ type: 'png', timeout: READY_MS });
    await sharp(png).webp({ quality: 82 }).toFile(job.file);
  } finally {
    await page.close();
  }
}

// A demo still: the subject's box on screen, cropped to the demo's 4:3 around it.
async function demoStill(job) {
  const { width, height, deviceScaleFactor: scale } = DEMO_VIEWPORT;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  try {
    await page.goto(server.url + '/' + stillPath(job.id));
    await stillReady(page, `${job.id} (demo still)`);
    const attr = await page.locator(`[data-section="${job.id}"]`).getAttribute('data-shape-box');
    const [left, top, right, bottom] = (attr ?? '').split(',').map(Number);
    if (![left, top, right, bottom].every(Number.isFinite) || right <= left || bottom <= top) {
      throw new Error(`"${job.id}" has no usable data-shape-box ("${attr}"), so no demo still was written`);
    }
    const crop = cropBox({ left, top, right, bottom }, { aspect: DEMO_STILL.aspect, padding: DEMO_STILL.padding, width, height });
    const png = await page.screenshot({ type: 'png', timeout: READY_MS });
    // CSS px to the screenshot's pixels, kept inside the image.
    const x = Math.max(0, Math.round(crop.left * scale));
    const y = Math.max(0, Math.round(crop.top * scale));
    const region = {
      left: x,
      top: y,
      width: Math.min(width * scale - x, Math.round(crop.width * scale)),
      height: Math.min(height * scale - y, Math.round(crop.height * scale)),
    };
    await sharp(png).extract(region).resize(DEMO_STILL.width, DEMO_STILL.height).webp({ quality: 82 }).toFile(job.file);
    console.log(`  ${job.id}: subject box ${[left, top, right, bottom].join(',')} → crop ${region.width}x${region.height} at ${region.left},${region.top} (device px)`);
  } finally {
    await page.close();
  }
}

// The live demo's still: the page as a visitor sees it, framed by the demo's own 4:3 box.
const LIVE_VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 2 };
const ASSEMBLED = 0.68; // data-progress from which the print is flat and face-on (FLAT is 0.7)
const LAYERS = '[data-testid="layers-demo"]';

async function liveDemoStill(job) {
  const { width, height, deviceScaleFactor } = LIVE_VIEWPORT;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  const wait = async (what, fn, arg = LAYERS) => {
    try {
      return await page.waitForFunction(fn, arg, { timeout: READY_MS });
    } catch (err) {
      throw new Error(`"${job.id}": ${what}, so nothing was written: ${err.message.split('\n')[0]}`);
    }
  };
  try {
    await page.goto(`${server.url}/projects/${job.id}/?tier=high`);
    // The frame around the box has a 1 px border and 4 px corners, which would leave hairline slivers at the shot's
    // edges and corners. They go for the capture; the box grows by 2 px, and the waits below cover the resize.
    const frame = await page.addStyleTag({ content: `${LAYERS} .world-demo > div { border: 0 !important; border-radius: 0 !important; }` });
    const root = page.locator(LAYERS);
    await root.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const at = await root.boundingBox();
    if (!at) throw new Error(`"${job.id}" has no ${LAYERS} on the page, so nothing was written`);
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);

    const state = await wait('the demo never settled', (sel) => {
      const s = document.querySelector(`${sel} [data-demo]`)?.getAttribute('data-demo');
      return s === 'ready' || s === 'failed' || s === 'no-webgl' ? s : null;
    }).then((h) => h.jsonValue());
    if (state !== 'ready') throw new Error(`"${job.id}": the demo is "${state}", not ready, so nothing was written`);
    await wait("the demo's canvas never faded in", (sel) => {
      const canvas = document.querySelector(`${sel} [data-demo] > canvas`);
      return canvas !== null && getComputedStyle(canvas).opacity === '1';
    });
    await wait(`data-progress never reached ${ASSEMBLED}`, ([sel, min]) => Number(document.querySelector(sel)?.getAttribute('data-progress')) >= min, [LAYERS, ASSEMBLED]);
    // A backstop: the stack starts flat (progress: 0.7), but the easing, the fade and the resize can still be moving.
    await page.evaluate(() => new Promise((resolve) => {
      let n = 0;
      const tick = () => (++n >= 30 ? resolve() : requestAnimationFrame(tick));
      requestAnimationFrame(tick);
    }));

    // The box's own pixels, cut from a shot of the viewport. (An element screenshot rounds its clip out to whole CSS px,
    // so a box at a half-pixel scroll position, which deviceScaleFactor 2 allows, would gain a row of the page.)
    const rect = await root.locator('[data-demo]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    const png = await page.screenshot({ type: 'png', timeout: READY_MS });
    await frame.evaluate((el) => el.remove());
    const region = Object.fromEntries(Object.entries(rect).map(([k, v]) => [k, Math.round(v * deviceScaleFactor)]));
    if (region.left < 0 || region.top < 0 || region.left + region.width > width * deviceScaleFactor || region.top + region.height > height * deviceScaleFactor) {
      throw new Error(`"${job.id}": the demo box (${JSON.stringify(rect)}) isn't wholly on screen, so nothing was written`);
    }
    if (Math.abs(region.width - (region.height * DEMO_STILL.aspect)) > 1) {
      throw new Error(`"${job.id}": the shot is ${region.width}x${region.height}, not 4:3, so nothing was written`);
    }
    await sharp(png).extract(region).resize(DEMO_STILL.width, DEMO_STILL.height).webp({ quality: 82 }).toFile(job.file);
    console.log(`  ${job.id}: live demo at data-progress ${await root.getAttribute('data-progress')}, box ${JSON.stringify(rect)} (CSS px), shot ${region.width}x${region.height} (device px)`);
  } finally {
    await page.close();
  }
}

try {
  for (const job of jobs) {
    try {
      await (!demo ? poster(job) : job.live ? liveDemoStill(job) : demoStill(job));
      console.log(`wrote ${job.file}`);
    } catch (err) {
      failed = err;
      break;
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) {
  console.error(failed.message);
  process.exit(1);
}
