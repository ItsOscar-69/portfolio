import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { TERMS, TERMS_INTRO } from '../../src/content/halcyon-terms.ts';

// The project page copies the terms from the live HALCYON page, so they must match it word for word.
const html = fs.readFileSync('public/halcyon/index.html', 'utf8');
const text = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

describe('the HALCYON terms', () => {
  it('match the list on the live page', () => {
    const list = /<ol class="terms__list[^"]*"[^>]*>([\s\S]*?)<\/ol>/.exec(html)?.[1] ?? '';
    const items = [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, li]) => {
      const num = /<span class="terms__num">([\s\S]*?)<\/span>/.exec(li)?.[1] ?? '';
      return { num: text(num), text: text(li.replace(/<span class="terms__num">[\s\S]*?<\/span>/, '')) };
    });
    expect(items).toHaveLength(12);
    expect(TERMS).toEqual(items);
  });

  it('run from §01 to §12', () => {
    expect(TERMS.map((t) => t.num)).toEqual(Array.from({ length: 12 }, (_, i) => `§${String(i + 1).padStart(2, '0')}`));
  });

  it('have the intro on the live page', () => {
    const section = /<section id="sec-06"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    const intro = /<div class="split-intro[^"]*">[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(section)?.[1] ?? '';
    expect(TERMS_INTRO).toBe(text(intro));
  });
});
