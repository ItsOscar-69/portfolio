import fs from 'node:fs';
import path from 'node:path';
import { existsExactly } from './lib/exists-exactly.mjs';
import { projects } from '../src/content/projects.ts';
import { validateProjects } from '../src/content/validate.ts';

const pub = path.resolve('public');
const errors = validateProjects(projects, {
  fileExists: (p) => existsExactly(pub, p),
  lineCount: (p) => fs.readFileSync(path.join(pub, p), 'utf8').split('\n').length,
});

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Content OK: ${projects.length} projects.`);
