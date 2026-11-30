'use client';

import { Component, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

// The host every Canvas UI page effect shares (Decrypt Reveal, Peel, ASCII Sweep). The server renders the plain content
// inside the host's wrapper, so the HTML is already final; the effect only ever goes on top of it.
//
// - `off` under reduced motion or without WebGL2: nothing loads.
// - `waiting` until the wrapper comes within a screen of the viewport, then `loading` while next/dynamic fetches the
//   effect (the plain content stays, through `loading: ShowFallback`), and `ready` once it has rendered.
// - `failed` when the effect throws or its chunk fails (EffectBoundary), or when it is still loading after 10 s.
//   Canvas UI's page effects take no onLoad or onError, and when their WebGL2 context fails they quietly keep showing
//   their children, so the one way to stay `loading` for good is a chunk that never settles. The watchdog covers that.
//
// A load cut off by leaving is not a failure. A reload or full navigation fires pagehide first (usePageLeaving), and a
// client-side leave ("All projects", Back) unmounts the host, which clears its timer and ignores anything that arrives
// later. Either way nothing is logged and no status is set.

export type PageEffectStatus = 'off' | 'waiting' | 'loading' | 'ready' | 'failed';

const WATCHDOG_MS = 10_000;

/** True from `pagehide` until `pageshow`. A load cut off while it is true reports nothing. */
export function usePageLeaving(): RefObject<boolean> {
  const leaving = useRef(false);
  useEffect(() => {
    const hide = () => { leaving.current = true; };
    const show = () => { leaving.current = false; };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    return () => {
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    };
  }, []);
  return leaving;
}

/** Whether this browser can make a WebGL2 context, asked on a throwaway canvas whose context is let go at once. */
export function hasWebGL2(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
}

// Reduced motion, or no WebGL2, means no page effect.
function effectsAllowed(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return hasWebGL2();
}

// Every canvas seen in each host's box. Canvas UI never loses its own WebGL2 context, and Chrome allows 16, so a visitor
// going home and back would use them up. The host captures canvases as they appear (a MutationObserver), so an effect
// that made its context and then threw, and was taken out by the boundary, is still let go.
const captured = new WeakMap<HTMLElement, Set<HTMLCanvasElement>>();

function capture(box: HTMLElement, nodes: Iterable<Node>) {
  let seen = captured.get(box);
  if (!seen) captured.set(box, (seen = new Set()));
  for (const node of nodes) {
    if (node instanceof HTMLCanvasElement) seen.add(node);
    if (node instanceof Element) for (const canvas of node.querySelectorAll('canvas')) seen.add(canvas);
  }
}

/**
 * Captures every canvas in the box, then, in a microtask (once Canvas UI has disposed of its renderer), loses the
 * WebGL2 context of each captured canvas that is no longer in the page. One still in the page was only remounted.
 * Canvas UI's page effects draw a 2D source canvas before their WebGL2 output, so every canvas is checked, and a 2D
 * one is skipped.
 */
export function releaseContext(box: HTMLElement | null): void {
  if (!box) return;
  capture(box, [box]);
  const seen = captured.get(box)!;
  queueMicrotask(() => {
    for (const canvas of seen) {
      if (canvas.isConnected) continue;
      seen.delete(canvas);
      // Asking for '2d' first finds the source canvases, and never makes a new WebGL2 context on a canvas that had none.
      if (canvas.getContext('2d')) continue;
      canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  });
}

/**
 * The host's status, from `waiting` on the server. `name` is how the watchdog's console.error names the effect.
 * `setStatus` is for the effect's own component (`ready`, `failed`); it does nothing once the host is `off` or `failed`,
 * after the host unmounts, or while the page is leaving.
 */
export function usePageEffect(ref: RefObject<HTMLElement | null>, name = 'A page effect'): { status: PageEffectStatus; setStatus(s: PageEffectStatus): void } {
  const [status, setState] = useState<PageEffectStatus>('waiting');
  const leaving = usePageLeaving();
  const mounted = useRef(false);

  const setStatus = useCallback((next: PageEffectStatus) => {
    if (!mounted.current || leaving.current) return;
    setState((now) => (now === 'off' || now === 'failed' ? now : next));
  }, [leaving]);

  useEffect(() => {
    mounted.current = true;
    const box = ref.current;
    if (!box) return;
    if (!effectsAllowed()) {
      setState('off');
      return () => { mounted.current = false; };
    }
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      setStatus('loading');
    }, { rootMargin: '100% 0px' });
    near.observe(box);
    const appear = new MutationObserver((records) => {
      for (const r of records) capture(box, r.addedNodes);
    });
    appear.observe(box, { childList: true, subtree: true });
    return () => {
      mounted.current = false;
      near.disconnect();
      for (const r of appear.takeRecords()) capture(box, r.addedNodes);
      appear.disconnect();
      releaseContext(box);
    };
  }, [ref, setStatus]);

  // The watchdog: still loading after 10 s means the chunk never settled. Cleared on ready, failed and unmount.
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = window.setTimeout(() => {
      if (!mounted.current || leaving.current) return;
      console.error(`[page-effect] ${name} was still loading after 10 s, so the plain content shows instead.`);
      setState('failed');
    }, WATCHDOG_MS);
    return () => window.clearTimeout(timer);
  }, [status, name, leaving]);

  // Capture the effect's canvases once it is up; once it has failed and gone, let their contexts go.
  useEffect(() => {
    if (status === 'ready' || status === 'failed') releaseContext(ref.current);
  }, [status, ref]);

  return { status, setStatus };
}

/**
 * A height for an effect's wrapper, from the content's own box. With HTML-in-canvas, Canvas UI moves the content into
 * an absolutely placed canvas, so nothing else gives the wrapper a height and it collapses to 0 px. `measure` is the
 * ref for a box around the content: it reads the height when it mounts (before paint) and whenever it changes.
 */
export function useMeasuredHeight(): [number | undefined, (el: HTMLElement | null) => (() => void) | undefined] {
  const [height, setHeight] = useState<number>();
  const measure = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const fit = () => setHeight(Math.ceil(el.getBoundingClientRect().height));
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  return [height, measure];
}

// The plain content, handed from EffectBoundary to next/dynamic's `loading` component.
const Fallback = createContext<ReactNode>(null);

/** next/dynamic's `loading` for a page effect: the plain content stays while the effect's chunk loads. */
export function ShowFallback() {
  return <>{useContext(Fallback)}</>;
}

/** Put inside the effect, beside the content: it mounts only once the effect's chunk has loaded and the effect renders. */
export function EffectReady({ onReady }: { onReady(): void }) {
  useEffect(() => { onReady(); }, [onReady]);
  return null;
}

class Catch extends Component<{ onCatch(err: unknown): void; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: unknown) { this.props.onCatch(err); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Catches a throw from the effect or its chunk: logs one console.error naming it, calls onError and shows the fallback. */
export function EffectBoundary({ name, fallback, onError, children }: { name: string; fallback: ReactNode; onError(): void; children: ReactNode }) {
  const leaving = usePageLeaving();
  const onCatch = (err: unknown) => {
    if (leaving.current) return;
    console.error(`[page-effect] ${name} failed, so the plain content shows instead.`, err);
    onError();
  };
  return (
    <Fallback value={fallback}>
      <Catch onCatch={onCatch} fallback={fallback}>{children}</Catch>
    </Fallback>
  );
}
