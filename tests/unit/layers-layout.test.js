import { it, expect, vi } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import layersWorld, { layoutFor } from '../../src/stage/rest/layers.js';

// layoutFor(aspect, layout): where resize puts the DEAD TIRED print, as factors, because the print's size comes from
// the manifest. x is a fraction of the half-width; lift is in world units; cap is the largest scale; fit is the share
// of the half-width the print may take. 'auto' is the home page's rule; 'centred' is the project page's demo box
// (rulings M3-R4, R9).

it("'auto' on a wide screen is the wide layout: the print at most 0.82, pushed right", () => {
  expect(layoutFor(1.6, 'auto')).toEqual({ x: 0.53, lift: 0.08, cap: 0.82, fit: 0.9 });
});

it("'auto' on a phone is today's lifted layout", () => {
  expect(layoutFor(0.7, 'auto')).toEqual({ x: 0, lift: 0.25, cap: 1, fit: 0.74 });
});

it("'auto' keeps today's edges: wide only above 1.2, lifted only below 0.8", () => {
  expect(layoutFor(1.2, 'auto')).toEqual({ x: 0, lift: 0, cap: 1, fit: 0.9 });
  expect(layoutFor(1.21, 'auto')).toEqual({ x: 0.53, lift: 0.08, cap: 0.82, fit: 0.9 });
  expect(layoutFor(0.8, 'auto')).toEqual({ x: 0, lift: 0, cap: 1, fit: 0.9 });
  expect(layoutFor(0.79, 'auto')).toEqual({ x: 0, lift: 0.25, cap: 1, fit: 0.74 });
  expect(layoutFor(1.0, 'auto')).toEqual({ x: 0, lift: 0, cap: 1, fit: 0.9 });
});

it("'centred' puts the print in the middle at any aspect, with the 0.9 fit and no cap", () => {
  for (const aspect of [1.6, 1.0, 0.6]) expect(layoutFor(aspect, 'centred')).toEqual({ x: 0, lift: 0, cap: 1, fit: 0.9 });
});

it("an omitted or unknown layout acts as 'auto'", () => {
  for (const aspect of [1.6, 1.0, 0.7]) {
    expect(layoutFor(aspect)).toEqual(layoutFor(aspect, 'auto'));
    expect(layoutFor(aspect, 'sideways')).toEqual(layoutFor(aspect, 'auto'));
  }
});

// The world itself, on the real manifest's size with only its fill layer, so nothing loads but the manifest.
const MANIFEST = { width: 4193, height: 4801, layers: [{ name: 'SHIRT', fill: '#161616', x: 0, y: 0, w: 4193, h: 4801 }] };

async function makeWorld(options = {}) {
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => MANIFEST }));
  try {
    return await layersWorld.create({ renderer: null, tier: 'low' }, { manifest: '/projects/dead-tired/layers/layers.json', ...options });
  } finally {
    vi.unstubAllGlobals();
  }
}

// Where the stack sits after resize, for a canvas `width` × `height`.
function placed(world, width, height) {
  world.resize(width, height, 1);
  const stack = world.scene.children[0];
  return { x: stack.position.x, y: stack.position.y, scale: stack.scale.x };
}

// resize as it was before layoutFor, copied verbatim (camera fov 40 at z 3.6, the stack 2 units tall): 'auto' must
// place the home page's print exactly as this did.
function before(aspect) {
  const STACK_HEIGHT = 2.0;
  const k = STACK_HEIGHT / MANIFEST.height;
  const stackHalfWidth = (MANIFEST.width / 2) * k;
  const halfH = Math.tan(THREE.MathUtils.degToRad(40 / 2)) * 3.6;
  const halfW = halfH * aspect;
  const wide = aspect > 1.2;
  const lift = aspect < 0.8 ? 0.25 : wide ? 0.08 : 0;
  const cap = wide ? 0.82 : 1;
  return {
    x: wide ? halfW * 0.53 : 0,
    y: lift,
    scale: Math.min(cap, (halfW * (aspect < 0.8 ? 0.74 : 0.9)) / (stackHalfWidth + 0.05), (halfH * 0.9 - lift) / (STACK_HEIGHT / 2)),
  };
}

const SIZES = [[500, 1000], [700, 1000], [790, 1000], [800, 1000], [1000, 1000], [1200, 1000], [1210, 1000], [1600, 1000], [2200, 1000], [390, 844], [1440, 900]];

it("resize uses it: 'auto', or no layout, places the print exactly as before", async () => {
  for (const options of [{}, { layout: 'auto' }]) {
    const world = await makeWorld(options);
    for (const [w, h] of SIZES) expect(placed(world, w, h), `${w}×${h} ${JSON.stringify(options)}`).toEqual(before(w / h));
    world.dispose();
  }
  const wide = await makeWorld();
  expect(placed(wide, 1600, 1000).scale).toBe(0.82); // the wide layout's cap
  wide.dispose();
});

it("resize uses it: 'centred' puts the print's centre at the canvas centre", async () => {
  const world = await makeWorld({ layout: 'centred' });
  const halfH = Math.tan(THREE.MathUtils.degToRad(40 / 2)) * 3.6;
  for (const [w, h] of [[1600, 1000], [1200, 900], [1000, 1000], [600, 1000]]) {
    const at = placed(world, w, h);
    expect([at.x, at.y], `${w}×${h}`).toEqual([0, 0]);
    const stackHalfWidth = (MANIFEST.width / 2) * (2.0 / MANIFEST.height);
    expect(at.scale, `${w}×${h}`).toBe(Math.min(1, (halfH * (w / h) * 0.9) / (stackHalfWidth + 0.05), (halfH * 0.9) / 1));
  }
  world.dispose();
});

it('the home page passes no layout, so it keeps the auto layout', () => {
  const source = fs.readFileSync('src/stage/rest-scenes.ts', 'utf8');
  expect(source).not.toMatch(/\blayout\b/);
});
