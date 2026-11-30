'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { createLightShow } from './light-show.js';
import { WorldCanvas } from './WorldCanvas.tsx';

// The Pico page's light show: the 3D strip running the boot.py port, the controls under it (play/pause and the effect
// chips, from light-show.js), and the live code panel the server renders (`children`, a CodePanel).
// The still shows the Twin comets effect (ruling M3-R5).
const STILL = { src: '/projects/pico-light-show/demo-still.webp', alt: 'The 20-LED strip with a cyan and a magenta light running along it' };
// The home page's starting pose, facing you, so the strip doesn't swing round as it fades in.
const OPTIONS = { progress: 1 };

export function LightShow({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controls = slot.current;
    if (!controls || !root.current) return;
    const show = createLightShow({
      root: controls,
      codePanel: root.current.querySelector<HTMLElement>('figure[data-live]'),
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    return () => show.dispose();
  }, []);

  return (
    <div ref={root} data-testid="light-show" className="max-w-[56rem] space-y-5">
      <WorldCanvas world="pico" options={OPTIONS} still={STILL} />
      <div ref={slot} />
      {children}
    </div>
  );
}
