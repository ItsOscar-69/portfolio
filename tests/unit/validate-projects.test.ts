import { it, expect, vi } from 'vitest';
import { validateProjects } from '../../src/content/validate.ts';
import type { ValidateIo } from '../../src/content/validate.ts';

const io: ValidateIo = { fileExists: () => true, lineCount: () => 400 };

const make = (over: Record<string, unknown> = {}) => ({
  id: 'one', title: 'One', hook: 'h', date: '2026-09', status: 'done', tags: ['a'], font: 'mono',
  colour: { accent: '#6fd6d2', tint: '#061012' },
  headline: 'h', summary: 's', idea: 'i', inside: 'n',
  credit: { me: 'm', claude: 'c' },
  timeline: ['1', '2', '3', '4'],
  pictures: {
    idea: { src: 'projects/one/a.webp', alt: 'alt', caption: 'cap' },
    inside: { code: 'boot.py', lines: [13, 31], caption: 'cap' },
  },
  demo: 'layers', homeEffect: 'layers', pageEffect: 'none',
  shape: { kind: 'led' },
  ...over,
});

const one = (over: Record<string, unknown>, needle: string, i = io) => {
  const errors = validateProjects([make(over)], i);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(needle);
};

it('accepts a valid project', () => expect(validateProjects([make()], io)).toEqual([]));
it('rejects an empty or non-list input', () => {
  expect(validateProjects([], io)).toHaveLength(1);
  expect(validateProjects('x', io)).toHaveLength(1);
});
it('reports a missing credit.claude', () => one({ credit: { me: 'm' } }, 'credit.claude'));
it('reports a timeline of 3 items', () => one({ timeline: ['1', '2', '3'] }, 'timeline'));
it('reports a timeline of 8 items', () => one({ timeline: ['1', '2', '3', '4', '5', '6', '7', '8'] }, 'timeline'));
it('reports a bad colour.tint', () => one({ colour: { accent: '#6fd6d2', tint: 'teal' } }, 'colour.tint'));
it('reports a bad date', () => one({ date: '2026-13' }, 'date'));
it('reports a bad font', () => one({ font: 'comic' }, 'font'));
it('reports a bad demo', () => one({ demo: 'video' }, 'demo'));
it('reports a picture without alt', () => one({ pictures: { idea: { src: 'projects/one/a.webp', caption: 'cap' } } }, 'alt'));
it('reports a picture whose file does not exist', () => {
  one({}, 'a.webp', { fileExists: (p) => p !== 'projects/one/a.webp', lineCount: () => 400 });
});
it('reports a code excerpt with reversed lines', () => {
  one({ pictures: { inside: { code: 'boot.py', lines: [30, 13], caption: 'cap' } } }, 'lines');
});
it('reports a code excerpt past the end of the file', () => {
  one({ pictures: { inside: { code: 'boot.py', lines: [13, 401], caption: 'cap' } } }, 'lines');
});
it('reports a duplicate id', () => {
  const errors = validateProjects([make(), make()], io);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain('id');
});
it('reports a reserved id', () => one({ id: 'about' }, 'id'));
it('reserves the page ids', () => {
  for (const id of ['top', 'opening', 'about', 'main', 'chapter-menu', 'projects']) {
    expect(validateProjects([make({ id })], io).length).toBeGreaterThan(0);
  }
});

it("rejects a code excerpt name that isn't a plain file name", () => {
  const code = (name: string) => ({ inside: { code: name, lines: [1, 2], caption: 'cap' } });
  expect(validateProjects([make({ pictures: code('boot.py') })], io)).toEqual([]);
  for (const bad of ['../boot.py', 'sub/boot.py', 'a\\b.py', '..']) {
    expect(bad.includes('..') || bad.includes('/') || bad.includes('\\')).toBe(true);
    const errors = validateProjects([make({ pictures: code(bad) })], io);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('"pictures.inside.code" must be a plain file name');
  }
});

it("reads each code file's line count once", () => {
  const lineCount = vi.fn(() => 400);
  validateProjects([make({ pictures: { inside: { code: 'boot.py', lines: [1, 900], caption: 'cap' } } })], { fileExists: () => true, lineCount });
  expect(lineCount).toHaveBeenCalledTimes(1);
});

it('reports malformed lists without throwing', () => {
  expect(validateProjects([null], io)).toEqual(['project 1: must be an object']);
  expect(validateProjects([{}], io)).toContain('project 1: "id" is required and must be text');
  expect(validateProjects([make({ pictures: 'x' })], io).join('\n')).toContain('"pictures" must be an object');
});

it('homeSrc is required for chrome-object and ascii-object', () => {
  one({ homeEffect: 'chrome-object' }, 'homeSrc');
  one({ homeEffect: 'ascii-object' }, 'homeSrc');
  expect(validateProjects([make({ homeEffect: 'pico' })], io)).toEqual([]);
  expect(validateProjects([make({ homeEffect: 'chrome-object', homeSrc: 'projects/one/body.svg' })], io)).toEqual([]);
});
it('homeSrc must exist and must not start with a slash', () => {
  one({ homeEffect: 'chrome-object', homeSrc: '/projects/one/body.svg' }, 'slash');
  one({ homeEffect: 'ascii-object', homeSrc: 'projects/one/body.glb' }, 'file not found', { fileExists: (p) => p !== 'projects/one/body.glb', lineCount: () => 400 });
});
