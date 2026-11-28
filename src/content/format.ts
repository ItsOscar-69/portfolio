import type { Status } from './types.ts';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatMonth(date: string): string {
  const [year, month] = date.split('-');
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

export function formatMonthShort(date: string): string {
  const [year, month] = date.split('-');
  return `${MONTHS[Number(month) - 1].slice(0, 3)} ${year}`;
}

export const chapterLabel = (index0: number, date: string): string =>
  `${String(index0 + 1).padStart(2, '0')} · ${formatMonth(date)}`;

export const statusLabel = (status: Status): string => (status === 'done' ? 'Done' : 'In progress');
