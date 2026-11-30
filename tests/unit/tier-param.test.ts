import { it, expect } from 'vitest';
import { tierParam } from '../../src/lib/tier-param.ts';

it('reads ?tier=high, mid or low from a query string', () => {
  expect(tierParam('?tier=high')).toBe('high');
  expect(tierParam('?tier=mid')).toBe('mid');
  expect(tierParam('?x=1&tier=low')).toBe('low');
});

it('ignores anything else', () => {
  expect(tierParam('?tier=ultra')).toBeUndefined();
  expect(tierParam('?tier=')).toBeUndefined();
  expect(tierParam('')).toBeUndefined();
});
