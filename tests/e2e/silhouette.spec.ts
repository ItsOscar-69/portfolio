import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.ts';

const read = (name: string) => readFileSync(`public/projects/halcyon-somatics/${name}`, 'utf8');
const wireframe = read('body-wireframe.svg');
const silhouette = read('body-silhouette.svg');

test('the silhouette covers the wireframe body', async ({ page }) => {
  await page.setContent(`<body>${wireframe}${silhouette}</body>`);
  const result = await page.evaluate(() => {
    const [wire, sil] = Array.from(document.querySelectorAll('svg')) as SVGSVGElement[];
    const shapes = Array.from(wire.querySelectorAll('g[stroke="#4d7480"] > *')) as SVGGeometryElement[];
    const fillers = Array.from(sil.querySelectorAll('path, ellipse, circle, rect, polygon')) as SVGGeometryElement[];
    fillers.forEach((el) => el.setAttribute('stroke-width', '4'));
    // temporary stroke so isPointInStroke works (the committed file must have none)
    sil.setAttribute('stroke', '#000');
    let total = 0, covered = 0;
    for (const shape of shapes) {
      const len = shape.getTotalLength();
      for (let i = 0; i < 400; i++) {
        const pt = shape.getPointAtLength((len * i) / 399);
        total++;
        if (fillers.some((el) => el.isPointInFill(pt) || el.isPointInStroke(pt))) covered++;
      }
    }
    return { total, covered, shapes: shapes.length };
  });
  console.log(`silhouette coverage: ${result.covered}/${result.total} over ${result.shapes} shapes`);
  expect(result.shapes).toBeGreaterThan(5);
  expect(result.covered / result.total).toBeGreaterThanOrEqual(0.97);
});

test("the silhouette sits inside the wireframe's body box", async ({ page }) => {
  await page.setContent(`<body>${silhouette}</body>`);
  const box = await page.evaluate(() => {
    const g = document.querySelector('svg > g') as SVGGraphicsElement;
    const b = g.getBBox();
    return { x: b.x, y: b.y, right: b.x + b.width, bottom: b.y + b.height };
  });
  expect(box.x).toBeGreaterThanOrEqual(44);
  expect(box.right).toBeLessThanOrEqual(256);
  expect(box.y).toBeGreaterThanOrEqual(22);
  expect(box.bottom).toBeLessThanOrEqual(586);
});

test('the silhouette has no strokes, text or frame', () => {
  expect(silhouette).not.toMatch(/\bstroke/);
  expect(silhouette).not.toMatch(/<text/);
  const doc = silhouette.replace(/<!--[\s\S]*?-->/g, '');
  const m = doc.match(/<g fill="#e6f4f7">([\s\S]*)<\/g>/);
  expect(m).not.toBeNull();
  const outside = doc.replace(m![0], '');
  expect(outside).not.toMatch(/<(path|ellipse|circle|rect|polygon)\b/);
  expect((doc.match(/<g\b/g) ?? []).length).toBe(1);
});
