// The demo stills `tools/posters.mjs --demo` makes (ruling M3-R4): a centred picture of a project's subject for its
// project page. Most are cropped from a still-mode render of the home page; DEAD TIRED's is a screenshot of the live
// layers demo on its built project page (ruling M3-R12), since no crop of the home page frames that print as the demo
// box does. A plain --demo renders the default list, Task 4's two (ruling M3-R13); an id given after --demo renders
// only that one, and DEAD TIRED's renders only when asked for by name.
export const DEMO_STILLS = {
  'pico-light-show': 'public/projects/pico-light-show/demo-still.webp',
  'ascii-mirror': 'public/projects/ascii-mirror/sweep-drawing.webp',
  'dead-tired': 'public/projects/dead-tired/demo-still.webp',
};
export const DEFAULT_DEMO_STILLS = ['pico-light-show', 'ascii-mirror'];
// The stills made from a live demo rather than a still-mode crop.
const LIVE = new Set(['dead-tired']);

// The viewport the stills are rendered at: aspect 1.0, where the strip and the Pi sit at x 0 (ruling M3-R8).
export const DEMO_VIEWPORT = { width: 1200, height: 1200, deviceScaleFactor: 2 };
// The still itself: the demo box's 4:3, each side of the subject padded by 25% of its larger dimension.
export const DEMO_STILL = { aspect: 4 / 3, padding: 0.25, width: 1200, height: 900 };

/**
 * One job per still, for the ids asked for (none: DEFAULT_DEMO_STILLS). `live` says the still is made from the live
 * demo on the project page, not cropped from still mode. An unknown id throws.
 */
export function demoJobs(ids) {
  const wanted = ids.length ? ids : DEFAULT_DEMO_STILLS;
  return wanted.map((id) => {
    if (!(id in DEMO_STILLS)) throw new Error(`--demo has no still for "${id}"; it knows ${Object.keys(DEMO_STILLS).join(', ')}`);
    return { id, file: DEMO_STILLS[id], live: LIVE.has(id) };
  });
}

/**
 * The crop for a demo still, in CSS px, from the subject's box on screen ({ left, top, right, bottom }, as the stage's
 * data-shape-box gives it). The box is padded on every side by `padding` times its larger dimension, then widened or
 * heightened to `aspect` about its centre. If that is bigger than the viewport (`width` × `height`) allows, it shrinks
 * about the same centre, keeping its aspect, until it fits between the centre and the nearest edge: it never moves,
 * so the subject stays in the middle of the still.
 */
export function cropBox(box, { aspect, padding, width, height }) {
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const pad = padding * Math.max(w, h);
  let halfW = w / 2 + pad;
  let halfH = h / 2 + pad;
  if (halfW / halfH < aspect) halfW = halfH * aspect;
  else halfH = halfW / aspect;
  const roomW = Math.min(cx, width - cx);
  const roomH = Math.min(cy, height - cy);
  if (halfW > roomW) {
    halfW = roomW;
    halfH = halfW / aspect;
  }
  if (halfH > roomH) {
    halfH = roomH;
    halfW = halfH * aspect;
  }
  return { left: cx - halfW, top: cy - halfH, width: halfW * 2, height: halfH * 2 };
}
