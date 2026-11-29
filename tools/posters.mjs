// Re-renders every poster from the live rest effects: the built site in still mode (?still=<id>), one screenshot per
// poster. Run through `npm run posters`, which builds first (with no BASE_PATH).
import sharp from 'sharp';
import { projects } from '../src/content/projects.ts';
import { launch } from './lib/browser.mjs';
import { posterJobs, stillPath } from './lib/posters.mjs';
import { serveDir } from './lib/static-server.mjs';

const READY_MS = 120_000;
const jobs = posterJobs(['hero', ...projects.map((p) => p.id)]);
const server = await serveDir('out');
const browser = await launch();
let failed = null;

try {
  for (const job of jobs) {
    const page = await browser.newPage({ viewport: { width: job.width, height: job.height }, deviceScaleFactor: 1 });
    try {
      await page.goto(server.url + '/' + stillPath(job.id));
      try {
        await page.waitForFunction(() => document.documentElement.dataset.stillReady === 'true', null, { timeout: READY_MS });
      } catch (err) {
        throw new Error(`"${job.id}" (${job.width}x${job.height}) never became ready in still mode, so no poster was written: ${err.message.split('\n')[0]}`);
      }
      const png = await page.screenshot({ type: 'png', timeout: READY_MS });
      await sharp(png).webp({ quality: 82 }).toFile(job.file);
      console.log(`wrote ${job.file}`);
    } catch (err) {
      failed = err;
      break;
    } finally {
      await page.close();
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
