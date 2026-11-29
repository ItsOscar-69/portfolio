// Shape tools for the home page's particle stage: pure, no DOM or WebGL.

export interface PointSet { positions: Float32Array; colors: Float32Array; count: number; alpha: number }
export interface Layout { scale: number; xOffset: number; yOffset: number }
export interface Box { min: number[]; max: number[] } // [x, y, z] each

export const STAGE_CAMERA = { fov: 55, distance: 4 }; // also passed to every Canvas UI object effect
export const PARTICLE_SIZE = 2.2; // CSS px; also Particle Object's `size`
export const SHAPE_BASE = 40000; // particleCount(SHAPE_BASE, tier) = 40k / 20k / 8k

// Canvas UI's object effects look at the model from a little below, along (0, -1, 4), where the stage looks straight
// down -z. Seen from the stage, their view is the scene turned by this angle about the x axis.
export const CANVAS_UI_TILT = Math.atan2(1, 4);

// The corners of a box around each shape, centred and in units of its largest side (x, y and z, z towards the camera),
// as the effect's camera sees it. stageLayout keeps every corner on screen, the nearer ones drawn larger.
// - words: two lines of capitals, flat, whose ink is 0.265 as tall as it is wide;
// - body: a flat square, which leaves the slim figure plenty of room;
// - pi: the posed build's CAD box, turned with the posed copy, centred on the box ASCII Object fits it to and seen from
//   Canvas UI's camera (rounded outwards; tests/unit/pi-model.test.js measures them from pi-assembly-draco.glb).
export type Corner = readonly [number, number, number];
const flat = (w: number, h: number): Corner[] => [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [-w / 2, h / 2, 0], [w / 2, h / 2, 0]];
export const SHAPE_CORNERS: Record<'words' | 'body' | 'pi', readonly Corner[]> = {
  words: flat(1, 0.27),
  body: flat(1, 1),
  pi: [
    [-0.566, -0.152, -0.026], [-0.566, 0.106, 0.176], [-0.167, 0.199, -0.475], [-0.167, 0.457, -0.274],
    [0.102, -0.439, 0.343], [0.102, -0.182, 0.544], [0.5, -0.089, -0.107], [0.5, 0.17, 0.095],
  ],
};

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

// The points' own 3D box.
export function boxOf(set: PointSet): Box {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < set.count; i++) {
    for (let k = 0; k < 3; k++) {
      const v = set.positions[i * 3 + k]!;
      if (v < min[k]!) min[k] = v;
      if (v > max[k]!) max[k] = v;
    }
  }
  return { min, max };
}

// Matches Canvas UI's model fit: centre the 3D box, scale its largest side (x, y or z) to `scale`, then offset. The box
// is the points' own unless the model's box is given, as Canvas UI measures it.
export function normalizePoints(set: PointSet, layout: Layout, box: Box = boxOf(set)): PointSet {
  const { min, max } = box;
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

// The largest scale at which every corner stays within `room` of the middle along one axis (0 for x, 1 for y), with the
// shape centred `offset` along it. Perspective draws a corner `z` nearer the camera D / (D - s * z) times larger, so a
// corner at `a` along the axis lands at (offset + s * a) * D / (D - s * z), which must stay within -room..room.
function largestScale(corners: readonly Corner[], axis: 0 | 1, offset: number, room: number): number {
  const D = STAGE_CAMERA.distance;
  let most = Infinity;
  for (const corner of corners) {
    for (const side of [1, -1]) {
      // side * (offset + s * a) * D <= room * (D - s * z), i.e. s * (side * a * D + room * z) <= D * (room - side * offset)
      const k = side * corner[axis] * D + room * corner[2];
      if (k > 0) most = Math.min(most, (D * (room - side * offset)) / k);
    }
  }
  return most;
}

// Where each chapter's object sits. `scale` is the object's largest side in stage units. Every layout is capped so the
// corners of the object's box, drawn in perspective, stay within 0.95 of the view (with a hair of margin).
export function stageLayout(kind: 'words' | 'body' | 'pi', aspect: number): Layout {
  const { halfW, halfH } = viewHalfSize(aspect);
  const corners = SHAPE_CORNERS[kind];
  const fit = (desired: number, x: number, y: number): Layout => ({
    scale: Math.min(desired, 0.99 * largestScale(corners, 0, x, 0.95 * halfW), 0.99 * largestScale(corners, 1, y, 0.95 * halfH)),
    xOffset: x,
    yOffset: y,
  });
  // The opening has no text under its words, so they sit just above the middle on every screen, and their width eases
  // from 85% of a phone's to 70% of a wide screen's, with no jump as the aspect changes.
  if (kind === 'words') return fit((1.7 - 0.3 * Math.min(1, Math.max(0, (aspect - 0.8) / 0.4))) * halfW, 0, 0.1 * halfH);
  // Phone: the object in the upper half, text below.
  if (aspect < 0.8) return fit(1.7 * halfW, 0, 0.4 * halfH);
  if (aspect < 1.2) return fit(1.3 * halfW, 0, 0.2 * halfH);
  return fit(kind === 'body' ? 1.5 * halfH : 1.6 * halfH, 0.45 * halfW, 0);
}

// A shape as a Canvas UI object effect will draw it: turned about the stage's origin by CANVAS_UI_TILT, so seen from
// the stage's straight-on camera the particles take the pose (and place) the effect shows from its own camera.
export function asSeenByCanvasUi(set: PointSet): PointSet {
  const c = Math.cos(CANVAS_UI_TILT), s = Math.sin(CANVAS_UI_TILT);
  const positions = new Float32Array(set.count * 3);
  for (let i = 0; i < set.count; i++) {
    const y = set.positions[i * 3 + 1]!, z = set.positions[i * 3 + 2]!;
    positions[i * 3] = set.positions[i * 3]!;
    positions[i * 3 + 1] = y * c + z * s;
    positions[i * 3 + 2] = z * c - y * s;
  }
  return { positions, colors: set.colors, count: set.count, alpha: set.alpha };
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

// A faint field of ice-white dots 1.5x the view in x and y, z within +-1: the particles thin out under About, where
// a denser or brighter field reads as static behind the text on a phone.
const FIELD = { spread: 1.5, alpha: 0.15 };
export function fieldPoints(count: number, rng: () => number, aspect: number): PointSet {
  const { halfW, halfH } = viewHalfSize(aspect);
  const [r, g, b] = hexToRgb('#e6f4f7');
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions.set([(rng() * 2 - 1) * halfW * FIELD.spread, (rng() * 2 - 1) * halfH * FIELD.spread, rng() * 2 - 1], i * 3);
    colors.set([r, g, b], i * 3);
  }
  return { positions, colors, count, alpha: FIELD.alpha };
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
