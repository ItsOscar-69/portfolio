import { describe, it, expect } from 'vitest';
import { resample, normalizePoints, stageLayout, viewHalfSize, ndcToStage, cloudPoints, fieldPoints, jitterAround, SHAPE_BASE } from '../../src/lib/shapes.ts';
import type { PointSet } from '../../src/lib/shapes.ts';
import { particleCount } from '../../src/lib/tier.js';
import { mulberry32 } from '../../src/lib/rng.js';

const source = () => {
  const rng = mulberry32(99);
  const positions = new Float32Array(1234 * 3).map(() => rng());
  const colors = new Float32Array(1234 * 3).map(() => rng());
  return { positions, colors };
};

const box = (s: PointSet) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.count; i++) for (let k = 0; k < 3; k++) {
    const v = s.positions[i * 3 + k]!;
    if (v < min[k]!) min[k] = v;
    if (v > max[k]!) max[k] = v;
  }
  return { min, max, size: max.map((m, k) => m - min[k]!), centre: max.map((m, k) => (m + min[k]!) / 2) };
};

describe('resample', () => {
  it('gives exactly the tier counts', () => {
    for (const tier of ['high', 'mid', 'low']) {
      const n = particleCount(SHAPE_BASE, tier);
      const s = resample(source(), n, mulberry32(1));
      expect(s.count).toBe(n);
      expect(s.positions.length).toBe(n * 3);
      expect(s.colors.length).toBe(n * 3);
    }
    expect(particleCount(SHAPE_BASE, 'high')).toBe(40000);
    expect(particleCount(SHAPE_BASE, 'mid')).toBe(20000);
    expect(particleCount(SHAPE_BASE, 'low')).toBe(8000);
  });
  it('is deterministic per seed', () => {
    const a = resample(source(), 500, mulberry32(5));
    const b = resample(source(), 500, mulberry32(5));
    const c = resample(source(), 500, mulberry32(6));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.positions)).not.toEqual(Array.from(c.positions));
  });
  it('throws on an empty source', () => {
    expect(() => resample({ positions: new Float32Array(0), colors: new Float32Array(0) }, 10, mulberry32(1))).toThrow();
  });
});

describe('normalizePoints', () => {
  const make = (sx: number, sy: number, sz: number): PointSet => {
    const rng = mulberry32(3);
    const n = 300;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = 10 + rng() * sx;
      positions[i * 3 + 1] = -4 + rng() * sy;
      positions[i * 3 + 2] = 2 + rng() * sz;
    }
    // pin the extremes so the box is exact
    positions.set([10, -4, 2, 10 + sx, -4 + sy, 2 + sz], 0);
    return { positions, colors: new Float32Array(n * 3), count: n, alpha: 1 };
  };
  it('scales the largest box side to `scale` and centres on the offset', () => {
    const out = normalizePoints(make(5, 2, 1), { scale: 3, xOffset: 0.5, yOffset: -0.25 });
    const b = box(out);
    expect(Math.max(...b.size)).toBeCloseTo(3, 5);
    expect(b.centre[0]).toBeCloseTo(0.5, 5);
    expect(b.centre[1]).toBeCloseTo(-0.25, 5);
    expect(b.centre[2]).toBeCloseTo(0, 5);
  });
  it('scales by the z size when z is deepest', () => {
    const out = normalizePoints(make(1, 2, 8), { scale: 2, xOffset: 0, yOffset: 0 });
    const b = box(out);
    expect(b.size[2]).toBeCloseTo(2, 5);
    expect(b.size[0]).toBeCloseTo(0.25, 5);
  });
});

