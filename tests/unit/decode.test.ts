import { describe, it, expect } from 'vitest';
import { scrambleFrame, GLYPHS, DECODE_MS } from '../../src/lib/decode.ts';
import { mulberry32 } from '../../src/lib/rng.js';

const T = 'BUILT WITH CLAUDE, CODE.';

describe('scrambleFrame', () => {
  it('constants', () => {
    expect(DECODE_MS).toBe(900);
    expect(GLYPHS).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*+=<>/');
  });
  it('progress 1 returns the target', () => expect(scrambleFrame(T, 1, mulberry32(1))).toBe(T));
  it('progress 0.5 keeps the settled prefix', () => {
    const n = Math.floor(0.5 * T.length);
    expect(scrambleFrame(T, 0.5, mulberry32(2)).slice(0, n)).toBe(T.slice(0, n));
  });
  it('length is stable, kept characters stay, others are glyphs', () => {
    for (const p of [0, 0.3, 0.7]) {
      const out = scrambleFrame(T, p, mulberry32(3));
      const settled = Math.floor(p * T.length);
      expect(out.length).toBe(T.length);
      for (let i = 0; i < T.length; i++) {
        if (/[\s.,]/.test(T[i])) expect(out[i]).toBe(T[i]);
        else if (i >= settled) expect(GLYPHS).toContain(out[i]);
      }
    }
  });
  it('same seed, same frame', () => {
    expect(scrambleFrame(T, 0.2, mulberry32(9))).toBe(scrambleFrame(T, 0.2, mulberry32(9)));
  });
});
