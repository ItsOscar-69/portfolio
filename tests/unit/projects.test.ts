import { it, expect } from 'vitest';
import fs from 'node:fs';
import { projects } from '../../src/content/projects.ts';
import { validateProjects } from '../../src/content/validate.ts';

const io = {
  fileExists: (p: string) => fs.existsSync('public/' + p),
  lineCount: (p: string) => fs.readFileSync('public/' + p, 'utf8').split('\n').length,
};

it('the real list is valid', () => expect(validateProjects(projects, io)).toEqual([]));
it('has the four projects in order', () => {
  expect(projects.map((p) => p.id)).toEqual(['halcyon-somatics', 'ascii-mirror', 'pico-light-show', 'dead-tired']);
});
it('only ASCII Mirror has a badge, and it is Finished', () => {
  expect(projects.filter((p) => p.badge).map((p) => [p.id, p.badge])).toEqual([['ascii-mirror', 'Finished']]);
});
