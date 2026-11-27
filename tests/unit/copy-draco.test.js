import { it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyDraco } from '../../tools/copy-draco.mjs';

const SRC = 'node_modules/three/examples/jsm/libs/draco';

it('copies the three decoder files byte for byte', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'draco-'));
  const names = copyDraco(SRC, tmp);
  expect(names).toEqual(['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']);
  for (const n of names) expect(fs.readFileSync(path.join(tmp, n)).equals(fs.readFileSync(path.join(SRC, n)))).toBe(true);
});

it('throws an error naming the missing file when the source is empty', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'draco-'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'draco-'));
  expect(() => copyDraco(empty, tmp)).toThrow(/draco_decoder\.wasm/);
});
