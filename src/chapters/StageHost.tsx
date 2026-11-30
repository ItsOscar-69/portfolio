'use client';

import { useEffect, useRef } from 'react';
import { homeStore } from './home-store.ts';

const TIERS = ['high', 'mid', 'low'] as const;
type Tier = (typeof TIERS)[number];

// ?tier=high|mid|low overrides the device's own tier.
function tierParam(): Tier | undefined {
  const value = new URLSearchParams(window.location.search).get('tier');
  return TIERS.find((t) => t === value);
}

// The particle stage's canvas. three.js and the stage load only after the page has loaded and gone idle,
// so the posters paint first and the initial script stays small.
export function StageHost() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Aborted on unmount, which disposes of the stage at once, even one still loading its first shape.
    const unmount = new AbortController();
    const { signal } = unmount;
    let idle = 0;
    let timer = 0;

    const start = () => {
      idle = 0;
      timer = 0;
      import('../stage/stage.ts')
        .then(({ createStage }) => (signal.aborted ? null : createStage({ canvas, store: homeStore, signal, tier: tierParam() })))
        .catch((err: unknown) => {
          if (signal.aborted) return;
          console.error('[stage] The particle stage failed to load, so the posters show instead.', err);
          homeStore.set({ stage: 'failed' });
        });
    };
    const schedule = () => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(start, { timeout: 1000 });
      else timer = window.setTimeout(start, 200);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });

    return () => {
      unmount.abort();
      window.removeEventListener('load', schedule);
      if (idle) window.cancelIdleCallback(idle);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" data-stage-canvas="" className="pointer-events-none fixed inset-0 z-[5] block h-lvh w-full" />;
}
