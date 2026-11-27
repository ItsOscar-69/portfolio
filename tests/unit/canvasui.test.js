import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ITEMS, checkLock, fetchItem, main, makeLock, sha256, upToDate } from '../../tools/lib/canvasui.mjs';

const fixture = (n) => JSON.parse(readFileSync(new URL(`../fixtures/canvasui/${n}.json`, import.meta.url), 'utf8'));
const fakeFetch = (data, status = 200) => async () => ({ status, json: async () => data });

describe('canvasui fetcher', () => {
  it('lists the six items in order', () => {
    expect(ITEMS).toHaveLength(6);
    expect(ITEMS[0]).toBe('particle-object-react');
    expect(ITEMS[5]).toBe('peel-react');
  });

  it('fetchItem returns the fixture files', async () => {
    const urls = [];
    const item = await fetchItem('fake-item', async (u) => {
      urls.push(u);
      return { status: 200, json: async () => fixture('good-item') };
    });
    expect(urls).toEqual(['https://canvasui.dev/r/fake-item.json']);
    expect(item.name).toBe('fake-item');
    expect(item.files).toEqual([{ path: 'components/canvasui/Fake.tsx', content: fixture('good-item').files[0].content }]);
  });

  it('fetchItem rejects paths outside components/canvasui', async () => {
    await expect(fetchItem('x', fakeFetch(fixture('traversal-item')))).rejects.toThrow(/evil/);
    await expect(fetchItem('x', fakeFetch(fixture('outside-item')))).rejects.toThrow(/app\/page\.tsx/);
  });

  it('fetchItem rejects a 404', async () => {
    await expect(fetchItem('x', fakeFetch({}, 404))).rejects.toThrow(/404/);
  });

  it('checkLock accepts a matching lock and flags changes', async () => {
    const item = await fetchItem('fake-item', fakeFetch(fixture('good-item')));
    const lock = makeLock([item]);
    expect(checkLock([item], lock)).toEqual([]);
    const changed = { ...item, files: [{ ...item.files[0], content: item.files[0].content + ' ' }] };
    expect(checkLock([changed], lock).join('\n')).toContain('components/canvasui/Fake.tsx');
    expect(checkLock([item], { items: {} }).join('\n')).toContain('fake-item');
    const extra = { ...item, files: [...item.files, { path: 'components/canvasui/Other.tsx', content: 'x' }] };
    expect(checkLock([extra], lock).join('\n')).toContain('Other.tsx');
  });

  it('upToDate and main skip fetching when files match', async () => {
    const item = await fetchItem('fake-item', fakeFetch(fixture('good-item')));
    const lock = makeLock([item]);
    const root = mkdtempSync(join(tmpdir(), 'canvasui-'));
    const file = join(root, item.files[0].path);
    mkdirSync(join(root, 'components', 'canvasui'), { recursive: true });
    expect(upToDate(root, lock)).toBe(false);
    writeFileSync(file, item.files[0].content);
    expect(upToDate(root, lock)).toBe(true);
    const lockPath = join(root, 'canvasui.lock.json');
    writeFileSync(lockPath, JSON.stringify(lock));
    const boom = async () => {
      throw new Error('fetch must not be called');
    };
    expect(await main({ root, lockPath, fetchImpl: boom, update: false })).toBe(0);
    writeFileSync(file, item.files[0].content + '// edited');
    expect(upToDate(root, lock)).toBe(false);
    expect(sha256('a')).toHaveLength(64);
  });
});
