'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { withBase } from '../lib/base.ts';
import { FLAT, layersProgress } from '../lib/layers-progress.ts';
import { damp } from '../lib/motion.js';
import { WorldCanvas } from './WorldCanvas.tsx';

// DEAD TIRED's layers demo: the design's layers in 3D (the layers world), lying flat and face-on as the finished print
// while the demo sits in the middle of the screen with the pointer at its centre, and coming apart as it scrolls away
// or the pointer nears its edge (layersProgress). The progress eases toward that target by damp(0.08, delta) a frame,
// and the loop stops once it arrives. Only the progress goes to the world, never the pointer, so the stack never turns
// away from face-on, the pose of its still.
// data-progress on the root is that progress, to 2 places (ruling M3-R2); data-demo is on the world's box inside it.
// Under reduced motion the print holds flat and the world doesn't load, so its still shows, until the visitor presses
// Play (rulings M3-R18, R18a). Play makes it follow the scroll and the pointer; pressed again it holds flat again, and
// the world, once started, stays.
// A vertical swipe over it scrolls the page and a pinch zooms it (milestone 2 ruling R12).

// Made from this demo by `tools/posters.mjs --demo dead-tired` (ruling M3-R12); its alt is ruling M3-R11's.
const STILL = { src: '/projects/dead-tired/demo-still.webp', alt: 'The finished DEAD TIRED design' };
// `progress: FLAT` (0.7) sets only where the stack's rotation starts: flat and face-on, the pose of the still it fades
// in over, instead of turned by 0.6 rad and easing round. The layers' spread follows this demo's input from the start.
// rest-scenes.ts passes the same starting pose on the home page.
const OPTIONS = { manifest: withBase('/projects/dead-tired/layers/layers.json'), background: '#121111', palette: ['#bca775', '#8c1f25'], progress: FLAT };
const SETTLED = 0.001; // close enough to the target to stop easing

export function LayersDemo() {
  const root = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState<boolean | null>(null); // known once mounted
  const [playing, setPlaying] = useState(false);
  // Only ever false → true: the demo's canvas gets one WebGL context.
  const [start, setStart] = useState(false);
  const [progress, setProgress] = useState(FLAT);
  const follows = reduced === false || playing;

  useEffect(() => {
    const motionOk = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReduced(!motionOk);
    if (motionOk) setStart(true);
  }, []);

  // Under reduced motion, the first Play starts the world.
  useEffect(() => {
    if (playing) setStart(true);
  }, [playing]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (!follows) {
      setProgress(FLAT);
      return;
    }
    // Measured on the world's 4:3 box, the picture itself.
    const picture = el.querySelector<HTMLElement>('[data-demo]') ?? el;
    let current = FLAT;
    let target = FLAT;
    let pointer = 0; // the pointer's distance from the picture's centre, over half its size
    let raf = 0;
    let last = 0;
    const step = (now: number) => {
      raf = 0;
      const delta = last ? Math.min(0.1, (now - last) / 1000) : 0; // a long pause doesn't jump
      last = now;
      current += (target - current) * damp(0.08, delta);
      if (Math.abs(target - current) < SETTLED) current = target;
      setProgress(current);
      if (current !== target) raf = requestAnimationFrame(step);
      else last = 0;
    };
    const aim = () => {
      const r = picture.getBoundingClientRect();
      target = layersProgress((r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight, pointer);
      if (!raf && target !== current) raf = requestAnimationFrame(step);
    };
    const onPointer = (e: PointerEvent) => {
      const r = picture.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer = Math.hypot((e.clientX - r.left - r.width / 2) / (r.width / 2), (e.clientY - r.top - r.height / 2) / (r.height / 2));
      aim();
    };
    aim();
    window.addEventListener('scroll', aim, { passive: true });
    window.addEventListener('resize', aim);
    window.addEventListener('pointermove', onPointer, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', aim);
      window.removeEventListener('resize', aim);
      window.removeEventListener('pointermove', onPointer);
    };
  }, [follows]);

  const input = useMemo(() => ({ progress }), [progress]);

  return (
    <div ref={root} data-testid="layers-demo" data-progress={Math.round(progress * 100) / 100} className="max-w-[56rem] space-y-5" style={{ touchAction: 'pan-y pinch-zoom' }}>
      <WorldCanvas world="layers" options={OPTIONS} still={STILL} input={input} start={start} />
      {reduced && (
        <button
          type="button"
          aria-pressed={playing}
          onClick={() => setPlaying((p) => !p)}
          className="min-w-[76px] cursor-pointer rounded-full border border-[var(--hairline)] bg-[rgb(9_9_9/0.6)] px-3 py-2 text-xs leading-none font-medium tracking-[0.04em] text-[var(--text)] hover:border-[var(--text)] aria-pressed:border-[var(--text)] aria-pressed:bg-[var(--text)] aria-pressed:text-[var(--bg)]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          Play
        </button>
      )}
    </div>
  );
}
