import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const ITEMS = [
  'particle-object-react',
  'chrome-object-react',
  'ascii-object-react',
  'decrypt-reveal-react',
  'ascii-sweep-react',
  'peel-react',
];

const PATH_RE = /^components\/canvasui\/[A-Za-z0-9]+\.tsx$/;

export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export async function fetchItem(name, fetchImpl = fetch) {
  const res = await fetchImpl(`https://canvasui.dev/r/${name}.json`);
  if (!res || res.status !== 200) {
    throw new Error(`fetching ${name} failed (HTTP ${res ? res.status : 'no response'})`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.files)) {
    throw new Error(`${name} has no files list`);
  }
  const files = data.files.map((f) => {
    if (typeof f?.path !== 'string' || !PATH_RE.test(f.path)) {
      throw new Error(`${name} lists a file outside components/canvasui/: ${String(f?.path)}`);
    }
    if (typeof f.content !== 'string') {
      throw new Error(`${name} file ${f.path} has no content`);
    }
    return { path: f.path, content: f.content };
  });
  return { name, files };
}

export function checkLock(items, lock) {
  const errors = [];
  const locked = lock?.items ?? {};
  for (const item of items) {
    const want = locked[item.name];
    if (!want) {
      errors.push(`${item.name}: not in canvasui.lock.json`);
      continue;
    }
    const seen = new Set();
    for (const f of item.files) {
      seen.add(f.path);
      if (!(f.path in want)) errors.push(`${item.name}: ${f.path} is not in canvasui.lock.json`);
      else if (want[f.path] !== sha256(f.content)) errors.push(`${item.name}: ${f.path} does not match its fingerprint`);
    }
    for (const p of Object.keys(want)) {
      if (!seen.has(p)) errors.push(`${item.name}: ${p} is locked but was not provided`);
    }
  }
  const names = new Set(items.map((i) => i.name));
  for (const name of Object.keys(locked)) {
    if (!names.has(name)) errors.push(`${name}: locked but not in ITEMS`);
  }
  return errors;
}

export function makeLock(items) {
  const order = (n) => {
    const i = ITEMS.indexOf(n);
    return i === -1 ? ITEMS.length : i;
  };
  const sorted = [...items].sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));
  const out = { items: {} };
  for (const item of sorted) {
    const files = {};
    for (const f of [...item.files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
      files[f.path] = sha256(f.content);
    }
    out.items[item.name] = files;
  }
  return out;
}

export function upToDate(root, lock, items = ITEMS) {
  const locked = lock?.items ?? {};
  if (items.some((name) => !locked[name])) return false;
  let count = 0;
  for (const files of Object.values(locked)) {
    for (const [p, hash] of Object.entries(files)) {
      const full = join(root, p);
      if (!existsSync(full)) return false;
      if (sha256(readFileSync(full, 'utf8')) !== hash) return false;
      count++;
    }
  }
  return count > 0;
}

// Offline check: hashes the local files against the lock. Never fetches.
export function verify(root, lock, items = ITEMS) {
  const errors = [];
  const locked = lock?.items ?? {};
  for (const name of items) {
    if (!locked[name]) errors.push(`${name}: not in canvasui.lock.json`);
  }
  for (const [name, files] of Object.entries(locked)) {
    if (!items.includes(name)) errors.push(`${name}: locked but not in ITEMS`);
    for (const [p, hash] of Object.entries(files)) {
      const full = join(root, p);
      if (!existsSync(full)) errors.push(`${name}: ${p} is missing`);
      else if (sha256(readFileSync(full, 'utf8')) !== hash) errors.push(`${name}: ${p} does not match its fingerprint`);
    }
  }
  return errors;
}

export async function main({ root, lockPath, fetchImpl = fetch, update = false }) {
  let lock = null;
  try {
    if (existsSync(lockPath)) lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  } catch (err) {
    console.error(`Canvas UI: could not read canvasui.lock.json: ${err.message}`);
    return 1;
  }
  if (!update && lock && upToDate(root, lock)) {
    console.log('Canvas UI: up to date');
    return 0;
  }
  const items = [];
  for (const name of ITEMS) {
    try {
      items.push(await fetchItem(name, fetchImpl));
    } catch (err) {
      console.error(`Canvas UI: could not fetch ${name}: ${err.message}`);
      return 1;
    }
  }
  if (update) {
    lock = makeLock(items);
    writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
    console.log('Canvas UI: wrote canvasui.lock.json');
  } else {
    const errors = lock ? checkLock(items, lock) : ['canvasui.lock.json is missing (run npm run canvasui -- --update)'];
    if (errors.length) {
      for (const e of errors) console.error(`Canvas UI: ${e}`);
      return 1;
    }
  }
  let written = 0;
  for (const item of items) {
    for (const f of item.files) {
      const full = join(root, f.path);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, f.content, 'utf8');
      written++;
    }
  }
  console.log(`Canvas UI: wrote ${written} files`);
  return 0;
}
