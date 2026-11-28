// Ported from public/halcyon/main.js scrambleFrame, with an explicit rng.
export const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*+=<>/';
export const DECODE_MS = 900;

export function scrambleFrame(target: string, progress: number, rng: () => number): string {
  const clamped = Math.min(Math.max(progress, 0), 1);
  const settled = Math.floor(clamped * target.length);
  let out = '';
  for (let i = 0; i < target.length; i += 1) {
    const ch = target[i];
    out += i < settled || /[\s.,]/.test(ch) ? ch : GLYPHS[Math.floor(rng() * GLYPHS.length)];
  }
  return out;
}
