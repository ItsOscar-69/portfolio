import { handOffCentres } from './home-scroll.ts';
import type { SectionBox } from './home-scroll.ts';

function parseHex(hex: string): [number, number, number] {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`blendHex: expected '#rrggbb', got ${JSON.stringify(hex)}`);
  }
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function blendHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  t = Math.min(Math.max(t, 0), 1);
  return toHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/** Background tint, blended between section centres (as the hand-off ends, handOffCentres); the end tints hold beyond the ends. */
export function tintAt(scrollY: number, vh: number, sections: SectionBox[], tints: string[]): string {
  const centres = handOffCentres(sections, vh);
  if (!centres.length || !tints.length) return tints[0] ?? '#000000';
  const tint = (i: number) => tints[Math.min(i, tints.length - 1)];
  const centre = scrollY + vh / 2;
  if (centre <= centres[0]) return tint(0);
  const last = centres.length - 1;
  if (centre >= centres[last]) return tint(last);
  let i = 0;
  while (i < last - 1 && centres[i + 1] <= centre) i += 1;
  const t = (centre - centres[i]) / (centres[i + 1] - centres[i]);
  return blendHex(tint(i), tint(i + 1), t);
}

/** Mean of the lit LEDs (brightest channel > 24), scaled so its brightest channel is 255; null when none is lit. */
export function stripColour(colours: number[][]): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (const [cr, cg, cb] of colours) {
    if (Math.max(cr, cg, cb) > 24) {
      r += cr;
      g += cg;
      b += cb;
      n += 1;
    }
  }
  if (n === 0) return null;
  r /= n;
  g /= n;
  b /= n;
  const max = Math.max(r, g, b);
  
  return toHex((r * 255) / max, (g * 255) / max, (b * 255) / max);
}
