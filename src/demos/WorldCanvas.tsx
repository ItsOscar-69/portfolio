'use client';

import { useEffect, useRef, useState } from 'react';
import { withBase } from '../lib/base.ts';
import { hasWebGL2, usePageLeaving } from './page-effect.tsx';
import type { RunHandle, WorldInput, WorldName } from './world-runner.ts';

// A project page's 3D demo in a 4:3 box: the still sits underneath, and the world's canvas fades in over it once it
// draws. data-demo on the box says where it is:
// - `waiting` until `start` is true and the box comes within a screen of the viewport, then `loading` while three.js
//   and the world load (src/demos/world-runner.ts), and `ready` once it has drawn;
// - `no-webgl` without WebGL2: the still stays, with a note saying why (known on mount, whatever `start` is);
// - `failed` when the world can't start or stops: one console.error, and the still shows again.
// `start` only ever goes from false to true: a canvas gets one WebGL context, so the world runs at most once per mount.
// Under reduced motion a demo passes false until the visitor first plays it, and its still shows until then (rulings
// M3-R18, R18a).
// A load cut off by leaving isn't a failure (ruling M3-R10): an unmount aborts this run's own signal, and a reload or
// full navigation sets usePageLeaving. Either way nothing is logged and no status is set.
// `paused` holds a running world still, its picture and its clock (ruling M3-R21): a reduced-motion demo the visitor
// has stopped. It can go either way, any number of times.
// The world always gets layout 'centred', so its subject sits in the middle of the box, as in the still (ruling M3-R4).
// The [data-demo] box itself is the bare 4:3 picture, with the frame (border, corners) on the element around it, so a
// screenshot of it is a clean still (Task 5 makes DEAD TIRED's that way).

export type DemoStatus = 'waiting' | 'loading' | 'ready' | 'failed' | 'no-webgl';

/** The note under a demo that needs WebGL and can't have it (spec §8.2), shared by every such demo. */
export function NeedsWebGL() {
  return <p data-testid="needs-webgl" className="mt-3 text-sm text-[var(--muted)]">This demo needs WebGL, so here&apos;s a still instead.</p>;
}

/** `still.src` is root-relative, with a leading slash ('/projects/…'); withBase adds the base path. */
export function WorldCanvas({ world, options, still, input, start = true, paused = false, className = '' }: {
  world: WorldName;
  options?: Record<string, unknown>;
  still: { src: string; alt: string };
  input?: Partial<WorldInput>;
  start?: boolean;
  paused?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<RunHandle | null>(null);
  const webgl = useRef<boolean | null>(null); // the probe's answer, asked once per mount
  const [status, setStatus] = useState<DemoStatus>('waiting');
  const leaving = usePageLeaving();

  // Read when the world starts, and kept up to date after, without restarting it.
  const startOptions = useRef(options);
  const latestInput = useRef(input);
  const latestPaused = useRef(paused);
  useEffect(() => {
    startOptions.current = options;
  }, [options]);
  useEffect(() => {
    latestInput.current = input;
    if (input) handle.current?.setInput(input);
  }, [input]);
  useEffect(() => {
    latestPaused.current = paused;
    if (paused) handle.current?.pause();
    else handle.current?.resume();
  }, [paused]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    webgl.current ??= hasWebGL2();
    if (!webgl.current) {
      setStatus('no-webgl');
      return;
    }
    if (!start) return; // waiting, with the still showing
    const unmount = new AbortController();
    const { signal } = unmount;
    let running: RunHandle | null = null; // this run's world, the only one it ever disposes
    const letGo = () => {
      running?.dispose();
      if (handle.current === running) handle.current = null;
      running = null;
    };
    const failed = (err: unknown) => {
      if (signal.aborted) return; // this run's cleanup has let go of everything it made
      letGo();
      if (leaving.current) return;
      console.error(`[demo] The ${world} demo stopped, so its still shows instead.`, err);
      setStatus('failed');
    };
    const begin = () => {
      const target = canvas.current;
      if (!target) return;
      setStatus('loading');
      import('./world-runner.ts')
        .then(({ runWorld }) => {
          if (signal.aborted) throw new DOMException('aborted', 'AbortError');
          return runWorld({ canvas: target, world, options: { ...startOptions.current, layout: 'centred' }, signal, onError: failed });
        })
        .then((made) => {
          if (signal.aborted) {
            made.dispose();
            return;
          }
          running = made;
          handle.current = made;
          if (latestInput.current) made.setInput(latestInput.current);
          if (latestPaused.current) made.pause();
          setStatus('ready');
        })
        .catch(failed);
    };
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      begin();
    }, { rootMargin: '100% 0px' });
    near.observe(el);
    return () => {
      unmount.abort();
      near.disconnect();
      letGo();
    };
  }, [world, leaving, start]);

  return (
    <div className={`world-demo ${className}`}>
      <div className="overflow-hidden rounded border border-[var(--hairline)] bg-black">
        <div ref={box} data-demo={status} className="relative aspect-[4/3] overflow-hidden">
          <img src={withBase(still.src)} alt={still.alt} width={1200} height={900} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          {status !== 'no-webgl' && <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block h-full w-full" />}
        </div>
      </div>
      {status === 'no-webgl' && <NeedsWebGL />}
    </div>
  );
}
