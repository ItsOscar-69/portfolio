import { it, expect } from 'vitest';
import { FLAT, POINTER_SPREAD, layersProgress } from '../../src/lib/layers-progress.ts';

// layersProgress(centreOffset, pointerDistance): the DEAD TIRED demo's progress. Flat (0.7) with the demo centred on
// screen and the pointer at its centre; apart (0) a screen's height away; the pointer at the demo's edge lifts it to
// 0.7 * 0.6, as on the home page.

it('is flat with the demo centred and the pointer at its centre', () => {
  expect(layersProgress(0, 0)).toBe(0.7);
  expect(FLAT).toBe(0.7);
  expect(POINTER_SPREAD).toBe(0.4);
});

it('is apart a screen height or more from the centre, above or below', () => {
  expect(layersProgress(1, 0)).toBe(0);
  expect(layersProgress(-1.5, 0)).toBe(0);
});

it('lifts back from flat with the pointer at the edge', () => {
  expect(layersProgress(0, 1)).toBeCloseTo(0.7 * 0.6, 10);
});

it('never goes below 0 or above 0.7', () => {
  const values = [-1e9, -3, -1, -0.5, -0.01, 0, 0.01, 0.25, 0.5, 0.99, 1, 1.5, 3, 1e9, NaN, Infinity, -Infinity];
  for (const offset of values) {
    for (const pointer of values) {
      const p = layersProgress(offset, pointer);
      expect(p, `layersProgress(${offset}, ${pointer})`).toBeGreaterThanOrEqual(0);
      expect(p, `layersProgress(${offset}, ${pointer})`).toBeLessThanOrEqual(0.7);
    }
  }
});
