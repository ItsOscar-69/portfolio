import { it, expect, vi, afterEach } from 'vitest';
import { checkBasePath } from '../../site.config.mjs';
import { withBase } from '../../src/lib/base.ts';

afterEach(() => vi.unstubAllEnvs());

it('accepts an empty base path or one segment with no trailing slash', () => {
  expect(checkBasePath('')).toBe(true);
  expect(checkBasePath('/portfolio')).toBe(true);
});

it('rejects a trailing slash, a missing leading slash or a space', () => {
  expect(checkBasePath('/portfolio/')).toBe(false);
  expect(checkBasePath('portfolio')).toBe(false);
  expect(checkBasePath('/a b')).toBe(false);
});

it('prefixes a root-relative path with the base path', () => {
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/portfolio');
  expect(withBase('/posters/hero.webp')).toBe('/portfolio/posters/hero.webp');
});

it('leaves the path alone when the base path is empty', () => {
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '');
  expect(withBase('/posters/hero.webp')).toBe('/posters/hero.webp');
});

it('throws for a path that does not start with a slash', () => {
  expect(() => withBase('posters/x.webp')).toThrow();
});

it('returns the path unchanged when NEXT_PUBLIC_BASE_PATH is not set at all', async () => {
  vi.unstubAllEnvs();
  const saved = process.env.NEXT_PUBLIC_BASE_PATH;
  delete process.env.NEXT_PUBLIC_BASE_PATH;
  try {
    vi.resetModules();
    const fresh = await import('../../src/lib/base.ts');
    expect(fresh.withBase('/x')).toBe('/x');
  } finally {
    if (saved !== undefined) process.env.NEXT_PUBLIC_BASE_PATH = saved;
  }
});
