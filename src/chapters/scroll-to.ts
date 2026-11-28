import type Lenis from 'lenis';
import { homeStore } from './home-store.ts';

let lenis: Lenis | null = null;

export function setLenis(next: Lenis | null): void {
  lenis = next;
}

/** Pause or resume smooth scrolling (the menu is modal). */
export function setScrollLocked(locked: boolean): void {
  if (!lenis) return;
  if (locked) lenis.stop();
  else lenis.start();
}

export function scrollToY(top: number): void {
  if (lenis) lenis.scrollTo(top);
  else window.scrollTo({ top, behavior: 'auto' });
}

export function scrollToSection(index: number): void {
  const box = homeStore.get().sections[index];
  if (box) scrollToY(box.top);
}
