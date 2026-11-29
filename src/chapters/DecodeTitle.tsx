'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DECODE_MS, scrambleFrame } from '../lib/decode.ts';

/**
 * A title that decodes each time it scrolls into view. The real text is in a screen-reader span
 * and in an invisible copy that holds the layout; the scrambled frame is drawn over that copy,
 * so line breaks never move. A frame of wider glyphs can wrap onto an extra line, so it's clipped
 * below the copy's box rather than spilling over the hook. Only vertically: on a tablet the title's
 * longest word is wider than its column and runs past it, which must stay visible. The server
 * renders the final text.
 */
export function DecodeTitle({ text, className, style }: { text: string; className?: string; style?: CSSProperties }) {
  const [frame, setFrame] = useState(text);
  const wrap = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const stop = () => { cancelAnimationFrame(raf); setFrame(text); };
    const run = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const progress = (now - t0) / DECODE_MS;
        if (progress >= 1) { setFrame(text); return; }
        setFrame(scrambleFrame(text, progress, Math.random));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        cancelAnimationFrame(raf);
        if (e.isIntersecting) run();
        else setFrame(text);
      }
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); stop(); };
  }, [text]);

  return (
    <span className={className} style={style}>
      <span className="sr-only">{text}</span>
      <span ref={wrap} aria-hidden="true" className="relative block overflow-y-clip">
        <span className="invisible block">{text}</span>
        <span data-decode-overlay className="absolute inset-0 block">{frame}</span>
      </span>
    </span>
  );
}
