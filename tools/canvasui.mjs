import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from './lib/canvasui.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.exitCode = await main({
  root,
  lockPath: join(root, 'canvasui.lock.json'),
  fetchImpl: fetch,
  update: process.argv.includes('--update'),
});
