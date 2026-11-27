import { it, expect } from 'vitest';
import { formatMonth, formatMonthShort, chapterLabel, statusLabel, numberWord } from '../../src/content/format.ts';

it('formats a month', () => expect(formatMonth('2026-09')).toBe('September 2026'));
it('builds a chapter label', () => expect(chapterLabel(0, '2026-09')).toBe('01 · September 2026'));
it('labels a status', () => {
  expect(statusLabel('done')).toBe('Done');
  expect(statusLabel('in-progress')).toBe('In progress');
});
it('spells out 1 to 10 and uses digits after that', () => {
  expect(numberWord(4)).toBe('Four');
  expect(numberWord(12)).toBe('12');
});
it('formats a short month', () => expect(formatMonthShort('2026-09')).toBe('Sep 2026'));
