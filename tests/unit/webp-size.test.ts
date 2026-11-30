import { it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { webpSize } from '../../src/lib/webp-size.ts';

const files = (readdirSync('public', { recursive: true }) as string[]).filter((f) => f.endsWith('.webp'));

it('finds some WebP files to check', () => {
  expect(files.length).toBeGreaterThan(0);
});

for (const f of files) {
  it(`reads the size of ${f}`, async () => {
    const file = path.join('public', f);
    const meta = await sharp(file).metadata();
    expect(webpSize(readFileSync(file))).toEqual({ width: meta.width, height: meta.height });
  });
}

it('gives null for a PNG header and an empty buffer', () => {
  expect(webpSize(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  expect(webpSize(new Uint8Array(0))).toBeNull();
});
