import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// True only when every segment of `rel` matches a directory entry's exact
// spelling, so a wrong-case name fails here as it would on a case-sensitive host.
export function existsExactly(root, rel) {
  let dir = root;
  for (const part of rel.split('/')) {
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return false;
    }
    if (!entries.includes(part)) return false;
    dir = join(dir, part);
  }
  return true;
}
