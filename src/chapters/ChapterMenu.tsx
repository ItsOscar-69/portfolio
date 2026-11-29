'use client';

import { useEffect, useRef } from 'react';
import { homeStore } from './home-store.ts';
import { scrollToSection, setScrollLocked } from './scroll-to.ts';

export interface MenuItem { id: string; title: string; accent: string }

let dialogEl: HTMLDialogElement | null = null;
let openerEl: HTMLElement | null = null;

export function openMenu(opener: HTMLElement): void {
  if (!dialogEl || dialogEl.open) return;
  openerEl = opener;
  dialogEl.showModal();
  setScrollLocked(true);
  homeStore.set({ menuOpen: true });
}

export function ChapterMenu({ items }: { items: MenuItem[] }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    dialogEl = el;
    const onClose = () => {
      setScrollLocked(false);
      homeStore.set({ menuOpen: false });
      openerEl?.focus();
    };
    el.addEventListener('close', onClose);
    return () => {
      el.removeEventListener('close', onClose);
      if (dialogEl === el) dialogEl = null;
    };
  }, []);

  const pick = (e: React.MouseEvent, index: number) => {
    e.preventDefault();
    ref.current?.close();
    setScrollLocked(false); // the close event fires later; Lenis ignores scrollTo while stopped
    scrollToSection(index);
  };

  const link = 'flex items-baseline gap-4 py-3 underline-offset-4 hover:underline focus-visible:underline';
  // The padding is the list's, so the dialog itself is the click target only for its backdrop.
  return (
    <dialog
      ref={ref}
      aria-label="Chapters"
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      onKeyDown={(e) => {
        // Keep Tab inside the menu: wrap instead of leaving the page.
        if (e.key !== 'Tab') return;
        const links = Array.from(ref.current?.querySelectorAll('a') ?? []);
        const first = links[0];
        const last = links[links.length - 1];
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      }}
      className="m-auto w-[min(28rem,calc(100vw-2.5rem))] rounded-lg border border-[var(--hairline)] bg-[var(--bg)] text-[var(--text)] backdrop:bg-black/70"
    >
      <ul className="divide-y divide-[var(--hairline)] p-6">
        {items.map((item, i) => (
          <li key={item.id}>
            <a href={`#${item.id}`} onClick={(e) => pick(e, i + 1)} className={link}>
              <span aria-hidden="true" className="font-mono text-sm" style={{ color: item.accent }}>{String(i + 1).padStart(2, '0')}</span>
              <span>{item.title}</span>
            </a>
          </li>
        ))}
        <li>
          <a href="#about" onClick={(e) => pick(e, items.length + 1)} className={link}>
            <span aria-hidden="true" className="w-[2ch] font-mono text-sm text-[var(--muted)]">{'→'}</span>
            <span>About this site</span>
          </a>
        </li>
      </ul>
    </dialog>
  );
}
