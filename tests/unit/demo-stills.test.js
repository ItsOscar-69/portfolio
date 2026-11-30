import { it, expect } from 'vitest';
import { cropBox, demoJobs } from '../../tools/lib/demo-stills.mjs';

// cropBox(box, { aspect, padding, width, height }): the demo still's crop, in CSS px, from the subject's box on screen
// (data-shape-box). Ruling M3-R8.
const OPTS = { aspect: 4 / 3, padding: 0.25, width: 1200, height: 1200 };
const centre = (c) => ({ x: c.left + c.width / 2, y: c.top + c.height / 2 });
const expectBox = (crop, want) => {
  for (const k of ['left', 'top', 'width', 'height']) expect(crop[k], k).toBeCloseTo(want[k], 6);
};

it('pads a small centred box by 25% of its larger side and widens it to the demo aspect', () => {
  // 200×100 at the middle: 50 px more on every side is 300×200, then 4:3 is 300×225.
  expectBox(cropBox({ left: 500, top: 550, right: 700, bottom: 650 }, OPTS), { left: 450, top: 487.5, width: 300, height: 225 });
});

it('pads a tall box and widens it to the demo aspect around the same centre', () => {
  // 100×200 at (300, 400): 50 px more on every side is 200×300, then 4:3 is 400×300.
  expectBox(cropBox({ left: 250, top: 300, right: 350, bottom: 500 }, OPTS), { left: 100, top: 250, width: 400, height: 300 });
});

it('shrinks a box too big for the viewport about its centre, keeping the aspect, and never moves it', () => {
  // 1080×300 centred at (600, 350): padded and widened it would be 1620×1215, so it shrinks until it fits between
  // the centre and the nearest edge (350 px above it).
  const crop = cropBox({ left: 60, top: 200, right: 1140, bottom: 500 }, OPTS);
  expect(centre(crop).x).toBeCloseTo(600, 6);
  expect(centre(crop).y).toBeCloseTo(350, 6);
  expect(crop.width / crop.height).toBeCloseTo(4 / 3, 6);
  expect(crop.top).toBeCloseTo(0, 6);
  expect(crop.height).toBeCloseTo(700, 6);
  expect(crop.left).toBeGreaterThanOrEqual(0);
  expect(crop.left + crop.width).toBeLessThanOrEqual(1200);
});

it('fills the viewport width when a wide subject sits at its centre', () => {
  expectBox(cropBox({ left: 100, top: 500, right: 1100, bottom: 700 }, OPTS), { left: 0, top: 150, width: 1200, height: 900 });
});

it('renders the Pico still and the ASCII drawing by default, and only the ids asked for', () => {
  expect(demoJobs([]).map((j) => j.id)).toEqual(['pico-light-show', 'ascii-mirror']);
  expect(demoJobs([]).map((j) => j.file)).toEqual(['public/projects/pico-light-show/demo-still.webp', 'public/projects/ascii-mirror/sweep-drawing.webp']);
  expect(demoJobs([]).map((j) => j.live)).toEqual([false, false]);
  expect(demoJobs(['ascii-mirror']).map((j) => j.id)).toEqual(['ascii-mirror']);
  expect(() => demoJobs(['no-such-project'])).toThrow(/no-such-project/);
});

// Ruling M3-R12: DEAD TIRED's still is made from the live demo on its project page, and only when asked for, so a plain
// --demo doesn't re-render Task 4's two.
it('makes the DEAD TIRED still from the live demo, only when asked for', () => {
  expect(demoJobs(['dead-tired'])).toEqual([{ id: 'dead-tired', file: 'public/projects/dead-tired/demo-still.webp', live: true }]);
  expect(demoJobs([]).map((j) => j.id)).not.toContain('dead-tired');
});
