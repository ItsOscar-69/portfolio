import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main, verify } from './lib/canvasui.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv.includes('--verify')) {
  let lock;
  try {
    lock = JSON.parse(readFileSync(join(root, 'canvasui.lock.json'), 'utf8'));
  } catch (err) {
    console.error(`Canvas UI: could not read canvasui.lock.json: ${err.message}`);
    process.exit(1);
  }
  const problems = verify(root, lock);
  for (const e of problems) console.error(`Canvas UI: ${e}`);
  if (problems.length) process.exit(1);
  console.log('Canvas UI: verified');
  process.exit(0);
}
process.exitCode = await main({
  root,
  lockPath: join(root, 'canvasui.lock.json'),
  fetchImpl: fetch,
  update: process.argv.includes('--update'),
});
