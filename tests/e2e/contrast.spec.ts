import { test, expect } from './fixtures.ts';
import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';
import { projects } from '../../src/content/projects.ts';
import { chapterLabel } from '../../src/content/format.ts';
import type { Project } from '../../src/content/types.ts';

// Spec §8.3: text over posters and live effects meets WCAG AA. axe can't judge text over images, so this hides each
// text target, photographs what is behind it, blends the text's colour (with its alpha) over each pixel and judges the
// worst 5%: 4.5:1, or 3:1 for large text (24 px, or 18.66 px bold). Every worst ratio is attached to the run.
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// Each target is found by its role or text. `need` says where it must exist; a missing required target fails the run.
type Target = { name: string; find: (page: Page, project: Project | undefined, index: number) => Locator; need: (c: { project?: Project; phone: boolean; live: boolean }) => boolean };
const section = (page: Page, id: string) => page.locator(`#${id}`);
const IN_SECTION: Target[] = [
  { name: 'chapter label', find: (page, p, i) => section(page, p!.id).getByText(chapterLabel(i, p!.date), { exact: true }), need: (c) => !!c.project },
  { name: 'title', find: (page, p) => section(page, p!.id).getByRole('heading', { level: 2 }), need: (c) => !!c.project },
  { name: 'hook', find: (page, p) => section(page, p!.id).getByText(p!.hook, { exact: true }), need: (c) => !!c.project },
  { name: 'open project', find: (page, p) => section(page, p!.id).getByRole('link', { name: /^Open project/ }), need: (c) => !!c.project },
  { name: 'badge', find: (page, p) => section(page, p!.id).getByText(p!.badge ?? '\u0000', { exact: true }), need: (c) => !!c.project?.badge },
  { name: 'now playing', find: (page, p) => section(page, p!.id).getByText(/^Now playing:/), need: (c) => c.project?.homeEffect === 'pico' && c.live },
  { name: 'project count', find: (page) => section(page, 'opening').getByText(/^\d+ projects$/), need: (c) => !c.project },
  { name: 'scroll', find: (page) => section(page, 'opening').getByText('Scroll', { exact: true }), need: (c) => !c.project },
];
const CHROME: Target[] = [
  { name: 'Oscar', find: (page) => page.getByRole('banner').getByRole('link', { name: 'Oscar', exact: true }), need: () => true },
  { name: 'Projects', find: (page) => page.getByRole('banner').getByRole('button', { name: 'Projects', exact: true }), need: () => true },
  { name: 'index number', find: (page) => page.getByRole('navigation', { name: 'Chapters' }).getByText(/^0[1-4]$/), need: (c) => !c.phone },
  { name: 'index pill', find: (page) => page.getByTestId('index-pill').locator('span:not([aria-hidden])'), need: (c) => c.phone },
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

type Live = { effect: string; stageAlpha: string; posterOpacity: string };

async function toRest(page: Page, id: string, live: boolean): Promise<Live | undefined> {
  const y = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2);
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
  await settle(page);
  if (!live) {
    await page.waitForFunction((sel) => Array.from(document.querySelectorAll(sel)).every((i) => (i as HTMLImageElement).complete), `#${id} img`);
    await page.waitForTimeout(600);
    return undefined;
  }
  // A failed effect leaves the poster showing, so the live runs need every section's effect ready and its poster faded out.
  await expect(page.locator('html')).toHaveAttribute('data-rest', id, { timeout: 30_000 });
  await expect(page.locator(`#${id}`)).toHaveAttribute('data-effect', 'ready', { timeout: 90_000 });
  if (EFFECT_SECTIONS.has(id)) await expect(page.locator('html')).toHaveAttribute('data-stage-alpha', '0', { timeout: 30_000 });
  const poster = page.locator(`#${id} [data-poster]`);
  await expect.poll(() => poster.evaluate((el) => getComputedStyle(el).opacity), { timeout: 15_000 }).toBe('0');
  if (id === 'pico-light-show') await expect(page.locator(`#${id}`).getByText(/^Now playing:/)).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  return {
    effect: (await page.locator(`#${id}`).getAttribute('data-effect')) ?? '',
    stageAlpha: (await page.locator('html').getAttribute('data-stage-alpha')) ?? '',
    posterOpacity: await poster.evaluate((el) => getComputedStyle(el).opacity),
  };
}

type Item = { name: string; rgba: number[]; size: number; weight: number; box: { x: number; y: number; width: number; height: number } };

async function measure(page: Page, viewport: { width: number; height: number }, id: string, ctx: { phone: boolean; live: boolean }): Promise<{ worst: Record<string, number>; failures: string[] }> {
  const items: Item[] = [];
  const failures: string[] = [];
  const index = projects.findIndex((p) => p.id === id);
  const project = index >= 0 ? projects[index] : undefined;
  for (const t of [...IN_SECTION, ...CHROME]) {
    const need = t.need({ project, phone: ctx.phone, live: ctx.live });
    if (!need) continue;
    const found: Item[] = await t.find(page, project, index).evaluateAll((els, start) => {
      const out: Item[] = [];
      const c = document.createElement('canvas').getContext('2d')!;
      const rgba = (css: string) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = css; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      els.forEach((n, i) => {
        const r = n.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || getComputedStyle(n).visibility === 'hidden') return;
        n.setAttribute('data-cx', String(start + out.length));
        const cs = getComputedStyle(n);
        out.push({ name: `#${i}`, rgba: rgba(cs.color), size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), box: { x: r.x, y: r.y, width: r.width, height: r.height } });
      });
      return out;
    }, items.length);
    if (found.length === 0) failures.push(`${id}: missing target "${t.name}"`);
    if (t.name === 'index number' && found.length !== projects.length) failures.push(`${id}: ${found.length} index numbers, expected ${projects.length}`);
    for (const f of found) items.push({ ...f, name: found.length > 1 ? `${t.name} ${f.name.slice(1)}` : t.name });
  }
  const hide = await page.addStyleTag({ content: '[data-cx] { color: transparent !important; border-color: transparent !important; text-decoration-color: transparent !important; }' });
  await page.waitForTimeout(300);
  const worst: Record<string, number> = {};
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
      const report: Record<string, { live?: Live; worst: Record<string, number> }> = {};
      const failures: string[] = [];
      for (const id of IDS) {
        const state = await toRest(page, id, !reduced);
        const result = await measure(page, viewport, id, { phone: viewport.width < 768, live: !reduced });
        report[id] = { ...(state && { live: state }), worst: result.worst };
        failures.push(...result.failures);
      }
      await testInfo.attach('worst-contrast.json', { body: JSON.stringify(report, null, 1), contentType: 'application/json' });
      expect(failures).toEqual([]);
    });
  });
}
