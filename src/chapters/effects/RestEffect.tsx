'use client';

import dynamic from 'next/dynamic';
import { Component, useEffect, useRef } from 'react';
import type { ComponentType, CSSProperties, ReactNode } from 'react';
import { homeStore, setEffect, useHome } from '../home-store.ts';
import type { EffectKind } from './options.ts';

// One Canvas UI rest effect, which HomeClient portals into its section's [data-effect-slot]. It shows only while its
// section is at rest and its asset has loaded. Its status goes to the store (effects[sectionId]): `ready` fades the
// stage's particles out under it, and `failed` brings the section's poster back.

type EffectProps = Record<string, unknown> & { onLoad: () => void; onError: (err: unknown) => void; style: CSSProperties };

const ParticleObject = dynamic(() => import('../../../components/canvasui/ParticleObject.tsx').then((m) => m.ParticleObject), { ssr: false });
const ChromeObject = dynamic(() => import('../../../components/canvasui/ChromeObject.tsx').then((m) => m.ChromeObject), { ssr: false });
const AsciiObject = dynamic(() => import('../../../components/canvasui/AsciiObject.tsx').then((m) => m.AsciiObject), { ssr: false });
// Each component gets the options effectOptions() built for its kind.
const EFFECTS = { 'particle-object': ParticleObject, 'chrome-object': ChromeObject, 'ascii-object': AsciiObject } as unknown as Record<EffectKind, ComponentType<EffectProps>>;

const FILL: CSSProperties = { position: 'absolute', inset: 0 }; // Canvas UI's wrapper is position: relative otherwise

// Catches a throw while the effect loads or renders, so only this section falls back to its poster.
class Boundary extends Component<{ onError: (err: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: unknown) { this.props.onError(err); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function RestEffect({ kind, sectionId, options }: { kind: EffectKind; sectionId: string; options: Record<string, unknown> }) {
  const box = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const atRest = useHome((s) => s.rest >= 0 && s.sections[s.rest]?.id === sectionId);
  const ready = useHome((s) => s.effects[sectionId] === 'ready');

  // Leaving the page (a reload or a link) cuts off a load still in flight, just after pagehide. That isn't the effect
  // failing, so it isn't reported. pageshow clears it for a page brought back from the back-forward cache.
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

  useEffect(() => {
    const el = box.current;
    setEffect(sectionId, 'loading');
    return () => {
      // Canvas UI never loses its WebGL context, and one left to the garbage collector still counts towards Chrome's
      // limit of 16, after which the oldest (the stage's) is dropped. React cleans up this component before Canvas
      // UI's own, so the context is lost in a microtask, once Canvas UI has disposed of its renderer. A canvas still in
      // the page was only remounted (React's development double-mount), so it keeps its context.
      const canvas = el?.querySelector('canvas');
      queueMicrotask(() => {
        if (canvas && !canvas.isConnected) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      });
      if (homeStore.get().effects[sectionId] !== 'failed') setEffect(sectionId, 'off'); // a failed one keeps its poster
    };
  }, [sectionId]);

  const fail = (err: unknown) => {
    if (leaving.current) return;
    console.error(`[effects] The ${sectionId} effect failed to load, so its poster shows instead.`, err);
    setEffect(sectionId, 'failed');
  };
  const Effect = EFFECTS[kind];
  return (
    <div ref={box} data-rest-effect={kind} className={`absolute inset-0 transition-opacity duration-400 ${atRest && ready ? 'opacity-100' : 'opacity-0'}${atRest ? '' : ' pointer-events-none'}`}>
      <Boundary onError={fail}>
        <Effect {...options} onLoad={() => setEffect(sectionId, 'ready')} onError={fail} style={FILL} />
      </Boundary>
    </div>
  );
}
