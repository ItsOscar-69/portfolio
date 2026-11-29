import { it, expect } from 'vitest';
import { POSTER_SIZES, posterJobs, stillPath } from '../../tools/lib/posters.mjs';

it('gives a landscape and a portrait job for every id', () => {
  expect(posterJobs(['hero', 'dead-tired'])).toEqual([
    { id: 'hero', width: 1600, height: 1000, file: 'public/posters/hero.webp' },
    { id: 'hero', width: 900, height: 1600, file: 'public/posters/hero-portrait.webp' },
    { id: 'dead-tired', width: 1600, height: 1000, file: 'public/posters/dead-tired.webp' },
    { id: 'dead-tired', width: 900, height: 1600, file: 'public/posters/dead-tired-portrait.webp' },
  ]);
  expect(POSTER_SIZES.portrait.suffix).toBe('-portrait');
});

it('opens a scene in still mode at full quality', () => {
  expect(stillPath('hero')).toBe('?still=hero&tier=high');
});
