// Home page scroll model. Sections are measured in document px, in page order:
// the opening, the four project chapters, then About.
export interface SectionBox {
  id: string;
  top: number;
  height: number;
}

/** A section is at rest while its centre is within this fraction of vh of the view centre. */
export const REST_WINDOW = 0.15;

export function sectionCentres(sections: SectionBox[]): number[] {
  return sections.map((s) => s.top + s.height / 2);
}

/**
 * Where the hand-off (and the tint) into each section ends: its centre, except that the last section's is capped at
 * half a screen below its top. That's About, which is several screens tall on a phone held sideways: its field and tint
 * are in place by the time its top reaches the top of the screen, while it's read. Rest windows still use the centres.
 */
export function handOffCentres(sections: SectionBox[], vh: number): number[] {
  const centres = sectionCentres(sections);
  const last = sections.length - 1;
  if (last >= 0) centres[last] = Math.min(centres[last], sections[last].top + vh / 2);
  return centres;
}

/** Last section whose top is at or above the view centre; 0 if none. */
export function currentIndex(scrollY: number, vh: number, sections: SectionBox[]): number {
  const centre = scrollY + vh / 2;
  let index = 0;
  for (let i = 0; i < sections.length; i += 1) {
    if (sections[i].top <= centre) index = i;
  }
  return index;
}

/** Index of the section at rest, or -1 when none is. */
export function restIndex(
  scrollY: number,
  vh: number,
  sections: SectionBox[],
  window: number = REST_WINDOW,
): number {
  const centre = scrollY + vh / 2;
  const centres = sectionCentres(sections);
  let best = -1;
  let bestDistance = Infinity;
  for (let i = 0; i < centres.length; i += 1) {
    const d = Math.abs(centres[i] - centre);
    if (d <= window * vh && d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * The pair of sections the view is between. t runs from 0 at the edge of
 * `from`'s rest window to 1 at the edge of `to`'s, so it is 0 or 1 while at rest.
 */
export function segmentAt(
  scrollY: number,
  vh: number,
  sections: SectionBox[],
  window: number = REST_WINDOW,
): { from: number; to: number; t: number } {
  const centres = handOffCentres(sections, vh);
  if (centres.length < 2) return { from: 0, to: 0, t: 0 };
  const centre = scrollY + vh / 2;
  let from = 0;
  for (let i = 0; i < centres.length - 1; i += 1) {
    if (centres[i] <= centre) from = i;
  }
  const to = from + 1;
  const start = centres[from] + window * vh;
  const end = centres[to] - window * vh;
  const span = end - start;
  const t = span > 0 ? (centre - start) / span : centre >= centres[to] ? 1 : 0;
  return { from, to, t: Math.min(Math.max(t, 0), 1) };
}

/** scrollY of the next or previous section top; null at the ends. */
export function stopTarget(
  scrollY: number,
  vh: number,
  sections: SectionBox[],
  dir: 1 | -1,
): number | null {
  void vh;
  const eps = 1;
  if (dir === 1) {
    for (let i = 0; i < sections.length; i += 1) {
      if (sections[i].top > scrollY + eps) return sections[i].top;
    }
    return null;
  }
  for (let i = sections.length - 1; i >= 0; i -= 1) {
    if (sections[i].top < scrollY - eps) return sections[i].top;
  }
  return null;
}

/** Sections whose centre is strictly within one vh of the view centre, nearest two at most, in page order. */
export function mountedSections(scrollY: number, vh: number, sections: SectionBox[]): number[] {
  const centre = scrollY + vh / 2;
  return sectionCentres(sections)
    .map((c, i) => ({ i, d: Math.abs(c - centre) }))
    .filter((e) => e.d < vh)
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, 2)
    .map((e) => e.i)
    .sort((a, b) => a - b);
}
