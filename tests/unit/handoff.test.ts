import { describe, it, expect } from 'vitest';
import { FADE_MS, particleProgress, driftAmount, curlDrift, approach, particleOffset, DRIFT, IDLE, idleOffset } from '../../src/lib/handoff.ts';
import { mulberry32 } from '../../src/lib/rng.js';

describe('particleProgress', () => {
  it('is 0 at t=0 and 1 at t=1 for any delay', () => {
    for (const d of [0, 0.5, 1]) {
      expect(particleProgress(0, d)).toBe(0);
      expect(particleProgress(1, d)).toBe(1);
    }
  });
  it('rises with t', () => {
    let last = -1;
    for (let t = 0; t <= 1; t += 0.05) {
      const p = particleProgress(t, 0.4);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
  });
  it('starts later for a larger delay', () => {
    expect(particleProgress(0.3, 0)).toBeGreaterThan(particleProgress(0.3, 1));
  });
});

describe('driftAmount', () => {
  it('is 0 at the ends and 1 in the middle', () => {
    expect(driftAmount(0)).toBeCloseTo(0, 12);
    expect(driftAmount(1)).toBeCloseTo(0, 12);
    expect(driftAmount(0.5)).toBeCloseTo(1, 12);
  });
});

describe('curlDrift', () => {
  it('is divergence-free and bounded by 1', () => {
    const rng = mulberry32(7);
    const h = 1e-4;
    for (let i = 0; i < 20; i++) {
      const x = (rng() - 0.5) * 6, y = (rng() - 0.5) * 6, z = (rng() - 0.5) * 2, t = rng() * 10;
      const dx = (curlDrift(x + h, y, z, t)[0] - curlDrift(x - h, y, z, t)[0]) / (2 * h);
      const dy = (curlDrift(x, y + h, z, t)[1] - curlDrift(x, y - h, z, t)[1]) / (2 * h);
      const dz = (curlDrift(x, y, z + h, t)[2] - curlDrift(x, y, z - h, t)[2]) / (2 * h);
      expect(Math.abs(dx + dy + dz)).toBeLessThan(1e-4);
      const v = curlDrift(x, y, z, t);
      expect(Math.hypot(...v)).toBeLessThanOrEqual(1);
    }
  });
});

describe('particleOffset', () => {
  it('is zero at the ends and falls in the middle', () => {
    expect(particleOffset(0, 1, 1, 0, 0).every((c) => Math.abs(c) < 1e-12)).toBe(true);
    const mid = particleOffset(0.5, 0, 0, 0, 0);
    const c = curlDrift(0, 0, 0, 0);
    expect(mid[1]).toBeCloseTo(c[1] * DRIFT.curl - DRIFT.fall, 12);
  });
});

// About's field drifts at rest (spec §4.1): a gentle offset that keeps moving but never strays far.
describe('idleOffset', () => {
  it('is divergence-free and never exceeds IDLE.amplitude', () => {
    const rng = mulberry32(11);
    const h = 1e-4;
    for (let i = 0; i < 20; i++) {
      const x = (rng() - 0.5) * 6, y = (rng() - 0.5) * 6, z = (rng() - 0.5) * 2, t = rng() * 100;
      const dx = (idleOffset(x + h, y, z, t)[0] - idleOffset(x - h, y, z, t)[0]) / (2 * h);
      const dy = (idleOffset(x, y + h, z, t)[1] - idleOffset(x, y - h, z, t)[1]) / (2 * h);
      const dz = (idleOffset(x, y, z + h, t)[2] - idleOffset(x, y, z - h, t)[2]) / (2 * h);
      expect(Math.abs(dx + dy + dz)).toBeLessThan(1e-6);
      expect(Math.hypot(...idleOffset(x, y, z, t))).toBeLessThanOrEqual(IDLE.amplitude);
    }
  });
  it('changes over time', () => {
    const rng = mulberry32(12);
    for (let i = 0; i < 20; i++) {
      const x = (rng() - 0.5) * 6, y = (rng() - 0.5) * 6, z = (rng() - 0.5) * 2, t = rng() * 100;
      const a = idleOffset(x, y, z, t);
      const b = idleOffset(x, y, z, t + 1);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(0);
    }
  });
});

describe('approach', () => {
  it('two 8 ms steps equal one 16 ms step', () => {
    const two = approach(approach(0, 1, 0.008), 1, 0.008);
    expect(two).toBeCloseTo(approach(0, 1, 0.016), 12);
  });
  it('reaches 1 from 0 within 0.4 s and never overshoots', () => {
    let v = 0;
    for (let i = 0; i < 25; i++) {
      v = approach(v, 1, 0.016);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(v).toBe(1);
    expect(FADE_MS).toBe(400);
    expect(approach(1, 0, 10)).toBe(0);
  });
});
