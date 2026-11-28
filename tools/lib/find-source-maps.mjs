// Lists files in a built folder that would publish source maps: any .map file, and any .js or .css file that
// points at one with a sourceMappingURL comment. Canvas UI's licence forbids redistributing its source.
import fs from 'node:fs';
import path from 'node:path';

/** @param {string} dir @returns {string[]} */
export function findSourceMaps(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return findSourceMaps(p);
    if (e.name.endsWith('.map')) return [p];
    if (/\.(js|mjs|css)$/.test(e.name) && /sourceMappingURL=/.test(fs.readFileSync(p, 'utf8'))) return [p];
    return [];
  });
}
