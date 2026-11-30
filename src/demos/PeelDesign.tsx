'use client';

import dynamic from 'next/dynamic';
import { useCallback, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { EffectBoundary, EffectReady, ShowFallback, usePageEffect } from './page-effect.tsx';

// Canvas UI's Peel on a design: near its right edge the design peels back like a sticker to show `skeleton` under it.
// Peel draws through HTML-in-canvas and does nothing without it, and the host loads nothing under reduced motion or
// without WebGL2, so the "Show the skeleton" toggle sits beside it and works everywhere. Pressed, it crossfades over
// 400 ms from the design to the skeleton on its own. Peel stays mounted under the fade. Whichever view is hidden is
// inert, so the keyboard and screen readers meet only the one that shows.
// The two views share one grid cell, so the box is as tall as the taller of them.
const Peel = dynamic(() => import('../../components/canvasui/Peel.tsx').then((m) => m.Peel), { ssr: false, loading: ShowFallback });

const NAME = 'Peel';

export function PeelDesign({ design, skeleton }: { design: ReactNode; skeleton: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { status, setStatus } = usePageEffect(box, NAME);
  const ready = useCallback(() => setStatus('ready'), [setStatus]);
  const failed = useCallback(() => setStatus('failed'), [setStatus]);
  const [showSkeleton, setShowSkeleton] = useState(false);

  // With HTML-in-canvas, Peel moves the design into its canvas, which is absolutely placed, so nothing gives Peel's
  // wrapper a height and it collapses to 0 px. It gets the design's own height, read when it mounts (before paint) and
  // whenever it changes, which for a picture with an aspect ratio is that aspect ratio at the current width.
  const [height, setHeight] = useState<number>();
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const fit = () => setHeight(Math.ceil(el.getBoundingClientRect().height));
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  const view = 'col-start-1 row-start-1 transition-opacity duration-400 ease-out';
  return (
    <div className="space-y-4">
      <button
        type="button"
        aria-pressed={showSkeleton}
        onClick={() => setShowSkeleton((s) => !s)}
        className="cursor-pointer rounded-full border border-[var(--hairline)] bg-[rgb(9_9_9/0.6)] px-3.5 py-2.5 text-xs leading-none font-medium tracking-[0.04em] text-[var(--text)] hover:border-[var(--text)] aria-pressed:border-[var(--text)] aria-pressed:bg-[var(--text)] aria-pressed:text-[var(--bg)]"
        style={{ fontFamily: 'var(--font-mono)' }}
      >
        Show the skeleton
      </button>
      <div className="grid">
        <div data-testid="design-view" inert={showSkeleton} className={`${view} ${showSkeleton ? 'opacity-0' : 'opacity-100'}`}>
          <div ref={box} data-page-effect={status} data-testid="peel-host">
            {status === 'loading' || status === 'ready' ? (
              <EffectBoundary name={NAME} fallback={design} onError={failed}>
                <Peel side="right" under={skeleton} style={{ height }}>
                  <EffectReady onReady={ready} />
                  <div ref={measure}>{design}</div>
                </Peel>
              </EffectBoundary>
            ) : design}
          </div>
        </div>
        <div data-testid="skeleton-view" inert={!showSkeleton} className={`${view} ${showSkeleton ? 'opacity-100' : 'opacity-0'}`}>
          {skeleton}
        </div>
      </div>
    </div>
  );
}
