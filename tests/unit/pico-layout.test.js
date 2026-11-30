import { it, expect } from 'vitest';
import { layoutFor } from '../../src/stage/rest/pico.js';

// layoutFor(aspect, layout): where resize puts the strip. x and y are fractions of the half-width and half-height, and
// fit is the strip's scale. 'auto' is the home page's rule; 'centred' is the project page's demo box (rulings M3-R4, R9).

it("'auto' on a wide screen puts the strip right of centre, beside the text", () => {
  const l = layoutFor(1.6, 'auto');
  expect(l.x).toBe(0.55);
  expect(l.y).toBe(0);
  expect(l.fit).toBeCloseTo(0.4528, 4);
});

it("'auto' on a narrower screen lifts the strip above the title", () => {
  expect(layoutFor(1.0, 'auto')).toMatchObject({ x: 0, y: 0.2 });
  expect(layoutFor(1.0, 'auto').fit).toBeCloseTo(0.6367, 4);
  expect(layoutFor(0.7, 'auto')).toMatchObject({ x: 0, y: 0.3 });
  expect(layoutFor(0.7, 'auto').fit).toBeCloseTo(0.4457, 4);
});

it("'centred' puts the strip in the middle at any aspect, with the narrow screens' 90% width fit", () => {
  for (const aspect of [1.6, 1.0, 0.6]) expect(layoutFor(aspect, 'centred')).toMatchObject({ x: 0, y: 0 });
  expect(layoutFor(1.6, 'centred').fit).toBe(1); // never larger than life
  expect(layoutFor(4 / 3, 'centred').fit).toBeCloseTo(0.849, 3); // the demo box
  expect(layoutFor(1.0, 'centred').fit).toBeCloseTo(0.6367, 4);
  expect(layoutFor(0.6, 'centred').fit).toBeCloseTo(0.3820, 4);
});

it("an omitted or unknown layout acts as 'auto'", () => {
  for (const aspect of [1.6, 1.0, 0.7]) {
    expect(layoutFor(aspect)).toEqual(layoutFor(aspect, 'auto'));
    expect(layoutFor(aspect, 'sideways')).toEqual(layoutFor(aspect, 'auto'));
  }
});
