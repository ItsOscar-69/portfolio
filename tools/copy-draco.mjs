// Copies three.js's Draco decoder files into public/draco/ so Canvas UI can load Draco GLBs without a CDN.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js'];

export function copyDraco(fromDir, toDir) {
  const missing = FILES.filter((name) => !fs.existsSync(path.join(fromDir, name)));
  if (missing.length) throw new Error(`${missing.join(', ')} missing from ${fromDir}, so nothing was copied`);
  fs.mkdirSync(toDir, { recursive: true });
  for (const name of FILES) fs.copyFileSync(path.join(fromDir, name), path.join(toDir, name));
  return [...FILES];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const copied = copyDraco('node_modules/three/examples/jsm/libs/draco', 'public/draco');
  console.log(`copied ${copied.length} Draco decoder files to public/draco`);
}
