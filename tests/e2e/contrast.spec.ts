import { test, expect } from './fixtures.ts';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { projects } from '../../src/content/projects.ts';

// Spec §8.3: text over posters and live effects meets WCAG AA. axe can't judge text over images, so this hides each
// text target, photographs what is behind it, blends the text's colour (with its alpha) over each pixel and judges the
// worst 5%: 4.5:1, or 3:1 for large text (24 px, or 18.66 px bold). Every worst ratio is attached to the run.
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// The target name and where to find it. Chapter ids are scoped to their section, the fixed chrome is searched page-wide.
const IN_SECTION: [string, string][] = [
  ['chapter label', '[data-testid="chapter-label"]'],
  ['title', 'h2'],
  ['hook', '.chapter-hook'],
  ['open project', 'a[href*="/projects/"]'],
  ['badge', '[data-testid="badge"]'],
  ['now playing', '[data-testid="now-playing"]'],
  ['project count', '[data-testid="project-count"]'],
  ['scroll', '[data-ui] > span:nth-child(2)'],
];
const CHROME: [string, string][] = [
  ['Oscar', 'header a'],
  ['Projects', 'header button'],
  ['index number', '[data-testid="index-line"] > span:last-child'],
  ['index pill', '[data-testid="index-pill"] > span:last-child'],
];
const EFFECT_SECTIONS = new Set(['opening', ...projects.filter((p) => ['chrome-object', 'ascii-object'].includes(p.homeEffect ?? '')).map((p) => p.id)]);
const IDS = ['opening', ...projects.map((p) => p.id)];

// Poll until scrollY has been the same for several frames and Lenis has finished easing (a jump made while it eases is undone).
async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    let last = -1;
    let same = 0;
    const tick = () => {
      same = window.scrollY === last ? same + 1 : 0;
      last = window.scrollY;
      if (same >= 8 && !document.documentElement.classList.contains('lenis-scrolling')) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

async function toRest(page: Page, id: string, live: boolean) {
  const y = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
  await settle(page);
  if (live) {
    await expect(page.locator('html')).toHaveAttribute('data-rest', id, { timeout: 30_000 });
    if (EFFECT_SECTIONS.has(id)) {
      await expect(page.locator(`#${id}`)).toHaveAttribute('data-effect', /^(ready|failed)$/, { timeout: 90_000 });
      await expect(page.locator('html')).toHaveAttribute('data-stage-alpha', '0', { timeout: 30_000 });
    }
    if (id === 'pico-light-show') await expect(page.locator('[data-testid="now-playing"]')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(2500);
  } else {
    await page.waitForFunction((sel) => Array.from(document.querySelectorAll(sel)).every((i) => (i as HTMLImageElement).complete), `#${id} img`);
    await page.waitForTimeout(600);
  }
}

type Item = { name: string; rgba: number[]; size: number; weight: number; box: { x: number; y: number; width: number; height: number } };

async function measure(page: Page, viewport: { width: number; height: number }, id: string): Promise<{ worst: Record<string, number>; failures: string[] }> {
  const items: Item[] = await page.evaluate(({ id, section, chrome }) => {
    const out: Item[] = [];
    const ctx = document.createElement('canvas').getContext('2d')!;
    const rgba = (css: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const add = (name: string, root: ParentNode, sel: string) => root.querySelectorAll(sel).forEach((n, i) => {
      const r = n.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) return;
      if (getComputedStyle(n).visibility === 'hidden') return;
      n.setAttribute('data-cx', String(out.length));
      const cs = getComputedStyle(n);
      out.push({ name: i ? `${name} ${i + 1}` : name, rgba: rgba(cs.color), size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), box: { x: r.x, y: r.y, width: r.width, height: r.height } });
    });
    const sec = document.getElementById(id)!;
    for (const [name, sel] of section) add(name, sec, sel);
    for (const [name, sel] of chrome) add(name, document, sel);
    return out;
  }, { id, section: IN_SECTION, chrome: CHROME });
  const hide = await page.addStyleTag({ content: '[data-cx] { color: transparent !important; border-color: transparent !important; text-decoration-color: transparent !important; }' });
  await page.waitForTimeout(300);
  const worst: Record<string, number> = {};
  const failures: string[] = [];
  for (const it of items) {
    const x = Math.max(0, it.box.x);
    const y = Math.max(0, it.box.y);
    const clip = { x, y, width: Math.min(viewport.width, it.box.x + it.box.width) - x, height: Math.min(viewport.height, it.box.y + it.box.height) - y };
    if (clip.width < 2 || clip.height < 2) continue;
    const { data, info } = await sharp(await page.screenshot({ clip })).raw().toBuffer({ resolveWithObject: true });
    const [r, g, b, a] = it.rgba as [number, number, number, number];
    const rs: number[] = [];
    for (let p = 0; p < data.length; p += info.channels) {
      // Blend the text over this pixel in sRGB, the way a browser does, then compare it with the pixel.
      const bg = [data[p], data[p + 1], data[p + 2]];
      const t = [r, g, b].map((c, k) => a * c + (1 - a) * bg[k]);
      rs.push(ratio(lum(t[0], t[1], t[2]), lum(bg[0], bg[1], bg[2])));
    }
    rs.sort((p, q) => p - q);
    const need = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700) ? 3 : 4.5;
    const got = rs[Math.floor(rs.length * 0.05)];
    worst[it.name] = Number(got.toFixed(2));
    if (got < need) failures.push(`${id} ${it.name}: ${got.toFixed(2)} < ${need}`);
  }
  await hide.evaluate((node) => (node as Element).remove());
  await page.evaluate(() => document.querySelectorAll('[data-cx]').forEach((n) => n.removeAttribute('data-cx')));
  return { worst, failures };
}

const RUNS: [string, { width: number; height: number }, boolean, string][] = [
  ['posters on a desktop', { width: 1440, height: 900 }, true, ''],
  ['posters on a phone', { width: 375, height: 812 }, true, ''],
  ['live effects on a desktop', { width: 1440, height: 900 }, false, '?tier=high'],
  ['live effects on a phone', { width: 375, height: 812 }, false, '?tier=high'],
];
for (const [name, viewport, reduced, query] of RUNS) {
  test.describe(name, () => {
    test.use({ viewport, contextOptions: reduced ? { reducedMotion: 'reduce' } : {} });
    test(`text meets AA contrast over ${name}`, async ({ page }, testInfo) => {
      test.setTimeout(reduced ? 240_000 : 900_000);
      await page.goto(query);
      if (!reduced) await expect(page.locator('html')).toHaveAttribute('data-stage', 'live', { timeout: 60_000 });
      const report: Record<string, Record<string, number>> = {};
      const failures: string[] = [];
      for (const id of IDS) {
        await toRest(page, id, !reduced);
        const result = await measure(page, viewport, id);
        report[id] = result.worst;
        failures.push(...result.failures);
      }
      const all = Object.values(report).flatMap((r) => Object.keys(r));
      expect(all, 'targets measured').toEqual(expect.arrayContaining(['chapter label', 'title', 'hook', 'open project', 'badge', 'project count', 'scroll', 'Oscar', 'Projects']));
      await testInfo.attach('worst-contrast.json', { body: JSON.stringify(report, null, 1), contentType: 'application/json' });
      expect(failures).toEqual([]);
    });
  });
}
