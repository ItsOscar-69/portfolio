'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { projects } from '../content/projects.ts';
import { currentIndex, mountedSections, restIndex, stopTarget } from '../lib/home-scroll.ts';
import type { SectionBox } from '../lib/home-scroll.ts';
import { tintAt } from '../lib/colour.ts';
import { homeStore, useHome } from './home-store.ts';
import type { HomeState } from './home-store.ts';
import { ChapterIndex } from './ChapterIndex.tsx';
import { ChapterMenu } from './ChapterMenu.tsx';
import type { MenuItem } from './ChapterMenu.tsx';
import { RestEffect } from './effects/RestEffect.tsx';
import { effectOptions } from './effects/options.ts';
import type { EffectKind } from './effects/options.ts';
import { scrollToY, setLenis } from './scroll-to.ts';
import { StageHost } from './StageHost.tsx';

// The sections with a Canvas UI rest effect: the opening's words, and the chapters whose home effect is one.
const KINDS = new Map<string, EffectKind>([
  ['opening', 'particle-object'],
  ...projects.flatMap((p): [string, EffectKind][] => (p.homeEffect === 'chrome-object' || p.homeEffect === 'ascii-object' ? [[p.id, p.homeEffect]] : [])),
]);

// The effects to mount, as section ids: those whose centre is within one screen height of the view centre (two at
// most), only while the stage is live, the opening's once its words image exists, and never one that has failed (it
// keeps its poster).
function effectIds(s: HomeState): string {
  if (s.stage !== 'live') return '';
  // Still mode mounts only the chosen section's effect, wherever the page is scrolled.
  const wanted = s.still ? [s.still] : mountedSections(s.scrollY, s.vh, s.sections).map((i) => s.sections[i]?.id ?? '');
  return wanted
    .filter((id) => KINDS.has(id) && s.effects[id] !== 'failed' && (id !== 'opening' || s.wordsUrl !== null))
    .join(' ');
}

interface View { aspect: number; tier: string; finePointer: boolean }

// Portals a RestEffect into the [data-effect-slot] of each section effectIds() names.
function RestEffects() {
  const ids = useHome(effectIds);
  const live = useHome((s) => s.stage === 'live');
  const wordsUrl = useHome((s) => s.wordsUrl);
  const [slots, setSlots] = useState<Map<string, HTMLElement>>(() => new Map());
  const [view, setView] = useState<View | null>(null);

  useEffect(() => {
    const found = new Map<string, HTMLElement>();
    for (const el of document.querySelectorAll<HTMLElement>('[data-section]')) {
      const slot = el.querySelector<HTMLElement>(':scope > [data-effect-slot]');
      if (slot) found.set(el.dataset.section ?? '', slot);
    }
    setSlots(found);
  }, []);

  // The stage canvas's aspect, so the effects are laid out like the particles, and the stage's tier. Read again on
  // every resize.
  useEffect(() => {
    if (!live) return;
    const read = () => {
      const canvas = document.querySelector<HTMLElement>('[data-stage-canvas]');
      const width = canvas?.clientWidth || window.innerWidth;
      const height = canvas?.clientHeight || window.innerHeight;
      const next: View = { aspect: width / height, tier: document.documentElement.dataset.stageTier ?? 'mid', finePointer: window.matchMedia('(pointer: fine)').matches };
      setView((v) => (v && v.aspect === next.aspect && v.tier === next.tier && v.finePointer === next.finePointer ? v : next));
    };
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [live]);

  if (!view || !ids) return null;
  return ids.split(' ').map((id) => {
    const slot = slots.get(id);
    const kind = KINDS.get(id);
    if (!slot || !kind) return null;
    const options = effectOptions(kind, { ...view, project: projects.find((p) => p.id === id), wordsUrl });
    return createPortal(<RestEffect kind={kind} sectionId={id} options={options} />, slot, id);
  });
}

export function HomeClient({ items, tints }: { items: MenuItem[]; tints: string[] }) {
  // Reduced motion is only known in the browser, so the stage is added after mount (never server-rendered).
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setMotion(!reduced);
    // ?still=<id> (hero or a project id; anything else is ignored): that section held at rest for the poster tool.
    const param = new URLSearchParams(window.location.search).get('still');
    const still = param === 'hero' ? 'opening' : projects.find((p) => p.id === param)?.id ?? null;
    if (param && still) html.dataset.still = param;
    homeStore.set({ still });
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-section]'));
    let raf = 0;

    const lenis = reduced || still ? null : new Lenis({ autoRaf: true });
    setLenis(lenis);

    const update = () => {
      raf = 0;
      const { sections, vh } = homeStore.get();
      const scrollY = window.scrollY;
      if (!sections.length || !Number.isFinite(scrollY) || !Number.isFinite(vh) || vh <= 0) return;
      const held = still ? sections.findIndex((x) => x.id === still) : -1;
      homeStore.set({
        scrollY,
        current: held >= 0 ? held : currentIndex(scrollY, vh, sections),
        rest: held >= 0 ? held : restIndex(scrollY, vh, sections),
      });
      html.style.setProperty('--tint', tintAt(scrollY, vh, sections, tints));
    };

    const measure = () => {
      const sections: SectionBox[] = els.map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.dataset.section ?? '', top: r.top + window.scrollY, height: r.height };
      });
      homeStore.set({ sections, vh: window.innerHeight });
      const held = still ? sections.find((x) => x.id === still) : undefined;
      if (held) window.scrollTo({ top: Math.max(0, held.top + held.height / 2 - window.innerHeight / 2), behavior: 'instant' });
      update();
    };

    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const dir = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : 0;
      if (!dir) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable], dialog')) return;
      const { menuOpen, sections, vh } = homeStore.get();
      if (menuOpen) return;
      const y = stopTarget(window.scrollY, vh, sections, dir);
      if (y === null) return;
      e.preventDefault();
      scrollToY(y);
    };

    const mirror = () => {
      const s = homeStore.get();
      html.dataset.stage = s.stage;
      html.dataset.rest = s.rest >= 0 ? (s.sections[s.rest]?.id ?? '') : '';
      html.dataset.current = s.sections[s.current]?.id ?? '';
      for (const el of els) el.dataset.effect = s.effects[el.dataset.section ?? ''] ?? 'off';
    };
    mirror();
    const unsubscribe = homeStore.subscribe(mirror);

    measure();
    html.dataset.tint = 'live';
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKey);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKey);
      unsubscribe(); // first, so nothing below, or in the effect after this one, is mirrored back onto <html>
      setLenis(null);
      lenis?.destroy();
      delete html.dataset.tint;
      delete html.dataset.current;
      delete html.dataset.still;
      homeStore.set({ still: null });
    };
  }, [tints]);

  // Leaving the home page. The effect above also re-runs while the page stays (a click on "Oscar" here gives it a new
  // `tints`), with the stage and the effects still up, so this reset is kept to an unmount. The next visit starts clean: a
  // failed effect is tried again, and a menu removed while open (Back or Forward) doesn't leave the keys ignored. The
  // stage and the effects reset their own entries as they're torn down, only ever to off or null, so the order React runs
  // these cleanups in doesn't matter. And a project page inherits nothing of the home page.
  useEffect(() => () => {
    const html = document.documentElement;
    homeStore.set({ effects: {}, menuOpen: false, strip: { colour: null, effect: null }, rest: -1 });
    delete html.dataset.stage;
    delete html.dataset.rest;
    html.style.removeProperty('--tint');
  }, []);

  return (
    <>
      {motion && <StageHost />}
      {motion && <RestEffects />}
      <ChapterMenu items={items} />
      <ChapterIndex />
    </>
  );
}
