import { describe, it, expect, vi } from 'vitest';
import { createHomeStore } from '../../src/chapters/home-store.ts';

describe('home store', () => {
  it('merges patches into the state', () => {
    const s = createHomeStore();
    const before = s.get();
    s.set({ scrollY: 120 });
    expect(s.get().scrollY).toBe(120);
    expect(s.get().vh).toBe(before.vh);
    expect(s.get().stage).toBe('off');
  });
  it('tells subscribers and stops after unsubscribe', () => {
    const s = createHomeStore();
    const fn = vi.fn();
    const off = s.subscribe(fn);
    s.set({ menuOpen: true });
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    s.set({ menuOpen: false });
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('takes initial values', () => {
    expect(createHomeStore({ vh: 900 }).get().vh).toBe(900);
  });
});
