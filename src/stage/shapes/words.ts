import { samplePoints } from '../../lib/sample.js';
import { normalizePoints } from '../../lib/shapes.ts';
import type { Layout, PointSet } from '../../lib/shapes.ts';

// The opening's words. One canvas feeds both the stage's particles and Canvas UI's Particle Object (as a PNG),
// so the two are made of the same pixels.
export const WORDS = ['BUILT WITH', 'CLAUDE CODE'];

const FAMILY = 'Hanken Grotesk';
const WIDTH = 1600;
const PAD = 40; // room for glyph overhang; the crop removes it
const LEADING = 1.05;
const CELL = 2;

// Draws WORDS on two centred lines in Hanken Grotesk 500, crops to the ink, then paints the accents over the ink
// in CELL x CELL squares. It waits for the font, because a fallback face would be sampled for good.
export async function wordsCanvas(rng: () => number, accents: string[]): Promise<HTMLCanvasElement> {
  if (!accents.length) throw new Error('wordsCanvas: no accent colours');
  const text = WORDS.join(' ');
  const font = `500 200px "${FAMILY}"`;
  const faces = await document.fonts.load(font, text);
  if (!faces.length || !document.fonts.check(font, text)) throw new Error(`wordsCanvas: ${FAMILY} 500 didn't load`);

  const draw = document.createElement('canvas');
  const ctx = draw.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('wordsCanvas: no 2D canvas');
  ctx.font = font;
  const widest = Math.max(...WORDS.map((w) => ctx.measureText(w).width));
  const size = Math.floor((200 * (WIDTH - 2 * PAD)) / widest);
  const line = Math.round(size * LEADING);
  draw.width = WIDTH; // resizing resets the context, so the font is set again below
  draw.height = line * WORDS.length + 2 * PAD;
  ctx.font = `500 ${size}px "${FAMILY}"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  WORDS.forEach((w, i) => ctx.fillText(w, WIDTH / 2, PAD + size * 0.8 + i * line));

  // Crop tight to the ink.
  const { data } = ctx.getImageData(0, 0, draw.width, draw.height);
  let left = draw.width, top = draw.height, right = -1, bottom = -1;
  for (let y = 0; y < draw.height; y++) {
    for (let x = 0; x < draw.width; x++) {
      if (data[(y * draw.width + x) * 4 + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) throw new Error('wordsCanvas: the words drew nothing');
  const out = document.createElement('canvas');
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  const o = out.getContext('2d', { willReadFrequently: true });
  if (!o) throw new Error('wordsCanvas: no 2D canvas');
  o.drawImage(draw, -left, -top);

  // The accents, one per cell from the seeded rng, painted only where there's ink (source-atop keeps its alpha).
  const cells = accents.map(() => new Path2D());
  for (let y = 0; y < out.height; y += CELL) {
    for (let x = 0; x < out.width; x += CELL) cells[Math.min(accents.length - 1, Math.floor(rng() * accents.length))]!.rect(x, y, CELL, CELL);
  }
  o.globalCompositeOperation = 'source-atop';
  cells.forEach((path, i) => {
    o.fillStyle = accents[i]!;
    o.fill(path);
  });
  o.globalCompositeOperation = 'source-over';
  out.dataset.font = faces[0]!.family.replace(/^["']|["']$/g, '');
  return out;
}

// `count` particles from the canvas's ink, flat (Particle Object is flat too), fitted to `layout`.
export function wordsPoints(canvas: HTMLCanvasElement, count: number, rng: () => number, layout: Layout): PointSet {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('wordsPoints: no 2D canvas');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const sampled = samplePoints(image, count, rng, { minAlpha: 128, minLuma: 0, depth: 0 });
  if (!sampled.count) throw new Error('wordsPoints: the words canvas has no ink');
  return normalizePoints({ positions: sampled.positions, colors: sampled.colors, count: sampled.count, alpha: 1 }, layout);
}
