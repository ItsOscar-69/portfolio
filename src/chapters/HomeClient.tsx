'use client';

import { useEffect, useState } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { currentIndex, restIndex, stopTarget } from '../lib/home-scroll.ts';
import type { SectionBox } from '../lib/home-scroll.ts';
import { tintAt } from '../lib/colour.ts';
import { homeStore } from './home-store.ts';
import { ChapterIndex } from './ChapterIndex.tsx';
import { ChapterMenu } from './ChapterMenu.tsx';
import type { MenuItem } from './ChapterMenu.tsx';
import { scrollToY, setLenis } from './scroll-to.ts';
import { StageHost } from './StageHost.tsx';

export function HomeClient({ items, tints }: { items: MenuItem[]; tints: string[] }) {
  // Reduced motion is only known in the browser, so the stage is added after mount (never server-rendered).
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setMotion(!reduced);
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-section]'));
    let raf = 0;

    const lenis = reduced ? null : new Lenis({ autoRaf: true });
    setLenis(lenis);

    const update = () => {
      raf = 0;
      const { sections, vh } = homeStore.get();
      const scrollY = window.scrollY;
      if (!sections.length || !Number.isFinite(scrollY) || !Number.isFinite(vh) || vh <= 0) return;
      homeStore.set({
        scrollY,
        current: currentIndex(scrollY, vh, sections),
        rest: restIndex(scrollY, vh, sections),
      });
      html.style.setProperty('--tint', tintAt(scrollY, vh, sections, tints));
    };

    const measure = () => {
      const sections: SectionBox[] = els.map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.dataset.section ?? '', top: r.top + window.scrollY, height: r.height };
      });
      homeStore.set({ sections, vh: window.innerHeight });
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
      unsubscribe();
      setLenis(null);
      lenis?.destroy();
      delete html.dataset.tint;
    };
  }, [tints]);

  return (
    <>
      {motion && <StageHost />}
      <ChapterMenu items={items} />
      <ChapterIndex />
    </>
  );
}
