import { it, expect } from 'vitest';
import { formatMonth, formatMonthShort, chapterLabel, statusLabel } from '../../src/content/format.ts';

it('formats a month', () => expect(formatMonth('2026-09')).toBe('September 2026'));
it('builds a chapter label', () => expect(chapterLabel(0, '2026-09')).toBe('01 · September 2026'));
it('labels a status', () => {
  expect(statusLabel('done')).toBe('Done');
  expect(statusLabel('in-progress')).toBe('In progress');
});
it('formats a short month', () => expect(formatMonthShort('2026-09')).toBe('Sep 2026'));
