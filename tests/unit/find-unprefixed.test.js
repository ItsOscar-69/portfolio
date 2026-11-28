import { it, expect } from 'vitest';
import { findUnprefixed } from '../../tools/lib/find-unprefixed.mjs';

const base = '/portfolio';

it('flags a root-relative URL that misses the base path', () => {
  expect(findUnprefixed('<img src="/posters/hero.webp">', base)).toEqual(['/posters/hero.webp']);
});

it('accepts URLs that carry the base path', () => {
  expect(findUnprefixed('<img src="/portfolio/posters/hero.webp">', base)).toEqual([]);
  expect(findUnprefixed('<a href="/portfolio/">', base)).toEqual([]);
});

it('ignores absolute, protocol-relative and fragment URLs', () => {
  expect(findUnprefixed('<a href="https://github.com/x">', base)).toEqual([]);
  expect(findUnprefixed('<a href="//cdn.example">', base)).toEqual([]);
  expect(findUnprefixed('<a href="#about">', base)).toEqual([]);
  expect(findUnprefixed('<a href="mailto:a@b.c">', base)).toEqual([]);
  expect(findUnprefixed('<img src="data:image/png;base64,AAAA">', base)).toEqual([]);
});

it('checks each URL inside a srcset', () => {
  expect(findUnprefixed('<source srcset="/portfolio/a.webp 1x, /b.webp 2x">', base)).toEqual(['/b.webp']);
});

it('checks iframes, posters and link tags', () => {
  expect(findUnprefixed('<iframe src="/halcyon/index.html">', base)).toEqual(['/halcyon/index.html']);
  expect(findUnprefixed('<video poster="/p.webp">', base)).toEqual(['/p.webp']);
  expect(findUnprefixed('<link rel="preload" href="/portfolio/_next/a.js">', base)).toEqual([]);
});

it('does not mistake a longer path for the base path', () => {
  expect(findUnprefixed('<a href="/portfolio-x/">', base)).toEqual(['/portfolio-x/']);
});

it('ignores only the same-origin preconnect Next.js writes', () => {
  expect(findUnprefixed('<link rel="preconnect" href="/" crossorigin=""/>', base)).toEqual([]);
  expect(findUnprefixed('<link rel="preconnect" href="/x"/>', base)).toEqual(['/x']);
});

it('flags single-quoted, uppercase and bare-root URLs', () => {
  expect(findUnprefixed("<img src='/a.webp'>", base)).toEqual(['/a.webp']);
  expect(findUnprefixed('<IMG SRC="/a.webp">', base)).toEqual(['/a.webp']);
  expect(findUnprefixed('<a href="/">', base)).toEqual(['/']);
});

it('checks url(...) inside style attributes', () => {
  expect(findUnprefixed('<div style="background:url(/x.webp)">', base)).toEqual(['/x.webp']);
  expect(findUnprefixed(`<div style="background:url('/x.webp')">`, base)).toEqual(['/x.webp']);
  expect(findUnprefixed(`<div style="background:url('/portfolio/x.webp')">`, base)).toEqual([]);
});

it('checks imagesrcset like srcset', () => {
  expect(findUnprefixed('<link rel="preload" imagesrcset="/a.webp 1x, /portfolio/b.webp 2x">', base)).toEqual(['/a.webp']);
});

it('decodes HTML entities in attribute values before parsing (React escapes quotes)', () => {
  expect(findUnprefixed('<div style="background:url(&#x27;/x.webp&#x27;)">', base)).toEqual(['/x.webp']);
  expect(findUnprefixed('<div style="background:url(&quot;/x.webp&quot;)">', base)).toEqual(['/x.webp']);
  expect(findUnprefixed('<div style="background:url(&#39;/x.webp&#39;)">', base)).toEqual(['/x.webp']);
  expect(findUnprefixed('<div style="background:url(&#x27;/portfolio/x.webp&#x27;)">', base)).toEqual([]);
  expect(findUnprefixed('<div style="background:url(&quot;/portfolio/x.webp&quot;)">', base)).toEqual([]);
  expect(findUnprefixed('<img srcset="/a.webp?x=1&amp;y=2 1x">', base)).toEqual(['/a.webp?x=1&y=2']);
});
