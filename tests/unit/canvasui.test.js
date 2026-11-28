import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ITEMS, checkLock, fetchItem, main, makeLock, sha256, upToDate, verify } from '../../tools/lib/canvasui.mjs';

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
    expect(upToDate(root, lock, ['fake-item'])).toBe(false);
    writeFileSync(file, item.files[0].content);
    expect(upToDate(root, lock, ['fake-item'])).toBe(true);
    const lockPath = join(root, 'canvasui.lock.json');
    writeFileSync(lockPath, JSON.stringify(makeLock(ITEMS.map((name) => ({ ...item, name })))));
    const boom = async () => {
      throw new Error('fetch must not be called');
    };
    expect(await main({ root, lockPath, fetchImpl: boom, update: false })).toBe(0);
    writeFileSync(file, item.files[0].content + '// edited');
    expect(upToDate(root, lock, ['fake-item'])).toBe(false);
    expect(sha256('a')).toHaveLength(64);
  });

  it('upToDate is false when an item is missing from the lock', async () => {
    const item = await fetchItem('fake-item', fakeFetch(fixture('good-item')));
    const lock = makeLock([item]);
    const root = mkdtempSync(join(tmpdir(), 'canvasui-'));
    mkdirSync(join(root, 'components', 'canvasui'), { recursive: true });
    writeFileSync(join(root, item.files[0].path), item.files[0].content);
    expect(upToDate(root, lock, ['fake-item'])).toBe(true);
    expect(upToDate(root, lock, ['fake-item', 'other-item'])).toBe(false);
  });

  it("checkLock flags a lock entry that isn't in ITEMS", async () => {
    const item = await fetchItem('fake-item', fakeFetch(fixture('good-item')));
    const lock = makeLock([item, { ...item, name: 'old-item' }]);
    expect(checkLock([item], lock)).toContain('old-item: locked but not in ITEMS');
  });

  it('verify reports a missing file, a changed file and a missing lock entry without fetching', async () => {
    const fetchSpy = vi.fn();
    const globalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy;
    try {
      const item = await fetchItem('fake-item', fakeFetch(fixture('good-item')));
      const lock = makeLock([item]);
      const root = mkdtempSync(join(tmpdir(), 'canvasui-'));
      mkdirSync(join(root, 'components', 'canvasui'), { recursive: true });
      expect(verify(root, lock, ['fake-item']).join(' | ')).toContain('Fake.tsx');
      writeFileSync(join(root, item.files[0].path), item.files[0].content + 'x');
      expect(verify(root, lock, ['fake-item']).join(' | ')).toContain('does not match');
      writeFileSync(join(root, item.files[0].path), item.files[0].content);
      expect(verify(root, lock, ['fake-item'])).toEqual([]);
      expect(verify(root, lock, ['fake-item', 'new-item']).join(' | ')).toContain('new-item: not in canvasui.lock.json');
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = globalFetch;
    }
  });

  describe('main', () => {
    const setup = () => {
      const root = mkdtempSync(join(tmpdir(), 'canvasui-'));
      return { root, lockPath: join(root, 'canvasui.lock.json'), file: join(root, 'components/canvasui/Fake.tsx') };
    };
    const quiet = () => [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'log').mockImplementation(() => {})];

    it('without --update exits 1 on a mismatch and writes nothing', async () => {
      const { root, lockPath, file } = setup();
      writeFileSync(lockPath, JSON.stringify({ items: {} }));
      const spies = quiet();
      expect(await main({ root, lockPath, fetchImpl: fakeFetch(fixture('good-item')), update: false })).toBe(1);
      spies.forEach((s) => s.mockRestore());
      expect(existsSync(file)).toBe(false);
      expect(readFileSync(lockPath, 'utf8')).toBe('{"items":{}}');
    });

    it('--update writes the lock and the files', async () => {
      const { root, lockPath, file } = setup();
      const spies = quiet();
      expect(await main({ root, lockPath, fetchImpl: fakeFetch(fixture('good-item')), update: true })).toBe(0);
      spies.forEach((s) => s.mockRestore());
      expect(existsSync(file)).toBe(true);
      expect(Object.keys(JSON.parse(readFileSync(lockPath, 'utf8')).items)).toEqual(ITEMS);
    });

    it('exits 1 and writes nothing when fetch throws', async () => {
      const { root, lockPath, file } = setup();
      const spies = quiet();
      const boom = async () => {
        throw new Error('network down');
      };
      expect(await main({ root, lockPath, fetchImpl: boom, update: true })).toBe(1);
      spies.forEach((s) => s.mockRestore());
      expect(existsSync(file)).toBe(false);
      expect(existsSync(lockPath)).toBe(false);
    });

    it('exits 1 on malformed JSON', async () => {
      const { root, lockPath } = setup();
      writeFileSync(lockPath, '{not json');
      const spies = quiet();
      expect(await main({ root, lockPath, fetchImpl: fakeFetch(fixture('good-item')), update: false })).toBe(1);
      spies.forEach((s) => s.mockRestore());
    });
  });

  it('fetchItem rejects backslash and absolute paths', async () => {
    const windows = 'components\\canvasui\\X.tsx';
    expect(windows).toContain('\\');
    const bad = (path) => ({ files: [{ path, content: 'x' }] });
    await expect(fetchItem('x', fakeFetch(bad(windows)))).rejects.toThrow(/outside/);
    await expect(fetchItem('x', fakeFetch(bad('/etc/x.tsx')))).rejects.toThrow(/outside/);
  });
});
