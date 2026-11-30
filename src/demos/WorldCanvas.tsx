'use client';

import { useEffect, useRef, useState } from 'react';
import { withBase } from '../lib/base.ts';
import { usePageLeaving } from './page-effect.tsx';
import type { RunHandle, WorldInput, WorldName } from './world-runner.ts';

// A project page's 3D demo in a 4:3 box: the still sits underneath, and the world's canvas fades in over it once it
// draws. data-demo on the box says where it is:
// - `waiting` until the box comes within a screen of the viewport, then `loading` while three.js and the world load
//   (src/demos/world-runner.ts), and `ready` once it has drawn;
// - `no-webgl` without WebGL2: the still stays, with a note saying why;
// - `failed` when the world can't start or stops: one console.error, and the still shows again.
// A load cut off by leaving isn't a failure (ruling M3-R10): an unmount aborts this component's own signal, and a
// reload or full navigation sets usePageLeaving. Either way nothing is logged and no status is set.
// The world always gets layout 'centred', so its subject sits in the middle of the box, as in the still (ruling M3-R4).

export type DemoStatus = 'waiting' | 'loading' | 'ready' | 'failed' | 'no-webgl';

// A throwaway context to ask, let go at once.
function hasWebGL2(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
}

/** `still.src` is root-relative, with a leading slash ('/projects/…'); withBase adds the base path. */
export function WorldCanvas({ world, options, still, input, className = '' }: {
  world: WorldName;
  options?: Record<string, unknown>;
  still: { src: string; alt: string };
  input?: Partial<WorldInput>;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<RunHandle | null>(null);
  const [status, setStatus] = useState<DemoStatus>('waiting');
  const leaving = usePageLeaving();

  // Read when the world starts, and kept up to date after, without restarting it: a canvas gets one context.
  const startOptions = useRef(options);
  const latestInput = useRef(input);
  useEffect(() => {
    startOptions.current = options;
  }, [options]);
  useEffect(() => {
    latestInput.current = input;
    if (input) handle.current?.setInput(input);
  }, [input]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!hasWebGL2()) {
      setStatus('no-webgl');
      return;
    }
    const unmount = new AbortController();
    const { signal } = unmount;
    const failed = (err: unknown) => {
      handle.current?.dispose();
      handle.current = null;
      if (signal.aborted || leaving.current) return;
      console.error(`[demo] The ${world} demo stopped, so its still shows instead.`, err);
      setStatus('failed');
    };
    const start = () => {
      const target = canvas.current;
      if (!target) return;
      setStatus('loading');
      import('./world-runner.ts')
        .then(({ runWorld }) => {
          if (signal.aborted) throw new DOMException('aborted', 'AbortError');
          return runWorld({ canvas: target, world, options: { ...startOptions.current, layout: 'centred' }, signal, onError: failed });
        })
        .then((running) => {
          if (signal.aborted) {
            running.dispose();
            return;
          }
          handle.current = running;
          if (latestInput.current) running.setInput(latestInput.current);
          setStatus('ready');
        })
        .catch(failed);
    };
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      start();
    }, { rootMargin: '100% 0px' });
    near.observe(el);
    return () => {
      unmount.abort();
      near.disconnect();
      handle.current?.dispose();
      handle.current = null;
    };
  }, [world, leaving]);

  return (
    <div className={`world-demo ${className}`}>
      <div ref={box} data-demo={status} className="relative aspect-[4/3] overflow-hidden rounded border border-[var(--hairline)] bg-black">
        <img src={withBase(still.src)} alt={still.alt} width={1200} height={900} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        {status !== 'no-webgl' && <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block h-full w-full" />}
      </div>
      {status === 'no-webgl' && <p data-testid="needs-webgl" className="mt-3 text-sm text-[var(--muted)]">This demo needs WebGL, so here&apos;s a still instead.</p>}
    </div>
  );
}
