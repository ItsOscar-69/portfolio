import { svgToPolylines } from '../../lib/svg-lines.js';
import { samplePolylines } from '../../lib/polyline.js';
import { hexToRgb, normalizePoints } from '../../lib/shapes.ts';
import type { Layout, PointSet } from '../../lib/shapes.ts';

// The HALCYON body: particles along the wireframe's lines, in ice white.
const FRAME = '#2c4a53'; // the calibration frame and height ruler, which aren't part of the body
const ICE = hexToRgb('#e6f4f7');
const DEPTH = 0.04; // stage units of z jitter either side, so the lines aren't paper-flat

// svgToPolylines walks every path in the live DOM, so the last SVG's lines are kept for refits.
let cached: { text: string; lines: { points: Float32Array; color: [number, number, number] }[] } | null = null;

function linesOf(svgText: string) {
  if (cached?.text !== svgText) {
    const { polylines } = svgToPolylines(svgText);
    const lines = polylines.filter((l) => l.stroke !== FRAME).map((l) => ({ points: l.points, color: ICE }));
    cached = { text: svgText, lines };
  }
  return cached.lines;
}

export function bodyPoints(svgText: string, count: number, rng: () => number, layout: Layout): PointSet {
  const sampled = samplePolylines(linesOf(svgText), count, rng);
  if (!sampled.count) throw new Error('bodyPoints: the SVG has no lines to sample');
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = sampled.positions[i * 2]!;
    positions[i * 3 + 1] = -sampled.positions[i * 2 + 1]!; // SVG y runs down
    colors.set(ICE, i * 3);
  }
  const set = normalizePoints({ positions, colors, count, alpha: 1 }, layout);
  for (let i = 0; i < count; i++) set.positions[i * 3 + 2]! += (rng() * 2 - 1) * DEPTH;
  return set;
}