describe('stageLayout', () => {
  const aspects = [0.46, 0.75, 1.0, 1.33, 1.6, 2.17];
  for (const kind of ['words', 'body', 'pi'] as const) {
    it(`${kind} fits on screen at every aspect`, () => {
      for (const aspect of aspects) {
        const { halfW, halfH } = viewHalfSize(aspect);
        const l = stageLayout(kind, aspect);
        expect(Math.abs(l.xOffset) + l.scale / 2).toBeLessThanOrEqual(0.95 * halfW);
        expect(Math.abs(l.yOffset) + l.scale / 2).toBeLessThanOrEqual(0.95 * halfH);
        expect(l.scale).toBeGreaterThan(0);
      }
    });
  }
  it('puts body and pi on the right and words centred on wide screens', () => {
    for (const aspect of [1.2, 1.6, 2.17]) {
      const { halfW } = viewHalfSize(aspect);
      expect(stageLayout('body', aspect).xOffset).toBeGreaterThanOrEqual(0.25 * halfW);
      expect(stageLayout('pi', aspect).xOffset).toBeGreaterThanOrEqual(0.25 * halfW);
      expect(stageLayout('words', aspect).xOffset).toBe(0);
      expect(stageLayout('words', aspect).yOffset).toBeGreaterThanOrEqual(0);
    }
  });
  it('puts every object in the upper half on phones', () => {
    for (const aspect of [0.46, 0.6, 0.75]) {
      for (const kind of ['words', 'body', 'pi'] as const) expect(stageLayout(kind, aspect).yOffset).toBeGreaterThan(0);
    }
  });
});

describe('view and misc point tools', () => {
  it('viewHalfSize follows the camera', () => {
    const { halfW, halfH } = viewHalfSize(2);
    expect(halfH).toBeCloseTo(Math.tan((55 / 2) * Math.PI / 180) * 4, 10);
    expect(halfW).toBeCloseTo(halfH * 2, 10);
  });
  it('ndcToStage maps x, y and depth', () => {
    const { halfW, halfH } = viewHalfSize(1.5);
    const out = ndcToStage(new Float32Array([1, -1, 1]), 1.5);
    expect(out[0]).toBeCloseTo(halfW, 5);
    expect(out[1]).toBeCloseTo(-halfH, 5);
    expect(out[2]).toBeCloseTo(0.3, 5);
  });
  it('cloudPoints sit within a radius-1.6 sphere', () => {
    const s = cloudPoints(200, mulberry32(1), ['#ff0000', '#00ff00']);
    expect(s.count).toBe(200);
    for (let i = 0; i < 200; i++) {
      expect(Math.hypot(s.positions[i * 3]!, s.positions[i * 3 + 1]!, s.positions[i * 3 + 2]!)).toBeLessThanOrEqual(1.6 + 1e-5);
    }
  });
  it('fieldPoints fill 1.2x the view with alpha 0.3', () => {
    const { halfW, halfH } = viewHalfSize(1.5);
    const s = fieldPoints(300, mulberry32(1), 1.5);
    expect(s.alpha).toBe(0.3);
    for (let i = 0; i < 300; i++) {
      expect(Math.abs(s.positions[i * 3]!)).toBeLessThanOrEqual(halfW * 1.2 + 1e-5);
      expect(Math.abs(s.positions[i * 3 + 1]!)).toBeLessThanOrEqual(halfH * 1.2 + 1e-5);
      expect(Math.abs(s.positions[i * 3 + 2]!)).toBeLessThanOrEqual(1);
    }
  });
  it('jitterAround stays within the radius of a centre and takes its colour', () => {
    const centres = new Float32Array([0, 0, 0, 10, 0, 0]);
    const colours = new Float32Array([1, 0, 0, 0, 1, 0]);
    const s = jitterAround(centres, colours, 100, mulberry32(2), 0.1);
    for (let i = 0; i < 100; i++) {
      const x = s.positions[i * 3]!;
      const near = Math.min(Math.abs(x), Math.abs(x - 10));
      expect(near).toBeLessThanOrEqual(0.1 + 1e-5);
      expect(s.colors[i * 3] === 1 || s.colors[i * 3 + 1] === 1).toBe(true);
    }
  });
});
