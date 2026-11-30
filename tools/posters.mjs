// Re-renders stills from the live rest effects: the built site in still mode (?still=<id>&tier=high), one screenshot
// each. Every command builds first, with no BASE_PATH. On the Pi, put PW_CHANNEL=chromium in front of each
// (tools/lib/browser.mjs defaults to Edge).
//
// - `npm run posters`: every home poster, landscape 1600×1000 and portrait 900×1600, into public/posters/.
// - `npm run posters:demo` (`node tools/posters.mjs --demo` after a build): the project pages' centred demo stills
//   (ruling M3-R4), tools/lib/demo-stills.mjs's DEMO_STILLS: by default the Pico still
//   (public/projects/pico-light-show/demo-still.webp) and the ASCII Sweep's drawing
//   (public/projects/ascii-mirror/sweep-drawing.webp). `--demo <id>…` renders only those.
//   Framing (ruling M3-R8): still mode at a 1200×1200 viewport (aspect 1.0, where the strip and the Pi sit at x 0),
//   deviceScaleFactor 2. The section's data-shape-box (left,top,right,bottom in CSS px, set by the stage) is padded on
//   every side by 25% of its larger dimension and widened to 4:3 about its centre; if that is bigger than the viewport
//   allows, it shrinks about the same centre, never moving (cropBox). The crop is scaled by 2 to the screenshot's pixels,
//   then written as a 1200×900 WebP, quality 82, with no metadata. Never edit the stills by hand; run
//   `npm run check:media` after. The home posters are not touched.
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

try {
  for (const job of jobs) {
    try {
      await (demo ? demoStill(job) : poster(job));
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
