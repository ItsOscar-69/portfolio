'use client';

import dynamic from 'next/dynamic';
import { useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { EffectBoundary, EffectReady, ShowFallback, useMeasuredHeight, usePageEffect } from './page-effect.tsx';

// Canvas UI's Decrypt Reveal on the HALCYON terms: the fine print is scrambled and decodes around the cursor. Without
// HTML-in-canvas, Canvas UI shows the terms plainly itself. Colours are the HALCYON page's accent and tint.
const DecryptReveal = dynamic(() => import('../../components/canvasui/DecryptReveal.tsx').then((m) => m.DecryptReveal), { ssr: false, loading: ShowFallback });

const NAME = 'Decrypt Reveal';

export function DecryptTerms({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { status, setStatus } = usePageEffect(box, NAME);
  const ready = useCallback(() => setStatus('ready'), [setStatus]);
  const failed = useCallback(() => setStatus('failed'), [setStatus]);

  // The effect gets the terms' own height, which nothing else gives it with HTML-in-canvas.
  const [height, measure] = useMeasuredHeight();

  return (
    <div ref={box} data-page-effect={status} data-testid="decrypt-host">
      {status === 'loading' || status === 'ready' ? (
        <EffectBoundary name={NAME} fallback={children} onError={failed}>
          <DecryptReveal color="#6fd6d2" background="#061012" radius={220} style={{ height }}>
            <EffectReady onReady={ready} />
            <div ref={measure}>{children}</div>
          </DecryptReveal>
        </EffectBoundary>
      ) : children}
    </div>
  );
}
