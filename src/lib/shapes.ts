// Shape tools for the home page's particle stage: pure, no DOM or WebGL.

export interface PointSet { positions: Float32Array; colors: Float32Array; count: number; alpha: number }
export interface Layout { scale: number; xOffset: number; yOffset: number }

export const STAGE_CAMERA = { fov: 55, distance: 4 }; // also passed to every Canvas UI object effect
export const PARTICLE_SIZE = 2.2; // CSS px; also Particle Object's `size`
export const SHAPE_BASE = 40000; // particleCount(SHAPE_BASE, tier) = 40k / 20k / 8k

export function viewHalfSize(aspect: number): { halfW: number; halfH: number } {
  const halfH = Math.tan((STAGE_CAMERA.fov / 2) * Math.PI / 180) * STAGE_CAMERA.distance;
  return { halfW: halfH * aspect, halfH };
}

export function resample(src: { positions: Float32Array; colors: Float32Array }, count: number, rng: () => number): PointSet {
  const n = Math.floor(src.positions.length / 3);
  if (n === 0) throw new Error('resample: the source has no points');
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const j = Math.min(n - 1, Math.floor(rng() * n)) * 3;
    positions.set(src.positions.subarray(j, j + 3), i * 3);
    colors.set(src.colors.subarray(j, j + 3), i * 3);
  }
  return { positions, colors, count, alpha: 1 };
}

// Matches Canvas UI's model fit: centre the 3D box, scale its largest side (x, y or z) to `scale`, then offset.
export function normalizePoints(set: PointSet, layout: Layout): PointSet {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < set.count; i++) {
    for (let k = 0; k < 3; k++) {
      const v = set.positions[i * 3 + k]!;
      if (v < min[k]!) min[k] = v;
      if (v > max[k]!) max[k] = v;
    }
  }
  const largest = Math.max(max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!);
  const f = largest > 0 ? layout.scale / largest : 1;
  const cx = (min[0]! + max[0]!) / 2, cy = (min[1]! + max[1]!) / 2, cz = (min[2]! + max[2]!) / 2;
  const positions = new Float32Array(set.count * 3);
  for (let i = 0; i < set.count; i++) {
    positions[i * 3] = (set.positions[i * 3]! - cx) * f + layout.xOffset;
    positions[i * 3 + 1] = (set.positions[i * 3 + 1]! - cy) * f + layout.yOffset;
    positions[i * 3 + 2] = (set.positions[i * 3 + 2]! - cz) * f;
  }
  return { positions, colors: set.colors, count: set.count, alpha: set.alpha };
}

// Where each chapter's object sits. `scale` is the object's largest side in stage units.
// Every layout is capped so |offset| + scale / 2 stays within 0.95 of the view (with a hair of margin).
export function stageLayout(kind: 'words' | 'body' | 'pi', aspect: number): Layout {
  const { halfW, halfH } = viewHalfSize(aspect);
  const fit = (desired: number, x: number, y: number): Layout => {
    const room = Math.min(0.95 * halfW - Math.abs(x), 0.95 * halfH - Math.abs(y));
    return { scale: Math.min(desired, 2 * room * 0.99), xOffset: x, yOffset: y };
  };
  if (aspect < 0.8) {
    // Phone: everything in the upper half, text below.
    return fit(1.7 * halfW, 0, 0.4 * halfH);
  }
  if (aspect < 1.2) {
    return fit(kind === 'words' ? 1.6 * halfW : 1.3 * halfW, 0, 0.2 * halfH);
  }
  if (kind === 'words') return fit(1.6 * halfW, 0, 0.1 * halfH);
  return fit(kind === 'body' ? 1.5 * halfH : 1.6 * halfH, 0.45 * halfW, 0);
}

export function ndcToStage(ndc: Float32Array, aspect: number, depth = 0.3): Float32Array {
  const { halfW, halfH } = viewHalfSize(aspect);
  const out = new Float32Array(ndc.length);
  for (let i = 0; i < ndc.length; i += 3) {
    out[i] = ndc[i]! * halfW;
    out[i + 1] = ndc[i + 1]! * halfH;
    out[i + 2] = ndc[i + 2]! * depth;
  }
  return out;
}

export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.replace('#', ''), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

// A sphere of radius 1.6 (uniform in volume), the accent colours mixed evenly.
export function cloudPoints(count: number, rng: () => number, accents: string[]): PointSet {
  const rgb = accents.map(hexToRgb);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = rng() * 2 - 1, phi = rng() * Math.PI * 2, r = 1.6 * Math.cbrt(rng());
    const s = Math.sqrt(1 - u * u);
    positions.set([r * s * Math.cos(phi), r * u, r * s * Math.sin(phi)], i * 3);
    colors.set(rgb[Math.min(rgb.length - 1, Math.floor(rng() * rgb.length))] ?? [1, 1, 1], i * 3);
  }
  return { positions, colors, count, alpha: 1 };
}

// A faint field of ice-white dots 1.2x the view in x and y, z within +-1.
export function fieldPoints(count: number, rng: () => number, aspect: number): PointSet {
  const { halfW, halfH } = viewHalfSize(aspect);
  const [r, g, b] = hexToRgb('#e6f4f7');
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions.set([(rng() * 2 - 1) * halfW * 1.2, (rng() * 2 - 1) * halfH * 1.2, rng() * 2 - 1], i * 3);
    colors.set([r, g, b], i * 3);
  }
  return { positions, colors, count, alpha: 0.3 };
}

// `count` points scattered within `radius` of randomly chosen centres, each taking its centre's colour.
export function jitterAround(centres: Float32Array, colours: Float32Array, count: number, rng: () => number, radius: number): PointSet {
  const n = Math.floor(centres.length / 3);
  if (n === 0) throw new Error('jitterAround: no centres');
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const j = Math.min(n - 1, Math.floor(rng() * n)) * 3;
    const u = rng() * 2 - 1, phi = rng() * Math.PI * 2, r = radius * Math.cbrt(rng());
    const s = Math.sqrt(1 - u * u);
    positions[i * 3] = centres[j]! + r * s * Math.cos(phi);
    positions[i * 3 + 1] = centres[j + 1]! + r * u;
    positions[i * 3 + 2] = centres[j + 2]! + r * s * Math.sin(phi);
    colors.set(colours.subarray(j, j + 3), i * 3);
  }
  return { positions, colors, count, alpha: 1 };
}
