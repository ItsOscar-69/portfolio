import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { existsExactly } from '../../tools/lib/exists-exactly.mjs';

it('matches file and folder names exactly, even on a case-insensitive disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exact-'));
  mkdirSync(join(dir, 'a'));
  writeFileSync(join(dir, 'a', 'B.txt'), 'x');
  expect(existsExactly(dir, 'a/B.txt')).toBe(true);
  expect(existsExactly(dir, 'a/b.txt')).toBe(false);
  expect(existsExactly(dir, 'A/B.txt')).toBe(false);
  expect(existsExactly(dir, 'a/missing.txt')).toBe(false);
});
