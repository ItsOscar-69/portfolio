import { it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findSourceMaps } from '../../tools/lib/find-source-maps.mjs';

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maps-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

it('lists .map files and js/css files that point at a source map', () => {
  fs.mkdirSync(path.join(dir, 'sub'));
  fs.writeFileSync(path.join(dir, 'x.js.map'), '{}');
  fs.writeFileSync(path.join(dir, 'a.js'), 'var a=1;\n//# sourceMappingURL=a.js.map');
  fs.writeFileSync(path.join(dir, 'sub', 'b.css'), 'a{}\n/*# sourceMappingURL=b.css.map */');
  fs.writeFileSync(path.join(dir, 'clean.js'), 'var c=1;');
  fs.writeFileSync(path.join(dir, 'clean.css'), 'a{}');
  const hits = findSourceMaps(dir).map((p) => path.relative(dir, p).split(path.sep).join('/')).sort();
  expect(hits).toEqual(['a.js', 'sub/b.css', 'x.js.map']);
});
