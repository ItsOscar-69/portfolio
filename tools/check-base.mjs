// Scans the built site in out/ for URLs that miss the base path. Run it after
// BASE_PATH=/portfolio npm run build.
import fs from 'node:fs';
import path from 'node:path';
import { findUnprefixed } from './lib/find-unprefixed.mjs';
import { findSourceMaps } from './lib/find-source-maps.mjs';

const basePath = process.env.BASE_PATH ?? '';
if (!basePath) {
  console.error('check:base needs BASE_PATH set (for example BASE_PATH=/portfolio), and a build made with it.');
  process.exit(1);
}

/** @param {string} dir @returns {string[]} */
function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : e.name.endsWith('.html') ? [p] : [];
  });
}

if (!fs.existsSync('out')) {
  console.error('No out/ folder. Run the build first.');
  process.exit(1);
}

let bad = 0;
const files = htmlFiles('out');
if (files.length === 0) {
  console.error('out/ has no .html files. Run the build first.');
  process.exit(1);
}
const maps = findSourceMaps('out');
if (maps.length) {
  console.error(`source maps would publish Canvas UI's source: ${maps.join(', ')}`);
  process.exit(1);
}
for (const file of files) {
  for (const url of findUnprefixed(fs.readFileSync(file, 'utf8'), basePath)) {
    console.error(`${file}: ${url}`);
    bad++;
  }
}
if (bad) {
  console.error(`${bad} URL(s) miss the base path ${basePath}. Route them through withBase().`);
  process.exit(1);
}
console.log(`check:base ok: ${files.length} html files, every URL carries ${basePath}`);
