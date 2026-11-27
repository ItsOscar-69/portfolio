import { it, expect } from 'vitest';
import fs from 'node:fs';

const yml = fs.readFileSync('.github/workflows/deploy.yml', 'utf8').replace(/\r\n/g, '\n'); // CRLF on Windows checkouts

it('pins every action to a full commit SHA', () => {
  const uses = [...yml.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  expect(uses).toHaveLength(4);
  for (const u of uses) expect(u).toMatch(/^actions\/[\w-]+@[0-9a-f]{40}$/);
});

it('builds on Node 24, on every branch, and runs the checks before the base-path check', () => {
  expect(yml).toMatch(/node-version:\s*24\b/);
  expect(yml).toMatch(/push:\n\s+branches: \['\*\*'\]/);
  const order = ['npm ci', 'npm run check', 'npm run check:media', 'npm test', 'npm run build', 'npm run check:base'].map((s) => yml.indexOf(`run: ${s}\n`));
  expect(order.every((i) => i > 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});

it('sets BASE_PATH for the build and the base-path check, and uploads out', () => {
  for (const step of ['npm run build', 'npm run check:base']) {
    expect(yml).toMatch(new RegExp(`run: ${step}\\n\\s+env:\\n\\s+BASE_PATH: /portfolio\\n`));
  }
  expect(yml).toMatch(/path: out\n/);
  expect(yml).not.toContain('FFMPEG_BIN');
});

it('turns off Next.js telemetry in the build job', () => {
  expect(yml).toContain('NEXT_TELEMETRY_DISABLED: 1');
});
